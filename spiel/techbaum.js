/*
 * TECHNOLOGIEBAUM: Gebäude (Konstruktion) und Forschungen.
 *
 * Namen: wörtlich aus Nuters GN-Techbaum (GN Originaltexte.md, letzter Abschnitt).
 * Einheiten-Forschungen tragen zusätzlich unseren Einheitennamen.
 *
 * WICHTIG: Der eingefügte Baum enthält nur die Namen, nicht die Pfeile.
 * Alle "braucht"-Verbindungen unten sind deshalb [Lesart], außer wo [GN] steht.
 * Kosten und Bauzeiten: [PLATZHALTER], automatisch nach Tiefe im Baum berechnet
 * (siehe KOSTEN_STUFE unten).
 *
 * art: 'gebaeude' oder 'forschung'
 * braucht: Liste von Schlüsseln, die vorher fertig sein müssen
 * oder: Gruppenname; aus einer Gruppe kann nur EINES gewählt werden
 * wirkung: Text, was es im Prototyp bewirkt ("" = noch ohne Wirkung)
 */
(function (root) {
  const T = {
    // ---------------- Grundlage und Rohstoffe ----------------
    koloniezentrum: { name: 'Koloniezentrum', art: 'gebaeude', braucht: [], start: true,
      wirkung: 'Grundförderung 500 Metall und 500 Kristall je Tick [GN-Text]' },
    bergbau: { name: 'Bergbau', art: 'forschung', braucht: ['koloniezentrum'], wirkung: 'Schaltet Minen frei' },
    kristallmine: { name: 'Kristallmine', art: 'gebaeude', braucht: ['bergbau'], wirkung: 'Kristall-Förderung 1.000 je Tick [GN-Text]' },
    metallmine: { name: 'Metallmine', art: 'gebaeude', braucht: ['bergbau'], wirkung: 'Metall-Förderung 1.000 je Tick [GN-Text]' },
    zweite_kristallmine: { name: 'Zweite Kristallmine', art: 'gebaeude', braucht: ['kristallmine'], wirkung: 'Kristall-Förderung 2.000 je Tick [GN-Text]' },
    zweite_metallmine: { name: 'Zweite Metallmine', art: 'gebaeude', braucht: ['metallmine'], wirkung: 'Metall-Förderung 2.000 je Tick [GN-Text]' },
    robotik: { name: 'Robotik', art: 'forschung', braucht: ['bergbau'], wirkung: 'Voraussetzung für Tiefe Minen [GN-Text]' },
    tiefe_kristallmine: { name: 'Tiefe Kristallmine', art: 'gebaeude', braucht: ['zweite_kristallmine', 'robotik'], wirkung: 'Kristall-Förderung 4.000 je Tick [GN-Text]' },
    tiefe_metallmine: { name: 'Tiefe Metallmine', art: 'gebaeude', braucht: ['zweite_metallmine', 'robotik'], wirkung: 'Metall-Förderung 4.000 je Tick [GN-Text]' },
    fortgeschrittene_robotik: { name: 'Fortgeschrittene Robotik', art: 'forschung', braucht: ['robotik'], wirkung: '' },
    bergungstechnologie: { name: 'Bergungstechnologie', art: 'forschung', braucht: ['fortgeschrittene_robotik'],
      wirkung: 'Bergung: 40 % des Werts der zerstörten Angreiferschiffe [GN]' },
    automatische_kristallmine: { name: 'Automatische Kristallmine', art: 'gebaeude', braucht: ['tiefe_kristallmine', 'fortgeschrittene_robotik'], wirkung: 'Kristall-Förderung 10.000 je Tick [GN-Text]' },
    automatische_metallmine: { name: 'Automatische Metallmine', art: 'gebaeude', braucht: ['tiefe_metallmine', 'fortgeschrittene_robotik'], wirkung: 'Metall-Förderung 10.000 je Tick [GN-Text]' },

    // ---------------- Orbit und Raumfahrt ----------------
    planetare_werften: { name: 'Planetare Werften', art: 'gebaeude', braucht: ['robotik'], wirkung: 'Bau von Achilles und Hektor' },
    raumfahrt: { name: 'Raumfahrt', art: 'forschung', braucht: ['planetare_werften'], wirkung: '' },
    f_achilles: { name: 'Abfangjäger', art: 'forschung', braucht: ['raumfahrt'], einheit: 'achilles', wirkung: 'Achilles baubar' },
    wiederverwendbare_traeger: { name: 'Wiederverwendbare Trägersysteme', art: 'forschung', braucht: ['raumfahrt'], wirkung: 'Voraussetzung Träger (Atlas)' },
    f_hektor: { name: 'Leichtes Orbitalgeschütz', art: 'forschung', braucht: ['raumfahrt'], einheit: 'hektor', wirkung: 'Hektor baubar' },

    // ---------------- Aufklärung ----------------
    observatorium: { name: 'Observatorium', art: 'gebaeude', braucht: ['raumfahrt'], wirkung: 'Grundlage für Aufklärung' },
    sektorscan: { name: 'Sektorscan', art: 'forschung', braucht: ['observatorium'], wirkung: '' },
    einheitenscan: { name: 'Einheitenscan', art: 'forschung', braucht: ['sektorscan'], wirkung: '' },
    geschuetzscan: { name: 'Geschützscan', art: 'forschung', braucht: ['sektorscan'], wirkung: '' },
    militaerscan: { name: 'Militärscan', art: 'forschung', braucht: ['einheitenscan'], wirkung: '' },
    nachrichtenscan: { name: 'Nachrichtenscan', art: 'forschung', braucht: ['geschuetzscan'], wirkung: '' },
    erw_militaerscan: { name: 'Erweiterter Militärscan', art: 'forschung', braucht: ['militaerscan'], wirkung: '' },
    erw_nachrichtenscan: { name: 'Erweiterter Nachrichtenscan', art: 'forschung', braucht: ['nachrichtenscan'], wirkung: '' },
    stoerfelder: { name: 'Optoelektrische Störfelder', art: 'forschung', braucht: ['observatorium'], wirkung: '' },
    ortungssystem: { name: 'Intergalaktisches Ortungssystem', art: 'forschung', braucht: ['observatorium'], wirkung: '' },

    // ---------------- Raumstation, Handel, Extraktoren ----------------
    raumstation: { name: 'Raumstation', art: 'gebaeude', braucht: ['raumfahrt'], wirkung: '' },
    raumhafen: { name: 'Raumhafen', art: 'gebaeude', braucht: ['raumstation'], wirkung: '' },
    interstellarer_handel: { name: 'Interstellarer Handel', art: 'forschung', braucht: ['raumhafen'], wirkung: '' },
    handelsplatz: { name: 'Handelsplatz', art: 'gebaeude', braucht: ['interstellarer_handel'], wirkung: '' },
    bergbaulaser: { name: 'Bergbaulaser', art: 'forschung', braucht: ['raumstation'], wirkung: '' },
    extraktoren: { name: 'Extraktoren', art: 'forschung', braucht: ['bergbaulaser', 'observatorium'], wirkung: 'Bergbauroboter kaufbar' },
    traktorstrahl: { name: 'Traktorstrahl', art: 'forschung', braucht: ['extraktoren'], wirkung: '' },
    f_autolykos: { name: 'Kaperschiff', art: 'forschung', braucht: ['traktorstrahl', 'raumwerften'], einheit: 'autolykos', wirkung: 'Autolykos baubar' },
    longsteen_feld: { name: 'Longsteen Feld', art: 'forschung', braucht: ['raumstation'], wirkung: '' },
    f_patroklos: { name: 'Schutzschiff', art: 'forschung', braucht: ['longsteen_feld', 'raumwerften'], einheit: 'patroklos', wirkung: 'Patroklos baubar' },

    // ---------------- Werften und Antriebe ----------------
    raumwerften: { name: 'Raumwerften', art: 'gebaeude', braucht: ['raumstation'], wirkung: 'Bau von Schiffen und großen Geschützen' },
    planetarer_schild: { name: 'Planetarer Schild', art: 'forschung', braucht: ['raumwerften'], aus: true,
      wirkung: 'Nicht im Spiel (Entscheidung Punkt 12: erstmal ohne)' },
    antriebsfabriken: { name: 'Raumantriebsfabriken', art: 'gebaeude', braucht: ['raumwerften'], wirkung: '' },
    ionenantrieb: { name: 'Ionenantrieb', art: 'forschung', braucht: ['antriebsfabriken'], wirkung: '' },
    protonenantrieb: { name: 'Protonenantrieb', art: 'forschung', braucht: ['ionenantrieb'], wirkung: '' },
    nanofabriken: { name: 'Nanofabriken', art: 'gebaeude', braucht: ['protonenantrieb'], wirkung: 'Hüllen für Jäger und Bomber' },
    fusionsantrieb: { name: 'Fusionsantrieb', art: 'forschung', braucht: ['protonenantrieb'], wirkung: '' },
    maktol_werften: { name: "Mak'Tol Werften", art: 'gebaeude', braucht: ['fusionsantrieb', 'nanofabriken'], wirkung: 'Für die größten Einheiten' },
    antimaterieantrieb: { name: 'Antimaterieantrieb', art: 'forschung', braucht: ['fusionsantrieb', 'maktol_werften'], wirkung: '' },
    kristalline_ki: { name: 'Kristalline KI', art: 'forschung', braucht: ['nanofabriken'], wirkung: '' },

    // ---------------- Waffen ----------------
    waffenfabriken: { name: 'Waffenfabriken', art: 'gebaeude', braucht: ['raumwerften'], wirkung: '' },
    kinetische_raketen: { name: 'Kinetische Raketen', art: 'forschung', braucht: ['waffenfabriken'], wirkung: '' },
    protonentorpedos: { name: 'Protonentorpedos', art: 'forschung', braucht: ['kinetische_raketen'], wirkung: '' },
    plasmawerfer: { name: 'Plasmawerfer', art: 'forschung', braucht: ['protonentorpedos'], wirkung: '' },
    plasmabomben: { name: 'Plasmabomben', art: 'forschung', braucht: ['plasmawerfer'], wirkung: '' },
    fusionstorpedos: { name: 'Fusionstorpedos', art: 'forschung', braucht: ['plasmawerfer'], wirkung: '' },
    quantumkanone: { name: 'Quantumrotationskanone', art: 'forschung', braucht: ['fusionstorpedos'], wirkung: '' },
    antimaterietorpedos: { name: 'Antimaterietorpedos', art: 'forschung', braucht: ['fusionstorpedos'], wirkung: '' },
    laserphalanx: { name: 'Laserphalanx', art: 'forschung', braucht: ['waffenfabriken'], wirkung: '' },
    artilleriesysteme: { name: 'Artilleriesysteme', art: 'forschung', braucht: ['waffenfabriken'], wirkung: '' },
    protonenlaserartillerie: { name: 'Protonenlaserartillerie', art: 'forschung', braucht: ['artilleriesysteme'], wirkung: '' },
    fluxpartikelartillerie: { name: 'Fluxpartikelartillerie', art: 'forschung', braucht: ['protonenlaserartillerie'], wirkung: '' },
    positronenlaserartillerie: { name: 'Positronenlaserartillerie', art: 'forschung', braucht: ['fluxpartikelartillerie'], wirkung: '' },

    // ---------------- Einheiten-Forschungen ----------------
    f_jason: { name: 'Fregatte', art: 'forschung', braucht: ['ionenantrieb', 'laserphalanx'], einheit: 'jason', wirkung: 'Jason baubar' },
    f_odysseus: { name: 'Zerstörer', art: 'forschung', braucht: ['protonenantrieb', 'protonentorpedos'], einheit: 'odysseus', wirkung: 'Odysseus baubar' },
    f_perseus: { name: 'Leichtes Raumgeschütz', art: 'forschung', braucht: ['artilleriesysteme'], einheit: 'perseus', wirkung: 'Perseus baubar' },
    f_ikarus: { name: 'Jäger', art: 'forschung', braucht: ['nanofabriken', 'kinetische_raketen'], einheit: 'ikarus', wirkung: 'Ikarus baubar' },
    f_ajax: { name: 'Bomber', art: 'forschung', braucht: ['nanofabriken', 'plasmabomben'], einheit: 'ajax', wirkung: 'Ajax baubar' },
    f_leonidas: { name: 'Kreuzer', art: 'forschung', braucht: ['fusionsantrieb', 'plasmawerfer'], einheit: 'leonidas', wirkung: 'Leonidas baubar' },
    f_theseus: { name: 'Mittleres Raumgeschütz', art: 'forschung', braucht: ['protonenlaserartillerie'], einheit: 'theseus', wirkung: 'Theseus baubar' },
    f_atlas: { name: 'Träger', art: 'forschung', braucht: ['fusionsantrieb', 'wiederverwendbare_traeger'], einheit: 'atlas', wirkung: 'Atlas baubar' },
    f_prometheus: { name: 'Schlachter', art: 'forschung', braucht: ['antimaterieantrieb', 'fusionstorpedos'], einheit: 'prometheus', wirkung: 'Prometheus baubar' },
    f_herakles: { name: 'Schweres Raumgeschütz', art: 'forschung', braucht: ['positronenlaserartillerie'], einheit: 'herakles', wirkung: 'Herakles baubar' },
    f_troja: { name: 'Raumbasis', art: 'forschung', braucht: ['maktol_werften', 'antimaterietorpedos'], einheit: 'troja',
      wirkung: 'Troja (nur Galaxie/Allianz/Meta baubar, Entscheidung Punkt 18)' },
    f_agamemnon: { name: 'Kommandoschiff', art: 'forschung', braucht: ['antimaterieantrieb', 'quantumkanone', 'kristalline_ki'], einheit: 'agamemnon', wirkung: 'Agamemnon baubar' },

    // ---------------- Flotte ----------------
    marineakademie: { name: 'Marineakademie', art: 'gebaeude', braucht: ['raumwerften'], wirkung: 'Erste Flotte: Angriff und Verteidigung [GN]' },
    offensive_flotte: { name: 'Offensive Flotte', art: 'gebaeude', braucht: ['marineakademie'], oder: 'zweite_flotte',
      wirkung: 'Zweite Flotte, nur Angriff [GN]; schließt Defensive Flotte aus' },
    defensive_flotte: { name: 'Defensive Flotte', art: 'gebaeude', braucht: ['marineakademie'], oder: 'zweite_flotte',
      wirkung: 'Zweite Flotte, nur Verteidigung [GN]; schließt Offensive Flotte aus' },
    hangar: { name: 'Hangar', art: 'gebaeude', braucht: ['marineakademie'], wirkung: '' },
    reparaturdock: { name: 'Reparaturdock', art: 'gebaeude', braucht: ['hangar'], wirkung: '' },
    casino: { name: 'Casino', art: 'gebaeude', braucht: ['raumhafen'], wirkung: '' },
  };

  // [PLATZHALTER] Kosten und Zeit je Stufe (Stufe = längster Weg vom Koloniezentrum)
  const KOSTEN_STUFE = { metall: 4000, kristall: 4000, faktor: 1.45, ticksJeStufe: 2 };

  // Einkommen der Minen [GN-Text: Gebäudebeschreibungen GN, nicht in Nuters Material]
  const FOERDERUNG = {
    metall: [['koloniezentrum', 500], ['metallmine', 1000], ['zweite_metallmine', 2000], ['tiefe_metallmine', 4000], ['automatische_metallmine', 10000]],
    kristall: [['koloniezentrum', 500], ['kristallmine', 1000], ['zweite_kristallmine', 2000], ['tiefe_kristallmine', 4000], ['automatische_kristallmine', 10000]],
  };

  // Stufe berechnen
  const stufe = {};
  function tiefe(k) {
    if (stufe[k] !== undefined) return stufe[k];
    const b = T[k].braucht;
    stufe[k] = b.length ? 1 + Math.max(...b.map(tiefe)) : 0;
    return stufe[k];
  }
  for (const k of Object.keys(T)) {
    const s = tiefe(k);
    T[k].stufe = s;
    const f = Math.pow(KOSTEN_STUFE.faktor, s);
    T[k].kosten = { metall: Math.round((KOSTEN_STUFE.metall * f) / 100) * 100, kristall: Math.round((KOSTEN_STUFE.kristall * f) / 100) * 100 };
    T[k].dauer = Math.max(1, s * KOSTEN_STUFE.ticksJeStufe);
  }

  const TECH = { BAUM: T, KOSTEN_STUFE, FOERDERUNG };
  if (typeof module !== 'undefined' && module.exports) module.exports = TECH;
  else root.TECH = TECH;
})(typeof globalThis !== 'undefined' ? globalThis : this);
