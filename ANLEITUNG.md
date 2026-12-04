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

Fertig. Zum Beenden einfach den Tab schließen. Beim nächsten Öffnen geht es
dort weiter, wo du aufgehört hast.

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
- **Angreifen / Verteidigen**: rechts öffnet sich das Flugfenster. Schiffe wählen (Alle,
  Hälfte, Keine), Ankunft sehen, bei Angriffen die **Kampfvorschau**, bei Verteidigung
  die Dauer (bis 24 Std). Das Fenster sagt dir auch, ob du rechtzeitig zu einer laufenden
  Welle kommst. Dann **Angriff starten** bzw. **Verteidigung losschicken**.
- **Angriffe und Verteidigung in dieser Galaxie**: alle Wellen gebündelt (gleiches Ziel,
  gleiche Ankunft). Mit **Mitfliegen** oder **Mitverteidigen** machst du mit einem Klick mit.

### Die anderen Bereiche (Menü links, jede Gruppe klappt auf und zu)

- **Mein Planet**: großer Planet mit kreisenden Robotern (Quadrate = Metallroboter,
  Rauten = Kristallroboter), Roboter kaufen, Bau und Forschung mit Fortschrittsbalken,
  Geschütze und Schiffe als Pixel-Kacheln. Fährst du mit der Maus über eine Einheit,
  siehst du ihr Bild, worauf sie schießt und wer auf sie schießt.
  Wird etwas fertig, leuchtet es kurz auf.
- **Konstruktion, Forschung, Einheiten bauen**: mit Warteschlange („Vormerken“) und
  Pixel-Symbolen für jedes Gebäude und jede Forschung.
- **Flotten**: deine Flüge als Bahn mit Tick-Marken und Vorfeuer-Zone, Rückruf jederzeit,
  dazu das große Formular.
- **Aufklärung**: Radar, große Genauigkeitsanzeige mit Regler „geschätzte Blocker des Ziels“,
  Verstärker und Blocker bauen, scannen, Scan-Datenbank (die letzten 10 je Ziel und Scanart,
  teilbar per `[scan:sc12]` in Chat, Briefen und Forum).
- **Nachrichten**: Nachrichtenfach mit Briefen, Kampfberichten Tick für Tick und
  Abschlussberichten; Chat unten rechts (Alle, Galaxie, privat); Blockieren.
- **Kampf**: **Kampf ansehen** spielt einen echten Kampf Tick für Tick ab (Angreifer links,
  Verteidiger rechts, Feuerlinien, Treffer, gekaperte Roboter). Dazu Kampfberichte und Rechner.
- **Galaxie**: Verwaltung und Wahl des Kommandanten, Steuer, Kasse, Troja, Ausschluss; Forum.
- **Werkzeuge**: Hilfe, alle Galaxien als Liste, Testwerkzeuge, Werte, Neues Spiel.

### Testbetrieb

Ein neues Spiel hat 5 Galaxien mit je 12 Mitgliedern (mit NPCs aufgefüllt).
Testspieler 1 ist automatisch Kommandant. **Bots greifen in Gruppen gemeinsam an**
(alle 3 Std eine neue Welle, beim Start sind schon drei unterwegs). Das gibt es nur im
Testbetrieb, im echten Spiel greifen NPCs nie an. Abschalten: **Testwerkzeuge** →
„Bot-Angriffe“, oder beim **Neuen Spiel**. „Bot-Angriffswelle jetzt“ startet sofort eine.

### Ein erster eigener Angriff

1. **Testwerkzeuge** → „Alle Gebäude und Forschungen sofort fertig“, dann Autolykos 500 hinzufügen.
2. **Galaxie** → mit ‹ › in eine andere Galaxie blättern, einen Planeten anklicken → **Angreifen**.
3. **Kampfvorschau** ansehen → **Angriff starten**. Der Flug dauert 30 Ticks.
4. Oben **+1 Tag** drücken, dann **Kampf ansehen**.

## 4. Zahlen ändern

Alle Zahlen stehen in der Datei `spiel/config.js`. Du kannst sie mit einem
einfachen Texteditor ändern (Windows: Editor, Mac: TextEdit im
Nur-Text-Modus). Danach die Seite neu laden und unter **Neues Spiel** neu
starten. Jede Zahl ist markiert: `[GN]`, `[N]` (von dir) oder `[PLATZHALTER]`.

## 5. Automatische Prüfungen (nur falls gewünscht)

Wer Node.js installiert hat, kann im Ordner `node tests/tests.js` ausführen.
Das prüft 83 Regeln, darunter das GN-Rechenbeispiel. Für das Spielen ist das
nicht nötig.
