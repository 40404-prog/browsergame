/*
 * TECHNOLOGIEBAUM: Gebäude (Konstruktion), Forschungen und Einheiten.
 *
 * Quelle: Nuters Screenshot des GN-Technologiebaums
 * (Projektdateien "GN Material/GN Technologiebaum.png"), 03.12.2026.
 * Farben im Bild: gelb = Gebäude, grau = Forschung, blau = Einheit.
 * Alle Pfeile und die 8 "oder" sind daraus abgeschrieben [GN].
 * Kosten und Bauzeiten: [PLATZHALTER], automatisch nach Tiefe im Baum berechnet
 * (siehe KOSTEN_STUFE unten).
 *
 * art: 'gebaeude' | 'forschung' | 'einheit'
 *      Einheiten (blau) werden nicht gebaut oder erforscht, sie sind frei,
 *      sobald alle Pfeile in sie hinein erfüllt sind.
 * braucht: Liste von Schlüsseln, die vorher fertig sein müssen
 * oder: Gruppenname; aus einer Gruppe kann nur EINES gewählt werden
 * gleich: dieselbe Sache wie ein anderer Eintrag (Scan steht doppelt im Baum)
 * wirkung: Text, was es im Prototyp bewirkt ("" = noch ohne Wirkung)
 */
(function (root) {
  const T = {
    // ---------------- Start, Rohstoffe ----------------
    koloniezentrum: { name: 'Koloniezentrum', art: 'gebaeude', braucht: [], start: true,
      wirkung: 'Grundförderung 500 Metall und 500 Kristall je Tick [GN-Text]' },
    bergbau: { name: 'Bergbau', art: 'forschung', braucht: ['koloniezentrum'], wirkung: 'Schaltet Minen frei' },
    kristallmine: { name: 'Kristallmine', art: 'gebaeude', braucht: ['bergbau'], wirkung: 'Kristall-Förderung 1.000 je Tick [GN-Text]' },
    metallmine: { name: 'Metallmine', art: 'gebaeude', braucht: ['bergbau'], wirkung: 'Metall-Förderung 1.000 je Tick [GN-Text]' },
    zweite_kristallmine: { name: 'Zweite Kristallmine', art: 'gebaeude', braucht: ['kristallmine'], wirkung: 'Kristall-Förderung 2.000 je Tick [GN-Text]' },
    zweite_metallmine: { name: 'Zweite Metallmine', art: 'gebaeude', braucht: ['metallmine'], wirkung: 'Metall-Förderung 2.000 je Tick [GN-Text]' },
    robotik: { name: 'Robotik', art: 'forschung', braucht: ['kristallmine', 'metallmine'], wirkung: '' },
    tiefe_kristallmine: { name: 'Tiefe Kristallmine', art: 'gebaeude', braucht: ['robotik'], wirkung: 'Kristall-Förderung 4.000 je Tick [GN-Text]' },
    tiefe_metallmine: { name: 'Tiefe Metallmine', art: 'gebaeude', braucht: ['robotik'], wirkung: 'Metall-Förderung 4.000 je Tick [GN-Text]' },
    fortgeschrittene_robotik: { name: 'Fortgeschrittene Robotik', art: 'forschung', braucht: ['tiefe_kristallmine', 'tiefe_metallmine'], wirkung: '' },
    automatische_kristallmine: { name: 'Automatische Kristallmine', art: 'gebaeude', braucht: ['fortgeschrittene_robotik'], wirkung: 'Kristall-Förderung 10.000 je Tick [GN-Text]' },
    automatische_metallmine: { name: 'Automatische Metallmine', art: 'gebaeude', braucht: ['fortgeschrittene_robotik'], wirkung: 'Metall-Förderung 10.000 je Tick [GN-Text]' },
    bergungstechnologie: { name: 'Bergungstechnologie', art: 'forschung', braucht: ['fortgeschrittene_robotik'],
      wirkung: 'Bergung: 40 % des Werts der zerstörten Angreiferschiffe [GN]' },
    bergbaulaser: { name: 'Bergbaulaser', art: 'forschung', braucht: ['bergbau'], wirkung: '' },
    extraktoren: { name: 'Extraktoren', art: 'einheit', braucht: ['bergbaulaser', 'observatorium'], wirkung: 'Bergbauroboter kaufbar' },

    // ---------------- Raumfahrt und Flotte ----------------
    raumfahrt: { name: 'Raumfahrt', art: 'forschung', braucht: ['koloniezentrum'], wirkung: '' },
    marineakademie: { name: 'Marineakademie', art: 'gebaeude', braucht: ['raumfahrt'], wirkung: 'Erste Flotte: Angriff und Verteidigung [GN]' },
    offensive_flotte: { name: 'Offensive Flotte', art: 'gebaeude', braucht: ['marineakademie'], oder: 'zweite_flotte',
      wirkung: 'Zweite Flotte, nur Angriff [GN]' },
    defensive_flotte: { name: 'Defensive Flotte', art: 'gebaeude', braucht: ['marineakademie'], oder: 'zweite_flotte',
      wirkung: 'Zweite Flotte, nur Verteidigung [GN]' },
    planetare_werften: { name: 'Planetare Werften', art: 'gebaeude', braucht: ['raumfahrt'], wirkung: '' },
    achilles: { name: 'Abfangjäger', art: 'einheit', braucht: ['planetare_werften'], einheit: 'achilles', wirkung: 'Achilles baubar' },
    wiederverwendbare_traeger: { name: 'Wiederverwendbare Trägersysteme', art: 'forschung', braucht: ['planetare_werften'], wirkung: '' },
    hektor: { name: 'Leichtes Orbitalgeschütz', art: 'einheit', braucht: ['wiederverwendbare_traeger'], einheit: 'hektor', wirkung: 'Hektor baubar' },

    // ---------------- Aufklärung ----------------
    observatorium: { name: 'Observatorium', art: 'gebaeude', braucht: ['wiederverwendbare_traeger'], wirkung: '' },
    stoerfelder: { name: 'Optoelektrische Störfelder', art: 'forschung', braucht: ['observatorium'], wirkung: 'Scanblocker baubar [Lesart nach dem Namen]' },
    ortungssystem: { name: 'Intergalaktisches Ortungssystem', art: 'gebaeude', braucht: ['observatorium'], wirkung: '' },
    sektorscan: { name: 'Sektorscan', art: 'forschung', braucht: ['observatorium'], wirkung: 'Sektorscan und Scanverstärker [GN/Lesart]' },
    einheitenscan: { name: 'Einheitenscan', art: 'forschung', braucht: ['sektorscan'], oder: 'scan_1', wirkung: 'Einheitenscan: Typ und Anzahl der Schiffe [GN]' },
    geschuetzscan: { name: 'Geschützscan', art: 'forschung', braucht: ['sektorscan'], oder: 'scan_1', wirkung: 'Geschützscan: Typ und Anzahl der Geschütze [GN]' },
    geschuetzscan_2: { name: 'Geschützscan', art: 'forschung', braucht: ['einheitenscan'], oder: 'scan_e', gleich: 'geschuetzscan', wirkung: '' },
    militaerscan: { name: 'Militärscan', art: 'forschung', braucht: ['einheitenscan'], oder: 'scan_e', wirkung: 'Militärscan: Zusammenstellung der Flotten [GN]' },
    erw_militaerscan: { name: 'Erweiterter Militärscan', art: 'forschung', braucht: ['militaerscan'], wirkung: 'Militärscan zeigt auch, wo die Flotten sind [GN]' },
    nachrichtenscan: { name: 'Nachrichtenscan', art: 'forschung', braucht: ['geschuetzscan'], oder: 'scan_g', wirkung: 'Nachrichtenscan: Nachrichten des Ziels [GN]' },
    einheitenscan_2: { name: 'Einheitenscan', art: 'forschung', braucht: ['geschuetzscan'], oder: 'scan_g', gleich: 'einheitenscan', wirkung: '' },
    erw_nachrichtenscan: { name: 'Erweiterter Nachrichtenscan', art: 'forschung', braucht: ['nachrichtenscan'], wirkung: '' },

    // ---------------- Raumstation, Handel ----------------
    raumstation: { name: 'Raumstation', art: 'gebaeude', braucht: ['wiederverwendbare_traeger'], wirkung: '' },
    raumhafen: { name: 'Raumhafen', art: 'gebaeude', braucht: ['raumstation'], wirkung: '' },
    interstellarer_handel: { name: 'Interstellarer Handel', art: 'forschung', braucht: ['raumhafen'], wirkung: '' },
    handelsplatz: { name: 'Handelsplatz', art: 'gebaeude', braucht: ['raumhafen', 'interstellarer_handel'], wirkung: '' },
    planetarer_schild: { name: 'Planetarer Schild', art: 'gebaeude', braucht: ['raumstation'], aus: true,
      wirkung: 'Nicht im Spiel (Entscheidung Punkt 12: erstmal ohne)' },
    casino: { name: 'Casino', art: 'gebaeude', braucht: ['raumstation'], wirkung: '' },
    hangar: { name: 'Hangar', art: 'gebaeude', braucht: ['bergungstechnologie', 'raumstation'], wirkung: '' },
    reparaturdock: { name: 'Reparaturdock', art: 'gebaeude', braucht: ['bergungstechnologie', 'raumstation'], wirkung: '' },

    // ---------------- Werften, Kapern, Schutz ----------------
    raumwerften: { name: 'Raumwerften', art: 'gebaeude', braucht: ['raumstation'], wirkung: 'Bau von Schiffen' },
    waffenfabriken: { name: 'Waffenfabriken', art: 'gebaeude', braucht: ['raumstation'], wirkung: '' },
    antriebsfabriken: { name: 'Raumantriebsfabriken', art: 'gebaeude', braucht: ['raumstation'], wirkung: '' },
    traktorstrahl: { name: 'Traktorstrahl', art: 'forschung', braucht: ['waffenfabriken'], wirkung: '' },
    autolykos: { name: 'Kaperschiff', art: 'einheit', braucht: ['raumwerften', 'traktorstrahl'], einheit: 'autolykos', wirkung: 'Autolykos baubar' },
    longsteen_feld: { name: 'Longsteen Feld', art: 'forschung', braucht: ['autolykos'], wirkung: '' },
    patroklos: { name: 'Schutzschiff', art: 'einheit', braucht: ['longsteen_feld'], einheit: 'patroklos', wirkung: 'Patroklos baubar' },

    // ---------------- Antriebe ----------------
    ionenantrieb: { name: 'Ionenantrieb', art: 'forschung', braucht: ['raumwerften', 'antriebsfabriken'], wirkung: '' },
    protonenantrieb: { name: 'Protonenantrieb', art: 'forschung', braucht: ['ionenantrieb'], wirkung: '' },
    fusionsantrieb: { name: 'Fusionsantrieb', art: 'forschung', braucht: ['protonenantrieb'], wirkung: '' },
    nanofabriken: { name: 'Nanofabriken', art: 'gebaeude', braucht: ['fusionsantrieb'], wirkung: '' },
    maktol_werften: { name: "Mak'Tol Werften", art: 'gebaeude', braucht: ['nanofabriken'], wirkung: '' },
    antimaterieantrieb: { name: 'Antimaterieantrieb', art: 'forschung', braucht: ['maktol_werften'], wirkung: '' },
    kristalline_ki: { name: 'Kristalline KI', art: 'forschung', braucht: ['nanofabriken'], wirkung: '' },

    // ---------------- Waffen ----------------
    kinetische_raketen: { name: 'Kinetische Raketen', art: 'forschung', braucht: ['waffenfabriken'], wirkung: '' },
    protonentorpedos: { name: 'Protonentorpedos', art: 'forschung', braucht: ['kinetische_raketen'], wirkung: '' },
    plasmawerfer: { name: 'Plasmawerfer', art: 'forschung', braucht: ['protonentorpedos'], wirkung: '' },
    plasmabomben: { name: 'Plasmabomben', art: 'forschung', braucht: ['plasmawerfer'], wirkung: '' },
    fusionstorpedos: { name: 'Fusionstorpedos', art: 'forschung', braucht: ['plasmabomben'], wirkung: '' },
    quantumkanone: { name: 'Quantumrotationskanone', art: 'forschung', braucht: ['fusionstorpedos'], wirkung: '' },
    antimaterietorpedos: { name: 'Antimaterietorpedos', art: 'forschung', braucht: ['quantumkanone'], wirkung: '' },
    artilleriesysteme: { name: 'Artilleriesysteme', art: 'forschung', braucht: ['waffenfabriken'], wirkung: '' },
    protonenlaserartillerie: { name: 'Protonenlaserartillerie', art: 'forschung', braucht: ['artilleriesysteme'], wirkung: '' },
    fluxpartikelartillerie: { name: 'Fluxpartikelartillerie', art: 'forschung', braucht: ['protonenlaserartillerie'], wirkung: '' },
    positronenlaserartillerie: { name: 'Positronenlaserartillerie', art: 'forschung', braucht: ['fluxpartikelartillerie'], wirkung: '' },
    laserphalanx: { name: 'Laserphalanx', art: 'forschung', braucht: ['positronenlaserartillerie'], wirkung: '' },

    // ---------------- Einheiten (blau) ----------------
    jason: { name: 'Fregatte', art: 'einheit', braucht: ['ionenantrieb', 'kinetische_raketen'], einheit: 'jason', wirkung: 'Jason baubar' },
    odysseus: { name: 'Zerstörer', art: 'einheit', braucht: ['protonenantrieb', 'protonentorpedos'], einheit: 'odysseus', wirkung: 'Odysseus baubar' },
    perseus: { name: 'Leichtes Raumgeschütz', art: 'einheit', braucht: ['protonenantrieb', 'protonenlaserartillerie'], einheit: 'perseus', wirkung: 'Perseus baubar' },
    ikarus: { name: 'Jäger', art: 'einheit', braucht: ['nanofabriken', 'plasmawerfer'], einheit: 'ikarus', wirkung: 'Ikarus baubar' },
    ajax: { name: 'Bomber', art: 'einheit', braucht: ['nanofabriken', 'plasmabomben'], einheit: 'ajax', wirkung: 'Ajax baubar' },
    leonidas: { name: 'Kreuzer', art: 'einheit', braucht: ['nanofabriken', 'fusionstorpedos'], einheit: 'leonidas', wirkung: 'Leonidas baubar' },
    theseus: { name: 'Mittleres Raumgeschütz', art: 'einheit', braucht: ['nanofabriken', 'fluxpartikelartillerie'], einheit: 'theseus', wirkung: 'Theseus baubar' },
    atlas: { name: 'Träger', art: 'einheit', braucht: ['maktol_werften', 'quantumkanone'], einheit: 'atlas', wirkung: 'Atlas baubar' },
    herakles: { name: 'Schweres Raumgeschütz', art: 'einheit', braucht: ['antimaterieantrieb', 'positronenlaserartillerie'], einheit: 'herakles', wirkung: 'Herakles baubar' },
    troja: { name: 'Raumbasis', art: 'einheit', braucht: ['antimaterieantrieb', 'laserphalanx'], einheit: 'troja',
      wirkung: 'Troja – baut nur Galaxie/Allianz (Entscheidung Punkt 18; Meta gestrichen)' },
    prometheus: { name: 'Schlachter', art: 'einheit', braucht: ['antimaterieantrieb', 'antimaterietorpedos'], einheit: 'prometheus', wirkung: 'Prometheus baubar' },
    agamemnon: { name: 'Kommandoschiff', art: 'einheit', braucht: ['antimaterieantrieb', 'antimaterietorpedos', 'kristalline_ki'], einheit: 'agamemnon', wirkung: 'Agamemnon baubar' },
  };

  // [PLATZHALTER] Kosten und Zeit je Stufe (Stufe = längster Weg vom Koloniezentrum)
  // [N] (Nuter, 04.12.2026) „so skaliert, dass man nach 5 Wochen alles fertig haben kann“.
  // Eingestellt mit werkzeuge/skalierung.js: ein aktiver Spieler (beide Bauplätze immer belegt, Roboter
  // mit Überschuss, Bauquests abgeholt, keine Steuer) hat alles nach etwa 33 Tagen. [Lesart]
  // Vorher: 4.000 / 1,45 / 2 Ticks, damit war alles nach knapp 5 Tagen fertig.
  const KOSTEN_STUFE = { metall: 30000, kristall: 30000, faktor: 1.5, ticksJeStufe: 10 };

  // Einkommen der Minen [GN-Text: Gebäudebeschreibungen GN, nicht in Nuters Material]
  const FOERDERUNG = {
    metall: [['koloniezentrum', 500], ['metallmine', 1000], ['zweite_metallmine', 2000], ['tiefe_metallmine', 4000], ['automatische_metallmine', 10000]],
    kristall: [['koloniezentrum', 500], ['kristallmine', 1000], ['zweite_kristallmine', 2000], ['tiefe_kristallmine', 4000], ['automatische_kristallmine', 10000]],
  };

  const stufe = {};
  function tiefe(k) {
    if (stufe[k] !== undefined) return stufe[k];
    const b = T[k].braucht;
    stufe[k] = b.length ? 1 + Math.max(...b.map(tiefe)) : 0;
    return stufe[k];
  }
  // Kosten und Dauer aus KOSTEN_STUFE berechnen. kostenSetzen erlaubt dem Skalierungswerkzeug,
  // andere Werte durchzuprobieren (werkzeuge/skalierung.js).
  function kostenSetzen(neu) {
    Object.assign(KOSTEN_STUFE, neu || {});
    for (const k of Object.keys(T)) {
      const s = tiefe(k);
      T[k].stufe = s;
      const f = Math.pow(KOSTEN_STUFE.faktor, s);
      T[k].kosten = T[k].art === 'einheit' ? { metall: 0, kristall: 0 }
        : { metall: Math.round((KOSTEN_STUFE.metall * f) / 100) * 100, kristall: Math.round((KOSTEN_STUFE.kristall * f) / 100) * 100 };
      T[k].dauer = T[k].art === 'einheit' ? 0 : Math.max(1, Math.round(s * KOSTEN_STUFE.ticksJeStufe));
    }
  }
  kostenSetzen();

  const TECH = { BAUM: T, KOSTEN_STUFE, FOERDERUNG, kostenSetzen };
  if (typeof module !== 'undefined' && module.exports) module.exports = TECH;
  else root.TECH = TECH;
})(typeof globalThis !== 'undefined' ? globalThis : this);
