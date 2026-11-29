# asset-archive

Bilder und Töne, die das Spiel nicht lädt. Sie lagen früher unter `public/assets` und kamen so in jeden Build
(Aufräumen am 29.11.2026). Gleiche Unterpfade wie dort, also `asset-archive/assets/…` statt `public/assets/…`.

- `assets/scenario-assets*`: gelieferte Vorlagen, aus denen `tools/hd-sprites.py` die HD-Bilder schneidet
- übrige Dateien: Referenzbilder (z. B. „Ara fliegend.jpg“), ältere Fassungen und nicht mehr benutzte Sprites
  (Fußspuren `print_*`, Autos je Welt `car_*`, Maulwurfshügel, goldener Brunnen, Parklaterne), Ton-Originale

Wird ein Bild doch wieder gebraucht: zurück nach `public/assets` an dieselbe Stelle (samt `webp/`-Fassung).
