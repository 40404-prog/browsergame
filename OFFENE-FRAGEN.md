# Prototyp: Platzhalter, Deutungen und was fehlt

Stand 03.12.2026. Grundlage: „Spielkonzept Komplett.md“, „Entscheidungen.md“,
„GN Originaltexte.md“.

## A. Platzhalter-Zahlen (nicht entschieden, nur damit es läuft)

Alle in `spiel/config.js`, markiert mit `[PLATZHALTER]`.

| Wert | Platzhalter |
|---|---|
| Start-Rohstoffe | 300.000 Metall, 300.000 Kristall |
| Start-Roboter | 30 Metall, 30 Kristall |
| Grundeinkommen je Tick | 1.000 Metall, 1.000 Kristall |
| Roboter-Preisformel | Grundpreis 1.000 Metall × (1 + 0,01 × globaler Durchschnitt) × 1,02 ^ eigene Roboter |
| Neulingsrabatt | 50 % für die ersten 7 Tage |
| Kaperquote je Kampftick | fest 3 % (du sagtest: etwa 2 bis 5 %, Formel offen) |
| Kosten aller Einheiten | frei gewählt, außer Hektor 8.000 und Autolykos 2.500 (GN-Punkte); Aufteilung auf Metall/Kristall je zur Hälfte |
| Bauzeiten aller Einheiten | 4 bis 48 Ticks, frei gewählt |
| NPCs | bauen alle 8 Ticks; 3 einfache Bauvorlagen; schicken 20–60 % ihrer Schiffe zur Hilfe |

## B. Aus GN übernommen, aber von dir noch nicht ausdrücklich bestätigt

1. **Mindestbestand 9 Roboter je Sorte**, die nie gekapert werden (GN-FAQ).
2. **Zwei Sorten Bergbauroboter** (Metall und Kristall), wie die GN-Extraktoren.
3. **Roboter werden mit Metall bezahlt** (wie GN-Extraktoren).
4. **Reparatur** 10–20 Ticks nach dem Kampf: 30 % der Geschütze, 15 % der Schiffe
   sowie von Achilles und Hektor (deine Entscheidung zu Punkt 4 setzt sie voraus).

## C. Meine Deutungen [Lesart], wo die GN-Texte eine Lücke lassen

1. **Feuerverteilung bei teilweise anwesenden Zielen.** GN nennt nur „alle Typen
   da“ (Prozentwerte) und „nur einer da“ (100 %). Sind z. B. 2 von 3 Zieltypen da,
   rechne ich die Anteile hoch (35/30/35 ohne den ersten → 46/54).
2. **Gleichzeitiges Feuer.** Beide Seiten schießen mit dem Bestand vom
   Tickbeginn. Schießen mehrere Einheitentypen auf denselben Zieltyp, geht das in
   der Reihenfolge der Einheitenliste, und kein Ziel stirbt doppelt.
3. **Kaperobergrenze.** Es werden höchstens so viele Roboter gekapert, wie
   Kaperschiffe über die Zahl der Schutzschiffe hinaus da sind (GN: ein
   Schutzschiff hält ein Kaperschiff ab).
4. **Träger im Anflug.** Jäger und Bomber sind gleichmäßig auf die Träger
   verteilt. Stirbt ein Träger im Vorfeuer, sterben seine Jäger/Bomber anteilig mit.
5. **Angriffe nur auf andere Galaxien**, nicht auf die eigene.
6. **Globaler Durchschnitt** für den Roboterpreis zählt nur echte Spieler, keine NPCs.
7. **Mehrere Angriffswellen** in verschiedenen Phasen (eine im Vorfeuer, eine im
   Orbit) gelten im selben Tick als getrennte Schusswechsel; die Geschütze feuern
   dann für jede Welle.

## D. Auffällig beim Testen

- Mit 3 % und Abrunden auf ganze Roboter verliert ein Spieler mit weniger als
  34 Robotern einer Sorte pro Kampftick **nichts** von dieser Sorte
  (3 % von 33 = 0,99 → 0). Bei GN (10 %) lag diese Schwelle bei 10. Das ist
  wichtig für die spätere „dynamische“ Kaperformel.

## E. Bewusst noch nicht im Prototyp

Steuern und Kassen, Allianzen, Meta, Wahlen, Ämter, Verträge und Krieg,
Scans/Scanner/Blocker, Kommandozentrale (1 % Schutz je Stufe), Bergung,
Aufbauhilfe, Urlaubsmodus, Inaktivität, Ionensturm, Ranglisten, Rundenende,
1/6-Grenze für mehrere Angreifer und Kriegsgrenze, Flotte 1/2/Orbit-Aufteilung, „Erneuern“ der NPCs.
Troja wird im Prototyp über „Testwerkzeuge“ gesetzt, weil es noch keine Kassen gibt.
