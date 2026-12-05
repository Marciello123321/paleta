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

## Wykrywanie lampionu / Regeneracji 4
- W prawym górnym rogu: lista graczy w pobliżu z HP (❤), `REGEN!` i `[LAMPION]`. `>` oznacza gracza, w którego celujesz.
- Gdy ktoś bierze lampion do ręki albo leczy się szybciej niż `regenThreshold` HP/s, pojawia się duży napis
  **„REGENERACJA – RÓŻDŻKA!”** i dźwięk kowadła.
- Lampion daje **Regenerację 5** = ok. 6,7 HP/s; jedzenie najwyżej ok. 2 HP/s, złote jabłko (Regeneracja 2) ok. 0,8 HP/s.
  Próg 5.0 możesz zmienić w configu (`regenThreshold`, `regenWindowTicks`, `watchRange`, `lantern`).
- Jeśli serwer ukrywa prawdziwe HP graczy, wykrywanie regeneracji nie zadziała, ale alarm lampionu w ręce nadal tak.

## Asystent walki – jeden napis, co zrobić TERAZ (priorytet od góry)
1. **UCIEKA – DZWONEK!** – przeciwnik ma mało HP (`lowHp`, domyślnie 4 serca) i odpalił elytrę.
2. **REGENERACJA – RÓŻDŻKA!** – leczy się jak z Regeneracji 5 (lampion).
3. **UŻYŁ LAMPIONU – RÓŻDŻKA!** – wykryte po efekcie (patrz niżej). Samo trzymanie lampionu nie alarmuje.
4. **MA MAŁO HP – ATAKUJ!** (pomarańczowy) – dobijaj, nie odpuszczaj.

## Jak wykrywane jest UŻYCIE lampionu
Serwer nie wysyła listy efektów innych graczy, ale wysyła **kolory cząsteczek ich efektów**. Mod sprawdza:
1. cząsteczki w kolorze Regeneracji pojawiły się, a gracz chwilę wcześniej trzymał lampion,
2. (lampion na digmc.pl jest nieskończony, więc ubytek lampionów zwykle nie wystąpi),
3. albo ma cząsteczki Regeneracji i leczy się w tempie Regeneracji 5 (≥ `regenThreshold` HP/s).
Alarm trwa `lanternSeconds` (domyślnie 10 s – ustaw prawdziwy czas efektu lampionu) albo dopóki widać cząsteczki.
Jeśli serwer ukrywa cząsteczki efektu, zostaje wykrywanie po tempie leczenia.

## Cooldown lampionu przeciwnika i podgląd przedmiotu
- Serwer **nie wysyła** cooldownów przedmiotów innych graczy, więc mod liczy go sam: od wykrytego użycia lampionu
  odlicza `lanternCooldown` sekund (USTAW prawdziwy czas). Na liście w rogu: `lampion: 23s` / `lampion: GOTOWY`.
- Gdy celujesz w gracza (`showTargetItem`), pod celownikiem widać jego przedmiot(y) w rękach: ikonę, nazwę i opis (lore).
  Jeśli plugin serwera wpisuje cooldown w opis przedmiotu, zobaczysz go tutaj.
