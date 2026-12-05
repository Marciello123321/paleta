package com.example.mymod.client.gui;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.ChatFormatting;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;

import java.util.HashMap;
import java.util.Map;

/**
 * PODEJŚCIE B: rysowanie w kodzie, bez tekstur.
 *
 * Cała grafika jest rysowana w PRAWDZIWYCH pikselach ekranu: matryca jest skalowana o 1/guiScale,
 * a wymiary w dp mnożone przez m (piksele fizyczne na dp). Dzięki temu zaokrąglenia mają
 * rozdzielczość fizyczną niezależnie od GUI Scale (1, 2, 3, 4, Auto), a antyaliasing krawędzi
 * to półprzezroczyste piksele liczone z pokrycia okręgu (supersampling 4 próbki pionowe).
 *
 * Kształty zaokrąglone: 3 duże prostokąty (pasy) + wiersze rogów. Profile rogów są cache'owane
 * per promień, a sąsiednie wiersze o tym samym zakresie litej części są scalane w jedno fill().
 */
public final class Gfx {
    private static final int SAMPLES = 4;
    private static final Map<Integer, Corner> CORNERS = new HashMap<>();

    private GuiGraphics gg;
    private Font font;
    private int m = 1;
    private int ox;
    private int oy;
    private double guiScale = 1.0;
    private float alpha = 1f;

    // ------------------------------------------------------------------ cykl życia

    public void begin(GuiGraphics gg, int m, int ox, int oy, double guiScale, float alpha, float scale) {
        this.gg = gg;
        this.font = Minecraft.getInstance().font;
        this.m = Math.max(1, m);
        this.ox = ox;
        this.oy = oy;
        this.guiScale = guiScale;
        this.alpha = alpha;
        PoseStack ps = gg.pose();
        ps.pushPose();
        float inv = (float) (1.0 / guiScale);
        ps.scale(inv, inv, 1f);
        if (scale != 1f) {
            float cx = ox + Theme.WINDOW_W * this.m / 2f;
            float cy = oy + Theme.WINDOW_H * this.m / 2f;
            ps.translate(cx, cy, 0f);
            ps.scale(scale, scale, 1f);
            ps.translate(-cx, -cy, 0f);
        }
    }

    public void end() {
        gg.pose().popPose();
    }

    public void setAlpha(float a) { this.alpha = Math.max(0f, Math.min(1f, a)); }
    public float alpha() { return alpha; }
    public int scale() { return m; }

    /** dp -> piksele fizyczne. */
    private int px(float dp) { return Math.round(dp * m); }

    private int ca(int color) {
        int a = (int) (((color >>> 24) & 255) * alpha);
        return (Math.max(0, Math.min(255, a)) << 24) | (color & 0xFFFFFF);
    }

    // ------------------------------------------------------------------ prymitywy w pikselach

    private void fillPx(int x1, int y1, int x2, int y2, int c) {
        if (x2 <= x1 || y2 <= y1) return;
        int cc = ca(c);
        if ((cc >>> 24) == 0) return;
        gg.fill(x1, y1, x2, y2, cc);
    }

    private void gradPx(int x1, int y1, int x2, int y2, int c1, int c2) {
        if (x2 <= x1 || y2 <= y1) return;
        if (c1 == c2) {
            fillPx(x1, y1, x2, y2, c1);
        } else {
            gg.fillGradient(x1, y1, x2, y2, ca(c1), ca(c2));
        }
    }

    // ------------------------------------------------------------------ publiczne API (dp)

    public void rect(float x, float y, float w, float h, int color) {
        fillPx(ox + px(x), oy + px(y), ox + px(x + w), oy + px(y + h), color);
    }

    public void roundRect(float x, float y, float w, float h, float r, int color) {
        rounded(ox + px(x), oy + px(y), ox + px(x + w), oy + px(y + h), px(r), color, color);
    }

    public void roundRectGradient(float x, float y, float w, float h, float r, int top, int bottom) {
        rounded(ox + px(x), oy + px(y), ox + px(x + w), oy + px(y + h), px(r), top, bottom);
    }

    /** Zaokrąglona ramka + wypełnienie z gradientem. Ramka ma 1 px fizyczny (2 px przy m >= 3). */
    public void panel(float x, float y, float w, float h, float r, int fillTop, int fillBottom, int border) {
        int x1 = ox + px(x), y1 = oy + px(y), x2 = ox + px(x + w), y2 = oy + px(y + h);
        int rr = px(r);
        int b = m >= 3 ? 2 : 1;
        rounded(x1, y1, x2, y2, rr, border, border);
        rounded(x1 + b, y1 + b, x2 - b, y2 - b, Math.max(0, rr - b), fillTop, fillBottom);
    }

    /** Miękki cień: 6 warstw półprzezroczystych zaokrąglonych prostokątów. color = alfa jednej warstwy. */
    public void shadow(float x, float y, float w, float h, float r, float spread, float offsetY, int color) {
        int layers = 6;
        for (int i = layers; i >= 1; i--) {
            float e = spread * i / layers;
            roundRect(x - e, y - e + offsetY, w + 2 * e, h + 2 * e, r + e, color);
        }
    }

    /** Pierścień (obrys) w zadanym kolorze na znanym tle bg. Do ikon. */
    public void ring(float x, float y, float w, float h, float r, float thick, int color, int bg) {
        roundRect(x, y, w, h, r, color);
        roundRect(x + thick, y + thick, w - 2 * thick, h - 2 * thick, Math.max(0f, r - thick), bg);
    }

    // ------------------------------------------------------------------ tekst

    public void text(String s, float x, float y, int color, float scale, boolean bold) {
        int col = ca(color);
        if ((col >>> 24) < 4) return; // alfa 0..3 czcionka MC traktuje jako nieprzezroczysty
        Component c = bold ? Component.literal(s).withStyle(ChatFormatting.BOLD) : Component.literal(s);
        PoseStack ps = gg.pose();
        ps.pushPose();
        ps.translate((float) (ox + px(x)), (float) (oy + px(y)), 0f);
        float k = m * scale;
        ps.scale(k, k, 1f);
        gg.drawString(font, c, 0, 0, col, false);
        ps.popPose();
    }

    public float textWidth(String s, float scale, boolean bold) {
        Component c = bold ? Component.literal(s).withStyle(ChatFormatting.BOLD) : Component.literal(s);
        return font.width(c) * scale;
    }

    /** Tekst wyśrodkowany w pionie w pasie [y, y+h]. */
    public void textMiddle(String s, float x, float y, float h, int color, float scale, boolean bold) {
        text(s, x, y + (h - Theme.TEXT_H * scale) / 2f, color, scale, bold);
    }

    /** Skraca tekst z wielokropkiem, aby zmieścił się w maxDp. */
    public String fit(String s, float maxDp, float scale) {
        if (textWidth(s, scale, false) <= maxDp) return s;
        float ell = font.width("…") * scale;
        String cut = font.plainSubstrByWidth(s, (int) Math.max(0, (maxDp - ell) / scale));
        return cut + "…";
    }

    // ------------------------------------------------------------------ przycinanie (scissor)

    public void clip(float x, float y, float w, float h) {
        int x1 = (int) Math.floor((ox + px(x)) / guiScale);
        int y1 = (int) Math.floor((oy + px(y)) / guiScale);
        int x2 = (int) Math.ceil((ox + px(x + w)) / guiScale);
        int y2 = (int) Math.ceil((oy + px(y + h)) / guiScale);
        gg.enableScissor(x1, y1, x2, y2);
    }

    public void unclip() {
        gg.disableScissor();
    }

    // ------------------------------------------------------------------ zaokrąglony prostokąt

    private static int colorAt(int y, int y1, int h, int cTop, int cBot) {
        if (cTop == cBot) return cTop;
        return Theme.lerp(cTop, cBot, (y - y1) / (float) h);
    }

    private void rounded(int x1, int y1, int x2, int y2, int r, int cTop, int cBot) {
        int w = x2 - x1;
        int h = y2 - y1;
        if (w <= 0 || h <= 0) return;
        r = Math.max(0, Math.min(r, Math.min(w, h) / 2));
        if (r == 0) {
            gradPx(x1, y1, x2, y2, cTop, cBot);
            return;
        }
        Corner c = CORNERS.computeIfAbsent(r, Corner::new);
        int ya = y1 + r;
        int yb = y2 - r;

        // pasy: górny, środkowy, dolny
        gradPx(x1 + r, y1, x2 - r, ya, colorAt(y1, y1, h, cTop, cBot), colorAt(ya, y1, h, cTop, cBot));
        gradPx(x1, ya, x2, yb, colorAt(ya, y1, h, cTop, cBot), colorAt(yb, y1, h, cTop, cBot));
        gradPx(x1 + r, yb, x2 - r, y2, colorAt(yb, y1, h, cTop, cBot), colorAt(y2, y1, h, cTop, cBot));

        // lita część rogów, scalana w serie wierszy o tym samym początku
        int i = 0;
        while (i < r) {
            int j = i;
            while (j + 1 < r && c.solidFrom[j + 1] == c.solidFrom[i]) j++;
            int sf = c.solidFrom[i];
            if (sf < r) {
                // górne rogi: wiersze y1+i .. y1+j
                int ty1 = y1 + i, ty2 = y1 + j + 1;
                int t1 = colorAt(ty1, y1, h, cTop, cBot), t2 = colorAt(ty2, y1, h, cTop, cBot);
                gradPx(x1 + sf, ty1, x1 + r, ty2, t1, t2);
                gradPx(x2 - r, ty1, x2 - sf, ty2, t1, t2);
                // dolne rogi (lustro): wiersze y2-1-j .. y2-1-i
                int by1 = y2 - 1 - j, by2 = y2 - i;
                int b1 = colorAt(by1, y1, h, cTop, cBot), b2 = colorAt(by2, y1, h, cTop, cBot);
                gradPx(x1 + sf, by1, x1 + r, by2, b1, b2);
                gradPx(x2 - r, by1, x2 - sf, by2, b1, b2);
            }
            i = j + 1;
        }

        // piksele antyaliasingu
        for (int row = 0; row < r; row++) {
            float[] cov = c.cov[row];
            if (cov.length == 0) continue;
            int topY = y1 + row;
            int botY = y2 - 1 - row;
            int colTop = colorAt(topY, y1, h, cTop, cBot);
            int colBot = colorAt(botY, y1, h, cTop, cBot);
            for (int k = 0; k < cov.length; k++) {
                float f = cov[k];
                if (f < 0.02f) continue;
                int col = c.aaStart[row] + k;
                int lx = x1 + col;
                int rx = x2 - 1 - col;
                int ct = Theme.mulAlpha(colTop, f);
                int cb = Theme.mulAlpha(colBot, f);
                fillPx(lx, topY, lx + 1, topY + 1, ct);
                fillPx(rx, topY, rx + 1, topY + 1, ct);
                fillPx(lx, botY, lx + 1, botY + 1, cb);
                fillPx(rx, botY, rx + 1, botY + 1, cb);
            }
        }
    }

    /** Profil jednego rogu o promieniu r (w pikselach), liczony raz i cache'owany. */
    private static final class Corner {
        final int[] solidFrom; // pierwsza kolumna w pełni pokryta
        final int[] aaStart;   // pierwsza kolumna częściowo pokryta
        final float[][] cov;   // pokrycie kolumn aaStart..solidFrom-1

        Corner(int r) {
            solidFrom = new int[r];
            aaStart = new int[r];
            cov = new float[r][];
            double[] b = new double[SAMPLES];
            for (int i = 0; i < r; i++) {
                double min = Double.MAX_VALUE;
                double max = -1;
                for (int k = 0; k < SAMPLES; k++) {
                    double yy = i + (k + 0.5) / SAMPLES;
                    double dy = r - yy;
                    double dx = Math.sqrt(Math.max(0.0, (double) r * r - dy * dy));
                    b[k] = r - dx;
                    min = Math.min(min, b[k]);
                    max = Math.max(max, b[k]);
                }
                int first = Math.min(r, (int) Math.floor(min));
                int sf = Math.min(r, (int) Math.floor(max) + 1);
                int n = Math.max(0, sf - first);
                float[] cv = new float[n];
                for (int j = 0; j < n; j++) {
                    int col = first + j;
                    double s = 0;
                    for (int k = 0; k < SAMPLES; k++) {
                        s += Math.max(0.0, Math.min(1.0, col + 1 - b[k]));
                    }
                    cv[j] = (float) (s / SAMPLES);
                }
                solidFrom[i] = sf;
                aaStart[i] = first;
                cov[i] = cv;
            }
        }
    }
}
