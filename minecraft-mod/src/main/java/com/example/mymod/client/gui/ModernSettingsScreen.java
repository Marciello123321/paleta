package com.example.mymod.client.gui;

import com.example.mymod.client.gui.widget.ModernButton;
import com.example.mymod.client.gui.widget.ModernSlider;
import com.example.mymod.client.gui.widget.ModernTextField;
import com.example.mymod.client.gui.widget.ModernToggle;
import com.example.mymod.client.gui.widget.ModernWidget;
import com.example.mymod.client.gui.widget.ScrollList;
import com.example.mymod.client.gui.widget.TabBar;
import com.example.mymod.config.ModSettings;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.resources.language.I18n;
import net.minecraft.network.chat.Component;
import net.minecraft.util.Mth;
import org.lwjgl.glfw.GLFW;

import java.util.ArrayList;
import java.util.List;

/**
 * Okno ustawień: zakładki po lewej, karty ustawień po prawej, przyciski Zapisz / Anuluj.
 * Układ liczony w dp; skala m (piksele fizyczne na dp) dobierana tak, aby okno zawsze się mieściło.
 */
public final class ModernSettingsScreen extends Screen {
    private static final int SAVE_CLOSE_DELAY_MS = 450;

    /** Wiersz ustawień na stronach 0 i 1 (karta z opisem i kontrolką po prawej). */
    private static final class SettingRow {
        final String labelKey;
        final String descKey;
        final ModernWidget control;
        final Anim hoverA = new Anim(0f, Theme.ANIM_MS);

        SettingRow(String labelKey, String descKey, ModernWidget control) {
            this.labelKey = labelKey;
            this.descKey = descKey;
            this.control = control;
        }
    }

    private final ModSettings working = ModSettings.current.copy();
    private final Gfx gfx = new Gfx();
    private final List<List<SettingRow>> pages = new ArrayList<>();
    private final Anim pageFade = new Anim(1f, Theme.ANIM_MS);
    private final long openStart = System.nanoTime();

    private TabBar tabBar;
    private ScrollList list;
    private ModernTextField tagField;
    private ModernButton cancelButton;
    private ModernButton saveButton;
    private ModernWidget focus;
    private ModernWidget capture;
    private int page;
    private long savedAt;

    // metryki układu (aktualizowane co klatkę)
    private int m = 1;
    private int ox;
    private int oy;
    private double gs = 1.0;

    public ModernSettingsScreen() {
        super(Component.translatable("gui.mymod.title"));
    }

    // ------------------------------------------------------------------ budowa

    @Override
    protected void init() {
        pages.clear();
        focus = null;
        capture = null;
        ModernWidget.keyboardMode = false;

        tabBar = new TabBar(List.of(
                new TabBar.Tab("gui.mymod.tab.general", Icons.Icon.SLIDERS),
                new TabBar.Tab("gui.mymod.tab.appearance", Icons.Icon.SUN),
                new TabBar.Tab("gui.mymod.tab.advanced", Icons.Icon.GRID)),
                page, i -> {
                    page = i;
                    pageFade.snap(0f);
                    pageFade.set(1f);
                    capture = null;
                    if (focus != null && !focusables().contains(focus)) setFocus(null);
                });
        tabBar.setBounds(Theme.SIDEBAR_X + 8, 64, Theme.SIDEBAR_W - 16, tabBar.h);

        // --- strona 0: Ogólne
        List<SettingRow> general = new ArrayList<>();
        general.add(new SettingRow("gui.mymod.hud", "gui.mymod.hud.desc",
                new ModernToggle(working.hudEnabled, v -> working.hudEnabled = v)));
        general.add(new SettingRow("gui.mymod.coords", "gui.mymod.coords.desc",
                new ModernToggle(working.showCoords, v -> working.showCoords = v)));
        general.add(new SettingRow("gui.mymod.opacity", "gui.mymod.opacity.desc",
                new ModernSlider(20, 100, 5, working.hudOpacity,
                        v -> (int) v + "%", v -> working.hudOpacity = (int) v)));
        tagField = new ModernTextField(working.playerTag, 16, "gui.mymod.tag.placeholder",
                s -> s.trim().length() >= 3, s -> working.playerTag = s);
        tagField.w = Theme.FIELD_W;
        general.add(new SettingRow("gui.mymod.tag", "gui.mymod.tag.desc", tagField));
        pages.add(general);

        // --- strona 1: Wygląd
        List<SettingRow> look = new ArrayList<>();
        look.add(new SettingRow("gui.mymod.animations", "gui.mymod.animations.desc",
                new ModernToggle(working.animations, v -> working.animations = v)));
        look.add(new SettingRow("gui.mymod.animspeed", "gui.mymod.animspeed.desc",
                new ModernSlider(50, 200, 10, working.animSpeed,
                        v -> (int) v + "%", v -> working.animSpeed = (int) v)));
        look.add(new SettingRow("gui.mymod.dim", "gui.mymod.dim.desc",
                new ModernToggle(working.dimBackground, v -> working.dimBackground = v)));
        look.add(new SettingRow("gui.mymod.compact", "gui.mymod.compact.desc",
                new ModernToggle(working.compact, v -> working.compact = v)));
        pages.add(look);

        // układ kontrolek w kartach
        for (List<SettingRow> rows : pages) {
            for (int i = 0; i < rows.size(); i++) {
                ModernWidget c = rows.get(i).control;
                float ry = rowY(i);
                c.setBounds(Theme.CONTENT_X + Theme.CONTENT_W - 12f - c.w, ry + (Theme.ROW_H - c.h) / 2f, c.w, c.h);
            }
        }

        // --- strona 2: Zaawansowane (przewijana lista)
        list = new ScrollList();
        for (int i = 0; i < ModSettings.MODULE_COUNT; i++) {
            final int idx = i;
            list.add(new ScrollList.Row(I18n.get("gui.mymod.module", i + 1), I18n.get("gui.mymod.module.desc"),
                    working.modules[i], v -> working.modules[idx] = v));
        }
        list.setBounds(Theme.CONTENT_X, Theme.ROWS_Y, Theme.CONTENT_W, Theme.FOOTER_Y - Theme.GAP - Theme.ROWS_Y);

        // --- stopka
        cancelButton = new ModernButton("gui.mymod.cancel", ModernButton.Style.SECONDARY, this::onClose);
        saveButton = new ModernButton("gui.mymod.save", ModernButton.Style.PRIMARY, this::trySave);
        int right = Theme.CONTENT_X + Theme.CONTENT_W;
        saveButton.setBounds(right - Theme.BUTTON_W, Theme.FOOTER_Y, Theme.BUTTON_W, Theme.CONTROL_H);
        cancelButton.setBounds(right - 2 * Theme.BUTTON_W - Theme.GAP, Theme.FOOTER_Y, Theme.BUTTON_W, Theme.CONTROL_H);
    }

    private static float rowY(int i) {
        return Theme.ROWS_Y + i * (Theme.ROW_H + Theme.GAP);
    }

    private boolean tagValid() {
        return tagField == null || tagField.isValid();
    }

    private void trySave() {
        if (!tagValid() || savedAt != 0L) return;
        ModSettings.save(working);
        savedAt = System.currentTimeMillis();
    }

    // ------------------------------------------------------------------ widgety i fokus

    private List<ModernWidget> pageWidgets() {
        List<ModernWidget> out = new ArrayList<>();
        if (page == 2) {
            out.add(list);
        } else {
            for (SettingRow r : pages.get(page)) out.add(r.control);
        }
        return out;
    }

    /** Wszystkie widgety aktywnej strony w kolejności fokusu / hit-testów. */
    private List<ModernWidget> allWidgets() {
        List<ModernWidget> out = new ArrayList<>();
        out.add(tabBar);
        out.addAll(pageWidgets());
        out.add(cancelButton);
        out.add(saveButton);
        return out;
    }

    private List<ModernWidget> focusables() {
        List<ModernWidget> out = new ArrayList<>();
        for (ModernWidget w : allWidgets()) if (w.focusable()) out.add(w);
        return out;
    }

    private void setFocus(ModernWidget w) {
        if (focus != null) focus.focused = false;
        focus = w;
        if (w != null) w.focused = true;
    }

    private void cycleFocus(int dir) {
        List<ModernWidget> f = focusables();
        if (f.isEmpty()) return;
        int i = f.indexOf(focus);
        i = i < 0 ? (dir > 0 ? 0 : f.size() - 1) : Math.floorMod(i + dir, f.size());
        setFocus(f.get(i));
    }

    // ------------------------------------------------------------------ metryki i współrzędne

    private void computeMetrics() {
        var window = minecraft.getWindow();
        gs = window.getGuiScale();
        int fbW = window.getWidth();
        int fbH = window.getHeight();
        int fit = Math.min((fbW - 16) / Theme.WINDOW_W, (fbH - 16) / Theme.WINDOW_H);
        m = Math.max(1, Math.min((int) Math.round(gs), fit));
        ox = (fbW - Theme.WINDOW_W * m) / 2;
        oy = (fbH - Theme.WINDOW_H * m) / 2;
    }

    private float dpX(double guiX) { return (float) ((guiX * gs - ox) / m); }

    private float dpY(double guiY) { return (float) ((guiY * gs - oy) / m); }

    private float openProgress() {
        float t = (System.nanoTime() - openStart) / 1_000_000f / Theme.OPEN_MS;
        t = Math.max(0f, Math.min(1f, t));
        float inv = 1f - t;
        return 1f - inv * inv * inv; // ease-out cubic
    }

    // ------------------------------------------------------------------ rysowanie

    @Override
    public void renderBackground(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {
        // świadomie puste: własne tło rysujemy w render() (bez rozmycia vanilla)
    }

    @Override
    public void render(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {
        Anim.beginFrame();
        Anim.setSpeed(working.animations ? working.animSpeed / 100f : 100f);
        computeMetrics();

        float open = openProgress();
        if (working.dimBackground) {
            gg.fill(0, 0, this.width, this.height, Theme.mulAlpha(Theme.OVERLAY_DIM, open));
        }

        float mx = dpX(mouseX);
        float my = dpY(mouseY);
        saveButton.enabled = tagValid() && savedAt == 0L;
        pageFade.step();

        gfx.begin(gg, m, ox, oy, gs, open, Mth.lerp(open, Theme.OPEN_SCALE_FROM, 1f));
        drawWindow();
        drawSidebar(mx, my);
        gfx.setAlpha(open * pageFade.get());
        drawContent(mx, my);
        gfx.setAlpha(open);
        drawFooter(mx, my);
        gfx.end();

        if (savedAt != 0L && System.currentTimeMillis() - savedAt > SAVE_CLOSE_DELAY_MS) {
            onClose();
        }
    }

    private void drawWindow() {
        float w = Theme.WINDOW_W;
        float h = Theme.WINDOW_H;
        gfx.shadow(0, 0, w, h, Theme.WINDOW_RADIUS, Theme.SHADOW_SPREAD, 8f, Theme.SHADOW_LAYER);
        gfx.panel(0, 0, w, h, Theme.WINDOW_RADIUS, Theme.WINDOW_BG_TOP, Theme.WINDOW_BG, Theme.BORDER);
    }

    private void drawSidebar(float mx, float my) {
        float x = Theme.SIDEBAR_X;
        float h = Theme.WINDOW_H - 2f * Theme.PADDING;
        gfx.panel(x, Theme.PADDING, Theme.SIDEBAR_W, h, Theme.PANEL_RADIUS,
                Theme.SURFACE_TOP, Theme.SURFACE, Theme.BORDER);

        gfx.text(I18n.get("gui.mymod.title"), x + 16f, 24f, Theme.TEXT, Theme.SCALE_TITLE, true);
        gfx.text(I18n.get("gui.mymod.subtitle"), x + 16f, 40f, Theme.TEXT_MUTED, Theme.SCALE_BODY, false);
        tabBar.render(gfx, mx, my);

        float hy = Theme.WINDOW_H - Theme.PADDING - 8f - 21f;
        gfx.text(gfx.fit(I18n.get("gui.mymod.hint.1"), Theme.SIDEBAR_W - 32f, Theme.SCALE_BODY),
                x + 16f, hy, Theme.TEXT_MUTED, Theme.SCALE_BODY, false);
        gfx.text(gfx.fit(I18n.get("gui.mymod.hint.2"), Theme.SIDEBAR_W - 32f, Theme.SCALE_BODY),
                x + 16f, hy + 12f, Theme.TEXT_MUTED, Theme.SCALE_BODY, false);
    }

    private void drawContent(float mx, float my) {
        String[] keys = {"general", "appearance", "advanced"};
        gfx.text(I18n.get("gui.mymod.tab." + keys[page]), Theme.CONTENT_X, 16f, Theme.TEXT,
                Theme.SCALE_HEADING, true);
        gfx.text(I18n.get("gui.mymod.tab." + keys[page] + ".desc"), Theme.CONTENT_X, 32f,
                Theme.TEXT_MUTED, Theme.SCALE_BODY, false);

        if (page == 2) {
            list.render(gfx, mx, my);
            return;
        }
        List<SettingRow> rows = pages.get(page);
        for (int i = 0; i < rows.size(); i++) {
            SettingRow r = rows.get(i);
            float ry = rowY(i);
            boolean hover = my >= ry && my < ry + Theme.ROW_H && mx >= Theme.CONTENT_X
                    && mx < Theme.CONTENT_X + Theme.CONTENT_W;
            r.hoverA.set(hover ? 1f : 0f);
            float hv = r.hoverA.step();
            int base = Theme.lerp(Theme.SURFACE, Theme.SURFACE_HOVER, hv * 0.6f);
            gfx.panel(Theme.CONTENT_X, ry, Theme.CONTENT_W, Theme.ROW_H, Theme.CARD_RADIUS,
                    Theme.lighten(base, Theme.GRADIENT * 0.5f), base, Theme.BORDER);
            float textW = Theme.CONTENT_W - 24f - r.control.w - Theme.GAP;
            gfx.text(gfx.fit(I18n.get(r.labelKey), textW, Theme.SCALE_BODY),
                    Theme.CONTENT_X + 12f, ry + 7f, Theme.TEXT, Theme.SCALE_BODY, false);
            gfx.text(gfx.fit(I18n.get(r.descKey), textW, Theme.SCALE_BODY),
                    Theme.CONTENT_X + 12f, ry + 20f, Theme.TEXT_MUTED, Theme.SCALE_BODY, false);
            r.control.render(gfx, mx, my);
        }
    }

    private void drawFooter(float mx, float my) {
        float ty = Theme.FOOTER_Y;
        if (savedAt != 0L) {
            gfx.roundRect(Theme.CONTENT_X, ty + 9f, 6f, 6f, 3f, Theme.SUCCESS);
            gfx.textMiddle(I18n.get("gui.mymod.saved"), Theme.CONTENT_X + 14f, ty, Theme.CONTROL_H,
                    Theme.SUCCESS, Theme.SCALE_BODY, false);
        } else if (!tagValid()) {
            gfx.roundRect(Theme.CONTENT_X, ty + 9f, 6f, 6f, 3f, Theme.ERROR);
            gfx.textMiddle(gfx.fit(I18n.get("gui.mymod.error.tag"), 160f, Theme.SCALE_BODY),
                    Theme.CONTENT_X + 14f, ty, Theme.CONTROL_H, Theme.ERROR, Theme.SCALE_BODY, false);
        }
        cancelButton.render(gfx, mx, my);
        saveButton.render(gfx, mx, my);
    }

    // ------------------------------------------------------------------ wejście

    @Override
    public boolean mouseClicked(double mouseX, double mouseY, int button) {
        ModernWidget.keyboardMode = false;
        float x = dpX(mouseX);
        float y = dpY(mouseY);
        List<ModernWidget> ws = allWidgets();
        for (int i = ws.size() - 1; i >= 0; i--) {
            ModernWidget w = ws.get(i);
            if (w.visible && w.mouseClicked(x, y, button)) {
                capture = w;
                setFocus(w.focusable() ? w : null);
                return true;
            }
        }
        setFocus(null);
        return true;
    }

    @Override
    public boolean mouseReleased(double mouseX, double mouseY, int button) {
        if (capture != null) {
            ModernWidget c = capture;
            capture = null;
            c.mouseReleased(dpX(mouseX), dpY(mouseY), button);
            return true;
        }
        return false;
    }

    @Override
    public boolean mouseDragged(double mouseX, double mouseY, int button, double dx, double dy) {
        if (capture != null) {
            return capture.mouseDragged(dpX(mouseX), dpY(mouseY), button, dx * gs / m, dy * gs / m);
        }
        return false;
    }

    @Override
    public boolean mouseScrolled(double mouseX, double mouseY, double scrollX, double scrollY) {
        float x = dpX(mouseX);
        float y = dpY(mouseY);
        for (ModernWidget w : allWidgets()) {
            if (w.mouseScrolled(x, y, scrollY)) return true;
        }
        return false;
    }

    @Override
    public boolean keyPressed(int key, int scanCode, int modifiers) {
        if (key == GLFW.GLFW_KEY_ESCAPE) {
            onClose();
            return true;
        }
        if (key == GLFW.GLFW_KEY_TAB) {
            ModernWidget.keyboardMode = true;
            cycleFocus(Screen.hasShiftDown() ? -1 : 1);
            return true;
        }
        if (focus != null) {
            boolean navKey = key == GLFW.GLFW_KEY_UP || key == GLFW.GLFW_KEY_DOWN
                    || key == GLFW.GLFW_KEY_LEFT || key == GLFW.GLFW_KEY_RIGHT
                    || key == GLFW.GLFW_KEY_ENTER || key == GLFW.GLFW_KEY_SPACE;
            if (navKey) ModernWidget.keyboardMode = true;
            if (focus.keyPressed(key, scanCode, modifiers)) return true;
            if (focus instanceof ModernTextField
                    && (key == GLFW.GLFW_KEY_ENTER || key == GLFW.GLFW_KEY_KP_ENTER)) {
                setFocus(null);
                return true;
            }
        }
        return false;
    }

    @Override
    public boolean charTyped(char codePoint, int modifiers) {
        return focus != null && focus.charTyped(codePoint, modifiers);
    }

    @Override
    public boolean isPauseScreen() {
        return false;
    }
}
