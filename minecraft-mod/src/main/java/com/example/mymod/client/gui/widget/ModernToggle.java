package com.example.mymod.client.gui.widget;

import com.example.mymod.client.gui.Anim;
import com.example.mymod.client.gui.Gfx;
import com.example.mymod.client.gui.Theme;

import java.util.function.Consumer;

/** Przełącznik ON/OFF z animowanym kółkiem i płynną zmianą koloru toru. */
public final class ModernToggle extends ModernWidget {
    private boolean on;
    private final Consumer<Boolean> onChange;
    private final Anim knobA;

    public ModernToggle(boolean initial, Consumer<Boolean> onChange) {
        this.on = initial;
        this.onChange = onChange;
        this.w = Theme.TOGGLE_W;
        this.h = Theme.TOGGLE_H;
        this.knobA = new Anim(initial ? 1f : 0f, Theme.ANIM_TOGGLE_MS);
    }

    public boolean isOn() { return on; }

    public void toggle() {
        if (!enabled) return;
        on = !on;
        knobA.set(on ? 1f : 0f);
        playClick();
        onChange.accept(on);
    }

    @Override
    protected void draw(Gfx g, float mx, float my) {
        float k = knobA.step();
        float hv = hoverA.get();
        float en = enabledA.get();

        int off = Theme.lerp(Theme.TRACK_OFF, Theme.lighten(Theme.TRACK_OFF, 0.10f), hv);
        int onC = Theme.lerp(Theme.ACCENT, Theme.ACCENT_HOVER, hv);
        int track = Theme.lerp(off, onC, k);
        track = Theme.lerp(Theme.SURFACE_ACTIVE, track, 0.4f + 0.6f * en);
        int border = Theme.lerp(Theme.BORDER, Theme.ACCENT, focusA.get());

        focusHalo(g, x, y, w, h, h / 2f);
        g.panel(x, y, w, h, h / 2f, Theme.lighten(track, Theme.GRADIENT * 0.5f), track,
                Theme.lerp(border, track, k * (1f - focusA.get())));

        float travel = w - 2f - Theme.KNOB_SIZE - 2f;
        float kx = x + 2f + travel * k;
        float ky = y + (h - Theme.KNOB_SIZE) / 2f;
        float grow = pressA.get() * 2f; // kółko lekko się rozciąga przy wciśnięciu
        g.roundRect(kx - grow / 2f, ky + 1f, Theme.KNOB_SIZE + grow, Theme.KNOB_SIZE, Theme.KNOB_SIZE / 2f,
                0x40000000);
        int knobColor = Theme.lerp(Theme.mulAlpha(Theme.KNOB, 0.55f), Theme.KNOB, 0.4f + 0.6f * en);
        g.roundRect(kx - grow / 2f, ky, Theme.KNOB_SIZE + grow, Theme.KNOB_SIZE, Theme.KNOB_SIZE / 2f, knobColor);
    }

    @Override
    public void activate() { toggle(); }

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
        if (contains(mx, my)) toggle();
        return true;
    }
}
