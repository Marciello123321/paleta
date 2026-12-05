package com.example.mymod.client.gui.widget;

import com.example.mymod.client.gui.Anim;
import com.example.mymod.client.gui.Gfx;
import com.example.mymod.client.gui.Theme;
import net.minecraft.client.Minecraft;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.sounds.SoundEvents;
import org.lwjgl.glfw.GLFW;

/**
 * Wspólna baza widgetów: pozycja (dp, względem okna), stany (hover / wciśnięty / focus / wyłączony)
 * i animowane wartości 0..1 dla każdego z nich. Współrzędne myszy to dp względem okna.
 */
public abstract class ModernWidget {
    /** true, gdy ostatnio używano klawiatury (Tab/strzałki) - wtedy pokazujemy pierścień focusa. */
    public static boolean keyboardMode = false;

    public float x;
    public float y;
    public float w;
    public float h;
    public boolean enabled = true;
    public boolean visible = true;
    public boolean focused = false;

    protected boolean hovered;
    protected boolean pressed;

    protected final Anim hoverA = new Anim(0f, Theme.ANIM_MS);
    protected final Anim pressA = new Anim(0f, Theme.ANIM_MS * 0.6f);
    protected final Anim focusA = new Anim(0f, Theme.ANIM_MS);
    protected final Anim enabledA = new Anim(1f, Theme.ANIM_MS);

    public final void setBounds(float x, float y, float w, float h) {
        this.x = x;
        this.y = y;
        this.w = w;
        this.h = h;
    }

    public boolean focusable() { return enabled && visible; }

    /** Czy pierścień focusa ma być widoczny także przy fokusie myszą (pola tekstowe). */
    protected boolean alwaysShowFocus() { return false; }

    public boolean contains(double mx, double my) {
        return mx >= x && mx < x + w && my >= y && my < y + h;
    }

    /** Wołane raz na klatkę. mx/my = współrzędne myszy w dp względem okna. */
    public final void render(Gfx g, float mx, float my) {
        if (!visible) return;
        hovered = enabled && contains(mx, my);
        hoverA.set(hovered ? 1f : 0f);
        pressA.set(pressed ? 1f : 0f);
        focusA.set(focused && (keyboardMode || alwaysShowFocus()) ? 1f : 0f);
        enabledA.set(enabled ? 1f : 0f);
        hoverA.step();
        pressA.step();
        focusA.step();
        enabledA.step();
        draw(g, mx, my);
    }

    protected abstract void draw(Gfx g, float mx, float my);

    /** Aktywacja klawiszem (Enter / Spacja). */
    public void activate() {}

    public boolean mouseClicked(double mx, double my, int button) { return false; }

    public boolean mouseReleased(double mx, double my, int button) { return false; }

    public boolean mouseDragged(double mx, double my, int button, double dx, double dy) { return false; }

    public boolean mouseScrolled(double mx, double my, double delta) { return false; }

    public boolean keyPressed(int key, int scan, int mods) {
        if (!enabled) return false;
        if (key == GLFW.GLFW_KEY_ENTER || key == GLFW.GLFW_KEY_KP_ENTER || key == GLFW.GLFW_KEY_SPACE) {
            activate();
            return true;
        }
        return false;
    }

    public boolean charTyped(char c, int mods) { return false; }

    protected static void playClick() {
        Minecraft.getInstance().getSoundManager()
                .play(SimpleSoundInstance.forUI(SoundEvents.UI_BUTTON_CLICK, 1.0F));
    }

    /** Wyróżnienie focusa: miękka obwódka w kolorze akcentu pod widgetem. */
    protected void focusHalo(Gfx g, float x, float y, float w, float h, float r) {
        float f = focusA.get();
        if (f > 0.01f) {
            g.roundRect(x - 2f, y - 2f, w + 4f, h + 4f, r + 2f, Theme.mulAlpha(Theme.ACCENT, 0.55f * f));
        }
    }
}
