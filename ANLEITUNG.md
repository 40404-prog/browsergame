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

Oben siehst du die Zeit, deine Rohstoffe und was gerade läuft:

- **Pause / ▶ 1 s / 3 s / 10 s**: Die Zeit läuft automatisch. Im echten Spiel
  dauert ein Tick 15 Minuten, hier nur Sekunden.
- **+1 Tick, +1 Std, +1 Tag**: Zeit von Hand vorspulen.
- **👤 Spielerwahl**: Hier wechselst du zwischen den Testspielern (und kannst
  auch in einen NPC hineinschauen). So spielst du alle Seiten selbst.
- Wirst du angegriffen, erscheint oben ein roter **Alarm** mit Countdown.

Links ist das **Menü**. Jede Gruppe lässt sich auf- und zuklappen:

- **🏠 Start**: Oben steht dein Ziel (möglichst viele Bergbauroboter) mit den
  Schritten dorthin und deinen Robotern (kaufen direkt dort). Darunter deine Galaxie auf einen Blick. Bei jedem Mitglied siehst du
  anfliegende Angriffe (⚔), Verteidiger (🛡) und eigene Flotten mit Ankunftszeit.
  „Verteidigen“ schickt dich mit einem Klick zur Flotte, das Ziel ist schon eingetragen.
- **🔭 Aufklärung**: Scanverstärker und Scanblocker bauen, Spieler scannen
  (Sektor, Einheiten, Geschütz, Militär, Nachrichten) und die Scan-Datenbank
  (je Ziel und Scanart die letzten 10, automatisch gespeichert). Schneller: in
  jeder Galaxieansicht scannen die Buchstaben S E G M N hinter jedem Spieler
  sofort. Einen Scan teilst du mit „Im Galaxie-Chat teilen“ oder „Link kopieren“
  (Text wie `[scan:sc12]`, funktioniert in Chat, Briefen und Forum).
- **Mein Planet**: Übersicht (Rohstoffe, Produktion, Roboter kaufen),
  Konstruktion und Forschung (mit **Warteschlange**: „Vormerken“ legt fest, was
  danach automatisch startet), Einheiten, Flotte (mit **Kampfvorschau**; bei
  Verteidigung wählst du die Dauer bis 24 Stunden). Flotten lassen sich jederzeit
  zurückrufen, unter Flotte oder direkt in der Galaxieansicht.
- **Galaxie**: Mitglieder und Flotten, **Kommandant und Verwaltung** (Wahl des
  Kommandanten, Steuer, Kasse, Troja bauen, Ausschluss) und das **Forum**
  (Themen schreiben, antworten, lesen, Daumen hoch/runter).
- **Kontakt**: **Postfach** mit Briefen und Kampfberichten (Tick für Tick ⚔
  und am Ende ein Abschlussbericht 🏁), Gesendet, Antworten, Spieler blockieren und der **Chat**. Der Chat ist ein Fenster unten rechts,
  umschaltbar zwischen Alle, Galaxie und Privatchats zu zweit. In der
  Galaxieansicht öffnen ✉ und 💬 direkt einen Brief oder Privatchat.
- **Allianz** und **Meta**: kommen später.
- **Universum**: Alle Galaxien (mit ◀ ▶ blättern, Nummer eingeben oder Spieler
  suchen) und Kampfberichte (oben die Bilanz, darunter die einzelnen Ticks zum Aufklappen).
- **Werkzeuge**: Hilfe, Kampfrechner, Testwerkzeuge (alles freischalten,
  Rohstoffe und Einheiten schenken), Werte (welche Zahl woher kommt), Neues Spiel.

### Volle Galaxien zum Testen

Ein neues Spiel hat 5 Galaxien, jede mit NPCs auf 12 Mitglieder aufgefüllt.
Die NPCs sind unterschiedlich groß. Testspieler 1 ist automatisch Kommandant
seiner Galaxie. Alles das kannst du unter **Neues Spiel** einstellen. Unter
**Testwerkzeuge** füllst du Galaxien nachträglich auf oder legst eine weitere
volle Galaxie an. Ein alter Spielstand bleibt, bis du ein neues Spiel startest.

### Ein erster Test-Angriff

1. **Testwerkzeuge** → „Alle Gebäude und Forschungen sofort fertig“.
   Dann Einheit „Autolykos“, Anzahl 500 → Hinzufügen.
2. **Alle Galaxien** → bei einem Spieler in einer anderen Galaxie auf „Angreifen“.
3. Bei Autolykos „alle“ drücken → **Kampfvorschau** zeigt, was passieren würde
   → **Losschicken**. Der Flug dauert 30 Ticks.
4. Oben **+1 Tag** drücken.
5. **Kampfberichte** öffnen.

Zum Gegentest: Wechsle oben zum angegriffenen Spieler und baue vorher
Patroklos (Schutzschiffe) oder Hektor-Geschütze.

## 4. Zahlen ändern

Alle Zahlen stehen in der Datei `spiel/config.js`. Du kannst sie mit einem
einfachen Texteditor ändern (Windows: Editor, Mac: TextEdit im
Nur-Text-Modus). Danach die Seite neu laden und unter **Neues Spiel** neu
starten. Jede Zahl ist markiert: `[GN]`, `[N]` (von dir) oder `[PLATZHALTER]`.

## 5. Automatische Prüfungen (nur falls gewünscht)

Wer Node.js installiert hat, kann im Ordner `node tests/tests.js` ausführen.
Das prüft 83 Regeln, darunter das GN-Rechenbeispiel. Für das Spielen ist das
nicht nötig.
