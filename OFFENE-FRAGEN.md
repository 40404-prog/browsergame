# Prototyp: Platzhalter, Deutungen und was fehlt

Stand 03.12.2026. Grundlage: „Spielkonzept Komplett.md“, „Entscheidungen.md“,
„GN Originaltexte.md“.

## A. Platzhalter-Zahlen (nicht entschieden, nur damit es läuft)

Alle in `spiel/config.js`, markiert mit `[PLATZHALTER]`.

| Wert | Platzhalter |
|---|---|
| Start-Rohstoffe | 300.000 Metall, 300.000 Kristall |
| Start-Roboter | 30 Metall, 30 Kristall |
| Kosten und Dauer aller Gebäude und Forschungen | 40.000 Metall + 40.000 Kristall × 1,5 je Stufe im Baum, 10 Ticks je Stufe (alles fertig nach etwa 32,8 Tagen, Ziel 5 Wochen [N]) |
| Roboter-Preisformel | Grundpreis 1.000 Metall × (1 + 0,01 × globaler Durchschnitt) × 1,002 ^ eigene Roboter (0,2 % je Roboter entschieden [N], Grundpreis und Aufschlag Platzhalter) |
| Neulingsrabatt | 50 % für die ersten 7 Tage |
| Kaperquote je Kampftick | fest 3 % (du sagtest: etwa 2 bis 5 %, Formel offen) |
| Kosten aller Einheiten | frei gewählt, außer Hektor 8.000 und Autolykos 2.500 (GN-Punkte); Aufteilung auf Metall/Kristall je zur Hälfte |
| Bauzeiten aller Einheiten | 4 bis 48 Ticks, frei gewählt |
| NPCs | bauen alle 8 Ticks; 3 einfache Bauvorlagen; schicken 20–60 % ihrer Schiffe zur Hilfe |

## B. Aus GN übernommen, aber von dir noch nicht ausdrücklich bestätigt

1. ~~Mindestbestand 9 je Sorte~~ → **entschieden:** die ersten 200 Roboter insgesamt sind geschützt (eingebaut).
2. ~~Zwei Sorten~~ → **entschieden:** Metall- und Kristallroboter, frei wählbar beim Kauf (eingebaut).
3. ~~Bezahlung~~ → **entschieden:** bis 2.000 Roboter nur Metall, danach zusätzlich **Ehre** (eingebaut).
   Ehre gibt es für zerstörte gegnerische Flotte/Verteidigung und für erfolgreiche Verteidigungen.
   Platzhalter: 10 Ehre je Roboter über 2.000; 1 Ehre je 1.000 Rohstoffe Wert zerstörter Gegner;
   100 Ehre je abgewehrtem Angriff.
   [Lesart] Die 2.000 zählen beide Sorten zusammen. „Erfolgreich verteidigt“ heißt: der
   Angreifer hat keinen Roboter gekapert. Ehre für Abschüsse wird auf die Beteiligten einer
   Seite nach dem Wert ihrer Einheiten verteilt.
4. **Minen-Förderung** 500 (Koloniezentrum) / 1.000 / 2.000 / 4.000 / 10.000 je Tick und Sorte.
   Quelle: GN-Gebäudebeschreibungen (bugs.galaxy-network.de, „Konstruktionen.pdf“), nicht aus deinem Material.
5. **Bergung** für das Opfer: 40 % des Werts der zerstörten Angreiferschiffe, nur mit Bergungstechnologie.
   Der 20-%-Anteil der anderen Verteidiger fehlt noch.
6. ~~Reparatur 30/15 %~~ → **entschieden:** 80 % der zerstörten Geschütze, 30 % der Schiffe
   (eingebaut). Zeitpunkt wie GN: 10–20 Ticks nach dem letzten Kampftick.

## C. Deutungen zum Kampf

Von dir bestätigt (eingebaut):
1. ✓ **Feuerverteilung bei teilweise anwesenden Zielen**: Anteile werden hochgerechnet
   (35/30/35 ohne den ersten → 46/54).
2. ✓ **Gleichzeitiges Feuer** mit dem Bestand vom Tickbeginn. Seit 04.12.2026 auch innerhalb
   einer Seite ohne Reihenfolge (vorher schoss die Einheitenliste nacheinander auf denselben Bestand).
   ✓ [N bestätigt 04.12.2026] Wollen mehrere Typen zusammen mehr Ziele zerstören, als da sind, sterben
   alle und der Rest der Schüsse verpufft. Neu dazu: Die Verteidiger
   haben die erste Salve. Geschütze können bis zu 3 Ticks vor Ankunft feuern, die
   verteidigende Flotte 1 Tick vorher. Die Angreifer schießen im Vorfeuer nicht zurück.
   Zuordnung [N]: die GN-Werte einen Tick nach vorne gerückt; die Flotte feuert 1 Tick
   vorher mit 10 % ihrer Schusskraft.
   [Lesart] Die GN-Stufen bleiben, 1 Tick vorher gilt die volle Wirkung, die GN erst bei
   Ankunft hatte: Herakles 20/60/100 %, Troja 25/50/100 %, Perseus und Theseus 0/50/100 %
   (3/2/1 Tick vorher).
3. ✓ **Kaperobergrenze**: höchstens so viele Roboter, wie Kaperschiffe über die Zahl der
   Schutzschiffe hinaus da sind.
5. ✓ **Eigene Galaxie**: Mitglieder kann man nur verteidigen, nie angreifen.
6. ✓ **Globaler Durchschnitt** zählt nur menschliche Spieler.
4. ✓ **Träger**: Jäger und Bomber sterben nicht mit ihrem Träger, sie kämpfen weiter.
   Beim Rückzug des Angreifers gehen überzählige Jäger/Bomber verloren, der Verteidiger
   kapert davon 20 %. Verteidiger verlieren keine.
   [Lesart] Fremde Verteidigungsflotten fliegen im Prototyp trotzdem vollständig heim.

7. ✓ **Mehrere Angriffswellen**: Wird schon im Orbit gekämpft, entfällt das Vorfeuer
   (Geschütze und Flotte) gegen weitere Wellen, aber nur, wenn mehr als 90 % der
   Angreiferflotte schon im Orbit kämpft. Sonst gibt es das Vorfeuer wie gewohnt.
   [Lesart] Die 90 % werden am Rohstoffwert aller Angriffsflotten gemessen, die in dem
   Tick am Ziel kämpfen oder im Vorfeuer-Abstand sind.

## C2. Technologiebaum

Abgeschrieben aus deinem Screenshot des GN-Technologiebaums
(Projektdateien „GN Material/GN Technologiebaum.png“): alle Pfeile, die 8 „oder“
(Offensive/Defensive Flotte und die Scan-Kette) und die Farben
(gelb = Gebäude, grau = Forschung, blau = Einheit). Einheiten werden nicht
erforscht, sie sind frei, sobald alle Pfeile in sie hinein erfüllt sind.

Noch meine Deutung [Lesart]:
1. **Gleichzeitig** läuft eine Konstruktion und eine Forschung.
2. **Flotten unterwegs**: 1 mit der Marineakademie, 2 mit dem Anbau; die zweite nur
   für Angriff (offensiv) oder nur für Verteidigung (defensiv).
3. **Noch ohne Wirkung**: alle Scans, Störfelder, Ortungssystem, Raumhafen, Handel,
   Handelsplatz, Hangar (Recyclen), Reparaturdock, Casino, Robotik-Forschungen.
4. **Planetarer Schild** steht im Baum, ist aber gesperrt (deine Entscheidung 12).
5. **Raumbasis (Troja)**: im Baum freischaltbar, bauen kann sie weiterhin nur die Galaxie.

## D. Auffällig beim Testen

- Mit 3 % und Abrunden auf ganze Roboter verliert ein Spieler mit weniger als
  34 Robotern einer Sorte pro Kampftick **nichts** von dieser Sorte
  (3 % von 33 = 0,99 → 0). Bei GN (10 %) lag diese Schwelle bei 10. Das ist
  wichtig für die spätere „dynamische“ Kaperformel.
- Beim Schutz der ersten 200: [Lesart] Die 3 % werden vom ganzen Bestand
  gerechnet und dann auf den Teil über 200 gekürzt (bei 205 Robotern höchstens 5).
- Erledigt (04.12.2026): Die alte Formel (+2 % je eigenem Roboter) wurde bei 2.000 Robotern
  astronomisch. Du hast 0,2 % entschieden.
- Die Platzhalter-Kosten machen die Automatischen Minen sehr billig im Verhältnis
  zu ihrem Ertrag. Das ist beim Balancing zu ändern.

## F. Deutungen zur Bedienung und zur Galaxie (neu)

- Bauwarteschlange: [Lesart] Bezahlt wird erst, wenn ein Auftrag startet. Fehlen dann
  Rohstoffe, wartet er. Keine Höchstzahl an Aufträgen (noch offen). Wird etwas abgebrochen
  oder entfernt, fliegt alles raus, was darauf aufbaut. Einheiten brauchen keine Schleife,
  weil Bauaufträge in GN ohnehin gleichzeitig laufen.
- Kampfvorschau: ENTSCHIEDEN (Nuter, 04.12.2026): nur gescannte oder selbst eingetragene Werte.
- Kommandantenwahl: ENTSCHIEDEN (Nuter, 04.12.2026): Mehrheit = mehr als die Hälfte der aktiven menschlichen
  Mitglieder. Gleichstand = der bisherige Kommandant hat genau die Hälfte, dann bleibt er.
  Unter der Hälfte ist er abgewählt, das Amt bleibt frei bis zu einer neuen Mehrheit.
  NPCs wählen nicht und sind nicht wählbar.
- Ausschluss: ENTSCHIEDEN (Nuter, 04.12.2026): Ausgeschlossen, sobald mehr als die Hälfte der aktiven menschlichen
  Mitglieder (ohne den Betroffenen) Ja sagt. Er kommt in eine zufällige andere Galaxie mit Platz.
- Steuer: [Lesart] Der Satz gilt je Tick auf den Ertrag aus Minen und Robotern, abgerundet.
  NPCs zahlen auch. Die Kasse baut im Prototyp nur Troja.
- Rückruf [N: jederzeit]: Im Hinflug dauert der Rückflug so lange wie schon geflogen (GN).
  [Lesart] Aus dem Orbit des Ziels: sofortiger Abzug, kein weiterer Kampftick, Rückflug mit
  voller Flugzeit; die Träger-Regel beim Rückzug gilt.
- Verteidigungsdauer [N: bis 24 Std wählbar]: [Lesart] In 15-Minuten-Schritten, mindestens
  1 Tick. Vorauswahl sind die GN-Zeiten (eigene Galaxie 5 Std, sonst 2 Std 45 Min).
- Blockieren: [Lesart] Blockierte können dir keine Briefe und keine Privatchats schicken,
  ihre Chatnachrichten siehst du nicht. Forum und Spielhandlungen bleiben unberührt.
- Chat: Kanäle Alle, Galaxie und privat zu zweit; Allianz später (Meta gestrichen [N]). [Lesart] Je Kanal
  bleiben die letzten 200 Nachrichten, je Nachricht höchstens 500 Zeichen.
- Testhilfen (nur Prototyp): Galaxien mit NPCs auf 8 auffüllen, NPC-Vorsprung 0 bis 5 Tage
  Einkommen [PLATZHALTER], NPCs dürfen sofort alle Einheiten bauen (abschaltbar; GN: erst wenn
  ein Spieler sie gebaut hat), Testspieler 1 ist per Schalter immer Kommandant [N].
- Scans: Kosten [GN] (Sektor 2.000, Einheiten/Geschütz 4.000, Militär/Nachrichten 8.000 Kristall).
  Genauigkeit [N] (V − B)/V, ab B ≥ V gescheitert, das Ziel erfährt es [GN]. [Lesart] Keine
  zusätzliche Zufallsschwankung (GN hatte eine). Verzerrung: jede Zahl liegt bis zu (1 − Genauigkeit)
  daneben; Nachrichten sind mit der Wahrscheinlichkeit der Genauigkeit lesbar.
- Verstärker und Blocker: Kosten je 500 Metall und 1.000 Kristall [PLATZHALTER], sofort fertig
  [Lesart]. Verstärker brauchen den Sektorscan, Blocker die „Optoelektrischen Störfelder“
  [Lesart nach dem Namen]. Galaxie-Blocker aus der Kasse zählen für alle gleich verteilt [N].
  NPCs stecken 5 % ihres Budgets in Blocker [PLATZHALTER].
- Scan-Datenbank [N]: automatisch, je Ziel und Scanart die letzten 10, teilbar per Link.
- Kampfberichte im Postfach [N]: jeder Kampftick einzeln plus Abschlussbericht. [PLATZHALTER]
  Höchstens 1.000 Systemnachrichten im Speicher des Prototyps.
- Orbitzeit [N]: Angreifer bleiben höchstens 6 Ticks im Orbit, dann automatischer Rückzug.
- Trümmer [N]: immer beim Angegriffenen, automatisch mit Bergungstechnologie. Angegriffener 60 %,
  helfende Verteidiger 40 % gleichmäßig je Spieler. Größe des Trümmerfelds [PLATZHALTER, GN]:
  40 % des Werts der zerstörten Angreiferschiffe. [Lesart] Ohne Bergungstechnologie verfällt der
  eigene Anteil; ohne Helfer bekommt der Angegriffene alles; mehrere Flotten eines Helfers zählen einmal.
- Beute gemeinsamer Angreifer [N]: nach Kaperschiffen über den Schutzschiffen. [Lesart] Die
  Schutzschiffe halten die Kaperschiffe aller Angreifer anteilig ab.
- Bot-Angriffe [N, nur Testbetrieb]: NPC-Gruppen (2 bis 4 aus einer Galaxie) greifen gemeinsam
  ein Ziel in einer anderen Galaxie an, alle 12 Ticks [PLATZHALTER], mit 30 bis 70 % ihrer Flotte
  [PLATZHALTER]. [Lesart] Kein Neuling als Ziel, Ziel mind. 1/6 der gemeinsamen Punkte [GN].
  Beim Start sind drei Wellen unterwegs (Ankunft in 4, 12, 22 Ticks).
- NPC-Hilfe: [Lesart] Ein NPC schickt höchstens eine Flotte gleichzeitig (sonst flog jeder NPC
  zu jedem angegriffenen Nachbarn).
- Galaxieansicht [N]: Planeten untereinander, Angreifer von links. [Lesart] Verteidiger von rechts.
- Wellen: [Lesart] Gleiches Ziel und gleicher Ankunftstick = eine Welle. Die Kampfvorschau im
  Flugfenster rechnet nur die eigene Flotte gegen das Ziel, ohne die anderen Angreifer.
- Inaktiv: Im Prototyp gibt es keine Anmeldung. „inaktiv setzen“ in der Verwaltung ist
  nur zum Testen.

## G. Bonusgalaxien, Artefakte, Flottenkommandant (neu)

Entschieden [N, 04.12.2026]: Kommandant und Galaxiekasse stehen für Allianzchef und
Allianzkasse, solange eine Galaxie in keiner Allianz ist; bei einer Wiedereroberung endet der
befristete Bonus der alten Halter; verteidigen können nur die Halter. Mit Allianz bauen die
Allianzchefs die Posten aus der Allianzkasse.

Platzhalter:
- An Bonusgalaxien bleiben Angreifer bis 24 Ticks (6 Std) im Orbit [N: länger; Dauer offen]
- Wache am Posten: 150 Hektor, 150 Achilles, 30 Theseus; Posten sind sofort gebaut
- Bonusstärke je Bonusgalaxie 10 %, mehrere gleiche Boni addieren sich
- Namen der Bonusgalaxien und der Artefakte
- Artefakte: Fundchance 10 % je Beteiligtem und beendetem Angriff; Gewichte 60/25/10/4/1;
  Wirkung 1, 2, 4, 7, 10 %; Bonusart zufällig
- Flottenkommandant: 10 Erfahrung je Kampf, +10 für den Sieg, ×1,5 gemeinsam; Level L braucht
  50 × L × (L+1) / 2; höchstens Level 15; 6 Fähigkeiten mit je 5 Stufen (+2 % Feuerkraft,
  +5 % Kaperung, +2 % Geschütze, +2 Prozentpunkte Reparatur, +1 % Produktion, −1 % Roboterpreis)

Lesarten:
- Sieg im Kampf: der Angreifer gewinnt, wenn er Roboter kapert oder der Gegner mehr
  Rohstoffwert verliert, sonst der Verteidiger.
- Erfahrung und Fundwurf einmal je Angriffsflotte, für ihren Besitzer und alle Verteidiger.
- NPCs finden keine Artefakte und sammeln keine Erfahrung.
- Kaperung bei gemeinsamen Angreifern: Bonus gewichtet nach überlebenden Kaperschiffen.

## H. Allianzen, Gebäude, Aufbauhilfe (neu)

Platzhalter:
- Kosten und Bauzeiten aller Galaxie- und Allianzgebäude (z. B. Kommandozentrale 100.000 M
  und K je Stufe, steigend)

Lesarten:
- Gründen ist eine Abstimmung der Galaxie (Name und Kürzel), Beitritt ebenso, jeweils
  Mehrheit der aktiven Spieler. Bis zur ersten Wahl ist der Kommandant der Gründergalaxie
  Allianzkommandant; er wechselt nur, wenn jemand eine Mehrheit der Galaxiekommandanten hat.
- Die 2 Vertreter ernennt der Allianzkommandant.
- Kassenchef: solange keiner ernannt ist, entscheidet der Kommandant der Ebene.
- Aufbauhilfe: ENTSCHIEDEN (Nuter, 04.12.2026): bei der Galaxiekasse reicht nur der Angegriffene
  ein, bei der Allianzkasse darf jeder einreichen. [Lesart] „jeder“ = jeder Kampfbeteiligte mit
  Verlusten (auch Angreifer und Helfer). ENTSCHIEDEN: bei jedem Verlust, kein Totalverlust nötig;
  gerechnet auf seine Verluste vor der Reparatur. Reicht die Kasse beim Abheben nicht,
  geht es erst später.
- Gebäude eines nach dem anderen, Stufen nur bei der Kommandozentrale. Der Schutz der
  Kommandozentrale gilt zusätzlich zu den ersten 200 geschützten Robotern.
- Lagebilder (Taktikzentrum, Operationszentrale, Führungssystem) erscheinen erst mit dem
  Gebäude; die Galaxiekarte bleibt im Prototyp trotzdem für alle sichtbar.
- Allianzforum und Allianzchat kommen mit dem Komplexen Kommunikationsnetzwerk.

## I. Technologiebaum, Flotten, Scans, Kampfkarte, Menü (neu)

Platzhalter:
- Kosten und Bauzeiten im Technologiebaum steigen mit der Stufe (wie bisher).

Lesarten:
- Sichtbarkeit ohne Scan: nur du selbst. ENTSCHIEDEN (Nuter, 04.12.2026): In der eigenen Galaxie schalten die
  Galaxiegebäude frei, nach dem GN-Taktikschirm: Taktikzentrum = wo die Flotten sind
  (ohne Zusammensetzung), Führungssystem = Schiffe und Geschütze mit Auflistung.
  Du hast „Allianzgebäude“ gesagt; im Prototyp sind es diese Galaxiegebäude.
- Roboter der Mitglieder: offen mit dem Führungssystem (geändert nach deinem GN-Screenshot „Galaxie Taktik“, dort stehen die Extraktoren in der Mitgliederliste). Rohstoffe, Scanblocker und Nachrichten zeigt kein Gebäude, nur ein Scan.
- Scanblocker zeigt kein Scan direkt. Sie folgen aus der Genauigkeit deines letzten Scans:
  Blocker = Verstärker × (1 − Genauigkeit). Gescheitert heißt: mindestens so viele wie
  deine Verstärker.
- Punkte: ENTSCHIEDEN (Nuter, 04.12.2026): bleiben ohne Scan für alle sichtbar.
- Kampfvorschau: ENTSCHIEDEN (Nuter, 04.12.2026): rechnet nur mit gescannten oder selbst
  eingetragenen Werten. Umsetzung, [Lesart]: Schiffe im Orbit aus dem Militärscan (Zeile Orbit),
  sonst aus dem Einheitenscan (zählt auch Schiffe mit, die unterwegs sind). Geschütze aus dem
  Geschützscan, Roboter aus dem Sektorscan. Eigene Galaxie mit Führungssystem: offen.
  Eingerechnet, weil in der Galaxieübersicht sichtbar: Troja und Kommandozentrale des Ziels.
  Nicht eingerechnet: Verteidigungsflotten anderer Spieler und Kommandeur-Fähigkeiten des Ziels.
- Kampfkarte: Wer genau wen getroffen hat, steht nicht im Kampfbericht. Jede Gruppe zielt
  im Bild auf die Gegnergruppe mit dem größten Verlust in diesem Tick.
- Menü-Hinweise: „frei“ bei Konstruktion und Forschung, wenn nichts läuft und nichts
  vorgemerkt ist.

## J. Nachrichten, Entwicklung (Lesarten, 04.12.2026)

- Fertig-Nachrichten: für jede fertige Konstruktion, Forschung, jeden fertigen Einheiten-Auftrag
  und jedes Galaxie- und Allianzgebäude eine Nachricht im Postfach.
- Entwicklung (Nuter: „alles was man über Zeit sammeln kann“): Punkte, Rang (Spieler-Rangliste),
  Ertrag je Tick (nach Steuer), Rohstoffe gesammelt, Rohstoffe auf Lager, Flottenwert (Rohstoffwert
  aller Schiffe, auch unterwegs), Geschützwert, Kämpfe gewonnen/verloren (Sieg wie beim
  Flottenkommandanten), Ehre, Erfahrung, Roboter, Roboter gekapert/verloren, Trümmer, Artefakte.
  Gezählt wird ab dieser Version.
  Jeder Tick wird gemerkt; ältere Ticks werden ausgedünnt, damit der Spielstand klein bleibt.
- Postfach-Reiter: ENTSCHIEDEN (Nuter, 04.12.2026), Wunsch: schön klar und übersichtlich. Briefe von Spielern, Kampfberichte, Scans, Fertig gebaut, Galaxie & Allianz
  (Wahlen, Einladungen, Rundbriefe, Aufbauhilfe, Bonusgalaxien), Gespeichert, Gesendet.
- Scans im Postfach: jeder eigene Scan kommt als bereits gelesene Nachricht mit Link zum
  Bericht; ein abgewehrter Scan meldet sich beim Gescannten.
- Speichern = ins eigene Logbuch: bleibt dauerhaft, fällt nicht aus der Speichergrenze für
  Systemnachrichten und wird beim Sammel-Löschen übersprungen. Einzeln löschen geht trotzdem.
- Gesendete Briefe: der Absender kann sie aus seinem Ausgang löschen, der Empfänger behält sie.

## K. Abgleich mit der GN-Ingame-Hilfe und deinen GN-Screenshots (04.12.2026)

Umgesetzt nach GN:
- Taktikschirm wie im Screenshot „Galaxie Taktik“ (seit Runde 9 Teil der Übersicht, keine eigene Seite mehr): Flottenbewegungen (greift an, verteidigt,
  wird angegriffen von, wird verteidigt von, jeweils mit Zeit) und Galaxiemitglieder (Punkte,
  Flottenstärke, Orbitalgeschütze, Roboter) mit Gesamt und Durchschnitt. Ohne Gebäude nur Sektor,
  Name, Punkte. Taktikzentrum: greift an/verteidigt. Operationszentrale: wird angegriffen/verteidigt.
  Führungssystem: Zahlen, Klick zeigt die Einheiten. Relaisstation: Nachricht an die ganze Galaxie.
- Ranglisten (Top 10, Allianz, Galaxie, Spieler), Allianzliste ab 4 Mitgliedern nach Ø Punkten,
  Admiral anklicken = Brief schreiben, Infoseite mit Propagandazentrum.
- Allianzscannerverwaltung: bis zu 6 Scanner, Scanrichtung, Allianzscanverstärker
  (2.000 Metall, 5.000 Kristall je Stück, Zahl aus deinem Screenshot) bauen und zuteilen.
- Steueränderung: jedes Mitglied bekommt eine Mitteilung. Galaxiereserven mit Zunahme je Tick.
- Board: eigene Beiträge ändern und löschen; Kommandant und Vertreter löschen fremde Beiträge
  und ganze Themen; Beitrag ins eigene Logbuch übernehmen.

[Lesart] dabei:
- * aktiv = hat in diesem oder dem letzten Tick etwas getan (der Prototyp hat kein Login).
- Statt Extraktoren stehen die Bergbauroboter in der Liste; offen mit dem Führungssystem.
  Asteroiden entfallen (Entscheidung: keine Obergrenze).
- Allianz-Mitglieder = Spieler ihrer Galaxien. NPCs zählen in den Ranglisten mit.
- Scanrichtung „Geschütz / News“ hilft beim Geschütz- und Nachrichtenscan, „Einheiten / Militär“
  beim Einheiten- und Militärscan; die SV zählen dort zu den eigenen Verstärkern. Bauen und
  Zuteilen geht sofort.
- Bündnisse, NAP und Kriege stehen auf der Infoseite als „keine“, bis die Diplomatie kommt.
- Ein gelöschter Beitrag bleibt als „gelöscht“ stehen.

Bewusst NICHT wie GN, weil du schon anders entschieden hast:
- Ausschluss: offen, ohne Zeitlimit (GN: anonym, 24 Stunden).
- Steuer: 0 bis 40 % (GN: bis 50 %). Metall und Kristall jetzt getrennt einstellbar (entschieden 04.12.2026).
- Rohstofftransfer des Kommodore an Mitglieder: entfällt (Entscheidung: keine freien Auszahlungen,
  nur über eingereichte Kampfberichte).

Inzwischen entschieden und gebaut (04.12.2026): Steuer getrennt, Umzug (erster frei, danach Metall
und Ehre), Name und Bild der Galaxie durch den Kommandanten, eingehende Angriffe auf Mitglieder nur mit
der Operationszentrale sichtbar.

## E. Bewusst noch nicht im Prototyp

Austritt und Ausschluss aus der Allianz, Verträge und Krieg, Allianzflotten, Spielermarkt und Förderprogramm, Recyclen, Handel,
Urlaubsmodus, echte Inaktivität, Ionensturm, Rundenende,
1/6-Grenze für mehrere Angreifer (bisher nur bei den Test-Angriffen der Bots geprüft) und Kriegsgrenze, Flotte 1/2/Orbit-Aufteilung, „Erneuern“ der NPCs,
Handyansicht.


## L. Runde 8 (04.12.2026): Lesarten und Platzhalter

Bitte prüfen. Alles hier ist gebaut, aber so von mir ausgelegt oder mit Platzhalter-Zahlen.

**Umzug**
- Kosten ab dem zweiten Umzug: Metall = Gebäudeanzahl × 4.000 (wie GN) plus 100 Ehre [PLATZHALTER].
- Bedingungen [Lesart]: nicht angegriffen, keine Flotte unterwegs, keine Konstruktion läuft.

**Bauquests**
- 21 Quests in drei Abschnitten (Anfang, Ausbau, Meilenstein), viele am Anfang [Lesart: Auswahl].
- Belohnung 50 % der Bausumme, große Meilensteine zusätzlich 50 Ehre [PLATZHALTER].
- Abholen direkt bei Konstruktion bzw. Einheiten bauen.

**Expeditionen und Sternentor**
- Sternentor: 2 bis 12 Ticks nach der ersten Metallmine [PLATZHALTER]. Auch nach „alles fertig“ und bei alten Spielständen.
- Dauer 1, 6, 12 Std (entschieden). Wert der Funde 30.000 / 150.000 / 400.000 [PLATZHALTER].
- Alle Schiffstypen findbar, teure seltener [Lesart: Chance ∝ (1 / Preis) hoch „Seltenheit“ je Ziel].
- Risiko: Verlust bis 50 % × Fundwert / Wert der Begleitflotte, höchstens 50 % [Lesart + PLATZHALTER].
- Team kostet eine Tagesproduktion (entschieden), höchstens 3 Teams.
- Ertrag steigt mit den eigenen Punkten: Faktor 1 + Punkte / 5 Mio, höchstens 3 [PLATZHALTER, Grenze noch offen].
- Fundorte 2 Std sichtbar (entschieden), Flug dorthin 1 Std [PLATZHALTER]. Gleichzeitige Ankunft: ein Kampftick, die größte Flotte verteidigt [Lesart].

**Sabotage** (die 7 gewählten Aktionen)
- Grundchance 60 %, Störfelder senken sie um bis zu 30 Punkte, mindestens 10 % [PLATZHALTER].
- 8 Ticks Pause zwischen zwei Sabotagen [PLATZHALTER]. Gescheitert = das Opfer erfährt den Täter [Lesart].

**Roboterpreis und 5 Wochen**
- Jeder eigene Roboter 0,2 % teurer (entschieden 04.12.2026).
- Damit man trotzdem nach etwa 5 Wochen fertig ist: Technik kostet 40.000 je Stufe, Faktor 1,5 [PLATZHALTER].
  Ein aktiver Spieler ist laut Rechenwerkzeug nach 32,8 Tagen mit allem fertig.

**Voll laufendes Spiel beim Start**
- Die Runde läuft schon 14 Tage [PLATZHALTER]. Alle Testspieler (auch du) haben in der Zeit mit einer
  einfachen Automatik gespielt: billigstes Gebäude und billigste Forschung zuerst, Roboter solange sie
  sich in 2 Tagen bezahlt machen, Einheiten vom Überschuss, Angriffe, Scans, Expeditionen, ein paar
  Zeilen in Chat und Forum [Lesart]. Danach spielen die anderen Testspieler weiter, du nicht.

**Testwerkzeuge: Situationen auf Klick** [Lesart: Auswahl]
- Angriff auf mich (1 oder 3 Gegner, Ankunft in 1 Std), Angriff auf ein Mitglied, gemeinsamer Angriff
  mit Einsatzplan, Großangriff auf die Galaxie (als Ersatz für Allianzkrieg, den es als Regel noch nicht gibt),
  Bonusgalaxie, umkämpfter Fundort, Sternentor finden, Sabotage gegen mich, Artefakt, Scanergebnis,
  Bauquest abholbar, Vorspulen 1 / 10 / 100 Ticks.

**Pixelbilder**
- Jedes Gebäude, jede Forschung, jedes Schiff und Geschütz hat ein eigenes kleines animiertes Pixelbild.
  Die Bilder werden aus dem Namen erzeugt (Thema nach Art, Form und Farben je Item) [Lesart].
  Handgezeichnete Bilder können sie später ersetzen.

**Startfehler**
- Bei mir nicht nachstellbar (Chrome). Der Start ist jetzt robuster, und jeder Fehler erscheint als
  roter Kasten oben. Offen: Welcher Browser, und was passiert genau?

**Übersicht und Taktikschirm verschmolzen** [Lesart]
- Eine Ansicht: Jede Planetenzeile trägt die Taktik selbst. Unter dem Namen stehen Schiffe, Stärke, Geschütze
  und Blocker (offen mit Führungssystem oder Scan, sonst verschwommen). Rechts daneben steht, wohin seine
  Flotten fliegen, mit Restzeit (in der eigenen Galaxie mit dem Taktikzentrum). Links und rechts kommen
  die Angreifer und Verteidiger (in der eigenen Galaxie mit der Operationszentrale). * = gerade aktiv.
- Über der Karte: die vier Taktik-Gebäude (✓ oder 🔒) sowie Summe und Durchschnitt von Punkten, Schiffen,
  Geschützen und Robotern. Die Nachricht an die ganze Galaxie steht in der rechten Spalte.

**Verteidigen leichter** [Lesart]
- In jeder angegriffenen Zeile steht ein Knopf "Verteidigen". Er öffnet das Flugfenster mit dem Verteidigungsrechner.
- Woher der Rechner die Angreifer kennt, in dieser Reihenfolge: Militärscan des Ziels (nach dem Start der Angreifer),
  Militärscan des Angreifers (Flotte mit passender Ankunft), sonst Einheitenscan des Angreifers (höchstens so viel).
  Fehlt alles, steht dort der Scan-Knopf.
- Gerechnet wird die erste Welle (alle, die gleichzeitig ankommen) mit dem echten Kampfablauf.
  Kennt man die Roboterzahl des Ziels nicht, rechnet er mit einer Annahme und sagt das.
- Vorschlag = kleinster gleichmäßiger Teil deiner Schiffe, mit dem kein Roboter verloren geht, plus 10 % Reserve [PLATZHALTER].
- Rechtzeitig = spätestens 1 Tick vor dem Angriff da. Wer später kommt, kämpft im Rechner erst ab seiner Ankunft mit.
- "Verteidigung mit der Galaxie planen" legt einen Einsatzplan an (Ankunft 1 Tick vor dem Angriff), alle in der Galaxie sehen ihn.
- Alle/Keine: kleine Icons ⇈ und ∅, für alle Schiffe und je Schiffstyp (Flugfenster, Flottenseite, Expedition, Einsatzplaner).

**Prüfung (04.12.2026 nachts): was sich geändert hat**
- Simulierte Testspieler forschen zuerst auf die ersten Schiffe hin (vorher hatte nach 14 Tagen
  niemand ein Schiff, weil sie immer das Billigste bauten) [Lesart]. Ohne Kommandant stimmen sie für den
  stärksten Testspieler ihrer Galaxie [Lesart].
- Verteidigungsgrenze 1/12 entfällt jetzt auch in der eigenen Allianz (Punkt 12, war nur für die Galaxie eingebaut).
- Verschwundene Bonusgalaxien stehen nicht mehr in der Galaxienliste.
