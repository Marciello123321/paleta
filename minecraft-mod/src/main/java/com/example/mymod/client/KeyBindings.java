package com.example.mymod.client;

import com.example.mymod.client.gui.ModernSettingsScreen;
import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.neoforged.neoforge.client.event.ClientTickEvent;
import net.neoforged.neoforge.client.event.RegisterKeyMappingsEvent;
import org.lwjgl.glfw.GLFW;

public final class KeyBindings {
    private KeyBindings() {}

    public static final KeyMapping OPEN_SETTINGS = new KeyMapping(
            "key.mymod.open",
            InputConstants.Type.KEYSYM,
            GLFW.GLFW_KEY_K,
            "key.categories.mymod");

    /** Zdarzenie magistrali MOD. */
    public static void register(RegisterKeyMappingsEvent event) {
        event.register(OPEN_SETTINGS);
    }

    /** Zdarzenie magistrali gry (NeoForge.EVENT_BUS). */
    public static void onClientTick(ClientTickEvent.Post event) {
        Minecraft mc = Minecraft.getInstance();
        while (OPEN_SETTINGS.consumeClick()) {
            if (mc.screen == null && mc.level != null) {
                mc.setScreen(new ModernSettingsScreen());
            }
        }
    }
}
