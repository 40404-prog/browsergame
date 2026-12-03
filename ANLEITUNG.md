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

Oben siehst du die Zeit (Ticks) und die Knöpfe:

- **Pause / 1 Tick je 1 s / 3 s / 10 s**: Die Zeit läuft automatisch. Im
  echten Spiel dauert ein Tick 15 Minuten, hier nur Sekunden.
- **+1 Tick, +10, +1 Tag**: Zeit von Hand vorspulen.
- **Du spielst als**: Hier wechselst du zwischen den Testspielern (und
  kannst auch in einen NPC hineinschauen). So spielst du alle Seiten selbst.

Die Reiter:

- **Planet**: Alles auf einen Blick: Rohstoffe, Produktion je Tick (Minen,
  Roboter, Steuer), Bergbauroboter kaufen, Gebäude, laufende Konstruktion und
  Forschung, Geschütze, Schiffe, Flotten, Anflüge, Nachrichten.
- **Konstruktion**: Gebäude bauen (Minen, Werften, Marineakademie …).
- **Forschung**: Forschungen starten. Jede Einheit braucht ihre Forschung.
- **Einheiten**: Geschütze und Schiffe bauen.
- **Flotte**: Schiffe zum Angriff oder zur Verteidigung losschicken (braucht
  die Marineakademie), zurückrufen.
- **Meine Galaxie**: Die Mitglieder deiner Galaxie mit Koordinate, Rang,
  Punkten, Robotern und Macht.
- **Alle Galaxien**: Alle Spieler. „Anfliegen“ füllt das Ziel im Flotten-Reiter aus.
- **Kampfberichte**: Jeder Kampftick mit Verlusten und gekaperten Robotern.
- **Kampfrechner**: Einen Kampftick ohne Spiel nachrechnen. Der Knopf
  „GN-Beispiel laden“ rechnet das Beispiel aus den GN-Texten nach
  (11 Zerstörer und 491 Kaperschiffe).
- **Testwerkzeuge**: Alles sofort freischalten, Rohstoffe, Einheiten oder
  Roboter schenken, Troja für eine Galaxie setzen, weitere Spieler anlegen.
- **Werte**: Welche Zahlen aus GN stammen und welche Platzhalter sind.
- **Neues Spiel**: Neu anfangen (Anzahl Testspieler, NPCs, Galaxien).

### Ein erster Test-Angriff

1. **Testwerkzeuge** → „Alle Gebäude und Forschungen sofort fertig“.
   Dann Einheit „Autolykos“, Anzahl 500 → Hinzufügen.
2. **Alle Galaxien** → bei einem Spieler in einer anderen Galaxie auf „Anfliegen“.
3. Bei Autolykos 500 eintragen → **Losschicken**. Der Flug dauert 30 Ticks.
4. Oben **+10** dreimal drücken (oder „+1 Tag“).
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
Das prüft 57 Regeln, darunter das GN-Rechenbeispiel. Für das Spielen ist das
nicht nötig.
