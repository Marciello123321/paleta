package com.example.mymod.client.gui.widget;

import com.example.mymod.client.gui.Anim;
import com.example.mymod.client.gui.Gfx;
import com.example.mymod.client.gui.Theme;
import org.lwjgl.glfw.GLFW;

import java.util.function.DoubleConsumer;
import java.util.function.DoubleFunction;

/** Suwak z płynnie animowanym uchwytem, przeciąganiem myszą i obsługą strzałek. */
public final class ModernSlider extends ModernWidget {
    private static final float LABEL_W = 48f;

    private final double min;
    private final double max;
    private final double step;
    private final DoubleFunction<String> format;
    private final DoubleConsumer onChange;
    private final Anim posA;
    private double value;
    private boolean dragging;

    public ModernSlider(double min, double max, double step, double value,
                        DoubleFunction<String> format, DoubleConsumer onChange) {
        this.min = min;
        this.max = max;
        this.step = step;
        this.format = format;
        this.onChange = onChange;
        this.value = clampSnap(value);
        this.w = Theme.SLIDER_W;
        this.h = Theme.SLIDER_H;
        this.posA = new Anim((float) norm(this.value), 90f);
    }

    public double value() { return value; }

    private double norm(double v) { return (v - min) / (max - min); }

    private double clampSnap(double v) {
        double s = Math.round((v - min) / step) * step + min;
        return Math.max(min, Math.min(max, s));
    }

    private void setValue(double v) {
        double nv = clampSnap(v);
        if (nv != value) {
            value = nv;
            posA.set((float) norm(nv));
            onChange.accept(nv);
        }
    }

    private float trackW() { return w - LABEL_W; }

    private void setFromMouse(double mx) {
        double half = Theme.KNOB_SIZE / 2.0;
        double t = (mx - (x + half)) / (trackW() - Theme.KNOB_SIZE);
        setValue(min + Math.max(0, Math.min(1, t)) * (max - min));
    }

    @Override
    protected void draw(Gfx g, float mx, float my) {
        float p = posA.step();
        float hv = hoverA.get();
        float en = enabledA.get();
        float tw = trackW();
        float trackH = 6f;
        float ty = y + (h - trackH) / 2f;
        float kc = x + Theme.KNOB_SIZE / 2f + p * (tw - Theme.KNOB_SIZE); // środek uchwytu

        int accent = Theme.lerp(Theme.ACCENT, Theme.ACCENT_HOVER, Math.max(hv, pressA.get()));
        accent = Theme.lerp(Theme.TRACK_OFF, accent, en);

        g.roundRect(x, ty, tw, trackH, trackH / 2f, Theme.TRACK_OFF);
        g.roundRect(x, ty, kc - x, trackH, trackH / 2f, accent);

        float ky = y + (h - Theme.KNOB_SIZE) / 2f;
        float kx = kc - Theme.KNOB_SIZE / 2f;
        float halo = Math.max(focusA.get(), 0.35f * hv + 0.35f * pressA.get());
        if (halo > 0.01f) {
            g.roundRect(kx - 3f, ky - 3f, Theme.KNOB_SIZE + 6f, Theme.KNOB_SIZE + 6f,
                    Theme.KNOB_SIZE / 2f + 3f, Theme.mulAlpha(Theme.ACCENT, 0.5f * halo));
        }
        g.roundRect(kx, ky + 1f, Theme.KNOB_SIZE, Theme.KNOB_SIZE, Theme.KNOB_SIZE / 2f, 0x40000000);
        g.roundRect(kx, ky, Theme.KNOB_SIZE, Theme.KNOB_SIZE, Theme.KNOB_SIZE / 2f,
                Theme.lerp(Theme.mulAlpha(Theme.KNOB, 0.5f), Theme.KNOB, en));

        String label = format.apply(value);
        float lw = g.textWidth(label, Theme.SCALE_BODY, false);
        int lc = Theme.lerp(Theme.TEXT_MUTED, Theme.TEXT, en);
        g.textMiddle(label, x + w - lw, y, h, lc, Theme.SCALE_BODY, false);
    }

    @Override
    public boolean mouseClicked(double mx, double my, int button) {
        if (enabled && visible && button == 0 && contains(mx, my) && mx < x + trackW() + 6) {
            dragging = true;
            pressed = true;
            setFromMouse(mx);
            return true;
        }
        return false;
    }

    @Override
    public boolean mouseDragged(double mx, double my, int button, double dx, double dy) {
        if (!dragging) return false;
        setFromMouse(mx);
        return true;
    }

    @Override
    public boolean mouseReleased(double mx, double my, int button) {
        if (!dragging) return false;
        dragging = false;
        pressed = false;
        return true;
    }

    @Override
    public boolean keyPressed(int key, int scan, int mods) {
        if (!enabled) return false;
        double big = (mods & GLFW.GLFW_MOD_SHIFT) != 0 ? step * 5 : step;
        switch (key) {
            case GLFW.GLFW_KEY_LEFT, GLFW.GLFW_KEY_DOWN -> setValue(value - big);
            case GLFW.GLFW_KEY_RIGHT, GLFW.GLFW_KEY_UP -> setValue(value + big);
            case GLFW.GLFW_KEY_HOME -> setValue(min);
            case GLFW.GLFW_KEY_END -> setValue(max);
            default -> { return false; }
        }
        return true;
    }
}
