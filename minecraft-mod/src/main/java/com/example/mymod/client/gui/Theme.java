package com.example.mymod.client.gui;

/**
 * Jedyne miejsce z kolorami, promieniami, odstępami i czasami animacji.
 * Wszystkie wymiary są w "dp" (1 dp = 1 piksel GUI przy bieżącej skali, jeśli okno się mieści).
 * Kolory: 0xAARRGGBB.
 */
public final class Theme {
    private Theme() {}

    // ---------------------------------------------------------------- PALETA (ciemny motyw, fioletowy akcent)
    public static final int WINDOW_BG_TOP    = 0xFF161923; // tło okna - góra gradientu
    public static final int WINDOW_BG        = 0xFF11141B; // tło okna - dół gradientu
    public static final int SURFACE_TOP      = 0xFF1A1E28; // powierzchnia (karty, panele) - góra
    public static final int SURFACE          = 0xFF171A22; // powierzchnia - dół
    public static final int SURFACE_HOVER    = 0xFF1F2330; // powierzchnia hover
    public static final int SURFACE_ACTIVE   = 0xFF272C3B; // powierzchnia aktywna / wciśnięta
    public static final int INPUT_BG         = 0xFF0E1016; // tło pól tekstowych
    public static final int BORDER           = 0xFF2A2F3E; // ramka 1 px o niskim kontraście
    public static final int ACCENT           = 0xFF5B4BE0; // akcent (biały tekst: kontrast 5.9:1)
    public static final int ACCENT_HOVER     = 0xFF6A5AF0; // akcent hover (biały tekst: 4.8:1)
    public static final int ACCENT_PRESSED   = 0xFF4E3FC9; // akcent wciśnięty
    public static final int TEXT             = 0xFFE8EAF2; // tekst (na SURFACE: ok. 15:1)
    public static final int TEXT_MUTED       = 0xFF9AA0B4; // tekst przygaszony (na SURFACE: ok. 6.5:1)
    public static final int TEXT_ON_ACCENT   = 0xFFFFFFFF;
    public static final int ERROR            = 0xFFF0616D;
    public static final int SUCCESS          = 0xFF3DD68C;
    public static final int KNOB             = 0xFFF2F3FA; // kółko przełącznika / suwaka
    public static final int TRACK_OFF        = 0xFF2B3040; // tor suwaka / przełącznik OFF
    public static final int OVERLAY_DIM      = 0x99000000; // przyciemnienie ekranu za oknem
    public static final int SHADOW_LAYER     = 0x15000000; // alfa JEDNEJ warstwy cienia (warstw jest 6)

    // ---------------------------------------------------------------- WYMIARY (dp)
    public static final int WINDOW_W = 520;
    public static final int WINDOW_H = 340;
    public static final int WINDOW_RADIUS  = 16;
    public static final int PANEL_RADIUS   = 12;
    public static final int CARD_RADIUS    = 10;
    public static final int CONTROL_RADIUS = 8;
    public static final int PADDING = 12;
    public static final int GAP     = 8;

    public static final int CONTROL_H = 24;  // przyciski i pola
    public static final int BUTTON_W  = 80;
    public static final int FIELD_W   = 140;
    public static final int SLIDER_W  = 150;
    public static final int SLIDER_H  = 20;
    public static final int TOGGLE_W  = 36;
    public static final int TOGGLE_H  = 20;
    public static final int KNOB_SIZE = 16;
    public static final int ROW_H     = 36;
    public static final int ITEM_H    = 32;  // pozycja zakładki
    public static final int SIDEBAR_X = 12;
    public static final int SIDEBAR_W = 136;
    public static final int CONTENT_X = 160;
    public static final int CONTENT_W = 348;
    public static final int ROWS_Y    = 48;
    public static final int FOOTER_Y  = WINDOW_H - PADDING - CONTROL_H; // 304
    public static final int SHADOW_SPREAD = 20;
    public static final float STROKE = 1.5f; // grubość ikon

    // ---------------------------------------------------------------- TYPOGRAFIA
    public static final float SCALE_TITLE   = 1.5f;
    public static final float SCALE_HEADING = 1.25f;
    public static final float SCALE_BODY    = 1.0f;
    public static final float TEXT_H        = 8f;  // wysokość wizualna glifów MC (do centrowania)

    // ---------------------------------------------------------------- ANIMACJE (ms, czas rzeczywisty)
    public static final float ANIM_MS         = 150f;
    public static final float ANIM_TOGGLE_MS  = 180f;
    public static final float ANIM_SCROLL_MS  = 140f;
    public static final float OPEN_MS         = 200f;
    public static final float OPEN_SCALE_FROM = 0.96f;
    public static final float SCROLL_STEP     = 28f;
    public static final float GRADIENT        = 0.06f; // różnica jasności gradientu (6%)

    // ---------------------------------------------------------------- POMOCNIKI KOLORÓW
    public static int lerp(int a, int b, float t) {
        t = Math.max(0f, Math.min(1f, t));
        int aa = (int) (((a >>> 24) & 255) + (((b >>> 24) & 255) - ((a >>> 24) & 255)) * t);
        int ar = (int) (((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
        int ag = (int) (((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
        int ab = (int) ((a & 255) + ((b & 255) - (a & 255)) * t);
        return (aa << 24) | (ar << 16) | (ag << 8) | ab;
    }

    /** Rozjaśnia kolor o ułamek t (mieszanie z bielą). */
    public static int lighten(int c, float t) {
        return lerp(c, (c & 0xFF000000) | 0xFFFFFF, t);
    }

    /** Mnoży kanał alfa koloru przez f (0..1). */
    public static int mulAlpha(int c, float f) {
        int a = (int) (((c >>> 24) & 255) * Math.max(0f, Math.min(1f, f)));
        return (a << 24) | (c & 0xFFFFFF);
    }
}
