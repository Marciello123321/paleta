# Skiny CS2
Czytelny przegląd rynku Steam dla CS2: noże, rękawiczki, karabiny, naklejki, skrzynki… z ceną, stanem (wear), StatTrak/Souvenir i rzadkością.

Uruchomienie (potrzebny Node 18+, bez instalowania paczek):
    cd skiny && node server.js
Potem otwórz http://localhost:3000. Serwer pośredniczy w zapytaniach do Steam (przeglądarka nie może pytać Steam bezpośrednio).

## Na telefonie
Strona jest PWA: otwórz ją w przeglądarce telefonu i „Dodaj do ekranu głównego".
Telefon nie uruchomi `server.js`, więc potrzebny jest adres z proxy do Steam:
- w komputerze w tej samej sieci Wi-Fi: `node server.js` i otwórz `http://IP-KOMPUTERA:3000`, albo
- wdróż `worker.js` w darmowym Cloudflare Workers i ustaw w aplikacji `localStorage.api='https://TWOJ.workers.dev'`.
