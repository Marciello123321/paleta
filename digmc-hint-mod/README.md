# DigMC Hint – mod podpowiadający (Fabric, tylko klient)

Pokazuje na środku ekranu np. **UŻYJ DZWONKA TERAZ**, odlicza do pola śmierci i pokazuje cooldowny
dzwonka, pola, różdżki i zamku. **Niczego nie używa za ciebie** – klikasz sam.

## Jak to zdobyć na komputerze (bez instalowania Javy)
1. GitHub → repo `paleta` → zakładka **Actions** → **Build DigMC Hint mod** → **Run workflow**.
2. Po ~3 min wejdź w ukończony przebieg → na dole **Artifacts** → pobierz `digmc-hint-mod` (zip z `.jar`).
3. Wrzuć `.jar` do `.minecraft/mods`. Potrzebujesz też **Fabric Loader** i **Fabric API** w tej samej wersji MC.

## Zmień wersję Minecrafta
Edytuj `gradle.properties` (wersje znajdziesz na https://fabricmc.net/develop) i uruchom workflow ponownie.
Uwaga: przy innej wersji MC niektóre nazwy w kodzie mogą wymagać poprawki – wtedy napisz do Claude.

## Użycie
- **H** – start walki ("UŻYJ DZWONKA TERAZ"), ponownie H = reset.
- Mod wykrywa użycie eventówki po nazwie przedmiotu w ręce (kliknięcie lub uderzenie).
- Config: `.minecraft/config/digmc-hint.json` – wpisz **prawdziwe cooldowny i czasy z serwera** oraz fragmenty
  nazw przedmiotów (małymi literami), np. `"bell": "dzwon"`.

Sprawdź regulamin serwera – mod tylko wyświetla napisy, ale zasady bywają różne.
