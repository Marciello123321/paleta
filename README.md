# Skiny CS2
Czytelny przegląd rynku Steam dla CS2: noże, rękawiczki, karabiny, naklejki, skrzynki… z ceną, stanem (wear), StatTrak/Souvenir i rzadkością.

## Jak to działa
Strona to PWA (otwierasz link w przeglądarce telefonu i „Dodaj do ekranu głównego").
Ceny pobiera ze Steam GitHub Actions (`.github/workflows/update-prices.yml`, co ok. 3 godziny, można też uruchomić ręcznie w zakładce Actions)
i zapisuje do `data/items.json`. Strona wczytuje ten plik, więc działa szybko i nie potrzebuje żadnego serwera.
Gdy Steam odmówi, skrypt bierze ceny ze Skinport.
