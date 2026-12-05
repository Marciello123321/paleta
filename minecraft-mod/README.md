# MyMod – nowoczesne GUI (NeoForge 1.21.1, podejście B: rysowanie w kodzie)

Założenia: Minecraft 1.21.1, NeoForge 21.1.x, mappings Mojang, Java 21, mod ID `mymod`, pakiet `com.example.mymod`.

## Uruchomienie
1. Zainstaluj JDK 21 i Gradle (lub `gradle wrapper --gradle-version 8.10` w tym folderze).
2. `./gradlew runClient`  (albo import do IntelliJ i uruchom konfigurację *runClient*).
3. Wejdź do świata, naciśnij **K** (zmiana w Opcje → Sterowanie → MyMod).
4. Build: `./gradlew build` → `build/libs/mymod-1.0.0.jar` do folderu `mods/`.

Wersje `neo_version` (gradle.properties) i pluginu `net.neoforged.moddev` (build.gradle) sprawdź w MDK NeoForge dla 1.21.1 i w razie potrzeby podbij.

## 5 rzeczy do łatwej zmiany wyglądu
1. Kolory i akcent – `Theme.java`, sekcja PALETA (`ACCENT*`, `SURFACE*`, `TEXT*`).
2. Zaokrąglenia – `Theme.WINDOW_RADIUS / PANEL_RADIUS / CARD_RADIUS / CONTROL_RADIUS`.
3. Rozmiar okna i odstępy – `Theme.WINDOW_W/H`, `PADDING`, `GAP`, `ROW_H`.
4. Animacje – `Theme.ANIM_MS`, `OPEN_MS`, `OPEN_SCALE_FROM` (oraz suwak/przełącznik "Animation speed" w GUI).
5. Cień i gradient – `Theme.SHADOW_LAYER`, `SHADOW_SPREAD`, `GRADIENT`.
