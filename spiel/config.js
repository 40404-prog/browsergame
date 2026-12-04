/*
 * ALLE ZAHLEN DES SPIELS AN EINER STELLE.
 *
 * Kennzeichnung bei jedem Wert:
 *   [GN]          Wert aus den Galaxy-Network-Texten (GN Originaltexte.md)
 *   [N]           Von Nuter festgelegt (Entscheidungen.md / Spielkonzept)
 *   [PLATZHALTER] Noch NICHT entschieden. Nur damit der Prototyp läuft.
 *                 Wird beim Balancing durch Nuters Werte ersetzt.
 *
 * Werte hier ändern, Seite neu laden, "Neues Spiel" klicken.
 */
(function (root) {
  const CONFIG = {
    // ---------------------------------------------------------------
    // Zeit
    // ---------------------------------------------------------------
    TICK_MINUTEN: 15, // [GN] 1 Tick = 15 Minuten Spielzeit
    TICK_SEKUNDEN_ECHT: [0, 1, 3, 10], // Prototyp: wählbare Geschwindigkeit (0 = Pause). Kein Spielwert.

    // ---------------------------------------------------------------
    // Start
    // ---------------------------------------------------------------
    START_METALL: 300000, // [PLATZHALTER]
    START_KRISTALL: 300000, // [PLATZHALTER]
    START_ROBOTER_METALL: 30, // [PLATZHALTER]
    START_ROBOTER_KRISTALL: 30, // [PLATZHALTER]
    GALAXIE_MAX_SPIELER: 8, // [N] bis zu 8 Spieler je Galaxie (vorher 12)
    STEUER_MAX_PROZENT: 40, // [N] Steuersatz 0 bis 40 %, legt der Kommandant fest
    // [N] Der Kommandant legt Galaxiename und Galaxiebild fest, das Bild nur aus dieser Auswahl.
    // [Lesart] Name 3 bis 30 Zeichen, keine zwei Galaxien mit gleichem Namen. Die Bilder sind eigene einfache Symbole.
    GALAXIE_BILDER: { spirale: 'Spirale', ring: 'Ringplanet', stern: 'Stern', komet: 'Komet', nebel: 'Nebel', doppelstern: 'Doppelstern',
      mond: 'Mond', krone: 'Krone', schwert: 'Schwert', schild: 'Schild', auge: 'Auge', flamme: 'Flamme' },
    // [N] Umzug in eine andere Galaxie: der erste ist umsonst, ab dem zweiten kostet er Metall je nach Größe
    // (wie GN: Gebäudeanzahl × 4.000, ohne Koloniezentrum) und zusätzlich Ehre.
    UMZUG_METALL_JE_GEBAEUDE: 4000, // [GN] FAQ Umzugsschiff
    UMZUG_EHRE: 100, // [PLATZHALTER] Ehre je Umzug ab dem zweiten
    // [N] Bauquests (Nuter, 04.12.2026): Ziele und Meilensteine, am Anfang viele, später seltener.
    // Belohnung: Rohstoffe in Höhe von 50 % der Bausumme, bei großen Meilensteinen zusätzlich Ehre.
    BAUQUEST_ANTEIL: 0.5, // [N]
    BAUQUEST_EHRE_GROSS: 50, // [PLATZHALTER] Ehre bei großen Meilensteinen
    // [Lesart] Die Liste selbst. art 'tech' = Gebäude fertig (oder eines der Gebäude in 'oder'), 'einheit' = so viele gebaut (zählt alles,
    // was je fertig wurde), 'alle' = von jedem Typ der Liste mindestens einer gebaut.
    // Bausumme: Kosten des Gebäudes, bzw. Anzahl × Stückpreis, bzw. je ein Stück jedes Typs.
    BAUQUESTS: [
      { id: 'metallmine', abschnitt: 'Anfang', name: 'Erste Metallmine', art: 'tech', key: 'metallmine' },
      { id: 'kristallmine', abschnitt: 'Anfang', name: 'Erste Kristallmine', art: 'tech', key: 'kristallmine' },
      { id: 'werft', abschnitt: 'Anfang', name: 'Erste Werft', art: 'tech', key: 'planetare_werften' },
      { id: 'akademie', abschnitt: 'Anfang', name: 'Marineakademie', art: 'tech', key: 'marineakademie' },
      { id: 'abfang10', abschnitt: 'Anfang', name: '10 Abfangjäger', art: 'einheit', typ: 'achilles', anzahl: 10 },
      { id: 'zweite_m', abschnitt: 'Anfang', name: 'Zweite Metallmine', art: 'tech', key: 'zweite_metallmine' },
      { id: 'zweite_k', abschnitt: 'Anfang', name: 'Zweite Kristallmine', art: 'tech', key: 'zweite_kristallmine' },
      { id: 'zweiteflotte', abschnitt: 'Anfang', name: 'Zweite Flotte (offensiv oder defensiv)', art: 'tech', key: 'offensive_flotte', oder: ['defensive_flotte'] },
      { id: 'hektor20', abschnitt: 'Anfang', name: '20 Leichte Orbitalgeschütze', art: 'einheit', typ: 'hektor', anzahl: 20 },
      { id: 'tiefe_m', abschnitt: 'Ausbau', name: 'Tiefe Metallmine', art: 'tech', key: 'tiefe_metallmine' },
      { id: 'tiefe_k', abschnitt: 'Ausbau', name: 'Tiefe Kristallmine', art: 'tech', key: 'tiefe_kristallmine' },
      { id: 'station', abschnitt: 'Ausbau', name: 'Raumstation', art: 'tech', key: 'raumstation' },
      { id: 'raumwerften', abschnitt: 'Ausbau', name: 'Raumwerften', art: 'tech', key: 'raumwerften' },
      { id: 'fregatten10', abschnitt: 'Ausbau', name: '10 Fregatten', art: 'einheit', typ: 'jason', anzahl: 10 },
      { id: 'kaper50', abschnitt: 'Ausbau', name: '50 Kaperschiffe', art: 'einheit', typ: 'autolykos', anzahl: 50 },
      { id: 'auto_m', abschnitt: 'Meilenstein', name: 'Automatische Metallmine', art: 'tech', key: 'automatische_metallmine', gross: true },
      { id: 'auto_k', abschnitt: 'Meilenstein', name: 'Automatische Kristallmine', art: 'tech', key: 'automatische_kristallmine', gross: true },
      { id: 'geschuetze', abschnitt: 'Meilenstein', name: 'Alle Geschütztypen gebaut', art: 'alle', liste: ['achilles', 'hektor', 'perseus', 'theseus', 'herakles'], gross: true },
      { id: 'nano', abschnitt: 'Meilenstein', name: 'Nanofabriken', art: 'tech', key: 'nanofabriken', gross: true },
      { id: 'maktol', abschnitt: 'Meilenstein', name: "Mak'Tol Werften", art: 'tech', key: 'maktol_werften', gross: true },
      { id: 'schiffe', abschnitt: 'Meilenstein', name: 'Alle Schiffstypen gebaut', art: 'alle', liste: ['ikarus', 'ajax', 'jason', 'odysseus', 'leonidas', 'prometheus', 'atlas', 'agamemnon', 'patroklos', 'autolykos'], gross: true },
    ],
    // [N] Expeditionen (Nuter, 04.12.2026): Brücke für die Anfangsbauzeit, sie bringen Schiffe.
    // Freigeschaltet durch das Artefakt „Sternentor“, gefunden scheinbar zufällig nach der ersten Metallmine.
    // Mehr gleichzeitige Expeditionen durch zusätzlich eingestellte Teams. Alle Zahlen [PLATZHALTER].
    STERNENTOR_FUND_TICKS: [2, 12], // [PLATZHALTER] so viele Ticks nach der ersten Metallmine
    EXP_TEAMS: ['Aurora', 'Boreas', 'Cygnus'], // [N] höchstens 3 Teams; Namen [Lesart]
    EXP_TEAM_TAGE: 1, // [N] ein Team kostet eine Tagesproduktion (Metall und Kristall je Tick × 96, nach Steuer)
    // [N] Dauer: nah 1 Std, mittel 6 Std, fern 12 Std (hin und zurück).
    // [N] Alle Schiffstypen sind findbar, je höherwertiger, desto seltener.
    // [Lesart] Chance je Typ ∝ (1 / Stückpreis) ^ selten; weiter weg = kleinerer Exponent = teure Typen öfter,
    //          und mehr Wert. Werte [PLATZHALTER].
    EXP_ZIELE: {
      nah: { name: 'Nah', dauer: 4, wert: 30000, selten: 1.5, fundChance: 0.05 },
      mittel: { name: 'Mittel', dauer: 24, wert: 150000, selten: 1.0, fundChance: 0.10 },
      fern: { name: 'Fern', dauer: 48, wert: 400000, selten: 0.6, fundChance: 0.20 },
    },
    // [N] Das Risiko für die Begleitflotte hängt von der Höhe der Belohnung ab.
    // [Lesart] Höchstverlust je Typ = EXP_RISIKO × Fundwert / Wert der Begleitflotte, höchstens EXP_RISIKO_MAX;
    //          der tatsächliche Verlust liegt zufällig zwischen 0 und diesem Höchstwert.
    EXP_RISIKO: 0.5, // [PLATZHALTER]
    EXP_RISIKO_MAX: 0.5, // [PLATZHALTER]
    // [N] Der Ertrag steigt dynamisch bis zu einer Grenze (Grenze noch offen).
    // [Lesart] Faktor = 1 + eigene Punkte / EXP_PUNKTE_JE_PLUS, höchstens EXP_GRENZE.
    EXP_PUNKTE_JE_PLUS: 5000000, // [PLATZHALTER]
    EXP_GRENZE: 3, // [PLATZHALTER] Grenze noch offen
    // [N] Umkämpfte Fundorte (Wrackfeld, verlassene Flotte), für alle sichtbar, 2 Std lang. Wer zuerst da ist, holt sie.
    FUNDORT_WERT_FAKTOR: 3, // [PLATZHALTER] Fundort = so viel mal der Wert eines normalen Funds dieses Ziels
    FUNDORT_OFFEN: 8, // [N] 2 Std sichtbar
    FUNDORT_FLUG: 4, // [Lesart] 1 Std Flug hin, 1 Std zurück, gleich für alle Fundorte [PLATZHALTER]
    GALAXIE_NAME_MIN: 3, GALAXIE_NAME_MAX: 30, // [Lesart]
    // [N] Sabotage (Nuter, 04.12.2026): Agenten-Sabotage auf Spieler, Galaxie und Allianz, Abwehr durch Forschung,
    // ein gescheiterter Versuch wird entdeckt und zeigt dem Opfer den Täter. Alle Zahlen [PLATZHALTER].
    SABOTAGE: {
      mine: { ebene: 'spieler', name: 'Minenstörung', text: 'Die Metall- oder Kristallförderung des Opfers fällt aus.', dauer: 8, kosten: 20000 },
      scanner: { ebene: 'spieler', name: 'Scannerblendung', text: 'Scanverstärker und Scanblocker des Opfers wirken nicht.', dauer: 8, kosten: 20000 },
      lagebild: { ebene: 'galaxie', name: 'Lagebild stören', text: 'Taktikzentrum und Operationszentrale der Galaxie sind blind.', dauer: 8, kosten: 50000 },
      kommando: { ebene: 'galaxie', name: 'Kommandozentrale schwächen', text: 'Der Roboterschutz der Galaxie sinkt um die Hälfte.', dauer: 8, kosten: 50000, schutzFaktor: 0.5 },
      funk: { ebene: 'galaxie', name: 'Funkstille', text: 'Die Subraum-Relaisstation fällt aus.', dauer: 12, kosten: 40000 },
      kasse: { ebene: 'allianz', name: 'Kasse anzapfen', text: 'Ein kleiner Teil der Allianzkasse wird gestohlen.', dauer: 0, kosten: 80000, anteil: 0.05, max: 200000 },
      propaganda: { ebene: 'allianz', name: 'Propaganda-Fälschung', text: 'Die Infoseite der Allianz zeigt zeitweise falsche Angaben.', dauer: 24, kosten: 40000 },
    },
    SABOTAGE_CHANCE: 0.6, // [PLATZHALTER] Grundchance auf Erfolg
    SABOTAGE_ABWEHR_STOERFELDER: 0.3, // [PLATZHALTER] so viel weniger Chance, wenn das Opfer die Störfelder erforscht hat (Galaxie/Allianz: Anteil der Mitglieder)
    SABOTAGE_MIN_CHANCE: 0.1, // [PLATZHALTER]
    SABOTAGE_PAUSE: 8, // [PLATZHALTER] Ticks zwischen zwei Sabotagen eines Spielers

    // ---------------------------------------------------------------
    // Wirtschaft
    // ---------------------------------------------------------------
    // Grundförderung und Minen: siehe spiel/techbaum.js (FOERDERUNG)
    ERTRAG_JE_ROBOTER: 50, // [GN] +50 Rohstoffe je Tick je Extraktor/Bergbauroboter

    // Kosten Bergbauroboter. [N] Grundpreis steigt mit dem globalen Durchschnitt,
    // jedes eigene Stück prozentual teurer, Rabatt für Neulinge, keine Obergrenze.
    // Die konkrete Formel ist offen. Prototyp-Formel:
    //   Preis = GRUNDPREIS × (1 + GLOBAL_FAKTOR × globaler Durchschnitt)
    //                      × (1 + EIGEN_PROZENT/100) ^ eigene Anzahl
    //                      × (1 − Neulingsrabatt, solange Neuling)
    ROBOTER_GRUNDPREIS: 1000, // [PLATZHALTER] in Metall
    ROBOTER_GLOBAL_FAKTOR: 0.01, // [PLATZHALTER]
    ROBOTER_EIGEN_PROZENT: 0.2, // [N] 0,2 % je eigenem Roboter (Nuter, 04.12.2026; vorher Platzhalter 2 %)
    NEULING_RABATT_PROZENT: 50, // [PLATZHALTER]
    NEULING_DAUER_TICKS: 96 * 7, // [PLATZHALTER] (7 Tage)

    // Ehre [N]: Kampfwährung. Roboter kosten bis zu einer Grenze nur Metall,
    // danach zusätzlich Ehre. Ehre gibt es für zerstörte gegnerische Flotte und
    // Verteidigung und für erfolgreiche Verteidigungen. Mengen offen.
    EHRE_AB_ROBOTER: 2000, // [N] ab dem 2.001. eigenen Roboter (beide Sorten zusammen)
    EHRE_JE_ROBOTER: 10, // [PLATZHALTER] Ehre je Roboter über der Grenze
    EHRE_JE_ZERSTOERT: 1 / 1000, // [PLATZHALTER] Ehre je Rohstoff Wert der zerstörten Einheiten
    EHRE_ERFOLGREICHE_VERTEIDIGUNG: 100, // [PLATZHALTER] je abgewehrtem Angriff

    // ---------------------------------------------------------------
    // Kapern
    // ---------------------------------------------------------------
    // [N] Pro Kampftick ein dynamischer Prozentsatz, etwa 2 bis 5 %.
    // Formel offen, deshalb fester Platzhalter.
    KAPER_PROZENT_JE_TICK: 3, // [PLATZHALTER]
    // [N] Die ersten 200 Bergbauroboter insgesamt (Metall + Kristall) sind vor Kapern geschützt.
    GESCHUETZTE_ROBOTER: 200, // [N] (ersetzt GN: 9 je Sorte)

    // ---------------------------------------------------------------
    // Flugzeiten in Ticks (GN-Minuten / 15)
    // ---------------------------------------------------------------
    FLUG_ANGRIFF: 30, // [GN] 450 min
    OP_ANGRIFF: 6, // [N] Angreifer bleiben höchstens 6 Ticks im Orbit, dann automatischer Rückzug (GN: 5 Ticks = 75 min)
    FLUG_VERT_GALAXIE: 18, // [GN] 270 min (eigene Galaxie/Allianz)
    OP_VERT_GALAXIE: 20, // [GN] 300 min
    FLUG_VERT_SONST: 27, // [GN] 405 min
    OP_VERT_SONST: 11, // [GN] 165 min
    // [N] Bei Verteidigung wählt der Spieler, wie lange verteidigt wird: bis zu 24 Stunden.
    //     Die beiden OP_VERT-Werte oben sind nur noch die Vorauswahl.
    VERT_DAUER_MAX: 96, // [N] 24 Std = 96 Ticks
    // [N] Die verteidigende Flotte feuert 1 Tick vor Ankunft (erste Salve).
    VORFEUER_FLOTTE: 0.1, // [N] 10 % der Schusskraft der Flotte
    ORBITKAMPF_ANTEIL: 0.9, // [N] ab mehr als 90 % der Angreiferflotte im Orbitkampf kein Vorfeuer gegen weitere Wellen
    TRAEGER_KAPAZITAET: 100,
    JAEGER_KAPERN: 0.2, // [N] Verteidiger kapert 20 % der zurückgelassenen Jäger/Bomber des Angreifers // [GN] 100 Jäger/Bomber je Träger

    // ---------------------------------------------------------------
    // Grenzen [N bestätigt: GN-Grenzen vorerst übernommen]
    // ---------------------------------------------------------------
    ANGRIFFSGRENZE: 1 / 4, // [GN] Ziel muss mind. 1/4 der eigenen Punkte haben
    ANGRIFFSGRENZE_GEMEINSAM: 1 / 6, // [GN] mehrere Angreifer zusammen: Ziel mind. 1/6 ihrer Punkte (im Prototyp nur bei Test-Angriffen der Bots geprüft)
    VERTEIDIGUNGSGRENZE: 1 / 12, // [GN] entfällt in der eigenen Galaxie

    // ---------------------------------------------------------------
    // Punkte [GN]
    // ---------------------------------------------------------------
    PUNKTE_JE_ROBOTER: 15000, // [GN] Extraktor = 15.000 Punkte
    PUNKTE_ROHSTOFF_ANTEIL: 0.1, // [GN] 10 % des Guthabens

    // ---------------------------------------------------------------
    // Reparatur [GN] (Entscheidung Punkt 4 setzt sie voraus)
    // ---------------------------------------------------------------
    REPARATUR_AB_TICKS: [10, 20], // [GN] 10 bis 20 Ticks nach dem letzten Kampftick
    REPARATUR_GESCHUETZE: 0.8, // [N] 80 % der zerstörten Geschütze
    REPARATUR_SCHIFFE: 0.3, // [N] 30 % der zerstörten Schiffe

    BERGUNG_OPFER: 0.4, // [PLATZHALTER, GN] Trümmerfeld = 40 % des Werts der zerstörten Angreiferschiffe
    TRUEMMER_ANGEGRIFFENER: 0.6, // [N] Angegriffener 60 %, helfende Verteidiger teilen sich 40 %

    // ---------------------------------------------------------------
    // NPCs [N: leichte NPC-Bots von GN übernehmen]
    // ---------------------------------------------------------------
    NPC_BAU_INTERVALL: 8, // [PLATZHALTER] GN: "mindestens einmal täglich, meist öfter"
    NPC_VERTEIDIGUNG_ANTEIL: [0.2, 0.6], // [PLATZHALTER] zufälliger Teil der Flotte
    // ---------------------------------------------------------------
    // Aufklärung: Scans, Scanverstärker, Scanblocker
    // ---------------------------------------------------------------
    SCAN_HISTORIE: 10, // [N] je Spieler und Scanart werden die letzten 10 Scans automatisch gespeichert
    SCAN_KOSTEN: { sektor: 2000, einheiten: 4000, geschuetz: 4000, militaer: 8000, nachrichten: 8000 }, // [GN] Kristall je Scan
    VERSTAERKER_KOSTEN: { metall: 500, kristall: 1000 }, // [PLATZHALTER] je Scanverstärker
    BLOCKER_KOSTEN: { metall: 500, kristall: 1000 }, // [PLATZHALTER] je Scanblocker
    ALLIANZ_SV_KOSTEN: { metall: 2000, kristall: 5000 }, // [GN] je Allianzscanverstärker (GN-Screenshot Allianzscannerverwaltung)
    ALLIANZ_MAX_SCANNER: 6, // [GN] Die Allianz kann bis zu 6 Scanner ernennen
    RANGLISTE_ALLIANZ_MIN: 4, // [GN] Allianzliste zeigt Allianzen mit 4 oder mehr Mitgliedern
    // [N] Genauigkeit = (V − B) / V, linear. Ab B ≥ V scheitert der Scan (Spielkonzept 2.7).
    NPC_BLOCKER_ANTEIL: 0.05, // [PLATZHALTER] Teil des NPC-Budgets für Scanblocker (GN: Vorlagen enthalten Scanblocker)

    // Nur zum Testen [PLATZHALTER]: NPCs starten mit einem zufälligen Vorsprung von
    // 0 bis 5 Tagen Einkommen, damit die Galaxien unterschiedlich große Ziele haben.
    NPC_VORSPRUNG_TAGE: [0, 5],
    // ---------------------------------------------------------------
    // Seltene Galaxien [N]: Capture-the-Flag um Boni. Alle Zahlen hier [PLATZHALTER],
    // solange Nuter sie nicht festgelegt hat.
    // ---------------------------------------------------------------
    SELTEN: [ // Name und Bonus je seltener Galaxie [PLATZHALTER]
      { name: 'Aurora-Nebel', bonus: 'produktion' },
      { name: 'Kristallriff', bonus: 'roboterpreis' },
      { name: 'Sprungtor', bonus: 'flugzeit' },
      { name: 'Schattenwolke', bonus: 'scan' },
      { name: 'Sternenschmiede', bonus: 'reparatur' },
      { name: 'Heldengrab', bonus: 'ehre' },
    ],
    // Boni [N: Arten]; Stärke [PLATZHALTER]. Mehrere gleiche Boni addieren sich [Lesart].
    BONI: {
      produktion: { name: 'Mehr Produktion', wert: 0.10, text: '+10 % Ertrag aus Minen und Robotern' },
      roboterpreis: { name: 'Billigere Roboter', wert: 0.10, text: 'Roboter 10 % billiger' },
      flugzeit: { name: 'Kürzere Flüge', wert: 0.10, text: 'Flugzeiten 10 % kürzer' },
      scan: { name: 'Stärkerer Scanschutz', wert: 0.10, text: '+10 % Scanblocker' },
      reparatur: { name: 'Schnellere Reparatur', wert: 0.10, text: '+10 Prozentpunkte Reparatur' },
      ehre: { name: 'Mehr Ehre', wert: 0.10, text: '+10 % Ehre' },
    },
    SELTEN_BONUS_DAUER: 96, // [N] Standardbonus 24 Std = 96 Ticks; danach verschwindet die Galaxie
    SELTEN_OFFEN: 96, // [N] Startwert: ohne Eroberung bleibt sie bis zu 24 Std offen
    OP_ANGRIFF_SELTEN: 24, // [N] An Bonusgalaxien bleiben Angreifer länger im Orbit; Dauer [PLATZHALTER] 6 Std
    SELTEN_HALTEN: 8, // [N] Startwert: erobert nach 8 Ticks (2 Std) ohne Gegner im Orbit
    SELTEN_JE_10_GALAXIEN_PRO_TAG: 1, // [N] Startwert: etwa 1 Bonusgalaxie pro Tag je 10 Galaxien
    TICKS_PRO_TAG: 96, // 24 Std × 4 Ticks
    SELTEN_DAUERHAFT_CHANCE: 0.01, // [N] 1 % Chance je Eroberung: Bonus bis Rundenende
    SELTEN_GARNISON: { hektor: 150, achilles: 150, theseus: 30 }, // [PLATZHALTER] neutrale Wache am Anfang
    POSTEN_EINHEITEN: ['achilles', 'hektor', 'perseus', 'theseus', 'herakles'], // [Lesart] Posten = Geschütze

    // ---------------------------------------------------------------
    // Galaxie- und Allianzgebäude [N: müssen rein; Namen und Wirkung GN/Konzept].
    // Kosten und Bauzeiten [PLATZHALTER]. Freischaltung schrittweise [GN].
    // ---------------------------------------------------------------
    GALAXIE_GEBAEUDE: {
      kommandozentrale: { name: 'Kommandozentrale', stufen: 10, kosten: { metall: 100000, kristall: 100000 }, bauzeit: 8, quelle: 'Konzept 2.5',
        text: 'Schützt je Stufe 1 % der Bergbauroboter jedes Mitglieds vor Kapern (Stufe 10 = 10 %).' },
      taktikzentrum: { name: 'Taktikzentrum', stufen: 1, braucht: 'kommandozentrale', kosten: { metall: 200000, kristall: 200000 }, bauzeit: 12, quelle: 'GN',
        text: 'Zeigt, wo die Schiffe der Mitglieder sind, mit Flugzeit.' },
      operationszentrale: { name: 'Militärische Operationszentrale', stufen: 1, braucht: 'taktikzentrum', kosten: { metall: 300000, kristall: 300000 }, bauzeit: 16, quelle: 'GN',
        text: 'Zeigt alle ein- und ausgehenden Flotten der Mitglieder, auch Angriffe und Verteidigung, mit Restflugzeit.' },
      fuehrungssystem: { name: 'Militärisches Führungssystem', stufen: 1, braucht: 'operationszentrale', kosten: { metall: 400000, kristall: 400000 }, bauzeit: 20, quelle: 'GN',
        text: 'Zeigt Zahl und Aufstellung der Schiffe und Geschütze aller Mitglieder.' },
      relaisstation: { name: 'Subraum-Relaisstation', stufen: 1, braucht: 'kommandozentrale', kosten: { metall: 150000, kristall: 150000 }, bauzeit: 8, quelle: 'GN',
        text: 'Jedes Mitglied kann eine Nachricht an die ganze Galaxie schicken.' },
      datenbank: { name: 'Interstellare Datenbank', stufen: 1, braucht: 'relaisstation', kosten: { metall: 250000, kristall: 250000 }, bauzeit: 12, quelle: 'GN',
        text: 'Alle Scans der Mitglieder sind für die ganze Galaxie sichtbar.' },
    },
    ALLIANZ_GEBAEUDE: {
      kommunikation: { name: 'Allianz-Kommunikationsnetzwerk', stufen: 1, kosten: { metall: 300000, kristall: 300000 }, bauzeit: 12, quelle: 'GN',
        text: 'Die Allianzchefs können Nachrichten an alle Mitglieder der Allianz schicken.' },
      kommunikation_komplex: { name: 'Komplexes Kommunikationsnetzwerk', stufen: 1, braucht: 'kommunikation', kosten: { metall: 500000, kristall: 500000 }, bauzeit: 16, quelle: 'GN',
        text: 'Allianzforum und Allianzchat für alle Mitglieder.' },
      lagezentrum: { name: 'Allianz-Lagezentrum', stufen: 1, kosten: { metall: 400000, kristall: 400000 }, bauzeit: 16, quelle: 'N', // [N] (Nuter, 04.12.2026) Kosten und Bauzeit [PLATZHALTER]
        text: 'Zeigt Angriffe und Verteidigungen bei allen Galaxien der Allianz.' },
      propaganda: { name: 'Propagandazentrum', stufen: 1, kosten: { metall: 400000, kristall: 400000 }, bauzeit: 16, quelle: 'GN',
        text: 'Macht den Allianznamen für alle anklickbar (Infoseite). Voraussetzung für Diplomatie (kommt später).' },
    },
    ALLIANZ_MAX_GALAXIEN: 6, // [N] Konzept 2.2
    ALLIANZ_MAX_VERTRETER: 2, // [N] 3 Chefs = 1 Kommandant + 2 Vertreter
    AUFBAUHILFE: { galaxie: 0.8, allianz: 0.2 }, // [N] Konzept 2.6: bis 80 % Galaxiekasse + 20 % Allianzkasse

    // ---------------------------------------------------------------
    // Artefakte [N]: nach Kämpfen zu finden, zählen dauerhaft für den Finder.
    // Fünf Stufen [N], Wirkung kleine dauerhafte Boni wie bei Bonusgalaxien [N].
    // Alle Zahlen und Namen [PLATZHALTER].
    // ---------------------------------------------------------------
    ARTEFAKT_CHANCE: 0.10, // je Beteiligtem und beendetem Angriff [PLATZHALTER]
    ARTEFAKT_STUFEN: [
      { key: 'gewoehnlich', name: 'Gewöhnlich', farbe: '#C8D3E8', gewicht: 60, wert: 0.01 },
      { key: 'ungewoehnlich', name: 'Ungewöhnlich', farbe: '#6FD6A8', gewicht: 25, wert: 0.02 },
      { key: 'selten', name: 'Selten', farbe: '#4CC9F0', gewicht: 10, wert: 0.04 },
      { key: 'episch', name: 'Episch', farbe: '#C9B8F5', gewicht: 4, wert: 0.07 },
      { key: 'superselten', name: 'Super selten', farbe: '#F5C542', gewicht: 1, wert: 0.10 },
    ],
    ARTEFAKT_NAMEN: { produktion: 'Erzherz', roboterpreis: 'Zahnrad der Alten', flugzeit: 'Sternenkompass', scan: 'Schleierprisma', reparatur: 'Nanozelle', ehre: 'Heldenmedaille' },

    // ---------------------------------------------------------------
    // Flottenkommandant [N]: Erfahrung aus Kämpfen (Angriff und Verteidigung, mehr bei Siegen
    // und gemeinsamen Aktionen), je Level ein Fähigkeitspunkt, drei Zweige, nicht alles erreichbar.
    // Alle Zahlen [PLATZHALTER].
    // ---------------------------------------------------------------
    KOMMANDEUR_XP: { kampf: 10, sieg: 10, gemeinsam: 1.5 }, // je beendetem Angriff; gemeinsam = Faktor
    KOMMANDEUR_XP_LEVEL: 50, // Level L braucht 50 × L × (L+1) / 2 Erfahrung
    KOMMANDEUR_MAX_LEVEL: 15, // 15 Punkte, 30 Stufen insgesamt: man muss sich entscheiden
    KOMMANDEUR_ZWEIGE: {
      angriff: { name: 'Angriff', farbe: '#FF9F43', faehigkeiten: {
        feuerkraft: { name: 'Feuerkraft', wert: 0.02, max: 5, text: '+2 % Feuerkraft deiner Angriffsflotten je Stufe' },
        kapern: { name: 'Kaperung', wert: 0.05, max: 5, text: '+5 % mehr gekaperte Roboter je Stufe' } } },
      verteidigung: { name: 'Verteidigung', farbe: '#4CC9F0', faehigkeiten: {
        geschuetze: { name: 'Geschütze', wert: 0.02, max: 5, text: '+2 % Feuerkraft deiner Geschütze je Stufe' },
        reparatur: { name: 'Reparatur', wert: 0.02, max: 5, text: '+2 Prozentpunkte Reparatur je Stufe' } } },
      wirtschaft: { name: 'Wirtschaft', farbe: '#6FD6A8', faehigkeiten: {
        produktion: { name: 'Produktion', wert: 0.01, max: 5, text: '+1 % Ertrag aus Minen und Robotern je Stufe' },
        roboterpreis: { name: 'Roboterpreis', wert: 0.01, max: 5, text: 'Roboter 1 % billiger je Stufe' } } },
    },

    // Nur Testbetrieb [N]: NPC-Gruppen greifen gemeinsam an (echtes Spiel: NPCs greifen nie an).
    TEST_ANGRIFF_INTERVALL: 12, // [PLATZHALTER] alle 12 Ticks (3 Std) eine neue Angriffswelle
    TEST_ANGRIFF_GRUPPE: [2, 4], // [PLATZHALTER] so viele NPCs fliegen gemeinsam
    TEST_ANGRIFF_ANTEIL: [0.3, 0.7], // [PLATZHALTER] Teil ihrer Flotte
    TEST_ANGRIFF_START_WELLEN: [4, 12, 22], // [PLATZHALTER] beim Start schon unterwegs, Ankunft in so vielen Ticks
    NPC_VORLAGEN: [
      // [PLATZHALTER] GN hat "mehrere Dutzend Vorlagen", Inhalt unbekannt.
      // Anteil der Ausgaben je Einheit, Rest geht in Bergbauroboter.
      { name: 'Bunker', roboter: 0.3, einheiten: { hektor: 0.3, achilles: 0.2, theseus: 0.1, patroklos: 0.1 } },
      { name: 'Flotte', roboter: 0.3, einheiten: { jason: 0.2, odysseus: 0.2, leonidas: 0.1, patroklos: 0.2 } },
      { name: 'Gemischt', roboter: 0.4, einheiten: { hektor: 0.2, perseus: 0.1, ikarus: 0.1, atlas: 0.05, patroklos: 0.15 } },
    ],
  };

  // -----------------------------------------------------------------
  // Einheiten. Namen [N] (Entscheidungen Punkt 3), Kampfwerte [GN].
  // kosten: [PLATZHALTER], außer wo [GN] steht (Punkte = Anschaffungspreis).
  // bauzeit in Ticks: [PLATZHALTER]
  // ziele: [Zieltyp, Abschüsse je Einheit je Tick, Feuerverteilung in %] [GN]
  // vorfeuer: Wirksamkeit 3 / 2 / 1 Tick(s) vor Ankunft.
  //   [N] Die GN-Zuordnung wird einen Tick nach vorne gerückt.
  //   [Lesart] Die GN-Stufen bleiben, 1 Tick vorher gilt die volle Wirkung, die
  //   GN erst bei Ankunft hatte. Herakles 20/60/100 %, Troja 25/50/100 %,
  //   Perseus und Theseus 0/50/100 %.
  // -----------------------------------------------------------------
  const E = {
    // ---------------- Geschütze ----------------
    achilles: { name: 'Achilles', art: 'Abfangjäger', gn: 'Horus', geschuetz: true,
      kosten: { metall: 1500, kristall: 1500 }, bauzeit: 4,
      ziele: [['odysseus', 0.0114, 40], ['autolykos', 0.32, 60]] },
    hektor: { name: 'Hektor', art: 'Leichtes Orbitalgeschütz', gn: 'Rubium', geschuetz: true,
      kosten: { metall: 4000, kristall: 4000 }, kostenQuelle: '[GN] 8.000 Punkte, Aufteilung Platzhalter', bauzeit: 4,
      ziele: [['ikarus', 0.3, 60], ['autolykos', 1.28, 40]] },
    perseus: { name: 'Perseus', art: 'Leichtes Raumgeschütz', gn: 'Pulsar', geschuetz: true,
      kosten: { metall: 3000, kristall: 3000 }, bauzeit: 6,
      ziele: [['ajax', 1.2, 40], ['jason', 0.5334, 60]], vorfeuer: [0, 0.5, 1] },
    theseus: { name: 'Theseus', art: 'Mittleres Raumgeschütz', gn: 'Coon', geschuetz: true,
      kosten: { metall: 7500, kristall: 7500 }, bauzeit: 8,
      ziele: [['odysseus', 0.9143, 40], ['leonidas', 0.4267, 60]], vorfeuer: [0, 0.5, 1] },
    herakles: { name: 'Herakles', art: 'Schweres Raumgeschütz', gn: 'Centurion', geschuetz: true,
      kosten: { metall: 25000, kristall: 25000 }, bauzeit: 12,
      ziele: [['prometheus', 0.5, 50], ['atlas', 0.375, 50]], vorfeuer: [0.2, 0.6, 1] },
    troja: { name: 'Troja', art: 'Raumbasis', gn: 'Zitadelle', geschuetz: true, nurGalaxie: true,
      kosten: { metall: 250000, kristall: 250000 }, bauzeit: 48,
      ziele: [['agamemnon', 0.32, 60], ['autolykos', 125, 40]], vorfeuer: [0.25, 0.5, 1] },

    // ---------------- Schiffe ----------------
    ikarus: { name: 'Ikarus', art: 'Jäger', gn: 'Leo', traegerpflichtig: true,
      kosten: { metall: 2000, kristall: 2000 }, bauzeit: 4,
      ziele: [['troja', 0.005, 35], ['ajax', 0.4, 30], ['leonidas', 0.0263, 35]] },
    ajax: { name: 'Ajax', art: 'Bomber', gn: 'Aquilae', traegerpflichtig: true,
      kosten: { metall: 2000, kristall: 2000 }, bauzeit: 4,
      ziele: [['herakles', 0.008, 25], ['prometheus', 0.01, 25], ['atlas', 0.0075, 25], ['agamemnon', 0.004, 25]] },
    jason: { name: 'Jason', art: 'Fregatte', gn: 'Fornax',
      kosten: { metall: 7500, kristall: 7500 }, bauzeit: 8,
      ziele: [['achilles', 4.5, 60], ['ikarus', 0.9, 40]] },
    odysseus: { name: 'Odysseus', art: 'Zerstörer', gn: 'Draco',
      kosten: { metall: 15000, kristall: 15000 }, bauzeit: 10,
      ziele: [['hektor', 3.5, 60], ['jason', 1.2444, 40]] },
    leonidas: { name: 'Leonidas', art: 'Kreuzer', gn: 'Goron',
      kosten: { metall: 30000, kristall: 30000 }, bauzeit: 12,
      ziele: [['perseus', 2.0, 35], ['odysseus', 0.8571, 30], ['patroklos', 10.0, 35]] },
    prometheus: { name: 'Prometheus', art: 'Schlachtschiff', gn: 'Pentalin',
      kosten: { metall: 60000, kristall: 60000 }, bauzeit: 16,
      ziele: [['theseus', 1.0, 20], ['leonidas', 1.0666, 20], ['prometheus', 0.4, 20], ['atlas', 0.3019, 20], ['agamemnon', 0.16, 20]] },
    atlas: { name: 'Atlas', art: 'Träger', gn: 'Zenit', traeger: true,
      kosten: { metall: 25000, kristall: 25000 }, bauzeit: 12,
      ziele: [['autolykos', 25.0, 50], ['patroklos', 14.0, 50]] },
    agamemnon: { name: 'Agamemnon', art: 'Kommandoschiff', gn: 'Sculptor', einerJeFlotte: true,
      kosten: { metall: 250000, kristall: 250000 }, bauzeit: 48,
      ziele: [['troja', 0.5, 40], ['atlas', 1.2, 30], ['patroklos', 120.0, 30]] },
    patroklos: { name: 'Patroklos', art: 'Schutzschiff', gn: 'Cancri', schutz: true,
      kosten: { metall: 2500, kristall: 2500 }, bauzeit: 4,
      ziele: [] },
    autolykos: { name: 'Autolykos', art: 'Kaperschiff', gn: 'Cleptor', kaper: true,
      kosten: { metall: 1250, kristall: 1250 }, kostenQuelle: '[GN] 2.500 Punkte, Aufteilung Platzhalter', bauzeit: 4,
      ziele: [] },
  };

  CONFIG.EINHEITEN = E;
  CONFIG.GESCHUETZE = Object.keys(E).filter((k) => E[k].geschuetz);
  CONFIG.SCHIFFE = Object.keys(E).filter((k) => !E[k].geschuetz);
  CONFIG.REIHENFOLGE = Object.keys(E);

  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
  else root.CONFIG = CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
