package com.example.mymod.client.gui.widget;

import com.example.mymod.client.gui.Gfx;
import com.example.mymod.client.gui.Theme;
import net.minecraft.client.resources.language.I18n;

public final class ModernButton extends ModernWidget {
    public enum Style { PRIMARY, SECONDARY }

    private final String labelKey;
    private final Style style;
    private final Runnable onPress;

    public ModernButton(String labelKey, Style style, Runnable onPress) {
        this.labelKey = labelKey;
        this.style = style;
        this.onPress = onPress;
        this.w = Theme.BUTTON_W;
        this.h = Theme.CONTROL_H;
    }

    @Override
    protected void draw(Gfx g, float mx, float my) {
        float hv = hoverA.get();
        float pr = pressA.get();
        float en = enabledA.get();

        int base;
        int border;
        int textColor;
        if (style == Style.PRIMARY) {
            base = Theme.lerp(Theme.lerp(Theme.ACCENT, Theme.ACCENT_HOVER, hv), Theme.ACCENT_PRESSED, pr);
            border = Theme.lerp(base, Theme.lighten(base, 0.18f), 1f);
            textColor = Theme.TEXT_ON_ACCENT;
        } else {
            base = Theme.lerp(Theme.lerp(Theme.SURFACE, Theme.SURFACE_HOVER, hv), Theme.SURFACE_ACTIVE, pr);
            border = Theme.BORDER;
            textColor = Theme.TEXT;
        }
        // stan wyłączony: płaska, przygaszona powierzchnia
        int disabledBase = Theme.SURFACE;
        base = Theme.lerp(disabledBase, base, en);
        border = Theme.lerp(Theme.BORDER, border, en);
        border = Theme.lerp(border, Theme.ACCENT, focusA.get());
        textColor = Theme.lerp(Theme.mulAlpha(Theme.TEXT_MUTED, 0.6f), textColor, en);

        focusHalo(g, x, y, w, h, Theme.CONTROL_RADIUS);
        g.panel(x, y, w, h, Theme.CONTROL_RADIUS,
                Theme.lighten(base, Theme.GRADIENT), base, border);

        String label = g.fit(I18n.get(labelKey), w - 16f, Theme.SCALE_BODY);
        float tw = g.textWidth(label, Theme.SCALE_BODY, false);
        float press = pr * 0.5f; // delikatne przesunięcie tekstu przy wciśnięciu
        g.textMiddle(label, x + (w - tw) / 2f, y + press, h, textColor, Theme.SCALE_BODY, false);
    }

    @Override
    public void activate() {
        if (!enabled) return;
        playClick();
        onPress.run();
    }

    @Override
    public boolean mouseClicked(double mx, double my, int button) {
        if (enabled && visible && button == 0 && contains(mx, my)) {
            pressed = true;
            return true;
        }
        return false;
    }

    @Override
    public boolean mouseReleased(double mx, double my, int button) {
        if (!pressed) return false;
        pressed = false;
        if (enabled && contains(mx, my)) activate();
        return true;
    }
}
