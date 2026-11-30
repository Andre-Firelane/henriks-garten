# Qualität und erster Eindruck (nach der Ablehnung bei CrazyGames, 30.11.2026)

CrazyGames hat die erste Einreichung abgelehnt: „The overall quality of the game does not yet meet the expectations of our
platform“ (ohne genauere Begründung). Daraufhin eine „strenge Prüfer-Runde“ mit dem Portal-Build (Bilder in
tools/shots/qa/, nicht in git). Die Grafik ist weitgehend einheitlich: Tiere und Figur bleiben, wie sie sind, die
Landschaft muss nicht neu gemacht werden. Die Punkte unten machen wir, nach Wirkung sortiert.

## Offen

1. **Leere Flächen am Kartenrand** (gebaut 30.11., gepusht 2f89789; src/world/mapEdge.js): außerhalb der Karte
   liegt jetzt der Boden des Gebiets als ein einziges sich wiederholendes Musterstück (aus der häufigsten Bodenart am
   Rand), darauf ein Gürtel aus Pflanzen, die es im Gebiet gibt (halb Rand, halb übrige Karte ohne Gehege und
   Füller-Hecken; Steine selten), so dicht wie der Rand selbst und nach außen lichter. Vor der Karte (unten im Bild)
   nur so hohe Pflanzen, dass sie die Figur nicht verdecken. Wege an Durchgängen laufen 4 Kacheln weiter und verblassen.
   Innenräume (Haupthaus) bekommen statt dessen eine Bodenkante wie ein Modellhaus. Keine neuen Bilder, kein Download;
   am PC 30–40 ms beim Betreten eines Gebiets (Messpunkt map-surround in ?diag, am Tablet noch nachmessen).
   Ganz in den Ecken des Kamerarahmens wird es licht (nur Boden); bei Bedarf Kamera dort enger halten.
2. **Direkt ins Spiel** (gebaut 30.11., gepusht 2f89789; überall, nicht nur im Portal): neue Spieler (kein Spielstand)
   starten ohne Vorschau und Startbildschirm gleich ein neues Spiel (0 Klicks, needsStartScreen/startNewGame in
   src/ui/startScreen.js); Rückkehrer sehen den Startbildschirm (Weiterspielen = 1 Klick), mit ?test ebenso (Test-Spiel).
   Sprache, Impressum, Datenschutz und Neues Spiel bleiben über Menü → Startbildschirm erreichbar. Die Vorschau
   (featureTour.js) zeigt sich beim Start nicht mehr. Mavis Begrüßung: nur die erste Blase hält an (ein Klick blättert
   sofort weiter, auch während der Text noch läuft), mit der zweiten läuft man schon los; sie geht 3 s nach dem letzten
   Buchstaben von selbst (opts.free in src/ui/speech.js, WELCOME_FREE in Mavi.js), danach die Steuerungs-Erklärung.
   Also 1 Klick bis zum Spielen. Die Schrift tippt jetzt nach der echten Zeit (auf ausgelasteten Geräten nicht langsamer).
3. **Erstes Bild** (gebaut 30.11., gepusht 2f89789): das Dach des Haupthauses nahm fast die Hälfte ein. Das Haus im
   Park ist jetzt 6 x 5 statt 9 x 8 Kacheln (Dach neu aus derselben Vorlage gezogen: officeRoof(6, 5) in
   tools/make-sprites.js, das gemalte Dach per Eckpunkt-Verzerrung wie PARK_BIG in tools/hd-sprites.py) und 2 Kacheln nach
   hinten gerückt; davor ein Vorplatz mit Brunnen, Bänken und Blumen. Startpunkt und Auto bleiben (Andre: gut so).
4. **Knöpfe erst bei Bedarf** (gebaut 30.11., gepusht 2f89789): oben stehen am Anfang nur Herzen, Tierbuch und Menü.
   Bauen kommt mit Mavis Buden-Aufgabe („stands“), Events mit den Tierbabys („babies“), Glücksbringer mit dem ersten
   gefundenen; ohne Tutorial (übersprungen) gleich alle (hudShown/HUD_FROM und updateHudButtons in GardenScene.js,
   prüft alle 0,5 s, die Knöpfe erscheinen also ohne Neuladen).
5. **Vollbild-Knopf** (gebaut 30.11., gepusht 2f89789): im Portal-Build kein eigener Vollbild-Knopf und kein
   automatisches Vollbild beim Antippen mehr (src/ui/touch.js, PORTAL); auf der eigenen Seite bleibt es wie bisher.
6. **Titelbilder** (gebaut 30.11., tools/shots/covers/cover-*.png, nicht in git): Nahaufnahme im vollen Streichelzoo,
   Spielfigur mit Widder, Katze, Ziege, Schwein; alle Schriften im Bild aus (Wegweiser, Torbogen, Stall, Zähler), nur
   das Logo (aus Sprites/Logo.jpg in voller Größe, 812 px), oben links bzw. oben mittig. Video macht Andre.
   Regeln: Titelbilder ohne Ränder, nur der Titel als Text (Spielbeschriftungen wie
   „Main Building“, Zähler ausblenden), alle drei einheitlich. Video 15–20 s, ohne Ton, ohne Balken und Logo-Überblendung,
   erstes Bild = Titelbild, 1080p quer (1920×1080) und hoch (1080×1620), englische Oberfläche.
7. **Ladezeit** (gebaut 30.11., gepusht 2f89789): das CrazyGames-Werkzeug maß 18 s (Ziel unter 10 s für gute
   Conversion). Atlanten mit WebP-Qualität 80 statt höher (Start-Atlas 6,9 → 5,3 MB, kein sichtbarer Unterschied),
   Starttöne (Auto, Schaf, Katze, Fisch) als MP3 statt WAV, Logo als WebP (432 → 76 KB). Gemessen mit 10 Mbit/s
   (Tablet/WebP wie im Portal): 12,4 s / 11,1 MB → 8,6 s / 8,7 MB, davon 0,8 s Aufbau. Echte Server packen das JS
   (2,9 → 0,8 MB), dort eher um 7 s. Aufteilung Start (Park + Wiese) / Hintergrund bleibt. Offen: PC auf der eigenen
   Seite lädt noch PNG-Atlanten (~27 MB).
8. **Leeres Haupthaus** (gebaut 30.11., gepusht 2f89789): Raum innen 8 x 6 statt 14 x 10, Grundausstattung
   aufgestellt (HOUSE_START in src/world/decor.js; ältere Spielstände einmal dazu, houseKit). Das Haus öffnet sich erst
   mit Mavis Aufgabe „babies“ (HOUSE_OPENS in src/story/story.js), vorher ist die Tür zu, ohne Schild und ohne Hinweis.

## Kleinere Punkte (Empfehlungen von CrazyGames, keine Pflicht)

Gebaut 30.11.:
- Esc öffnet das Menü – beendet im Browser aber auch das Vollbild: im Portal öffnet P das Menü (Steuerungshilfe zeigt
  P), Esc geht weiterhin.
- Sprache: im Portal wie überall nach der Browsersprache (Deutsch → Deutsch, sonst Englisch; die Wahl auf dem
  Startbildschirm gilt vorrangig). Das SDK meldet dieselbe Sprache, ist aber erst nach dem Laden der Texte bereit.
- Touch: meldet das SDK ein Handy oder Tablet (systemInfo.device.type), ist die Touch-Ansicht sofort an.
- iPhone: Ton nach dem Wechsel in eine andere App – AudioContext wird bei Berührung/Taste/Zurückkehren wieder
  angeworfen (main.js), ungetestet am iPhone.

## Erfüllt

758 Dateien, 141 MB, erster Download 9 MB (unter 20 MB für die Handy-Startseite), SDK (Gameplay Start/Stop, Data-Modul,
Stummschaltung, Laden), nur relative Pfade, kein fremder Login, keine Werbung, Englisch, Datenschutz im Spiel, lesbar im
kleinsten CrazyGames-Fenster (821×462).
