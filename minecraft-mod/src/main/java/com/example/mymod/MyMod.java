package com.example.mymod;

import com.example.mymod.client.KeyBindings;
import com.example.mymod.config.ModSettings;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.common.NeoForge;

/** Punkt wejścia (tylko klient). */
@Mod(value = MyMod.MOD_ID, dist = Dist.CLIENT)
public final class MyMod {
    public static final String MOD_ID = "mymod";

    public MyMod(IEventBus modBus) {
        ModSettings.load();
        modBus.addListener(KeyBindings::register);
        NeoForge.EVENT_BUS.addListener(KeyBindings::onClientTick);
    }
}
