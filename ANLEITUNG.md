# Prototyp starten – Schritt für Schritt

Du brauchst nichts zu installieren. Das Spiel läuft komplett in deinem Browser.
Ein Server ist nicht nötig. Der Spielstand wird im Browser gespeichert.

## 1. Spiel herunterladen

1. Öffne https://github.com/40404-prog/browsergame
2. Oben links steht ein Knopf mit dem Namen des Zweigs (meist `main`).
   Solange der Prototyp noch nicht übernommen ist, wähle dort den Zweig
   `claude/project-thread-bbx59l`.
3. Klicke auf den grünen Knopf **Code** und dann auf **Download ZIP**.
4. Entpacke die ZIP-Datei (Rechtsklick → „Alle extrahieren…“ unter Windows,
   Doppelklick auf dem Mac).

## 2. Spiel starten

1. Öffne den entpackten Ordner.
2. Doppelklicke auf **index.html**.
3. Das Spiel öffnet sich im Browser (Chrome, Firefox, Edge oder Safari).

Beim Öffnen fragt das Spiel, wie du spielen möchtest:

- **Weiter**: dein bisheriger Spielstand.
- **Neues Spiel von vorne**: du startest bei null, NPCs füllen die Galaxien, keine
  Testangriffe, keine Allianz.
- **Voll laufendes Spiel**: die Runde läuft schon 14 Tage. Alle Testspieler haben gebaut,
  geforscht, gekämpft und geschrieben. Die anderen Testspieler spielen weiter, Bots greifen
  in Wellen an, es gibt eine Allianz und eine Bonusgalaxie, du bist Kommandant.
  Der Start dauert etwa eine Sekunde, weil die 14 Tage erst berechnet werden.

Falls etwas schiefgeht, erscheint oben ein **roter Kasten** mit dem Fehlertext. Den bitte
so wie er ist an mich schicken.

Mit **⟲ Neu starten** oben in der Testleiste kommst du jederzeit zu dieser Auswahl.
Zum Beenden einfach den Tab schließen.

## 3. So probierst du es aus

Du landest direkt in deiner **Galaxie**, und das Spiel läuft schon: Bots greifen in
Gruppen an und verteidigen sich gemeinsam (nur im Testbetrieb, siehe unten).

Oben siehst du deine Bergbauroboter (Gold), deinen Scanschutz, die Rohstoffe und die
**Tickuhr**: Der Ring läuft bis zum nächsten Tick ab.

- **Pause / ▶ 1 s / 3 s / 10 s**: Die Zeit läuft automatisch. Im echten Spiel
  dauert ein Tick 15 Minuten, hier nur Sekunden.
- **+1 Tick, +1 Std, +1 Tag**: Zeit von Hand vorspulen.
- **👤 Spielerwahl**: zwischen den Testspielern wechseln (auch in einen NPC schauen).

**Farben überall gleich:** Angreifer orange, Verteidiger blau, Eigenes grün, Roboter gold.

### Galaxie (Startseite)

- Die Planeten stehen **untereinander**. **Angreifer fliegen von links** heran,
  **Verteidiger von rechts**. Je näher eine Flotte am Planeten ist, desto früher kommt sie an.
  Das Etikett zeigt die Ticks bis zur Ankunft, „3×“ heißt: drei Spieler gemeinsam.
  Planeten unter Angriff pulsieren rot. Das Pixel-Raumschiff ist der wertvollste Schiffstyp der Welle.
- Klick auf einen Planeten zeigt rechts seine Karte: Roboter, Flotten, Knöpfe.
- **Angreifen / Verteidigen**: rechts öffnet sich das Flugfenster. Schiffe wählen (kleine
  Icons ⇈ alle, ½ Hälfte, ∅ keine, auch je Schiffstyp), Ankunft sehen, bei Angriffen die **Kampfvorschau**, bei Verteidigung
  die Dauer (bis 24 Std). Die Kampfvorschau rechnet nur mit dem, was du über das Ziel
  weißt: Werte aus deinen Scans (oder eingefügten Scans) oder Zahlen, die du unter
  „Werte des Ziels“ selbst einträgst. Ohne Scan steht dort alles auf 0. Das Fenster sagt dir auch, ob du rechtzeitig zu einer laufenden
  Welle kommst. Dann **Angriff starten** bzw. **Verteidigung losschicken**.
- **Angriffe und Verteidigung in dieser Galaxie**: alle Wellen gebündelt (gleiches Ziel,
  gleiche Ankunft). Mit **Mitfliegen** oder **Mitverteidigen** machst du mit einem Klick mit.

### Die anderen Bereiche (Menü links, jede Gruppe klappt auf und zu)

- **Mein Planet**: großer Planet mit kreisenden Robotern (Quadrate = Metallroboter,
  Rauten = Kristallroboter), Roboter kaufen, Bau und Forschung mit Fortschrittsbalken,
  Geschütze und Schiffe als Pixel-Kacheln. Fährst du mit der Maus über eine Einheit,
  siehst du ihr Bild, worauf sie schießt und wer auf sie schießt.
  Wird etwas fertig, leuchtet es kurz auf.
- **Konstruktion, Forschung, Einheiten bauen**: oben eine Pixel-Szene (Baustelle, Labor,
  Werft). Kleine Leute laufen, hämmern, tippen und schweißen, das Gebäude oder Schiff wächst
  mit dem Fortschritt, beim Fertigwerden gibt es ein Feuerwerk. Darunter die Warteschlange
  („Vormerken“).
- **Mein Planet → Technologiebaum**: alle Gebäude, Forschungen und Einheiten als Bild mit
  Pfeilen (gelb Gebäude, grau Forschung, blau Einheit, gestrichelt = „oder“). Klick auf ein
  Kästchen: der ganze Weg dorthin leuchtet, rechts steht, was es freischaltet. „Ganzen Weg
  vormerken“ legt alles Nötige in die Warteschlange.
- **Flotten → Flottenübersicht**: Kacheln (zu Hause, unterwegs, freie Flotten, Anflüge),
  jede Flotte als Karte mit Pixel-Schiffen und Zeitbalken (Hinflug, Ziel, Rückflug),
  Heimatflotte, Geschütze und alle Anflüge auf dich. Darunter das Formular zum Losschicken.
- **Aufklärung** in vier Schritten: 1. Ziel wählen und Scanart anklicken, 2. Ergebnis als
  Dossier mit Genauigkeitsring und einem Reiter je Scanart, 3. Ausrüstung (Verstärker,
  Blocker, Genauigkeit, Radar), 4. gespeicherte Scans (teilbar per `[scan:sc12]`).
- **Nachrichten**: Nachrichtenfach mit vorsortierten Reitern: Alles, Briefe, Kampfberichte,
  Scans, Fertig gebaut, Galaxie & Allianz, Gespeichert, Gesendet. Jede Zeile hat ☆ (speichern
  ins Logbuch) und ✕ (löschen). Mit den Häkchen mehrere auswählen und gemeinsam speichern oder
  löschen; „Gelesene hier löschen“ räumt einen Reiter auf, Gespeichertes bleibt dabei stehen.
  Wenn Konstruktion, Forschung, Einheiten oder Galaxie- und Allianzgebäude fertig sind, kommt
  eine Nachricht (Reiter „Fertig gebaut“), dazu kurz ein Hinweis unten rechts.
  Chat unten rechts (Alle, Galaxie, privat); Blockieren.
- **Übersicht** (unter Galaxie) ist zugleich der Taktikschirm: über der Liste die vier
  Taktik-Gebäude (✓ oder 🔒) und Summe/Durchschnitt; in jeder Zeile, wohin die Flotten des
  Spielers fliegen (mit Restzeit), * = gerade aktiv. Jedes Galaxiegebäude schaltet mehr frei.
- **Ranglisten** (unter Galaxie): Top 10 und ganze Listen für Allianzen, Galaxien, Spieler.
  Admiral anklicken = Brief; Allianzname anklicken = Infoseite (mit Propagandazentrum).
- **Allianz**: zusätzlich Präsentation (Motto, Beschreibung, Rekrutierung, Homepage) und
  Allianzscannerverwaltung (Scanner ernennen, Allianzscanverstärker bauen und zuteilen).
- **Forum**: eigene Beiträge ändern und löschen, Kommandant und Vertreter löschen auch fremde,
  ★ übernimmt einen Beitrag ins Logbuch.
- **Entwicklung** (unter Mein Planet): alles, was du über die Zeit sammelst, in drei Gruppen.
  Wachstum: Punkte, Rang, Ertrag je Tick, Rohstoffe gesammelt, Rohstoffe auf Lager. Militär:
  Flottenwert, Geschützwert, Kämpfe gewonnen und verloren, Ehre, Erfahrung des Kommandanten.
  Roboter und Beute: Roboter, gekapert, verloren, Trümmer geborgen, Artefakte; Zeitraum letzter Tag, letzte
  Woche oder alles. Maus über ein Diagramm zeigt den Wert zu jedem Zeitpunkt. Darunter, was
  im Zeitraum fertig wurde, und alles als Tabelle.
- **Kampf**: **Kampf ansehen** zeigt den Kampf als Karte: der Planet in der Mitte mit seiner
  Heimatverteidigung, jeder Angreifer links und jeder Helfer rechts als eigene Flotte mit
  Herkunft, Einheiten und Verlusten, Schusslinien, gekaperte Roboter fliegen zum Angreifer.
  Tick für Tick abspielbar. Die Feuerverteilung nach Einheitentyp ist aufklappbar.
- **Galaxie → Übersicht**: unter jedem Namen Schiffe, Flottenstärke, Geschütze und
  Scanblocker, daneben die Roboter. Was du nicht kennst, ist verschwommen. Ein Klick darauf
  startet den passenden Scan; fehlt dir etwas dafür, sagt ein Hinweis, was. Rechts stehen
  alle Infos zum gewählten Spieler, je Scanart ein Block. Einen geteilten Scan kannst du
  einfügen. Auch in der eigenen Galaxie ist alles verschwommen, bis die Galaxiegebäude
  stehen (Taktikzentrum: Flotten, Führungssystem: Schiffe und Geschütze).
  **Komplette Übersicht** (Knopf in der rechten Karte): alles über den Spieler auf einer Seite,
  mit seinen Flottenbewegungen, so wie es zum Zeitpunkt deiner Scans war (Stand steht oben).
- **Galaxie → Gebäude & Kasse**: bei jedem fertigen Gebäude steht grün „Wirkt jetzt“
  mit der konkreten Wirkung und einem Knopf dorthin. Fertige Gebäude stehen als kleine
  Symbole oben in der Galaxieübersicht. Zum Testen: Werkzeuge → Testwerkzeuge →
  „Galaxiekasse +1 Mio“.
- **Menü**: Bereiche mit Neuigkeiten leuchten und tragen eine Marke (z. B. „fertig“,
  „neu“, „Angriff!“). Der Buchstabe der Gruppe leuchtet mit. Beim Öffnen verschwindet sie.
- **Galaxie**: Verwaltung und Wahl des Kommandanten, Steuer, Kasse, Troja, Ausschluss,
  Vertreter; **Gebäude & Kasse** (Kommandozentrale, Taktikzentrum, Operationszentrale,
  Führungssystem, Relaisstation, Datenbank, Kassenchef, eingereichte Kampfberichte); Forum.
- **Bonusgalaxien** (Galaxie-Menü, oben blinkt ein goldener Hinweis, wenn eine offen ist):
  Bonus, Wache, Halten-Balken (8 Ticks), Restzeit, Angreifen mit einem Klick, Posten bauen.
- **Allianz**: gründen oder beitreten (die Galaxie stimmt ab), Wahl durch die
  Galaxiekommandanten, Vertreter, Allianzsteuer und Allianzkasse (die Galaxiekasse bleibt
  daneben), Kassenchef, Allianzgebäude, Rundbrief; Allianzforum und Allianzchat mit dem
  Komplexen Kommunikationsnetzwerk.
- **Flotten → Flottenkommandant**: Level, Erfahrung und drei Zweige (Angriff, Verteidigung,
  Wirtschaft), je Level ein Punkt.
- **Mein Planet** zeigt auch deine **Artefakte** (fünf Stufen in eigenen Farben) und deinen
  Kommandanten.
- **Kampf → Kampfberichte**: oben das Ergebnis (Sieg, Abgewehrt, Niederlage), dann dein
  Ertrag (Roboter, Trümmer, Ehre, Erfahrung, Artefakt), die Verluste als Pixel-Kacheln und
  als letzte Zeile die **Aufbauhilfe**: bis 80 % aus der Galaxiekasse und 20 % aus der
  Allianzkasse. „Kampfbericht einreichen“, der Kassenchef gibt frei, dann hebst du ab.
- **Werkzeuge**: Hilfe, alle Galaxien als Liste, Testwerkzeuge, Werte, Neues Spiel.

### Neu in dieser Runde (Runde 9)

- **Übersicht und Taktikschirm sind eins** (siehe oben). Der eigene Menüpunkt Taktik ist weg.
- **Kampf**: alle Einheiten schießen gleichzeitig auf den Bestand vom Tickbeginn; überzählige
  Schüsse verpuffen.
- **Verteidigen**: in jeder angegriffenen Zeile steht ein Knopf **Verteidigen**. Im Flugfenster
  rechnet der **Verteidigungsrechner** aus, wer mit welchen Schiffen kommt (aus Militär- oder
  Einheitenscan, sonst Scan-Knopf daneben), ob du rechtzeitig bist und wie viele Roboter ohne
  Hilfe verloren gehen. Dazu ein **Vorschlag** (so viele Schiffe, dass keiner verloren geht,
  plus 10 % Reserve), „Vorschlag sofort losschicken“ und „Verteidigung mit der Galaxie
  planen“ (legt einen Einsatzplan an). Zum Ausprobieren: Testwerkzeuge → „Galaxiemitglied wird
  angegriffen“.

### Runde 8

- **Flotten → Einsatzplaner**: gemeinsame Angriffe und Verteidigungen planen. Ziel und
  Ankunftszeit festlegen, die anderen sagen Schiffe zu, auf Wunsch startet die Flotte
  automatisch zur richtigen Zeit.
- **Flotten → Expeditionen**: kurz nach der ersten Metallmine findest du das Sternentor.
  Teams fliegen 1, 6 oder 12 Std und bringen Schiffe mit (teure seltener). Die Begleitflotte
  kann Schiffe verlieren, je wertvoller der Fund, desto eher. Bis zu 3 Teams, jedes weitere
  kostet eine Tagesproduktion. Manchmal entdeckt ein Team einen Fundort: 2 Std für alle sichtbar,
  wer zuerst da ist, holt ihn.
- **Aufklärung → Sabotage**: 7 Aktionen gegen Spieler, Galaxien und Allianzen. Gelingt sie
  nicht, erfährt das Opfer, wer es war.
- **Bauquests**: bei Konstruktion und Einheiten bauen steht, welche Belohnung als Nächstes
  wartet. Fertige Quests holst du dort direkt ab.
- **Galaxie → Verwaltung**: Steuer für Metall und Kristall getrennt, Name und Bild der Galaxie,
  Umzug in eine andere Galaxie (der erste ist frei).

### Testbetrieb

Das laufende Testspiel hat 5 Galaxien mit je 8 Mitgliedern (mit NPCs aufgefüllt).
Testspieler 1 ist automatisch Kommandant. Zwei NPC-Galaxien bilden schon die Allianz
„Sternenbund“. **Bots greifen in Gruppen gemeinsam an**
(alle 3 Std eine neue Welle, beim Start sind schon drei unterwegs). Das gibt es nur im
Testbetrieb, im echten Spiel greifen NPCs nie an. Abschalten: **Testwerkzeuge** →
„Bot-Angriffe“, oder beim **Neuen Spiel**. „Bot-Angriffswelle jetzt“ startet sofort eine.

**Situationen auf Klick** (Menü Werkzeuge → Testwerkzeuge, ganz oben): ein Klick erzeugt
eine Lage im laufenden Spiel, zum Beispiel „Ich werde angegriffen“, „Mehrere greifen mich an“,
„Galaxiemitglied wird angegriffen“, „Gemeinsamer Angriff läuft“, „Großangriff auf meine
Galaxie“, „Bonusgalaxie taucht auf“, „Umkämpfter Fundort“, „Sternentor finden“, „Sabotage
gegen mich“, „Artefakt gefunden“, „Scanergebnis da“ und „Bauquest abholbar“. Darunter kannst
du 1, 10 oder 100 Ticks vorspulen und zusehen, was passiert.

**Pixelbilder:** Jedes Gebäude, jede Forschung, jedes Schiff und Geschütz hat ein eigenes
kleines animiertes Pixelbild: beim laufenden Bau, auf den Karten, in der Werft und in der
Fertig-Meldung.

### Ein erster eigener Angriff

1. **Testwerkzeuge** → „Alle Gebäude und Forschungen sofort fertig“, dann Autolykos 500 hinzufügen.
2. **Galaxie** → mit ‹ › in eine andere Galaxie blättern, einen Planeten anklicken → **Angreifen**.
3. Ziel scannen oder unter „Werte des Ziels“ selbst Zahlen eintragen, **Kampfvorschau** ansehen → **Angriff starten**. Der Flug dauert 30 Ticks.
4. Oben **+1 Tag** drücken, dann **Kampf ansehen**.

## 4. Zahlen ändern

Alle Zahlen stehen in der Datei `spiel/config.js`. Du kannst sie mit einem
einfachen Texteditor ändern (Windows: Editor, Mac: TextEdit im
Nur-Text-Modus). Danach die Seite neu laden und unter **Neues Spiel** neu
starten. Jede Zahl ist markiert: `[GN]`, `[N]` (von dir) oder `[PLATZHALTER]`.

## 5. Automatische Prüfungen (nur falls gewünscht)

Wer Node.js installiert hat, kann im Ordner `node tests/tests.js` ausführen.
Das prüft 142 Regeln, darunter das GN-Rechenbeispiel. Für das Spielen ist das
nicht nötig.
