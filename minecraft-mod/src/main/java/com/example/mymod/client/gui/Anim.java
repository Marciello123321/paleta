package com.example.mymod.client.gui;

/**
 * Animowana wartość: wykładnicze dążenie do celu (ease-out), zależne od CZASU RZECZYWISTEGO,
 * a nie od ticków ani FPS. Duration = czas osiągnięcia ok. 95% celu.
 */
public final class Anim {
    private static float frameDt = 0f;
    private static long last = 0L;
    private static float speed = 1f;

    /** Wywołaj raz na klatkę (na początku render() ekranu). */
    public static void beginFrame() {
        long now = System.nanoTime();
        frameDt = last == 0L ? 0f : Math.min(0.1f, (now - last) / 1_000_000_000f);
        last = now;
    }

    /** Globalny mnożnik szybkości animacji (1 = normalnie, duży = praktycznie natychmiast). */
    public static void setSpeed(float s) {
        speed = Math.max(0.05f, s);
    }

    private final float tau;
    private float value;
    private float target;

    public Anim(float initial, float durationMs) {
        this.value = initial;
        this.target = initial;
        this.tau = Math.max(1f, durationMs) / 1000f / 3f;
    }

    public void set(float t) { target = t; }
    public void snap(float v) { value = v; target = v; }
    public float target() { return target; }
    public float get() { return value; }

    /** Przesuwa wartość o czas ostatniej klatki. Wołać raz na klatkę. */
    public float step() {
        if (value != target) {
            value += (target - value) * (1f - (float) Math.exp(-frameDt * speed / tau));
            if (Math.abs(target - value) < 0.0015f) value = target;
        }
        return value;
    }
}
