package com.example.mymod.client.gui.widget;

import com.example.mymod.client.gui.Gfx;
import com.example.mymod.client.gui.Theme;
import net.minecraft.SharedConstants;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.resources.language.I18n;
import org.lwjgl.glfw.GLFW;

import java.util.function.Consumer;
import java.util.function.Predicate;

/** Jednowierszowe pole tekstowe: karetka (miga w czasie rzeczywistym), wklejanie, walidacja. */
public final class ModernTextField extends ModernWidget {
    private static final float PAD = 8f;

    private final String placeholderKey;
    private final int maxLength;
    private final Predicate<String> validator;
    private final Consumer<String> onChange;
    private String text;
    private int caret;
    private float scroll;
    private long caretResetAt = System.currentTimeMillis();

    public ModernTextField(String initial, int maxLength, String placeholderKey,
                           Predicate<String> validator, Consumer<String> onChange) {
        this.text = initial == null ? "" : initial;
        this.caret = this.text.length();
        this.maxLength = maxLength;
        this.placeholderKey = placeholderKey;
        this.validator = validator;
        this.onChange = onChange;
        this.w = Theme.FIELD_W;
        this.h = Theme.CONTROL_H;
    }

    public String text() { return text; }

    public boolean isValid() { return validator == null || validator.test(text); }

    @Override
    protected boolean alwaysShowFocus() { return true; }

    private void changed() {
        caretResetAt = System.currentTimeMillis();
        onChange.accept(text);
    }

    @Override
    protected void draw(Gfx g, float mx, float my) {
        float hv = hoverA.get();
        float fo = focusA.get();
        float en = enabledA.get();
        boolean invalid = !isValid();

        int bg = Theme.lerp(Theme.INPUT_BG, Theme.lighten(Theme.INPUT_BG, 0.03f), hv);
        int border = Theme.lerp(Theme.BORDER, Theme.lighten(Theme.BORDER, 0.12f), hv);
        border = Theme.lerp(border, Theme.ACCENT, fo);
        if (invalid) border = Theme.lerp(border, Theme.ERROR, 1f);

        if (invalid && fo > 0.01f) {
            g.roundRect(x - 2f, y - 2f, w + 4f, h + 4f, Theme.CONTROL_RADIUS + 2f,
                    Theme.mulAlpha(Theme.ERROR, 0.45f * fo));
        } else {
            focusHalo(g, x, y, w, h, Theme.CONTROL_RADIUS);
        }
        g.panel(x, y, w, h, Theme.CONTROL_RADIUS, Theme.lerp(Theme.INPUT_BG, bg, 1f),
                Theme.lighten(bg, Theme.GRADIENT * 0.4f), border);

        float inner = w - 2 * PAD;
        float caretX = g.textWidth(text.substring(0, caret), Theme.SCALE_BODY, false);
        if (caretX - scroll > inner) scroll = caretX - inner;
        if (caretX - scroll < 0) scroll = caretX;
        float total = g.textWidth(text, Theme.SCALE_BODY, false);
        if (total <= inner) scroll = 0f;

        g.clip(x + PAD - 1f, y + 2f, inner + 2f, h - 4f);
        if (text.isEmpty()) {
            g.textMiddle(I18n.get(placeholderKey), x + PAD, y, h, Theme.mulAlpha(Theme.TEXT_MUTED, 0.8f),
                    Theme.SCALE_BODY, false);
        } else {
            g.textMiddle(text, x + PAD - scroll, y, h, Theme.lerp(Theme.TEXT_MUTED, Theme.TEXT, en),
                    Theme.SCALE_BODY, false);
        }
        if (focused && ((System.currentTimeMillis() - caretResetAt) / 530L) % 2L == 0L) {
            g.rect(x + PAD + caretX - scroll, y + 6f, 1f, h - 12f, Theme.TEXT);
        }
        g.unclip();
    }

    @Override
    public boolean mouseClicked(double mx, double my, int button) {
        if (enabled && visible && button == 0 && contains(mx, my)) {
            // karetka na najbliższej granicy znaku
            float target = (float) (mx - (x + PAD) + scroll);
            int best = 0;
            float bestDist = Float.MAX_VALUE;
            var font = Minecraft.getInstance().font;
            for (int i = 0; i <= text.length(); i++) {
                float d = Math.abs(font.width(text.substring(0, i)) - target);
                if (d < bestDist) {
                    bestDist = d;
                    best = i;
                }
            }
            caret = best;
            caretResetAt = System.currentTimeMillis();
            return true;
        }
        return false;
    }

    @Override
    public boolean keyPressed(int key, int scan, int mods) {
        if (!enabled || !focused) return false;
        switch (key) {
            case GLFW.GLFW_KEY_BACKSPACE -> {
                if (caret > 0) {
                    text = text.substring(0, caret - 1) + text.substring(caret);
                    caret--;
                    changed();
                }
            }
            case GLFW.GLFW_KEY_DELETE -> {
                if (caret < text.length()) {
                    text = text.substring(0, caret) + text.substring(caret + 1);
                    changed();
                }
            }
            case GLFW.GLFW_KEY_LEFT -> { caret = Math.max(0, caret - 1); caretResetAt = System.currentTimeMillis(); }
            case GLFW.GLFW_KEY_RIGHT -> { caret = Math.min(text.length(), caret + 1); caretResetAt = System.currentTimeMillis(); }
            case GLFW.GLFW_KEY_HOME -> { caret = 0; caretResetAt = System.currentTimeMillis(); }
            case GLFW.GLFW_KEY_END -> { caret = text.length(); caretResetAt = System.currentTimeMillis(); }
            case GLFW.GLFW_KEY_V -> {
                if (!Screen.hasControlDown()) return false;
                String clip = Minecraft.getInstance().keyboardHandler.getClipboard();
                for (char c : clip.toCharArray()) insert(c);
                changed();
            }
            case GLFW.GLFW_KEY_ENTER, GLFW.GLFW_KEY_KP_ENTER -> { return false; } // obsługuje ekran (utrata focusa)
            default -> { return false; }
        }
        return true;
    }

    private void insert(char c) {
        if (!SharedConstants.isAllowedChatCharacter(c) || text.length() >= maxLength) return;
        text = text.substring(0, caret) + c + text.substring(caret);
        caret++;
    }

    @Override
    public boolean charTyped(char c, int mods) {
        if (!enabled || !focused) return false;
        int before = text.length();
        insert(c);
        if (text.length() != before) changed();
        return true;
    }
}
