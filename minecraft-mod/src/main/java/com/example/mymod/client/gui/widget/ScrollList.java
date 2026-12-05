package com.example.mymod.client.gui.widget;

import com.example.mymod.client.gui.Anim;
import com.example.mymod.client.gui.Gfx;
import com.example.mymod.client.gui.Theme;
import org.lwjgl.glfw.GLFW;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * Przewijana lista kart z przełącznikami. Przewijanie jest płynne (animowane w czasie rzeczywistym),
 * pasek przewijania pojawia się przy przewijaniu / najechaniu i można go przeciągać.
 * Kliknięcie dowolnego miejsca karty przełącza jej przełącznik.
 */
public final class ScrollList extends ModernWidget {
    public static final class Row {
        final String label;
        final String desc;
        final ModernToggle toggle;
        final Anim hoverA = new Anim(0f, Theme.ANIM_MS);

        public Row(String label, String desc, boolean on, Consumer<Boolean> onChange) {
            this.label = label;
            this.desc = desc;
            this.toggle = new ModernToggle(on, onChange);
        }
    }

    private static final float GAP = Theme.GAP;
    private static final float BAR_ZONE = 10f;

    private final List<Row> rows = new ArrayList<>();
    private final Anim scrollA = new Anim(0f, Theme.ANIM_SCROLL_MS);
    private final Anim barA = new Anim(0f, 200f);
    private float scrollTarget;
    private long lastScrollMs;
    private boolean draggingBar;

    public void add(Row row) { rows.add(row); }

    private float contentH() {
        return rows.isEmpty() ? 0f : rows.size() * (Theme.ROW_H + GAP) - GAP;
    }

    private float maxScroll() { return Math.max(0f, contentH() - h); }

    private void scrollTo(float v) {
        scrollTarget = Math.max(0f, Math.min(maxScroll(), v));
        scrollA.set(scrollTarget);
        lastScrollMs = System.currentTimeMillis();
    }

    private float thumbH() {
        return Math.max(24f, h * h / Math.max(h, contentH()));
    }

    private float thumbY(float scroll) {
        float ms = maxScroll();
        return ms <= 0f ? y : y + (h - thumbH()) * (scroll / ms);
    }

    private void placeToggles(float scroll) {
        for (int i = 0; i < rows.size(); i++) {
            ModernToggle t = rows.get(i).toggle;
            float ry = y + i * (Theme.ROW_H + GAP) - scroll;
            t.x = x + w - 12f - t.w;
            t.y = ry + (Theme.ROW_H - t.h) / 2f;
        }
    }

    @Override
    protected void draw(Gfx g, float mx, float my) {
        float scroll = scrollA.step();
        scrollTarget = Math.max(0f, Math.min(maxScroll(), scrollTarget));
        placeToggles(scroll);

        // pierścień focusa pod listą (widoczny w odstępach między kartami)
        focusHalo(g, x, y, w, h, Theme.CARD_RADIUS);

        boolean inside = contains(mx, my);
        g.clip(x, y, w, h);
        for (int i = 0; i < rows.size(); i++) {
            Row r = rows.get(i);
            float ry = y + i * (Theme.ROW_H + GAP) - scroll;
            if (ry + Theme.ROW_H < y || ry > y + h) continue;

            boolean rowHover = inside && enabled && my >= ry && my < ry + Theme.ROW_H && !draggingBar
                    && mx < x + w - BAR_ZONE + 6f;
            r.hoverA.set(rowHover ? 1f : 0f);
            float hv = r.hoverA.step();
            int base = Theme.lerp(Theme.SURFACE, Theme.SURFACE_HOVER, hv);
            g.panel(x, ry, w, Theme.ROW_H, Theme.CARD_RADIUS, Theme.lighten(base, Theme.GRADIENT * 0.5f), base,
                    Theme.BORDER);

            float textW = w - 12f - 12f - r.toggle.w - 8f;
            g.text(g.fit(r.label, textW, Theme.SCALE_BODY), x + 12f, ry + 7f, Theme.TEXT, Theme.SCALE_BODY, false);
            g.text(g.fit(r.desc, textW, Theme.SCALE_BODY), x + 12f, ry + 20f, Theme.TEXT_MUTED, Theme.SCALE_BODY, false);

            boolean tIn = rowHover;
            r.toggle.render(g, tIn ? mx : -10_000f, tIn ? my : -10_000f);
        }
        g.unclip();

        // pasek przewijania
        if (maxScroll() > 0f) {
            boolean show = inside || draggingBar || System.currentTimeMillis() - lastScrollMs < 900L;
            barA.set(show ? 1f : 0f);
            float ba = barA.step();
            if (ba > 0.01f) {
                float tw = draggingBar ? 5f : 4f;
                float tx = x + w - tw - 3f;
                float ty = thumbY(scroll);
                g.roundRect(tx, y + 2f, tw, h - 4f, tw / 2f, Theme.mulAlpha(0x33FFFFFF, ba * 0.5f));
                g.roundRect(tx, ty + 2f, tw, thumbH() - 4f, tw / 2f,
                        Theme.mulAlpha(draggingBar ? Theme.ACCENT_HOVER : Theme.TEXT_MUTED, ba));
            }
        } else {
            barA.snap(0f);
        }
    }

    private boolean inBarZone(double mx) {
        return mx >= x + w - BAR_ZONE;
    }

    @Override
    public boolean mouseClicked(double mx, double my, int button) {
        if (!enabled || !visible || button != 0 || !contains(mx, my)) return false;
        if (maxScroll() > 0f && inBarZone(mx)) {
            draggingBar = true;
            dragBarTo(my);
            return true;
        }
        float scroll = scrollA.get();
        for (int i = 0; i < rows.size(); i++) {
            float ry = y + i * (Theme.ROW_H + GAP) - scroll;
            if (my >= ry && my < ry + Theme.ROW_H) {
                rows.get(i).toggle.toggle();
                return true;
            }
        }
        return true;
    }

    private void dragBarTo(double my) {
        float th = thumbH();
        float range = h - th;
        if (range <= 0f) return;
        float t = (float) ((my - y - th / 2.0) / range);
        float v = Math.max(0f, Math.min(1f, t)) * maxScroll();
        scrollTarget = v;
        scrollA.snap(v);
        lastScrollMs = System.currentTimeMillis();
    }

    @Override
    public boolean mouseDragged(double mx, double my, int button, double dx, double dy) {
        if (!draggingBar) return false;
        dragBarTo(my);
        return true;
    }

    @Override
    public boolean mouseReleased(double mx, double my, int button) {
        if (!draggingBar) return false;
        draggingBar = false;
        return true;
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double delta) {
        if (!visible || !contains(mx, my)) return false;
        scrollTo(scrollTarget - (float) delta * Theme.SCROLL_STEP);
        return true;
    }

    @Override
    public boolean keyPressed(int key, int scan, int mods) {
        switch (key) {
            case GLFW.GLFW_KEY_DOWN -> scrollTo(scrollTarget + Theme.ROW_H + GAP);
            case GLFW.GLFW_KEY_UP -> scrollTo(scrollTarget - Theme.ROW_H - GAP);
            case GLFW.GLFW_KEY_PAGE_DOWN -> scrollTo(scrollTarget + h);
            case GLFW.GLFW_KEY_PAGE_UP -> scrollTo(scrollTarget - h);
            case GLFW.GLFW_KEY_HOME -> scrollTo(0f);
            case GLFW.GLFW_KEY_END -> scrollTo(maxScroll());
            default -> { return false; }
        }
        return true;
    }
}
