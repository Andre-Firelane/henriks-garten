# Wiese neu: Fangmechaniken, seltene Tiere, Weltenmenü und ein festgelegter erster Besuch

Ausgangspunkt (30.11.2026, nach der Ablehnung bei CrazyGames, siehe plan-qualitaet.md): Fast alle Tiere haben eigene
Fangmechaniken, nur die Wiesentiere nicht – sie laufen einem einfach hinterher. Gerade die ersten Minuten wirken dadurch
langweilig, und das Sammelfieber (Seltenheit, Fellfarben, Tierbuch) zeigt sich erst nach 10–20 Minuten.
Regeln wie immer: kein Timing, keine Geschicklichkeit, man kann nicht scheitern, für Kinder lösbar (siehe die Notiz „No
skill minigames“). Tiere und Spielfigur werden nicht neu gezeichnet.

## Fangmechaniken der Wiesentiere

### Katze: Versteckspiel (entschieden, gebaut 30.11.)
- Die Katze sitzt in einem Busch. Zu sehen: der Busch raschelt (wie die raschelnden Büsche im Dschungel) und ihr Schwanz
  schaut heraus (wie beim Jaguar).
- Geht man hin, springt sie heraus und huscht zum nächsten Busch in der Nähe. Beim zweiten oder dritten Versteck bleibt
  sie sitzen und lässt sich fangen.
- Dafür braucht die Wiese viele verteilte Büsche, sonst läuft die Katze zu weit weg. Erst einmal so ausprobieren.
- Gebaut 30.11. (src/animals/Cat.js, updateHide): Sie sucht einen Busch (Kartenzeichen 'b') im Umkreis von 4,5 Kacheln,
  wechselt zweimal das Versteck und bleibt dann 6 s neben dem Busch sitzen (fangbar, schaut zum Spieler). Im Versteck
  ist sie nicht zu fangen. Was herausschaut, ist ihr eigenes Bild (also immer in ihrer Farbe): bei getigerten, grauen
  und schwarzen Katzen der aufgestellte Schwanz, bei der Glöckchen-Katze (Schwanz liegt am Körper) Ohren und Schleife
  (PEEK in Cat.js). Der Busch wackelt und verliert ein paar Blätter (rustleBush in GardenScene).
- Sechs neue Büsche im Garten östlich der Hütte (levels.js, meadow), dort sitzen die beiden Katzen des ersten Besuchs.

### Frosch: über die Seerosen (entschieden, gebaut 30.11.)
- Der Frosch hüpft am Ufer herum. Nähert man sich, springt er auf die Seerosenblätter und hüpft Blatt für Blatt weiter;
  man folgt ihm am Ufer, am letzten Blatt springt er an Land und lässt sich fangen.
- Kein „Konzert“ nötig. Wichtig: Der ganze Ablauf darf nicht lange dauern (wenige Sprünge, kurze Wege).
- Gebaut 30.11. (src/animals/Frog.js, updatePads): Kommt man auf 56 px heran und liegt ein See mit Seerosen in der Nähe
  (scene.lilyPadSpots aus MeadowLife.js, Seerosen aus LEVEL.lilies), hüpft er dreimal über den See: Ziele sind Seerosen
  und Uferstellen direkt am Wasser (nur solche, die man zu Fuß erreicht), jeder Satz 55–140 px, lieber auf eine Seerose
  und weg vom Spieler, nie zweimal hintereinander ans Ufer. Der letzte Satz geht immer ans Ufer (nah, nicht zu weit vom
  Spieler) – erst dort lässt er sich fangen. Ohne See mit Seerosen bleibt er ein normaler Frosch.
- Auch im Wald: 16 Seerosen auf den Moortümpeln (levels.js, forest). Die Pfeilgiftfrösche im Dschungel bleiben wie sie sind.
- Auf der Wiese vier zusätzliche Seerosen im linken See, damit die Sätze kürzer werden.

### Schmetterling: erst landen lassen (entschieden, gebaut 30.11.)
- Gebaut (Butterfly.js): Wild nur im Sitzen fangbar. Er landet erst, wenn man gut 1,5–2,5 s lang Abstand hält
  (CALM_DIST 80); dabei sinkt er sichtbar tiefer und wird langsamer. Kommt man beim Anflug zu nah, bricht er ab.
  Sitzt dann 10–16 s. Ohne Blume in der Nähe landet er im Gras.
- Schlägt man nach einem fliegenden, kommt der kurze Tipp „Im Flug entwischt er. Kurz weggehen – dann landet er!“
  (höchstens alle 8 s). Mavis Wiesen-Erklärung und der Tierbuch-Tipp sagen es auch.
- Keschern geht nur, wenn er sitzt. Er setzt sich erst, wenn man ihn kurz in Ruhe lässt.
- Muss für ungeduldige Spieler klar erkennbar sein (wer auf den fliegenden Schmetterling einschlägt, soll verstehen,
  warum es nicht klappt): z. B. kurzer Hinweis beim Fehlschlag, sichtbares Zeichen, dass er gleich landet.
- (Idee aus der Sammlung, noch offen: Schmetterlinge landen auf Blumen ihrer Farbe.)

### Schaf und Herden: „Nachzügler“ (entschieden, gebaut 30.11. – am Tablet einstellen)
Gegen ganze Herden auf einmal: zu viele Tiere zu schnell, Meldungen würden sich überlagern. Heute laufen in der Savanne
die anderen Tiere einer Herde weg, und es ist immer die ganze Herde selten – beides nicht optimal.
- Erst die Herde trennen: Läuft man in die Herde hinein, stiebt sie auseinander; ein Tier wird dabei vom Rest getrennt.
- Das getrennte Tier fängt man, bevor es zur Herde zurückgelaufen ist. Schafft man es nicht, ist nichts verloren: einfach
  noch einmal in die Herde laufen (kein Scheitern, kein Zeitdruck im engeren Sinn – das Zurücklaufen darf nicht hektisch
  sein).
- Die Herde selbst flieht nicht weit, sie sammelt sich wieder.
- Seltenheit je Tier statt je Herde, höchstens ein seltenes Tier pro Herde („das schwarze Schaf“).
- Später auch für Zebra, Gnu, Antilope denkbar (ihre Besonderheiten bleiben obendrauf).
- Gebaut in src/animals/Sheep.js (makeFlock, Zahlen oben in der Datei: Abstände, Zeiten); über dem abgetrennten Tier
  steht ein „?“. Herde 3–5 Tiere (flock in Animal.js); wilde Herden werden nicht gespeichert, sie kommen neu.

### Ziege, Schwein, Kuh
Vorerst genau so wie die Schafe (Nachzügler).

## Meldungen beim Fang (entschieden)
- **Jeder Fang** (geändert am 30.11.: motiviert wie beim Angeln): oben eine gut lesbare Zeile mit Bild (in seiner
  Fellfarbe), Name (bei einer Fellfarbe deren Name), Seltenheit (farbiges Schild „Häufig“/„Selten“), „Neu!“ bei der ersten
  ihrer Art und „1 / 14“ wie auf dem Gehegeschild (Tiere im Gehege samt mitlaufenden / Plätze; ohne festes Gehege „× N“). Hinweise wie „Gehege voll“ stehen darunter in derselben
  Meldung. Gebaut: catchLine in GardenScene. Angelfische zeigen weiter nur ihre eigene Tafel.
- **Erste seltene Variante einer Art**: aufgepeppte Fassung der Meldung, die das Angeln benutzt (entschieden). Das ist die
  Erfolgstafel `#success` in der Mitte (src/tools/RodTool.js, `land`/Fang eines Angelfischs; dieselbe Tafel wie bei
  erfüllten Besucherwünschen): Bild des Tiers in der seltenen Fellfarbe, Name („Schwarzes Schaf!“), Schild mit der
  Seltenheit, Rahmen in deren Farbe mit Leuchten, verschwindet nach etwa 3 s. Aufgepeppt: etwas mehr Glanz, dazu
  Glitzern am Tier in der Spielwelt. Gebaut: showFirstRare in GardenScene.

## Mavis Wiesen-Aufgabe: Erklärung erst am Tier (gebaut 30.11.)
- Statt drei Sprechblasen am Stück sagt Mavi nur noch: „Fang zwei Katzen, zwei Frösche und zwei Schmetterlinge! Wie das
  geht, sag ich dir unterwegs.“ (steps.js, meadow).
- Kommt man einem Tier zum ersten Mal nahe (im Bild, unter MEADOW_HINT_DIST), kommt ihre kleine Blase am Rand
  (MEADOW_HINTS in GardenScene, einmal je Hinweis, story.flags.meadowHints, mindestens 6 s Abstand): Katze im Busch
  (raschelt), Frosch (am Ufer fangen), Schmetterling ohne Kescher (Regal in der Hütte), mit Kescher (Abstand halten,
  dann landet er). Der Fang-Tipp nach zweimal Fliehen entfällt dann für diese Arten.

## Weltenmenü statt Weltkarte (entschieden, gebaut 30.11.)
- Gebaut: src/ui/travelMap.js (gleiche Schnittstelle wie die alte Karte), Daten in openCarMap (GardenScene), Aussehen in
  index.html (.travel-box.worlds). Bilder: public/assets/worlds/<welt>.webp, im Spiel aufgenommen (rund ums Auto,
  Zoom 0,95, tools/screenshot.cjs mit Kamera-Skript), 640×360. Die alten itch-Bilder waren veraltet (keine Eiswelt).
- Überarbeitet (Andre): keine weiten Übersichten, sondern Nahaufnahmen mit Stimmung, im Spiel aufgestellt (Tiere
  gesetzt, Kamera nah, Oberfläche, Spielfigur und Schriftzüge weg): Tierpark Eingang des Haupthauses, Wiese
  Trauerweide am Teich mit Fröschen, Wald Hirsch zwischen Bäumen, Savanne Zebras trinken am Wasserloch, Bambuswald
  Panda frisst Bambus, Dschungel zwei Aras im Baum am Fluss, Eiswelt Pinguingruppe am Wasser, Riff Fische an Korallen.
- Statt „gefangene Arten“ und Seltenen nur noch eine Zahl: belegte Plätze im Zoo für die Tiere der Welt (alle Gehege
  und Becken mit world = diese Welt), „12 / 40 Plätze im Zoo belegt“. Tiere größer, Karten höher und alle gleich hoch
  (Zeilen teilen sich die Höhe), Hinweis in der Kopfzeile.
- Kartenausschnitt: die alte worldmap.jpg, vierfach vergrößert um map.x/map.y aus levels.js, mit pulsierender Nadel.
- Tiere wie im Tierbuch-Filter (worldsOf), Umrisse für noch nicht gefangene; ✨ seltene Varianten (SKINS ohne common).
- Gesperrt: grau, „Kommt mit Mavis Aufgabe N“ (die Aufgabe, deren unlocks die Welt enthält).
- Tierpark: eine Kachel mit vier Feldern (Abschnitte); Mavis Pfeil zeigt seitlich auf das Feld.
- Große Kacheln je Welt statt der Karte. Unter dem großen Bild der Kontinent klein mit Nadel bzw. markiertem Bereich, damit
  man sieht, wohin die Reise geht.
- Auf der Kachel: Tiere als Umrisse (gefangene in Farbe), Zählung „3 / 9“, Hinweis auf noch fehlende seltene Varianten,
  bei gesperrten Welten, was sie freischaltet.
- Das „ich reise jetzt los“-Gefühl kommt vom Übergang (Auto fährt los, „Unterwegs in die Savanne …“).

## Erster Besuch auf der Wiese: komplett festgelegt (entschieden, gebaut 30.11.: MEADOW_SCRIPT in GardenScene)
- Bis die Wiesen-Aufgaben erledigt sind, stehen alle Tiere an festen Plätzen; kein Zufall bei seltenen Varianten.
- Unter den ersten drei Tieren genau ein seltenes (Vorschlag: ein schwarzes Schaf), nicht zwei.
- Keine weiteren Bauernhoftiere (Ziege, Schwein, Kuh) auf dieser ersten Wiese – nur Schafe, Katzen, Frösche, Schmetterlinge.
- Danach läuft alles wieder nach Zufall.
- Verteilung (30.11., MEADOW_SCRIPT): Aufgaben-Herde mit Widder auf der Wiese vor dem Auto (22,27, rechts vom Weg,
  nach ein paar Schritten im Bild); zweite Herde (3 normale Schafe) rechts oben zwischen den Blumen (24,8); je ein
  Tier mehr als nötig zum Erkunden: Katzen in Büschen (30,25), (27,32), (12,5); Frösche an beiden Seen oben und am See
  rechts unten; 4 Schmetterlinge. Die zusätzlichen kommen nur beim Ankommen und werden nicht nachgefüllt.
- Muss durch Testen optimiert werden (Wege, Abstände, Reihenfolge).
