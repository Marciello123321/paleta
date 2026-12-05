package com.example.mymod.client.gui;

/** Proste ikony liniowe (kreska 1,5 dp) złożone z zaokrąglonych prostokątów i pierścieni. */
public final class Icons {
    private Icons() {}

    public enum Icon { SLIDERS, SUN, GRID }

    /**
     * @param cx,cy środek ikony (16x16 dp)
     * @param color kolor linii
     * @param bg    kolor tła pod ikoną (do pierścieni)
     */
    public static void draw(Gfx g, Icon icon, float cx, float cy, int color, int bg) {
        float x0 = cx - 8f;
        float y0 = cy - 8f;
        float t = Theme.STROKE;
        switch (icon) {
            case SLIDERS -> {
                float[] ly = {3f, 8f, 13f};
                float[] kx = {11f, 5f, 10f};
                for (int i = 0; i < 3; i++) {
                    g.roundRect(x0, y0 + ly[i] - t / 2f, 16f, t, t / 2f, color);
                    g.roundRect(x0 + kx[i] - 3.5f, y0 + ly[i] - 3.5f, 7f, 7f, 3.5f, bg);
                    g.ring(x0 + kx[i] - 3f, y0 + ly[i] - 3f, 6f, 6f, 3f, t, color, bg);
                }
            }
            case SUN -> {
                g.ring(cx - 3.5f, cy - 3.5f, 7f, 7f, 3.5f, t, color, bg);
                g.roundRect(cx - t / 2f, y0, t, 3f, t / 2f, color);
                g.roundRect(cx - t / 2f, y0 + 13f, t, 3f, t / 2f, color);
                g.roundRect(x0, cy - t / 2f, 3f, t, t / 2f, color);
                g.roundRect(x0 + 13f, cy - t / 2f, 3f, t, t / 2f, color);
            }
            case GRID -> {
                for (int i = 0; i < 2; i++) {
                    for (int j = 0; j < 2; j++) {
                        g.ring(x0 + 1f + i * 8f, y0 + 1f + j * 8f, 6f, 6f, 2f, t, color, bg);
                    }
                }
            }
        }
    }
}
