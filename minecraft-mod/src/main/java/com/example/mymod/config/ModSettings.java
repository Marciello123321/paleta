package com.example.mymod.config;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import net.neoforged.fml.loading.FMLPaths;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/** Ustawienia moda (JSON w config/mymod-ui.json). Ekran pracuje na kopii; Zapisz podmienia {@link #current}. */
public final class ModSettings {
    public static final int MODULE_COUNT = 14;
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();

    /** Aktualnie obowiązujące ustawienia. */
    public static ModSettings current = new ModSettings();

    public boolean hudEnabled = true;
    public boolean showCoords = false;
    public int hudOpacity = 80;
    public String playerTag = "Player";

    public boolean animations = true;
    public int animSpeed = 100;
    public boolean dimBackground = true;
    public boolean compact = false;

    public boolean[] modules = new boolean[MODULE_COUNT];

    public ModSettings copy() {
        return GSON.fromJson(GSON.toJson(this), ModSettings.class);
    }

    private static Path file() {
        return FMLPaths.CONFIGDIR.get().resolve("mymod-ui.json");
    }

    public static void load() {
        Path f = file();
        if (!Files.exists(f)) return;
        try {
            ModSettings s = GSON.fromJson(Files.readString(f), ModSettings.class);
            if (s != null) {
                if (s.modules == null || s.modules.length != MODULE_COUNT) s.modules = new boolean[MODULE_COUNT];
                if (s.playerTag == null) s.playerTag = "Player";
                current = s;
            }
        } catch (IOException | RuntimeException ignored) {
            // uszkodzony plik -> zostają wartości domyślne
        }
    }

    public static void save(ModSettings s) {
        current = s;
        try {
            Files.writeString(file(), GSON.toJson(s));
        } catch (IOException ignored) {
            // brak zapisu nie powinien wywalić gry
        }
    }
}
