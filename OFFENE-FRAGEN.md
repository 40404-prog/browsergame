# Prototyp: Platzhalter, Deutungen und was fehlt

Stand 03.12.2026. Grundlage: „Spielkonzept Komplett.md“, „Entscheidungen.md“,
„GN Originaltexte.md“.

## A. Platzhalter-Zahlen (nicht entschieden, nur damit es läuft)

Alle in `spiel/config.js`, markiert mit `[PLATZHALTER]`.

| Wert | Platzhalter |
|---|---|
| Start-Rohstoffe | 300.000 Metall, 300.000 Kristall |
| Start-Roboter | 30 Metall, 30 Kristall |
| Kosten und Dauer aller Gebäude und Forschungen | 4.000 Metall + 4.000 Kristall × 1,45 je Stufe im Baum, 2 Ticks je Stufe |
| Roboter-Preisformel | Grundpreis 1.000 Metall × (1 + 0,01 × globaler Durchschnitt) × 1,02 ^ eigene Roboter |
| Neulingsrabatt | 50 % für die ersten 7 Tage |
| Kaperquote je Kampftick | fest 3 % (du sagtest: etwa 2 bis 5 %, Formel offen) |
| Kosten aller Einheiten | frei gewählt, außer Hektor 8.000 und Autolykos 2.500 (GN-Punkte); Aufteilung auf Metall/Kristall je zur Hälfte |
| Bauzeiten aller Einheiten | 4 bis 48 Ticks, frei gewählt |
| NPCs | bauen alle 8 Ticks; 3 einfache Bauvorlagen; schicken 20–60 % ihrer Schiffe zur Hilfe |

## B. Aus GN übernommen, aber von dir noch nicht ausdrücklich bestätigt

1. ~~Mindestbestand 9 je Sorte~~ → **entschieden:** die ersten 200 Roboter insgesamt sind geschützt (eingebaut).
2. ~~Zwei Sorten~~ → **entschieden:** Metall- und Kristallroboter, frei wählbar beim Kauf (eingebaut).
3. **Roboter werden mit Metall bezahlt** (wie GN-Extraktoren).
4. **Minen-Förderung** 500 (Koloniezentrum) / 1.000 / 2.000 / 4.000 / 10.000 je Tick und Sorte.
   Quelle: GN-Gebäudebeschreibungen (bugs.galaxy-network.de, „Konstruktionen.pdf“), nicht aus deinem Material.
5. **Bergung** für das Opfer: 40 % des Werts der zerstörten Angreiferschiffe, nur mit Bergungstechnologie.
   Der 20-%-Anteil der anderen Verteidiger fehlt noch.
6. **Reparatur** 10–20 Ticks nach dem Kampf: 30 % der Geschütze, 15 % der Schiffe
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

## C2. Technologiebaum [Lesart]

Dein eingefügter GN-Baum enthält nur die Namen, nicht die Pfeile und nicht, wo die
8 „oder“ stehen. Deshalb:

1. **Alle Verbindungen („braucht“)** in `spiel/techbaum.js` sind meine Deutung,
   außer: Tiefe Minen brauchen Robotik, Marineakademie braucht Raumwerften,
   Extraktoren brauchen das Observatorium (GN-Gebäudetexte).
2. **„oder“**: Eingebaut ist nur Offensive **oder** Defensive Flotte (sicher aus GN).
   Die anderen 7 „oder“ kenne ich nicht. Vermutlich gehören Einheitenscan/Geschützscan
   dazu (sie stehen doppelt im Baum).
3. **Gebäude oder Forschung**: Gebäude sind die Minen, Planetare Werften,
   Observatorium, Raumstation, Raumhafen, Handelsplatz, Raumwerften,
   Raumantriebsfabriken, Nanofabriken, Mak'Tol Werften, Waffenfabriken,
   Marineakademie, Offensive/Defensive Flotte, Hangar, Reparaturdock, Casino.
   Alles andere ist Forschung.
4. **Gleichzeitig** läuft eine Konstruktion und eine Forschung.
5. **Flotten unterwegs**: 1 mit der Marineakademie, 2 mit dem Anbau; die zweite nur
   für Angriff (offensiv) oder nur für Verteidigung (defensiv).
6. **Noch ohne Wirkung**: alle Scans, Störfelder, Ortungssystem, Raumhafen, Handel,
   Handelsplatz, Hangar (Recyclen), Reparaturdock, Casino, Fortgeschrittene Robotik.
7. **Planetarer Schild** steht im Baum, ist aber gesperrt (deine Entscheidung 12).
8. **Raumbasis (Troja)**: Forschung vorhanden, bauen kann sie weiterhin nur die Galaxie.

## D. Auffällig beim Testen

- Mit 3 % und Abrunden auf ganze Roboter verliert ein Spieler mit weniger als
  34 Robotern einer Sorte pro Kampftick **nichts** von dieser Sorte
  (3 % von 33 = 0,99 → 0). Bei GN (10 %) lag diese Schwelle bei 10. Das ist
  wichtig für die spätere „dynamische“ Kaperformel.
- Beim Schutz der ersten 200: [Lesart] Die 3 % werden vom ganzen Bestand
  gerechnet und dann auf den Teil über 200 gekürzt (bei 205 Robotern höchstens 5).
- Die Platzhalter-Kosten machen die Automatischen Minen sehr billig im Verhältnis
  zu ihrem Ertrag. Das ist beim Balancing zu ändern.

## E. Bewusst noch nicht im Prototyp

Steuern und Kassen, Allianzen, Meta, Wahlen, Ämter, Verträge und Krieg,
Scanwirkung/Scanner/Blocker, Recyclen, Handel, Kommandozentrale (1 % Schutz je Stufe), Bergung,
Aufbauhilfe, Urlaubsmodus, Inaktivität, Ionensturm, Ranglisten, Rundenende,
1/6-Grenze für mehrere Angreifer und Kriegsgrenze, Flotte 1/2/Orbit-Aufteilung, „Erneuern“ der NPCs.
Troja wird im Prototyp über „Testwerkzeuge“ gesetzt, weil es noch keine Kassen gibt.
