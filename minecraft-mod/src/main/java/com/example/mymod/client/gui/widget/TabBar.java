package com.example.mymod.client.gui.widget;

import com.example.mymod.client.gui.Anim;
import com.example.mymod.client.gui.Gfx;
import com.example.mymod.client.gui.Icons;
import com.example.mymod.client.gui.Theme;
import net.minecraft.client.resources.language.I18n;
import org.lwjgl.glfw.GLFW;

import java.util.List;
import java.util.function.IntConsumer;

/** Pionowy pasek zakładek z płynnie przesuwającą się "pigułką" zaznaczenia. */
public final class TabBar extends ModernWidget {
    public record Tab(String labelKey, Icons.Icon icon) {}

    private static final float GAP = 4f;

    private final List<Tab> tabs;
    private final IntConsumer onSelect;
    private final Anim selA;
    private final Anim[] itemHover;
    private int selected;

    public TabBar(List<Tab> tabs, int selected, IntConsumer onSelect) {
        this.tabs = tabs;
        this.selected = selected;
        this.onSelect = onSelect;
        this.selA = new Anim(selected, 180f);
        this.itemHover = new Anim[tabs.size()];
        for (int i = 0; i < itemHover.length; i++) itemHover[i] = new Anim(0f, Theme.ANIM_MS);
        this.h = tabs.size() * (Theme.ITEM_H + GAP) - GAP;
    }

    public int selected() { return selected; }

    public void select(int index, boolean notify) {
        index = Math.max(0, Math.min(tabs.size() - 1, index));
        if (index == selected) return;
        selected = index;
        selA.set(index);
        if (notify) onSelect.accept(index);
    }

    private int indexAt(double my) {
        int i = (int) ((my - y) / (Theme.ITEM_H + GAP));
        double within = (my - y) - i * (Theme.ITEM_H + GAP);
        if (i < 0 || i >= tabs.size() || within > Theme.ITEM_H) return -1;
        return i;
    }

    @Override
    protected void draw(Gfx g, float mx, float my) {
        float sel = selA.step();
        float pitch = Theme.ITEM_H + GAP;
        int hoverIdx = (hovered && contains(mx, my)) ? indexAt(my) : -1;

        // pigułka zaznaczenia (animowana pozycja)
        float sy = y + sel * pitch;
        focusHalo(g, x, sy, w, Theme.ITEM_H, Theme.CONTROL_RADIUS);
        g.panel(x, sy, w, Theme.ITEM_H, Theme.CONTROL_RADIUS,
                Theme.lighten(Theme.SURFACE_ACTIVE, Theme.GRADIENT), Theme.SURFACE_ACTIVE,
                Theme.lerp(Theme.BORDER, Theme.ACCENT, focusA.get()));
        g.roundRect(x + 5f, sy + 8f, 3f, Theme.ITEM_H - 16f, 1.5f, Theme.ACCENT);

        for (int i = 0; i < tabs.size(); i++) {
            Anim ha = itemHover[i];
            ha.set(i == hoverIdx ? 1f : 0f);
            float hv = ha.step();
            float iy = y + i * pitch;
            float selW = Math.max(0f, 1f - Math.abs(sel - i)); // 1 gdy pigułka jest na tej pozycji

            if (hv > 0.01f) {
                g.roundRect(x, iy, w, Theme.ITEM_H, Theme.CONTROL_RADIUS,
                        Theme.mulAlpha(Theme.SURFACE_HOVER, hv * (1f - selW)));
            }
            int bg = Theme.lerp(Theme.lerp(Theme.SURFACE, Theme.SURFACE_HOVER, hv * (1f - selW)),
                    Theme.SURFACE_ACTIVE, selW);
            int fg = Theme.lerp(Theme.TEXT_MUTED, Theme.TEXT, Math.max(hv, selW));

            Tab t = tabs.get(i);
            Icons.draw(g, t.icon(), x + 24f, iy + Theme.ITEM_H / 2f, fg, bg);
            g.textMiddle(g.fit(I18n.get(t.labelKey()), w - 52f, Theme.SCALE_BODY),
                    x + 40f, iy, Theme.ITEM_H, fg, Theme.SCALE_BODY, false);
        }
    }

    @Override
    public boolean mouseClicked(double mx, double my, int button) {
        if (button != 0 || !visible || !contains(mx, my)) return false;
        int i = indexAt(my);
        if (i >= 0) {
            if (i != selected) playClick();
            select(i, true);
        }
        return true;
    }

    @Override
    public boolean mouseReleased(double mx, double my, int button) { return false; }

    @Override
    public boolean keyPressed(int key, int scan, int mods) {
        if (key == GLFW.GLFW_KEY_DOWN) {
            if (selected < tabs.size() - 1) playClick();
            select(selected + 1, true);
            return true;
        }
        if (key == GLFW.GLFW_KEY_UP) {
            if (selected > 0) playClick();
            select(selected - 1, true);
            return true;
        }
        return false;
    }
}
