/*
 * SPIELABLAUF: Spieler, Galaxien, Bergbauroboter, Bau, Flotten, Tick, NPCs.
 * Läuft im Browser und in Node (für die Tests).
 */
(function (root) {
  const C = typeof module !== 'undefined' && module.exports ? require('./config.js') : root.CONFIG;
  const K = typeof module !== 'undefined' && module.exports ? require('./kampf.js') : root.KAMPF;
  const TECH = typeof module !== 'undefined' && module.exports ? require('./techbaum.js') : root.TECH;
  const B = TECH.BAUM;
  const E = C.EINHEITEN;

  // ---------------- Hilfen ----------------
  function zufall(s) {
    // mulberry32, damit Spielstände reproduzierbar sind
    s.seed = (s.seed + 0x6d2b79f5) >>> 0;
    let t = s.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const zufallInt = (s, a, b) => a + Math.floor(zufall(s) * (b - a + 1));
  const leer = () => Object.fromEntries(C.REIHENFOLGE.map((t) => [t, 0]));
  const kosten = (t) => E[t].kosten.metall + E[t].kosten.kristall;

  function nachricht(s, sp, text) {
    sp.nachrichten.unshift({ tick: s.tick, text });
    if (sp.nachrichten.length > 100) sp.nachrichten.length = 100;
  }

  function fehler(text) {
    const e = new Error(text);
    e.spielFehler = true;
    throw e;
  }

  // ---------------- Neues Spiel ----------------
  function neuesSpiel(opt = {}) {
    const testspieler = opt.testspieler ?? 4;
    const npcs = opt.npcs ?? 6;
    const galaxien = Math.max(1, opt.galaxien ?? 3);
    const s = {
      version: 2,
      tick: 0,
      seed: (opt.seed ?? Date.now()) >>> 0,
      spieler: {},
      galaxien: [],
      flotten: [],
      berichte: [],
      foren: {},
      briefe: [],
      chat: {},
      scans: {},
      bekannteTypen: [],
      naechsteId: 1,
    };
    for (let g = 1; g <= galaxien; g++) s.galaxien.push({ id: g, name: 'Galaxie ' + g, troja: 0 });

    // Nur zum Testen: NPCs bauen sofort alle Einheiten (GN: erst wenn Spieler sie gebaut haben).
    s.npcAlleEinheiten = !!opt.npcAlleEinheiten;
    s.ohneVorsprung = !!opt.ohneVorsprung; // „Neues Spiel von vorne“: NPCs ohne Testvorsprung
    const namen = [];
    for (let i = 1; i <= testspieler; i++) namen.push({ name: 'Testspieler ' + i, npc: false });
    for (let i = 1; i <= npcs; i++) namen.push({ name: 'NPC ' + i, npc: true });
    for (const n of namen) neuerSpieler(s, n.name, n.npc);
    // Nur zum Testen: jede Galaxie mit NPCs auf diese Mitgliederzahl auffüllen
    if (opt.auffuellen) auffuellen(s, opt.auffuellen);
    // Nur zum Testen [N]: der Haupttestspieler (Testspieler 1) ist immer Kommandant seiner Galaxie.
    s.testKommandant = opt.testKommandant ? (Object.values(s.spieler).find((p) => !p.npc) || {}).id || null : null;
    if (s.testKommandant) kommandantErmitteln(s, s.spieler[s.testKommandant].galaxie);
    if (opt.selten !== false) seltenAnlegen(s);
    // Nur Testbetrieb: zwei NPC-Galaxien bilden schon eine Allianz, damit man sie gleich sieht.
    if (opt.testAllianz) {
      const haupt = (Object.values(s.spieler).find((p) => !p.npc) || {}).galaxie;
      const frei = s.galaxien.filter((g) => !g.selten && g.id !== haupt && mitglieder(s, g.id).length);
      const npcGal = frei.sort((x, y) => mitglieder(s, x.id).filter((p) => !p.npc).length - mitglieder(s, y.id).filter((p) => !p.npc).length).slice(0, 2).map((g) => g.id).sort((x, y) => x - y);
      if (npcGal.length === 2) { const a = allianzAnlegen(s, 'Sternenbund', 'STB', npcGal, null); a.steuer = 10; a.kasse = { metall: 2000000, kristall: 2000000 }; a.gebaeude = { kommunikation: 1 }; }
    }
    // Nur Testbetrieb [N]: Bots greifen gemeinsam an; beim Start sind schon Wellen unterwegs.
    s.testAngriffe = !!opt.testAngriffe;
    if (s.testAngriffe) for (const n of C.TEST_ANGRIFF_START_WELLEN) testAngriffsWelle(s, n);
    return s;
  }

  // Füllt jede Galaxie mit NPCs auf "ziel" Mitglieder auf (höchstens GALAXIE_MAX_SPIELER).
  // Die NPCs bekommen einen zufälligen Vorsprung und bauen gleich einmal.
  function auffuellen(s, ziel) {
    ziel = Math.min(C.GALAXIE_MAX_SPIELER, Math.floor(ziel));
    let nr = Object.values(s.spieler).filter((p) => p.npc).length;
    const neu = [];
    for (const g of s.galaxien) {
      if (g.selten) continue;
      while (mitglieder(s, g.id).length < ziel) neu.push(neuerSpieler(s, 'NPC ' + ++nr, true, g.id));
    }
    for (const sp of s.ohneVorsprung ? [] : neu) {
      const [a, b] = C.NPC_VORSPRUNG_TAGE;
      const tage = a + zufall(s) * (b - a);
      const e = einkommen(sp);
      sp.metall += Math.floor(e.metall.summe * 96 * tage);
      sp.kristall += Math.floor(e.kristall.summe * 96 * tage);
      npcBaut(s, sp);
    }
    return neu.length;
  }

  // [N] Neue Spieler werden zufällig einer offenen Galaxie zugewiesen.
  // Prototyp: alle Galaxien gelten als offen (Allianzen gibt es noch nicht).
  function neuerSpieler(s, name, npc, galaxieId) {
    const frei = s.galaxien.filter((g) => !g.selten && mitglieder(s, g.id).length < C.GALAXIE_MAX_SPIELER);
    let gal = galaxieId ? frei.find((g) => g.id === galaxieId) || null : frei.length ? frei[Math.floor(zufall(s) * frei.length)] : null;
    if (!gal) {
      const nr = neueGalaxieNr(s);
      gal = { id: nr, name: 'Galaxie ' + nr, troja: 0 };
      s.galaxien.push(gal);
    }
    const id = 'p' + s.naechsteId++;
    const platz = Math.max(0, ...mitglieder(s, gal.id).map((p) => p.platz || 0)) + 1;
    // [GN] NPCs haben alle Forschungen und Konstruktionen freigeschaltet.
    const tech = {};
    for (const k of Object.keys(B)) if (B[k].start || (npc && !B[k].aus && !B[k].oder && B[k].art !== 'einheit')) tech[k] = true;
    if (npc) tech.defensive_flotte = true;
    s.spieler[id] = {
      id, name, npc, galaxie: gal.id, platz, startTick: s.tick,
      tech, forschung: null, konstruktion: null, warteschlange: { konstruktion: [], forschung: [] },
      metall: C.START_METALL, kristall: C.START_KRISTALL, ehre: 0,
      roboter: { metall: C.START_ROBOTER_METALL, kristall: C.START_ROBOTER_KRISTALL },
      einheiten: leer(),
      verstaerker: 0, blocker: 0,
      bau: [],
      reparatur: null,
      nachrichten: [],
      vorlage: npc ? zufallInt(s, 0, C.NPC_VORLAGEN.length - 1) : null,
    };
    return s.spieler[id];
  }

  const mitglieder = (s, gid) => Object.values(s.spieler).filter((p) => p.galaxie === gid);
  const neueGalaxieNr = (s) => Math.max(0, ...s.galaxien.filter((g) => !g.selten).map((g) => g.id)) + 1;
  const galaxieVon = (s, sp) => s.galaxien.find((g) => g.id === sp.galaxie);

  // ---------------- Punkte [GN] ----------------
  function punkte(s, id) {
    const sp = s.spieler[id];
    let p = (sp.roboter.metall + sp.roboter.kristall) * C.PUNKTE_JE_ROBOTER;
    const zaehle = (einh) => { for (const [t, n] of Object.entries(einh)) p += n * kosten(t); };
    zaehle(sp.einheiten);
    for (const f of s.flotten) if (f.besitzer === id) zaehle(f.einheiten);
    p += (sp.metall + sp.kristall) * C.PUNKTE_ROHSTOFF_ANTEIL;
    return Math.floor(p);
  }

  // ---------------- Bergbauroboter ----------------
  // [Lesart] "globaler Durchschnitt" = Roboter je Spieler, NPCs nicht mitgezählt.
  function globalerDurchschnitt(s) {
    const menschen = Object.values(s.spieler).filter((p) => !p.npc);
    if (!menschen.length) return 0;
    return menschen.reduce((a, p) => a + p.roboter.metall + p.roboter.kristall, 0) / menschen.length;
  }

  const istNeuling = (s, sp) => !sp.npc && s.tick - sp.startTick < C.NEULING_DAUER_TICKS;

  function roboterPreis(s, id, versatz = 0) {
    const sp = s.spieler[id];
    const eigene = sp.roboter.metall + sp.roboter.kristall + versatz;
    let preis = C.ROBOTER_GRUNDPREIS * (1 + C.ROBOTER_GLOBAL_FAKTOR * globalerDurchschnitt(s));
    preis *= Math.pow(1 + C.ROBOTER_EIGEN_PROZENT / 100, eigene);
    if (istNeuling(s, sp)) preis *= 1 - C.NEULING_RABATT_PROZENT / 100;
    preis *= Math.max(0, 1 - bonusWert(s, sp, 'roboterpreis')); // [N] Bonus „Billigere Roboter“
    return Math.ceil(preis);
  }

  function roboterGesamtpreis(s, id, anzahl) {
    let summe = 0;
    for (let i = 0; i < anzahl; i++) summe += roboterPreis(s, id, i);
    return summe;
  }

  // [N] Ab EHRE_AB_ROBOTER eigenen Robotern kostet jeder weitere zusätzlich Ehre.
  // [Lesart] Gezählt werden beide Sorten zusammen.
  function roboterEhre(s, id, anzahl) {
    const sp = s.spieler[id];
    const eigene = sp.roboter.metall + sp.roboter.kristall;
    const ueber = Math.max(0, eigene + anzahl - Math.max(eigene, C.EHRE_AB_ROBOTER));
    return ueber * C.EHRE_JE_ROBOTER;
  }

  function kaufeRoboter(s, id, sorte, anzahl) {
    const sp = s.spieler[id];
    anzahl = Math.floor(anzahl);
    if (!(anzahl > 0)) fehler('Anzahl muss mindestens 1 sein.');
    if (sorte !== 'metall' && sorte !== 'kristall') fehler('Unbekannte Sorte.');
    if (!erfuellt(sp, 'extraktoren')) fehler('Extraktoren sind noch nicht freigeschaltet (braucht ' + fehlend(sp, 'extraktoren') + ').');
    const preis = roboterGesamtpreis(s, id, anzahl);
    if (preis > sp.metall) fehler('Nicht genug Metall (' + preis + ' nötig).');
    const ehre = sp.npc ? 0 : roboterEhre(s, id, anzahl);
    if (ehre > (sp.ehre || 0)) fehler('Nicht genug Ehre (' + ehre + ' nötig). Ab ' + C.EHRE_AB_ROBOTER + ' Robotern kostet jeder weitere auch Ehre.');
    sp.metall -= preis;
    sp.ehre = (sp.ehre || 0) - ehre;
    sp.roboter[sorte] += anzahl;
    return preis;
  }

  // ---------------- Bau ----------------
  function baue(s, id, typ, anzahl) {
    const sp = s.spieler[id];
    const e = E[typ];
    anzahl = Math.floor(anzahl);
    if (!e) fehler('Unbekannte Einheit.');
    if (e.nurGalaxie) fehler(e.name + ' kann nur von Galaxie oder Allianz gebaut werden.');
    if (!(anzahl > 0)) fehler('Anzahl muss mindestens 1 sein.');
    const f = einheitForschung(typ);
    if (f && !erfuellt(sp, f)) fehler(e.name + ' ist noch nicht freigeschaltet (braucht ' + fehlend(sp, f) + ').');
    const m = e.kosten.metall * anzahl, k = e.kosten.kristall * anzahl;
    if (m > sp.metall || k > sp.kristall) fehler('Nicht genug Rohstoffe (' + m + ' Metall, ' + k + ' Kristall nötig).');
    sp.metall -= m;
    sp.kristall -= k;
    // [GN] Bauzeit ist unabhängig von der Stückzahl.
    sp.bau.push({ typ, anzahl, fertig: s.tick + e.bauzeit });
    if (!sp.npc && !s.bekannteTypen.includes(typ)) s.bekannteTypen.push(typ);
  }

  // ---------------- Flotten ----------------
  function traegerOk(einh) {
    const last = (einh.ikarus || 0) + (einh.ajax || 0);
    return last <= (einh.atlas || 0) * C.TRAEGER_KAPAZITAET;
  }

  // dauer: nur bei Verteidigung, Ticks im Ziel (1 bis VERT_DAUER_MAX); ohne Angabe die GN-Zeit
  function sendeFlotte(s, id, ziel, auftrag, einheiten, ohnePruefung, dauer) {
    const sp = s.spieler[id];
    const zp = s.spieler[ziel];
    if (!zp) fehler('Ziel unbekannt.');
    if (ziel === id) fehler('Du kannst dich nicht selbst anfliegen.');
    const einh = {};
    let gesamt = 0;
    for (const [t, n0] of Object.entries(einheiten)) {
      const n = Math.floor(n0 || 0);
      if (!n) continue;
      if (!E[t] || E[t].geschuetz) fehler('Geschütze können nicht fliegen.');
      if (n < 0 || n > sp.einheiten[t]) fehler('Nicht genug ' + E[t].name + ' im Orbit.');
      einh[t] = n;
      gesamt += n;
    }
    if (!gesamt) fehler('Keine Schiffe ausgewählt.');
    if ((einh.agamemnon || 0) > 1) fehler('Höchstens ein Agamemnon je Flotte.');
    if (!traegerOk(einh)) fehler('Zu wenig Träger (Atlas): je Träger ' + C.TRAEGER_KAPAZITAET + ' Jäger/Bomber.');
    const gleicheGalaxie = sp.galaxie === zp.galaxie;
    if (zp.weg) fehler('Diese Bonusgalaxie ist verschwunden.');
    if (zp.selten && auftrag === 'angriff' && (seltenGalaxie(s, zp).besitzer || []).includes(sp.galaxie)) fehler('Deine Galaxie hält ' + seltenGalaxie(s, zp).name + ' schon.');
    if (zp.selten && auftrag === 'verteidigung' && !((seltenGalaxie(s, zp).besitzer || []).includes(sp.galaxie))) fehler('Verteidigen können nur die Halter dieser Bonusgalaxie.'); // [Lesart]
    if (!ohnePruefung) {
      // [GN] Ohne Marineakademie keine Flotte.
      if (!sp.tech.marineakademie) fehler('Du brauchst die Marineakademie, um Schiffe loszuschicken.');
      // [Lesart] Flotten unterwegs: 1 mit der Marineakademie, +1 mit dem Anbau.
      //          Die zweite darf nur, was ihr Anbau erlaubt.
      const unterwegs = s.flotten.filter((x) => x.besitzer === id).length;
      const zweite = sp.tech.offensive_flotte ? 'angriff' : sp.tech.defensive_flotte ? 'verteidigung' : null;
      if (unterwegs >= (zweite ? 2 : 1)) fehler('Alle Flotten sind unterwegs.');
      if (unterwegs === 1 && zweite && auftrag !== zweite) fehler('Deine zweite Flotte ist ' + (zweite === 'angriff' ? 'offensiv (nur Angriff).' : 'defensiv (nur Verteidigung).'));
      if (auftrag === 'angriff') {
        // [Lesart] Angriffe nur auf andere Galaxien (GN: "Angriffsflug zwischen Galaxien").
        if (gleicheGalaxie) fehler('Angriffe auf die eigene Galaxie sind nicht möglich.');
        if (!zp.selten && punkte(s, ziel) < punkte(s, id) * C.ANGRIFFSGRENZE) fehler('Angriffsgrenze: Ziel hat weniger als 1/4 deiner Punkte.');
      } else if (auftrag === 'verteidigung') {
        // [N Punkt 12] Die Verteidigungsgrenze entfällt in der eigenen Galaxie und Allianz (Meta gestrichen, Bündnisse gibt es noch nicht).
        const al = allianzVonSpieler(s, sp);
        const gleicheAllianz = !!al && al === allianzVonSpieler(s, zp);
        if (!gleicheGalaxie && !gleicheAllianz && !zp.selten && punkte(s, ziel) < punkte(s, id) * C.VERTEIDIGUNGSGRENZE) fehler('Verteidigungsgrenze: Ziel hat weniger als 1/12 deiner Punkte.');
      } else fehler('Unbekannter Auftrag.');
    }
    let flug, op;
    if (auftrag === 'angriff') { flug = C.FLUG_ANGRIFF; op = zp.selten ? C.OP_ANGRIFF_SELTEN : C.OP_ANGRIFF; } // [N] länger an Bonusgalaxien
    else if (gleicheGalaxie) { flug = C.FLUG_VERT_GALAXIE; op = C.OP_VERT_GALAXIE; }
    else { flug = C.FLUG_VERT_SONST; op = C.OP_VERT_SONST; }
    flug = flugzeit(s, id, auftrag, gleicheGalaxie);
    if (auftrag === 'verteidigung' && dauer !== undefined && dauer !== null) {
      dauer = Math.floor(Number(dauer));
      if (!(dauer >= 1 && dauer <= C.VERT_DAUER_MAX)) fehler('Verteidigungsdauer: 15 Minuten bis 24 Stunden.');
      op = dauer;
    }

    for (const [t, n] of Object.entries(einh)) sp.einheiten[t] -= n;
    const f = {
      id: 'f' + s.naechsteId++, besitzer: id, ziel, auftrag, einheiten: einh,
      start: s.tick, ankunft: s.tick + flug, opEnde: s.tick + flug + op - 1, flugzeit: flug,
      status: 'hinflug', rueckkehr: null, beute: { metall: 0, kristall: 0 },
    };
    s.flotten.push(f);
    nachricht(s, zp, (auftrag === 'angriff' ? 'ANGRIFF: ' : 'Verteidigung: ') + sp.name + ' fliegt dich an, Ankunft Tick ' + f.ankunft + '.');

    // [GN] NPCs verteidigen einander in der Galaxie mit einem zufälligen Teil der Flotte.
    // [N] (Nuter, 04.12.2026) Bots verteidigen auch blind, ohne Scan. [Lesart] Sie helfen jedem angegriffenen Mitglied ihrer Galaxie, auch Menschen.
    if (auftrag === 'angriff' && !zp.selten) npcHilfe(s, zp);
    return f;
  }

  function rueckruf(s, id, fid) {
    const f = s.flotten.find((x) => x.id === fid && x.besitzer === id);
    if (!f) fehler('Flotte nicht gefunden.');
    // [N] Flotten können jederzeit zurückgerufen werden, auch aus dem Orbit des Ziels.
    if (f.status === 'rueckflug') fehler('Die Flotte ist schon auf dem Rückflug.');
    if (f.status === 'im_ziel') {
      // [Lesart] Aus dem Orbit: sofort Abzug mit voller Flugzeit, wie beim normalen Ende
      //          (Träger-Regel beim Rückzug gilt), kein weiterer Kampftick.
      startRueckflug(s, f);
      return;
    }
    f.status = 'rueckflug';
    f.rueckkehr = s.tick + (s.tick - f.start); // [GN] Rückflug = bereits geflogene Zeit
    if (f.rueckkehr === s.tick) heimkehr(s, f);
  }

  // [N] (Nuter, 04.12.2026) Alles, was man über die Zeit sammelt, für die Übersicht „Entwicklung“
  const stat = (sp) => sp.statistik || (sp.statistik = { rohstoffe: 0, siege: 0, niederlagen: 0, gekapert: 0, verloren: 0, truemmer: 0 });
  function heimkehr(s, f) {
    const sp = s.spieler[f.besitzer];
    if (!sp) return;
    for (const [t, n] of Object.entries(f.einheiten)) sp.einheiten[t] += n;
    sp.roboter.metall += f.beute.metall;
    sp.roboter.kristall += f.beute.kristall;
    stat(sp).gekapert += f.beute.metall + f.beute.kristall;
    if (f.beute.metall + f.beute.kristall) nachricht(s, sp, 'Flotte zurück mit ' + (f.beute.metall + f.beute.kristall) + ' gekaperten Bergbaurobotern.');
    s.flotten = s.flotten.filter((x) => x !== f);
  }

  // ---------------- NPCs ----------------
  function npcHilfe(s, opfer) {
    for (const helfer of mitglieder(s, opfer.galaxie)) {
      if (!helfer.npc || helfer === opfer) continue;
      // [Lesart] Wie ein Spieler hat ein NPC höchstens eine Flotte gleichzeitig unterwegs.
      if (s.flotten.some((f) => f.besitzer === helfer.id)) continue;
      const [a, b] = C.NPC_VERTEIDIGUNG_ANTEIL;
      const anteil = a + zufall(s) * (b - a);
      const einh = npcFlottenTeil(helfer, anteil, true);
      if (Object.values(einh).some((n) => n > 0)) {
        try { sendeFlotte(s, helfer.id, opfer.id, 'verteidigung', einh, true); } catch (e) { /* nichts */ }
      }
    }
  }

  // Teil der NPC-Flotte, Träger-Regel beachtet (Jäger/Bomber nur so viele, wie Träger mitfliegen).
  function npcFlottenTeil(sp, anteil, mitKaper) {
    const einh = {};
    for (const t of C.SCHIFFE) {
      if (E[t].traegerpflichtig) continue;
      if (t === 'autolykos' && !mitKaper) continue;
      einh[t] = Math.floor(sp.einheiten[t] * anteil);
    }
    if (einh.agamemnon > 1) einh.agamemnon = 1;
    const platz = (einh.atlas || 0) * C.TRAEGER_KAPAZITAET;
    einh.ikarus = Math.min(Math.floor(sp.einheiten.ikarus * anteil), platz);
    einh.ajax = Math.min(Math.floor(sp.einheiten.ajax * anteil), platz - einh.ikarus);
    return einh;
  }

  // Nur Testbetrieb [N]: eine Gruppe NPCs aus einer Galaxie greift gemeinsam ein Ziel an.
  // [Lesart] Ziel in einer anderen Galaxie, kein Neuling, mind. 1/6 der gemeinsamen Punkte.
  //          Alle starten im selben Tick und kommen deshalb gleichzeitig an.
  //          ankunftIn: nur beim Spielstart, damit schon Wellen unterwegs sind.
  function testAngriffsWelle(s, ankunftIn) {
    const npcs = Object.values(s.spieler).filter((p) => p.npc && !p.selten && C.SCHIFFE.some((t) => p.einheiten[t] > 0));
    const galIds = [...new Set(npcs.map((p) => p.galaxie))];
    if (galIds.length < 1 || s.galaxien.length < 2) return null;
    for (let versuch = 0; versuch < 20; versuch++) {
      const gid = galIds[zufallInt(s, 0, galIds.length - 1)];
      const kandidaten = npcs.filter((p) => p.galaxie === gid && !s.flotten.some((f) => f.besitzer === p.id));
      const [gMin, gMax] = C.TEST_ANGRIFF_GRUPPE;
      const n = Math.min(kandidaten.length, zufallInt(s, gMin, gMax));
      if (n < 2) continue;
      const gruppe = [];
      while (gruppe.length < n) { const k = kandidaten.splice(zufallInt(s, 0, kandidaten.length - 1), 1)[0]; gruppe.push(k); }
      const gemeinsam = gruppe.reduce((a, p) => a + punkte(s, p.id), 0);
      const ziele = Object.values(s.spieler).filter((p) => p.galaxie !== gid && !istNeuling(s, p) && !p.inaktiv && punkte(s, p.id) >= gemeinsam * C.ANGRIFFSGRENZE_GEMEINSAM);
      if (!ziele.length) continue;
      const ziel = ziele[zufallInt(s, 0, ziele.length - 1)];
      const [a, b] = C.TEST_ANGRIFF_ANTEIL;
      const flotten = [];
      for (const p of gruppe) {
        const einh = npcFlottenTeil(p, a + zufall(s) * (b - a), true);
        if (!Object.values(einh).some((x) => x > 0)) continue;
        try { flotten.push(sendeFlotte(s, p.id, ziel.id, 'angriff', einh, true)); } catch (e) { /* nichts */ }
      }
      if (ankunftIn !== undefined) for (const f of flotten) {
        const vor = f.ankunft - (s.tick + ankunftIn);
        f.start -= vor; f.ankunft -= vor; f.opEnde -= vor;
      }
      if (flotten.length) return { ziel: ziel.id, flotten };
    }
    return null;
  }

  function npcBaut(s, sp) {
    if (sp.selten) return; // Posten seltener Galaxien bauen nicht selbst
    // [GN] Nur wenn keine angreifende Flotte im Orbit ist.
    if (s.flotten.some((f) => f.ziel === sp.id && f.auftrag === 'angriff' && f.status === 'im_ziel')) return;
    const v = C.NPC_VORLAGEN[sp.vorlage] || C.NPC_VORLAGEN[0];
    const budget = sp.metall + sp.kristall;
    // [GN] NPCs bauen nur Einheiten, die Spieler schon gebaut haben; sofort fertig.
    for (const [t, anteil] of Object.entries(v.einheiten)) {
      if (!s.npcAlleEinheiten && !s.bekannteTypen.includes(t)) continue;
      const n = Math.floor((budget * anteil) / kosten(t));
      const m = Math.min(n, Math.floor(sp.metall / E[t].kosten.metall), Math.floor(sp.kristall / E[t].kosten.kristall));
      if (m > 0) {
        sp.metall -= m * E[t].kosten.metall;
        sp.kristall -= m * E[t].kosten.kristall;
        sp.einheiten[t] += m;
      }
    }
    // [GN] NPC-Vorlagen enthalten Scanblocker (NPCs haben keine Verstärker).
    const bl = Math.min(Math.floor((budget * C.NPC_BLOCKER_ANTEIL) / (C.BLOCKER_KOSTEN.metall + C.BLOCKER_KOSTEN.kristall)),
      Math.floor(sp.metall / C.BLOCKER_KOSTEN.metall), Math.floor(sp.kristall / C.BLOCKER_KOSTEN.kristall));
    if (bl > 0) { sp.metall -= bl * C.BLOCKER_KOSTEN.metall; sp.kristall -= bl * C.BLOCKER_KOSTEN.kristall; sp.blocker = (sp.blocker || 0) + bl; }
    let robBudget = Math.floor(budget * v.roboter);
    for (let i = 0; i < 500; i++) {
      const p = roboterPreis(s, sp.id);
      if (p > robBudget || p > sp.metall) break;
      sp.metall -= p;
      robBudget -= p;
      sp.roboter[i % 2 ? 'kristall' : 'metall']++;
    }
  }

  // ---------------- Kampf an einem Ziel ----------------
  function namenVon(s, id) {
    if (id && id.startsWith('gal')) return 'Galaxie (Troja)';
    const f = s.flotten.find((x) => x.id === id);
    if (f) return s.spieler[f.besitzer].name;
    return s.spieler[id] ? s.spieler[id].name : id;
  }

  function verlustAbziehen(einh, verl) {
    for (const [t, n] of Object.entries(verl)) einh[t] = Math.max(0, (einh[t] || 0) - n);
  }

  function kampfAmZiel(s, ziel) {
    const zp = s.spieler[ziel];
    const t = s.tick;
    const angriffe = s.flotten.filter((f) => f.ziel === ziel && f.auftrag === 'angriff');
    const gruppen = {
      vor3: angriffe.filter((f) => f.status === 'hinflug' && f.ankunft - t === 3),
      vor2: angriffe.filter((f) => f.status === 'hinflug' && f.ankunft - t === 2),
      vor1: angriffe.filter((f) => f.status === 'hinflug' && f.ankunft - t === 1),
      voll: angriffe.filter((f) => f.status === 'im_ziel'),
    };
    if (!gruppen.vor3.length && !gruppen.vor2.length && !gruppen.vor1.length && !gruppen.voll.length) return;

    const gal = galaxieVon(s, zp);
    const helfer = s.flotten.filter((f) => f.ziel === ziel && f.auftrag === 'verteidigung' && f.status === 'im_ziel');
    // [N] Wird schon im Orbit gekämpft, entfällt das Vorfeuer gegen weitere Wellen
    //     (Geschütze und Flotte sind im Orbitkampf ausgelastet) – aber nur, wenn mehr als
    //     90 % der angreifenden Flotte schon im Orbit kämpft.
    // [Lesart] 90 % gemessen am Rohstoffwert aller Angriffsflotten, die in diesem Tick
    //          am Ziel kämpfen oder im Vorfeuer-Abstand sind.
    const wertVon = (fs) => fs.reduce((a, f) => a + Object.entries(f.einheiten).reduce((b, [ty, n]) => b + n * kosten(ty), 0), 0);
    const wOrbit = wertVon(gruppen.voll);
    const wGesamt = wOrbit + wertVon(gruppen.vor3) + wertVon(gruppen.vor2) + wertVon(gruppen.vor1);
    const ohneVorfeuer = gruppen.voll.length > 0 && wOrbit > C.ORBITKAMPF_ANTEIL * wGesamt;
    // Sonst: jede Phase ist ein eigener Schusswechsel im selben Tick.
    for (const phase of ['vor3', 'vor2', 'vor1', 'voll']) {
      const fl = gruppen[phase];
      if (!fl.length) continue;
      if (phase !== 'voll' && ohneVorfeuer) continue;
      const verteidiger = [zielGruppe(zp, zp.einheiten)];
      if (gal.troja > 0) verteidiger.push({ id: 'gal' + gal.id, einheiten: { troja: gal.troja } });
      // [N] Verteidigende Flotten vor Ort feuern schon 1 Tick vorher mit.
      if (phase === 'voll' || phase === 'vor1') for (const h of helfer) verteidiger.push({ id: h.id, einheiten: { ...h.einheiten } });
      const angreifer = fl.map((f) => angreiferGruppe(s, f));
      const erg = K.kampftick(C, { phase, angreifer, verteidiger, roboter: { ...zp.roboter }, schutzProzent: roboterSchutzProzent(s, zp) });
      const gewinn = {}; // [N] je Spieler: Trümmer, Ehre (für den lesbaren Kampfbericht)
      const gw = (pid) => gewinn[pid] || (gewinn[pid] = { truemmer: { metall: 0, kristall: 0 }, truemmerVerfallen: false, ehre: 0 });

      // [N] Trümmerfelder: Größe [PLATZHALTER, GN] 40 % des Werts der zerstörten Angreiferschiffe.
      //     Der Angegriffene bekommt 60 %, alle helfenden Verteidiger teilen sich die restlichen 40 %.
      //     Gutgeschrieben wird automatisch, wenn die Bergungstechnologie erforscht ist.
      // [N] Die 40 % der Helfer werden gleichmäßig auf die teilnehmenden Helfer verteilt.
      // [Lesart] Ein Helfer mit mehreren Flotten zählt einmal. Ohne Helfer bekommt der
      //          Angegriffene alles. Wer die Bergungstechnologie nicht hat, bekommt seinen
      //          Anteil nicht (er verfällt).
      const truemmer = { metall: 0, kristall: 0 };
      for (const v of erg.verlusteAngreifer) for (const [ty, n] of Object.entries(v)) {
        truemmer.metall += Math.floor(n * E[ty].kosten.metall * C.BERGUNG_OPFER);
        truemmer.kristall += Math.floor(n * E[ty].kosten.kristall * C.BERGUNG_OPFER);
      }
      const helferIds = [...new Set(verteidiger.filter((g) => g.id !== ziel && !String(g.id).startsWith('gal'))
        .map((g) => helfer.find((h) => h.id === g.id).besitzer))];
      for (const r of ['metall', 'kristall']) {
        const helferTeil = helferIds.length ? truemmer[r] - Math.floor(truemmer[r] * C.TRUEMMER_ANGEGRIFFENER) : 0;
        if (truemmer[r] - helferTeil > 0) { if (zp.tech.bergungstechnologie) { zp[r] += truemmer[r] - helferTeil; gw(ziel).truemmer[r] += truemmer[r] - helferTeil; stat(zp).truemmer += truemmer[r] - helferTeil; } else gw(ziel).truemmerVerfallen = true; }
        if (!helferTeil) continue;
        const anteile = K.verteile(helferTeil, helferIds.map(() => 1));
        helferIds.forEach((id, i) => {
          const b = s.spieler[id];
          if (!b || !anteile[i]) return;
          if (b.tech.bergungstechnologie) { b[r] += anteile[i]; gw(id).truemmer[r] += anteile[i]; stat(b).truemmer += anteile[i]; } else gw(id).truemmerVerfallen = true;
        });
      }
      fl.forEach((f, i) => {
        verlustAbziehen(f.einheiten, erg.verlusteAngreifer[i]);
        f.beute.metall += erg.beute[i].metall;
        f.beute.kristall += erg.beute[i].kristall;
      });
      verteidiger.forEach((g, i) => {
        const v = erg.verlusteVerteidiger[i];
        if (!Object.keys(v).length) return;
        if (g.id === ziel) {
          verlustAbziehen(zp.einheiten, v);
          // [GN] Reparatur 10–20 Ticks nach dem letzten Kampftick.
          zp.reparatur = zp.reparatur || { verluste: {} };
          for (const [ty, n] of Object.entries(v)) zp.reparatur.verluste[ty] = (zp.reparatur.verluste[ty] || 0) + n;
          zp.reparatur.abTick = t + zufallInt(s, C.REPARATUR_AB_TICKS[0], C.REPARATUR_AB_TICKS[1]);
        } else if (g.id.startsWith('gal')) {
          gal.troja = Math.max(0, gal.troja - (v.troja || 0));
        } else {
          verlustAbziehen(helfer.find((h) => h.id === g.id).einheiten, v);
        }
      });
      zp.roboter.metall -= erg.gekapert.metall;
      zp.roboter.kristall -= erg.gekapert.kristall;
      stat(zp).verloren += erg.gekapert.metall + erg.gekapert.kristall;

      // [N] Ehre für zerstörte gegnerische Flotte und Verteidigung.
      // [Lesart] Auf die Beteiligten einer Seite verteilt nach dem Wert ihrer Einheiten
      //          bei Tickbeginn (wer genau welchen Abschuss hatte, wird nicht erfasst).
      const wert = (einh) => Object.entries(einh).reduce((a, [ty, n]) => a + n * kosten(ty), 0);
      const ehreVerteilen = (zerstoert, gruppen, besitzerVon) => {
        const menge = Math.floor(zerstoert.reduce((a, v) => a + wert(v), 0) * C.EHRE_JE_ZERSTOERT);
        if (!menge) return;
        const anteile = K.verteile(menge, gruppen.map((g) => (besitzerVon(g) ? wert(g.einheiten) : 0)));
        gruppen.forEach((g, i) => { const b = besitzerVon(g); if (b && anteile[i]) { const e = Math.floor(anteile[i] * (1 + bonusWert(s, b, 'ehre'))); b.ehre = (b.ehre || 0) + e; gw(b.id).ehre += e; } });
      };
      ehreVerteilen(erg.verlusteVerteidiger, angreifer, (g) => s.spieler[fl.find((f) => f.id === g.id).besitzer]);
      ehreVerteilen(erg.verlusteAngreifer, verteidiger, (g) => (g.id === ziel ? zp : g.id.startsWith('gal') ? null : s.spieler[helfer.find((h) => h.id === g.id).besitzer]));

      const bericht = {
        id: 'b' + s.naechsteId++, tick: t, ziel, zielName: zp.name, phase,
        angreifer: angreifer.map((g, i) => ({ name: namenVon(s, g.id), besitzer: fl[i].besitzer, vorher: g.einheiten, verluste: erg.verlusteAngreifer[i], beute: erg.beute[i] })),
        verteidiger: verteidiger.map((g, i) => ({ name: namenVon(s, g.id), besitzer: g.id === ziel ? ziel : String(g.id).startsWith('gal') ? null : helfer.find((h) => h.id === g.id).besitzer, vorher: g.einheiten, verluste: erg.verlusteVerteidiger[i] })),
        gewinn,
        gekapert: erg.gekapert, kaperInfo: erg.kaperInfo, flottenIds: fl.map((f) => f.id),
        beteiligte: [...new Set([ziel, ...fl.map((f) => f.besitzer), ...(phase === 'voll' || phase === 'vor1' ? helfer.map((h) => h.besitzer) : [])])],
        seiteA: [...new Set(fl.map((f) => f.besitzer))],
        seiteV: [...new Set([ziel, ...(phase === 'voll' || phase === 'vor1' ? helfer.map((h) => h.besitzer) : [])])],
      };
      s.berichte.unshift(bericht);
      if (s.berichte.length > 300) s.berichte.length = 300;
      // [N] Kampfberichte kommen Tick für Tick ins Postfach.
      const angr = [...new Set(fl.map((f) => s.spieler[f.besitzer].name))].join(', ');
      const robo = erg.gekapert.metall + erg.gekapert.kristall;
      for (const pid of bericht.beteiligte) {
        const g = gewinn[pid];
        const trText = g && (g.truemmer.metall + g.truemmer.kristall) ? '\nTrümmer für dich: ' + g.truemmer.metall + ' Metall, ' + g.truemmer.kristall + ' Kristall' : g && g.truemmerVerfallen ? '\nTrümmer für dich: verfallen (Bergungstechnologie fehlt)' : '';
        systemBrief(s, pid, 'Kampfbericht Tick ' + t + ': ' + angr + ' → ' + zp.name + (phase === 'voll' ? '' : ' (Vorfeuer)'),
          'Verluste Angreifer: ' + einheitenListe(erg.verlusteAngreifer) + '\nVerluste Verteidiger: ' + einheitenListe(erg.verlusteVerteidiger) + '\nGekaperte Roboter: ' + robo + trText,
          { art: 'kampf', berichtId: bericht.id });
      }
    }
  }

  // ---------------- Seltene Galaxien (Bonusgalaxien) [N] ----------------
  // [N] Bonusgalaxien tauchen zufällig auf, werden allen gemeldet und zeigen ihren Bonus.
  // [N] Sie bleiben bis zu 24 Std offen. Erobert hat, wer 8 Ticks ohne Gegner im Orbit steht;
  //     solange am Posten noch gekämpft wird (Wache oder Verteidiger da), steht der Zähler.
  // [N] Nach der Eroberung läuft der Bonus 24 Std, danach verschwindet die Galaxie.
  //     Erobern andere sie vorher, beginnt der Zähler für die neuen Halter bei 0.
  // [Lesart] Jede Bonusgalaxie hat einen Posten (ein besonderes Mitglied ohne Roboter) mit einer
  //          Wache aus Geschützen. Angegriffen wird der Posten wie ein Spieler.
  function seltenErscheinen(s, nr) {
    s.seltenZaehler = (s.seltenZaehler || 0) + 1;
    const n = s.seltenZaehler;
    const v = C.SELTEN[nr === undefined ? zufallInt(s, 0, C.SELTEN.length - 1) : nr];
    const gid = 100 + n;
    const g = { id: gid, name: v.name, troja: 0, selten: true, bonus: v.bonus, besitzer: [], seit: null,
      erschienen: s.tick, offenBis: s.tick + C.SELTEN_OFFEN, halten: null, weg: false };
    s.galaxien.push(g);
    const id = 'sel' + n;
    s.spieler[id] = {
      id, name: 'Posten ' + v.name, npc: true, selten: gid, galaxie: gid, platz: 1, startTick: s.tick,
      tech: {}, forschung: null, konstruktion: null, warteschlange: { konstruktion: [], forschung: [] },
      metall: 0, kristall: 0, ehre: 0, roboter: { metall: 0, kristall: 0 },
      einheiten: Object.assign(leer(), C.SELTEN_GARNISON), verstaerker: 0, blocker: 0, bau: [], reparatur: null, nachrichten: [], vorlage: null,
    };
    // [N] Das Auftauchen zeigt ein blinkender Hinweis oben an (keine Nachricht ins Postfach).
    return id;
  }
  // Alte Spielstände: Bonusgalaxien gibt es noch nicht → eine erscheinen lassen.
  function seltenAnlegen(s) {
    if (s.galaxien.some((g) => g.selten && !g.weg)) return;
    seltenErscheinen(s);
  }
  const seltenePosten = (s) => Object.values(s.spieler).filter((p) => p.selten && !p.weg);
  const seltenGalaxie = (s, sp) => s.galaxien.find((x) => x.id === sp.selten);
  // Aktive Boni einer Galaxie (abgelaufene fallen weg)
  function aktiveBoni(s, gid) {
    const g = s.galaxien.find((x) => x.id === gid);
    return g && g.boni ? g.boni.filter((b) => b.bis === null || b.bis > s.tick) : [];
  }
  // Summe aller Boni eines Spielers: Bonusgalaxien [N] + Artefakte [N] + Flottenkommandant [N].
  // [Lesart] Alles addiert sich.
  function bonusWert(s, sp, typ) {
    if (!s || !sp || sp.selten) return 0;
    const gal = aktiveBoni(s, sp.galaxie).filter((b) => b.typ === typ).length * C.BONI[typ].wert;
    const art = (sp.artefakte || []).filter((a) => a.typ === typ).reduce((x, a) => x + C.ARTEFAKT_STUFEN[a.stufe].wert, 0);
    return gal + art + kommandeurWert(sp, typ);
  }

  // ---------------- Flottenkommandant [N] ----------------
  const KZ = () => C.KOMMANDEUR_ZWEIGE;
  const xpFuerLevel = (L) => C.KOMMANDEUR_XP_LEVEL * L * (L + 1) / 2;
  function kommandeur(sp) {
    sp.kommandeur = sp.kommandeur || { xp: 0, faehigkeiten: {} };
    return sp.kommandeur;
  }
  function kommandeurInfo(sp) {
    const k = kommandeur(sp);
    let level = 0;
    while (level < C.KOMMANDEUR_MAX_LEVEL && k.xp >= xpFuerLevel(level + 1)) level++;
    const verteilt = Object.values(k.faehigkeiten).reduce((a, n) => a + n, 0);
    return { xp: k.xp, level, frei: level - verteilt, verteilt, max: level >= C.KOMMANDEUR_MAX_LEVEL,
      abXp: xpFuerLevel(level), naechstesXp: level >= C.KOMMANDEUR_MAX_LEVEL ? null : xpFuerLevel(level + 1), faehigkeiten: k.faehigkeiten };
  }
  // Wert einer Fähigkeit (Stufe × Wert je Stufe)
  function faehigkeit(sp, zweig, key) {
    if (!sp || !sp.kommandeur) return 0;
    return (sp.kommandeur.faehigkeiten[zweig + '.' + key] || 0) * KZ()[zweig].faehigkeiten[key].wert;
  }
  function kommandeurWert(sp, typ) {
    if (typ === 'produktion') return faehigkeit(sp, 'wirtschaft', 'produktion');
    if (typ === 'roboterpreis') return faehigkeit(sp, 'wirtschaft', 'roboterpreis');
    if (typ === 'reparatur') return faehigkeit(sp, 'verteidigung', 'reparatur');
    return 0;
  }
  function faehigkeitLernen(s, id, zweig, key) {
    const sp = s.spieler[id];
    const z = KZ()[zweig], f = z && z.faehigkeiten[key];
    if (!f) fehler('Unbekannte Fähigkeit.');
    const info = kommandeurInfo(sp);
    if (info.frei < 1) fehler('Kein freier Fähigkeitspunkt. Sammle Erfahrung in Kämpfen.');
    const k = kommandeur(sp), name = zweig + '.' + key;
    if ((k.faehigkeiten[name] || 0) >= f.max) fehler(f.name + ' ist schon auf der höchsten Stufe.');
    k.faehigkeiten[name] = (k.faehigkeiten[name] || 0) + 1;
    return k.faehigkeiten[name];
  }
  function erfahrungGeben(s, sp, xp, grund) {
    if (!sp || sp.npc || xp <= 0) return;
    const vor = kommandeurInfo(sp).level;
    kommandeur(sp).xp += xp;
    const nach = kommandeurInfo(sp).level;
    if (nach > vor) systemBrief(s, sp.id, 'Flottenkommandant: Level ' + nach, 'Dein Flottenkommandant ist jetzt Level ' + nach + ' (' + grund + '). Du hast einen neuen Fähigkeitspunkt.', { art: 'system' });
  }
  // Kampfgruppen mit Stärke aus dem Flottenkommandanten
  const angreiferGruppe = (s, f) => ({ id: f.id, einheiten: { ...f.einheiten }, staerke: 1 + faehigkeit(s.spieler[f.besitzer], 'angriff', 'feuerkraft'), kaperBonus: faehigkeit(s.spieler[f.besitzer], 'angriff', 'kapern') });
  const zielGruppe = (zp, einheiten) => ({ id: zp.id, einheiten: { ...einheiten }, staerkeGeschuetz: 1 + faehigkeit(zp, 'verteidigung', 'geschuetze') });

  // ---------------- Artefakte [N] ----------------
  function artefaktWurf(s, sp, wo) {
    if (!sp || sp.npc) return null; // [Lesart] nur Spieler finden Artefakte
    if (zufall(s) >= C.ARTEFAKT_CHANCE) return null;
    const summe = C.ARTEFAKT_STUFEN.reduce((a, x) => a + x.gewicht, 0);
    let r = zufall(s) * summe, stufe = 0;
    while (stufe < C.ARTEFAKT_STUFEN.length - 1 && r >= C.ARTEFAKT_STUFEN[stufe].gewicht) { r -= C.ARTEFAKT_STUFEN[stufe].gewicht; stufe++; }
    const typen = Object.keys(C.BONI);
    const typ = typen[Math.floor(zufall(s) * typen.length)];
    const a = { id: 'a' + s.naechsteId++, typ, stufe, tick: s.tick, wo };
    sp.artefakte = sp.artefakte || [];
    sp.artefakte.push(a);
    const st = C.ARTEFAKT_STUFEN[stufe];
    systemBrief(s, sp.id, 'Artefakt gefunden: ' + C.ARTEFAKT_NAMEN[typ] + ' (' + st.name + ')',
      'Nach dem Kampf ' + wo + ' hast du ein Artefakt gefunden: ' + C.ARTEFAKT_NAMEN[typ] + ', ' + st.name + '.\nWirkung dauerhaft: ' + C.BONI[typ].name + ' +' + Math.round(st.wert * 100) + ' %.', { art: 'system' });
    return a;
  }
  function flugzeit(s, id, auftrag, gleicheGalaxie) {
    const f = auftrag === 'angriff' ? C.FLUG_ANGRIFF : gleicheGalaxie ? C.FLUG_VERT_GALAXIE : C.FLUG_VERT_SONST;
    return Math.max(1, Math.round(f * (1 - bonusWert(s, s.spieler[id], 'flugzeit'))));
  }
  const hatSchiffe = (f) => Object.values(f.einheiten).some((n) => n > 0);
  // Stand am Posten: wer steht im Orbit, wird noch gekämpft?
  function postenLage(s, postenId) {
    const posten = s.spieler[postenId];
    const angreifer = s.flotten.filter((f) => f.ziel === postenId && f.auftrag === 'angriff' && f.status === 'im_ziel' && hatSchiffe(f));
    const verteidiger = s.flotten.filter((f) => f.ziel === postenId && f.auftrag !== 'angriff' && f.status === 'im_ziel' && hatSchiffe(f));
    const wache = Object.values(posten.einheiten).some((n) => n > 0);
    return { angreifer, gegner: wache || verteidiger.length > 0 };
  }
  // Einmal je Tick nach den Kämpfen: Haltezähler weiterzählen, ggf. erobern.
  function eroberungPruefen(s, postenId) {
    const posten = s.spieler[postenId];
    const g = seltenGalaxie(s, posten);
    if (!g || g.weg) return null;
    const lage = postenLage(s, postenId);
    // [Lesart] Ohne Angreifer im Orbit ist das Halten unterbrochen: Zähler auf 0.
    //          Flotten können sich ablösen, solange immer eine im Orbit steht.
    if (!lage.angreifer.length) { g.halten = null; return null; }
    const gals = [...new Set(lage.angreifer.map((f) => s.spieler[f.besitzer].galaxie))].sort((a, b) => a - b);
    // [N] Solange gekämpft wird (Wache oder Verteidiger im Orbit), steht der Zähler.
    if (!g.halten) g.halten = { ticks: 0, galaxien: gals };
    g.halten.galaxien = gals;
    if (lage.gegner) return null;
    g.halten.ticks++;
    if (g.halten.ticks < C.SELTEN_HALTEN) return null;
    return erobern(s, posten, g, gals, lage.angreifer);
  }
  function erobern(s, posten, g, gals, flotten) {
    const alt = g.besitzer || [];
    // [N] Neue Halter: der 24-Std-Zähler beginnt bei 0.
    // [Lesart] Die bisherigen Halter verlieren ihren befristeten Bonus aus dieser Galaxie
    //          (dauerhafte Boni bleiben).
    for (const gid of alt) {
      const ag = s.galaxien.find((x) => x.id === gid);
      for (const b of ag.boni || []) if (b.quelle === g.id && b.bis !== null && b.bis > s.tick) b.bis = s.tick;
    }
    // [N] Zwei Stufen: meist 24 Std, mit 1 % Chance dauerhaft bis Rundenende. Ein Wurf je Eroberung [Lesart].
    const dauerhaft = zufall(s) < C.SELTEN_DAUERHAFT_CHANCE;
    const bonus = { typ: g.bonus, quelle: g.id, quelleName: g.name, von: s.tick, bis: dauerhaft ? null : s.tick + C.SELTEN_BONUS_DAUER };
    // [N] Alle beteiligten Galaxien bekommen den Bonus und ihre Spieler.
    for (const gid of gals) {
      const eg = s.galaxien.find((x) => x.id === gid);
      eg.boni = eg.boni || [];
      eg.boni.push({ ...bonus });
      for (const sp of mitglieder(s, gid)) systemBrief(s, sp.id, 'Erobert: ' + g.name,
        'Deine Galaxie hat ' + g.name + ' erobert' + (gals.length > 1 ? ' (zusammen mit Galaxie ' + gals.filter((x) => x !== gid).join(', ') + ')' : '') + '. Bonus: ' + C.BONI[g.bonus].text + (dauerhaft ? ', DAUERHAFT bis Rundenende!' : ' für 24 Stunden.') + '\nDein Kommandant und seine Vertreter können dort jetzt Posten bauen.', { art: 'system' });
    }
    for (const gid of alt.filter((x) => !gals.includes(x))) for (const sp of mitglieder(s, gid)) systemBrief(s, sp.id, 'Verloren: ' + g.name, g.name + ' wurde von Galaxie ' + gals.join(', ') + ' erobert. Euer befristeter Bonus von dort endet.', { art: 'system' });
    g.besitzer = gals;
    g.seit = s.tick;
    g.halten = null;
    g.verlauf = (g.verlauf || []).concat([{ tick: s.tick, besitzer: gals, dauerhaft }]).slice(-20);
    // [Lesart] Die erobernden Angriffsflotten kehren danach heim, sonst griffen sie den eigenen Posten an.
    for (const f of flotten) startRueckflug(s, f);
    return { galaxien: gals, dauerhaft };
  }
  // Ende einer Bonusgalaxie: offen ohne Eroberung abgelaufen, oder 24 Std nach der letzten Eroberung.
  const seltenEnde = (g) => (g.seit !== null ? g.seit + C.SELTEN_BONUS_DAUER : g.offenBis);
  function seltenVerschwinden(s, g) {
    g.weg = true;
    const posten = Object.values(s.spieler).find((p) => p.selten === g.id);
    if (posten) posten.weg = true;
    for (const f of s.flotten) if (posten && f.ziel === posten.id && (f.status === 'hinflug' || f.status === 'im_ziel')) {
      if (f.status === 'hinflug') { f.flugzeit = Math.max(1, s.tick - f.start); } // [Lesart] dreht um, Rückweg so lang wie bisher geflogen
      startRueckflug(s, f);
    }
    // [Lesart] Nur die Halter bekommen eine Nachricht, dass sie verschwunden ist.
    for (const sp of g.besitzer.flatMap((gid) => mitglieder(s, gid))) if (!sp.npc) systemBrief(s, sp.id, 'Bonusgalaxie verschwunden: ' + g.name,
      g.name + ' ist verschwunden' + (g.besitzer.length ? ' (zuletzt gehalten von Galaxie ' + g.besitzer.join(', ') + ').' : ', ohne erobert zu werden.') + ' Flotten dorthin kehren um.', { art: 'system' });
  }
  function seltenTick(s) {
    for (const g of s.galaxien) if (g.selten && !g.weg && s.tick >= seltenEnde(g)) seltenVerschwinden(s, g);
    // [N] Etwa eine Bonusgalaxie pro Tag je 10 Galaxien, zu zufälligen Zeiten.
    const normal = s.galaxien.filter((g) => !g.selten).length;
    const chance = (normal / 10) * C.SELTEN_JE_10_GALAXIEN_PRO_TAG / C.TICKS_PRO_TAG;
    if (zufall(s) < chance) seltenErscheinen(s);
  }
  // [N] Posten bauen nur Allianzchefs und ernannte Vertreter.
  // [Lesart Prototyp] Allianzen gibt es noch nicht: bis dahin bauen der Kommandant und die von ihm
  //          ernannten Vertreter einer Besitzer-Galaxie, bezahlt aus der Galaxiekasse (statt Allianzkasse).
  // [N] Mit Allianz: Allianzchefs (Kommandant + Vertreter), bezahlt aus der Allianzkasse [Lesart bestätigt].
  //     Ohne Allianz [Lesart Prototyp, bestätigt]: Galaxiekommandant und seine Vertreter aus der Galaxiekasse.
  function postenKasse(s, sp) {
    const a = allianzVonSpieler(s, sp);
    return a ? { ebene: a, name: 'Allianzkasse' } : { ebene: galaxieVon(s, sp), name: 'Galaxiekasse' };
  }
  function darfPostenBauen(s, id) {
    const sp = s.spieler[id];
    if (!sp || sp.npc) return false;
    if (allianzVonSpieler(s, sp)) return istAllianzChef(s, id);
    const g = galaxieVon(s, sp);
    return g.kommandant === id || (g.vertreter || []).includes(id);
  }
  function ernenneVertreter(s, id, wen) {
    const sp = s.spieler[id], g = galaxieVon(s, sp);
    if (g.kommandant !== id) fehler('Nur der Kommandant ernennt Vertreter.');
    const w = s.spieler[wen];
    if (!w || w.galaxie !== sp.galaxie || w.npc) fehler('Vertreter muss ein Spieler deiner Galaxie sein.');
    g.vertreter = g.vertreter || [];
    if (g.vertreter.includes(wen)) g.vertreter = g.vertreter.filter((x) => x !== wen); else g.vertreter.push(wen);
    return g.vertreter.includes(wen);
  }
  function postenBauen(s, id, postenId, typ, anzahl) {
    const sp = s.spieler[id], posten = s.spieler[postenId];
    if (!posten || !posten.selten) fehler('Das ist kein Posten einer seltenen Galaxie.');
    if (!darfPostenBauen(s, id)) fehler(allianzVonSpieler(s, sp) ? 'Posten bauen nur die Allianzchefs.' : 'Posten bauen nur Kommandant und Vertreter.');
    const sg = seltenGalaxie(s, posten);
    if (sg.weg) fehler(sg.name + ' ist verschwunden.');
    if (!(sg.besitzer || []).includes(sp.galaxie)) fehler('Deine Galaxie hält ' + sg.name + ' nicht.');
    if (!C.POSTEN_EINHEITEN.includes(typ)) fehler('Am Posten gehen nur Geschütze.');
    anzahl = Math.floor(Number(anzahl) || 0);
    if (anzahl < 1) fehler('Anzahl fehlt.');
    const pk = postenKasse(s, sp), g = pk.ebene;
    g.kasse = g.kasse || { metall: 0, kristall: 0 };
    const m = anzahl * E[typ].kosten.metall, k = anzahl * E[typ].kosten.kristall;
    if (g.kasse.metall < m || g.kasse.kristall < k) fehler('Zu wenig in der ' + pk.name + ' (' + m + ' Metall, ' + k + ' Kristall nötig).');
    g.kasse.metall -= m; g.kasse.kristall -= k;
    posten.einheiten[typ] += anzahl; // [PLATZHALTER] sofort fertig
    return anzahl;
  }

  // ---------------- Ranglisten [GN] ----------------
  // [GN] Allianzen und Galaxien nach Durchschnittspunkten, Spieler nach Punkten.
  // [Lesart] Mitglieder einer Allianz = Spieler ihrer Galaxien. NPCs zählen mit (sie sind Planeten
  //          der Galaxien). Bonusgalaxien stehen nicht in der Liste.
  function ranglisten(s) {
    const pk = {};
    for (const sp of Object.values(s.spieler)) pk[sp.id] = punkte(s, sp.id);
    const schnitt = (liste) => (liste.length ? Math.round(liste.reduce((a, q) => a + pk[q.id], 0) / liste.length) : 0);
    const allianzen = (s.allianzen || []).map((a) => { const m = allianzMitglieder(s, a); return { id: a.id, name: a.name, tag: a.tag, mitglieder: m.length, schnitt: schnitt(m), rekrutierung: !!a.rekrutierung, admiral: a.kommandant, propaganda: !!gebaeudeStufe(a, 'propaganda') }; })
      .filter((x) => x.mitglieder >= C.RANGLISTE_ALLIANZ_MIN).sort((x, y) => y.schnitt - x.schnitt);
    const galaxien = s.galaxien.filter((g) => !g.selten).map((g) => { const m = mitglieder(s, g.id); const a = allianzVon(s, g); return { id: g.id, name: g.name, allianz: a ? a.tag : '', allianzId: a ? a.id : null, kommodore: g.kommandant, mitglieder: m.length, gesamt: m.reduce((x, q) => x + pk[q.id], 0), schnitt: schnitt(m) }; })
      .filter((x) => x.mitglieder).sort((x, y) => y.schnitt - x.schnitt);
    const spieler = Object.values(s.spieler).filter((q) => !q.selten).map((q) => { const a = allianzVonSpieler(s, q); return { id: q.id, name: q.name, galaxie: q.galaxie, platz: q.platz, npc: !!q.npc, allianz: a ? a.tag : '', punkte: pk[q.id] }; })
      .sort((x, y) => y.punkte - x.punkte);
    return { allianzen, galaxien, spieler };
  }
  // [GN] Präsentation der Allianz: Motto, Beschreibung, Rekrutierung, Homepage (legen die Allianzchefs fest).
  function allianzPraesentation(s, id, daten) {
    if (!istAllianzChef(s, id)) fehler('Die Präsentation ändern die Allianzchefs.');
    const a = allianzVonSpieler(s, s.spieler[id]);
    const txt = (v, n) => String(v || '').trim().slice(0, n);
    a.motto = txt(daten.motto, 120);
    a.beschreibung = txt(daten.beschreibung, 3000);
    a.homepage = txt(daten.homepage, 200);
    a.rekrutierung = !!daten.rekrutierung;
    return a;
  }
  // [GN] Infoseite einer Allianz: nur wenn sie ein Propagandazentrum hat.
  function allianzInfo(s, aid) {
    const a = (s.allianzen || []).find((x) => x.id === aid);
    if (!a) fehler('Allianz unbekannt.');
    if (!gebaeudeStufe(a, 'propaganda')) fehler('Die Infoseite gibt es erst mit Propagandazentrum.');
    const m = allianzMitglieder(s, a);
    // [N] Propaganda-Fälschung: zeitweise falsche Angaben [Lesart: Punkte, Motto und Rekrutierung verfälscht]
    if (sabotageAktiv(s, a, 'propaganda')) {
      const f = a.sabotage.propaganda;
      return { name: a.name, tag: a.tag, schnitt: f.schnitt, admiral: a.kommandant, vertreter: [...(a.vertreter || [])],
        motto: f.motto, beschreibung: a.beschreibung || '', rekrutierung: !a.rekrutierung, homepage: a.homepage || '', buendnisse: [], naps: [], kriege: [] };
    }
    return { name: a.name, tag: a.tag, schnitt: m.length ? Math.round(m.reduce((x, q) => x + punkte(s, q.id), 0) / m.length) : 0, admiral: a.kommandant, vertreter: [...(a.vertreter || [])],
      motto: a.motto || '', beschreibung: a.beschreibung || '', rekrutierung: !!a.rekrutierung, homepage: a.homepage || '', buendnisse: [], naps: [], kriege: [] };
  }

  // ---------------- Allianzscanner [GN] ----------------
  // [GN] Die Allianz ernennt bis zu 6 Scanner mit einer Scanrichtung und teilt ihnen
  //      Allianzscanverstärker (SV) zu, gebaut aus der Allianzkasse.
  // [Lesart] Richtung „Geschütz / News“ hilft beim Geschütz- und Nachrichtenscan, „Einheiten / Militär“
  //      beim Einheiten- und Militärscan. Die zugeteilten SV zählen dort zu den eigenen Verstärkern.
  //      SV sind sofort fertig und sofort zugeteilt (wie eigene Blocker im Prototyp).
  const SCANRICHTUNG = { geschuetz_news: { name: 'Geschütz / News', typen: ['geschuetz', 'nachrichten'] }, einheiten_militaer: { name: 'Einheiten / Militär', typen: ['einheiten', 'militaer'] } };
  function allianzScannerErnennen(s, id, wen, richtung) {
    if (!istAllianzChef(s, id)) fehler('Scanner ernennen die Allianzchefs.');
    const a = allianzVonSpieler(s, s.spieler[id]);
    const w = s.spieler[wen];
    if (!w || w.npc || allianzVonSpieler(s, w) !== a) fehler('Scanner muss ein Spieler der Allianz sein.');
    if (!SCANRICHTUNG[richtung]) fehler('Unbekannte Scanrichtung.');
    a.scanner = a.scanner || [];
    const da = a.scanner.find((x) => x.id === wen);
    if (da) { da.richtung = richtung; return da; }
    if (a.scanner.length >= C.ALLIANZ_MAX_SCANNER) fehler('Die Allianz kann bis zu ' + C.ALLIANZ_MAX_SCANNER + ' Scanner ernennen.');
    const neu = { id: wen, richtung, sv: 0 };
    a.scanner.push(neu);
    systemBrief(s, wen, 'Du bist Allianzscanner', 'Die Allianz ' + a.name + ' hat dich zum Scanner ernannt (Richtung ' + SCANRICHTUNG[richtung].name + ').', { art: 'system' });
    return neu;
  }
  function allianzScannerEntfernen(s, id, wen) {
    if (!istAllianzChef(s, id)) fehler('Scanner abberufen die Allianzchefs.');
    const a = allianzVonSpieler(s, s.spieler[id]);
    const x = (a.scanner || []).find((y) => y.id === wen);
    if (!x) fehler('Kein Scanner.');
    a.sv = (a.sv || 0) + x.sv; // zugeteilte SV gehen zurück in den Vorrat
    a.scanner = a.scanner.filter((y) => y !== x);
  }
  function allianzSVBauen(s, id, anzahl) {
    if (!istAllianzChef(s, id)) fehler('Allianzscanverstärker bauen die Allianzchefs.');
    const a = allianzVonSpieler(s, s.spieler[id]);
    anzahl = Math.floor(Number(anzahl) || 0);
    if (anzahl < 1) fehler('Anzahl fehlt.');
    const m = C.ALLIANZ_SV_KOSTEN.metall * anzahl, k = C.ALLIANZ_SV_KOSTEN.kristall * anzahl;
    if (m > a.kasse.metall || k > a.kasse.kristall) fehler('Nicht genug in der Allianzkasse (' + m + ' Metall, ' + k + ' Kristall nötig).');
    a.kasse.metall -= m; a.kasse.kristall -= k;
    a.sv = (a.sv || 0) + anzahl;
    return a.sv;
  }
  function allianzSVVerteilen(s, id, wen, anzahl, hinzu) {
    if (!istAllianzChef(s, id)) fehler('Verteilen können die Allianzchefs.');
    const a = allianzVonSpieler(s, s.spieler[id]);
    const x = (a.scanner || []).find((y) => y.id === wen);
    if (!x) fehler('Das ist kein Scanner der Allianz.');
    anzahl = Math.floor(Number(anzahl) || 0);
    if (anzahl < 1) fehler('Anzahl fehlt.');
    if (hinzu) { if (anzahl > (a.sv || 0)) fehler('Nur ' + (a.sv || 0) + ' SV verfügbar.'); a.sv -= anzahl; x.sv += anzahl; }
    else { if (anzahl > x.sv) fehler(s.spieler[wen].name + ' hat nur ' + x.sv + ' SV.'); x.sv -= anzahl; a.sv = (a.sv || 0) + anzahl; }
    return x.sv;
  }
  // Zugeteilte Allianz-SV eines Spielers für eine Scanart
  function allianzSVFuer(s, id, typ) {
    const sp = s.spieler[id], a = sp && allianzVonSpieler(s, sp);
    const x = a && (a.scanner || []).find((y) => y.id === id);
    return x && SCANRICHTUNG[x.richtung].typen.includes(typ) ? x.sv : 0;
  }

  // ---------------- Tick ----------------
  function tick(s) {
    s.tick++;
    const t = s.tick;
    const alle = Object.values(s.spieler);

    // 1. Einkommen
    for (const sp of alle) {
      const e = einkommen(sp, s);
      sp.metall += e.metall.summe;
      sp.kristall += e.kristall.summe;
      if (!sp.npc) stat(sp).rohstoffe += e.metall.summe + e.kristall.summe;
      const g = galaxieVon(s, sp);
      g.kasse = g.kasse || { metall: 0, kristall: 0 };
      // [N Punkt 1] Die Allianzsteuer geht von den Galaxiesteuern ab; beide Kassen bestehen nebeneinander [N].
      const al = allianzVon(s, g);
      const am = al ? Math.floor(e.metall.steuer * (al.steuer || 0) / 100) : 0, ak = al ? Math.floor(e.kristall.steuer * (al.steuer || 0) / 100) : 0;
      g.kasse.metall += e.metall.steuer - am;
      g.kasse.kristall += e.kristall.steuer - ak;
      if (al) { al.kasse.metall += am; al.kasse.kristall += ak; }
    }
    // 1b. Konstruktion und Forschung fertig
    for (const sp of alle) {
      for (const slot of ['konstruktion', 'forschung']) {
        const a = sp[slot];
        if (a && a.fertig <= t) {
          sp.tech[a.key] = true;
          // [N] Sternentor: scheinbar zufällig gefunden, einige Ticks nach der ersten Metallmine
          if (a.key === 'metallmine' && !sp.npc && !sp.sternentor && sp.sternentorFund == null) sp.sternentorFund = t + zufallInt(s, C.STERNENTOR_FUND_TICKS[0], C.STERNENTOR_FUND_TICKS[1]);
          sp[slot] = null;
          nachricht(s, sp, (slot === 'forschung' ? 'Forschung' : 'Konstruktion') + ' fertig: ' + B[a.key].name + '.');
          // [N] (Nuter, 04.12.2026) Nachricht ins Postfach, wenn etwas fertig ist
          systemBrief(s, sp.id, (slot === 'forschung' ? 'Forschung' : 'Konstruktion') + ' fertig: ' + B[a.key].name, (B[a.key].wirkung ? 'Wirkt jetzt: ' + B[a.key].wirkung.replace(/ *\[[^\]]*\]/g, '') : B[a.key].name + ' ist fertig.'), { art: 'fertig', tech: a.key });
          (sp.fertigZuletzt || (sp.fertigZuletzt = {}))[slot] = { key: a.key, tick: t };
        }
      }
      // Danach die Warteschlangen (so kann eine fertige Forschung gleich eine Konstruktion freigeben)
      for (const slot of ['konstruktion', 'forschung']) if (!sp[slot]) naechsteAusSchlange(s, sp, slot);
    }
    // 1c. Galaxie- und Allianzgebäude fertig
    for (const g of s.galaxien) if (g.gebaeudeBau) gebaeudeFertig(s, g, C.GALAXIE_GEBAEUDE, mitglieder(s, g.id));
    for (const a of s.allianzen || []) if (a.gebaeudeBau) gebaeudeFertig(s, a, C.ALLIANZ_GEBAEUDE, allianzMitglieder(s, a));
    for (const g of s.galaxien) {
      if (!g.bau) continue;
      g.bau = g.bau.filter((b) => { if (b.fertig > t) return true; g.troja += b.anzahl; return false; });
    }
    // 2. Bau fertig
    for (const sp of alle) {
      sp.bau = sp.bau.filter((b) => {
        if (b.fertig > t) return true;
        sp.einheiten[b.typ] += b.anzahl;
        (sp.gebaut || (sp.gebaut = {}))[b.typ] = (sp.gebaut[b.typ] || 0) + b.anzahl; // für Bauquests
        (sp.fertigZuletzt || (sp.fertigZuletzt = {})).einheiten = { typ: b.typ, anzahl: b.anzahl, tick: t };
        systemBrief(s, sp.id, 'Einheiten fertig: ' + b.anzahl + ' ' + E[b.typ].name, b.anzahl + ' ' + E[b.typ].name + ' (' + E[b.typ].art + ') stehen jetzt im Orbit bereit.', { art: 'fertig', einheit: b.typ });
        return false;
      });
    }
    // [N] Bauquests prüfen (nach Konstruktion und Einheitenbau)
    for (const sp of alle) if (!sp.npc) bauquestsPruefen(s, sp);
    // 3. Flottenbewegung
    for (const f of [...s.flotten]) {
      if (f.status === 'hinflug' && f.ankunft === t) f.status = 'im_ziel';
      else if (f.status === 'im_ziel' && t > f.opEnde) startRueckflug(s, f);
      if (f.status === 'rueckflug' && f.rueckkehr <= t) heimkehr(s, f);
    }
    // 4. Kämpfe
    const ziele = [...new Set(s.flotten.filter((f) => f.auftrag === 'angriff').map((f) => f.ziel))];
    for (const z of ziele) kampfAmZiel(s, z);
    // [N] Bonusgalaxien: Haltezähler am Posten, Eroberung, Verschwinden, Auftauchen
    for (const p of seltenePosten(s)) eroberungPruefen(s, p.id);
    seltenTick(s);
    // Flotten ohne Schiffe auflösen
    s.flotten = s.flotten.filter((f) => {
      if (Object.values(f.einheiten).some((n) => n > 0) || f.beute.metall + f.beute.kristall > 0) return true;
      if (f.status === 'im_ziel') abwehrPruefen(s, f); // ganz vernichtet
      abschlussbericht(s, f);
      return false;
    });
    // 5. Reparatur
    for (const sp of alle) {
      const r = sp.reparatur;
      if (!r || r.abTick > t) continue;
      const rep = {};
      for (const [ty, n] of Object.entries(r.verluste)) {
        const x = Math.floor(n * Math.min(1, (E[ty].geschuetz ? C.REPARATUR_GESCHUETZE : C.REPARATUR_SCHIFFE) + bonusWert(s, sp, 'reparatur')));
        if (x) { sp.einheiten[ty] += x; rep[ty] = x; }
      }
      sp.reparatur = null;
      const txt = Object.entries(rep).map(([ty, n]) => n + ' ' + E[ty].name).join(', ');
      nachricht(s, sp, 'Reparatur abgeschlossen: ' + (txt || 'nichts zu reparieren') + '.');
    }
    // 6. NPCs
    if (t % C.NPC_BAU_INTERVALL === 0) for (const sp of alle) if (sp.npc) npcBaut(s, sp);
    // Nur Testbetrieb [N]: Bots greifen in Gruppen an
    if (s.testAngriffe && t % C.TEST_ANGRIFF_INTERVALL === 0) testAngriffsWelle(s);
    // 6b. Einsatzplaner [N]: Abflug zur rechten Zeit, Erinnerung, verpasst
    planTick(s);
    // 6c. Expeditionen [N]: Sternentor finden, Rückkehr, Fundorte
    expeditionTick(s);
    // 7. Verlauf für die Übersicht „Entwicklung“ [N] (Nuter, 04.12.2026)
    const menschen = alle.filter((sp) => !sp.npc);
    if (menschen.length) {
      // Rang nach Punkten unter allen Spielern (ohne Bonusgalaxie-Posten)
      const pk = alle.filter((q) => !q.selten).map((q) => punkte(s, q.id)).sort((a, b) => b - a);
      for (const sp of menschen) verlaufMerken(s, sp, pk);
    }
  }

  // [Lesart] Kennzahlen je Tick: Punkte, Ertrag Metall und Kristall je Tick (nach Steuer),
  // Flottenwert (Rohstoffwert aller Schiffe, auch unterwegs), Geschützwert, Roboter, Ehre.
  // Ältere Einträge werden ausgedünnt, damit der Spielstand klein bleibt (technisch, keine Spielregel).
  // Erweitert (Nuter, 04.12.2026: „alles was man über Zeit sammeln kann“): Rang, Vorrat Metall/Kristall,
  // Rohstoffe gesammelt, Siege, Niederlagen, Roboter gekapert und verloren, Trümmer geborgen,
  // Artefakte, Erfahrung des Flottenkommandanten.
  const VERLAUF_FELDER = ['tick', 'punkte', 'ertragMetall', 'ertragKristall', 'flotte', 'geschuetze', 'roboter', 'ehre',
    'rang', 'metall', 'kristall', 'rohstoffe', 'siege', 'niederlagen', 'gekapert', 'verloren', 'truemmer', 'artefakte', 'erfahrung'];
  const VERLAUF_MAX = 1200;
  function verlaufMerken(s, sp, pk) {
    const e = einkommen(sp, s);
    let flotte = 0, gesch = 0;
    for (const [ty, n] of Object.entries(sp.einheiten)) if (n) { if (E[ty].geschuetz) gesch += n * kosten(ty); else flotte += n * kosten(ty); }
    for (const f of s.flotten) if (f.besitzer === sp.id) for (const [ty, n] of Object.entries(f.einheiten)) flotte += n * kosten(ty);
    const v = sp.verlauf || (sp.verlauf = []);
    const p = punkte(s, sp.id), st = stat(sp);
    const rang = pk ? pk.findIndex((x) => x <= p) + 1 : 0;
    v.push([s.tick, p, Math.floor(e.metall.summe), Math.floor(e.kristall.summe), Math.floor(flotte), Math.floor(gesch), sp.roboter.metall + sp.roboter.kristall, sp.ehre || 0,
      rang, Math.floor(sp.metall), Math.floor(sp.kristall), Math.floor(st.rohstoffe), st.siege, st.niederlagen, st.gekapert, st.verloren, Math.floor(st.truemmer), (sp.artefakte || []).length, (sp.kommandeur && sp.kommandeur.xp) || 0]);
    if (v.length > VERLAUF_MAX) { const alt = v.splice(0, VERLAUF_MAX / 2); v.unshift(...alt.filter((_, i) => i % 2 === 0)); }
  }
  // Verlauf als Liste von Objekten
  const verlauf = (s, id) => ((s.spieler[id] || {}).verlauf || []).map((r) => Object.fromEntries(VERLAUF_FELDER.map((k, i) => [k, r[i] ?? 0])));

  function startRueckflug(s, f) {
    f.status = 'rueckflug';
    f.rueckkehr = s.tick + f.flugzeit;
    abwehrPruefen(s, f);
    abschlussbericht(s, f);
    // [N] Angreifer: zu wenig Träger beim Rückzug → überschüssige Jäger/Bomber gehen
    //     verloren, der Verteidiger kapert davon 20 %.
    // [Lesart] Verteidigungsflotten verlieren nichts (ihre Jäger/Bomber "bleiben im
    //          Orbit"); sie fliegen im Prototyp vollständig heim.
    if (f.auftrag !== 'angriff') return;
    const platz = (f.einheiten.atlas || 0) * C.TRAEGER_KAPAZITAET;
    const last = (f.einheiten.ikarus || 0) + (f.einheiten.ajax || 0);
    if (last > platz) {
      const [wi, wa] = K.verteile(last - platz, [f.einheiten.ikarus || 0, f.einheiten.ajax || 0]);
      f.einheiten.ikarus -= wi;
      f.einheiten.ajax -= wa;
      const ziel = s.spieler[f.ziel];
      const ki = Math.floor(wi * C.JAEGER_KAPERN + 1e-9), ka = Math.floor(wa * C.JAEGER_KAPERN + 1e-9);
      ziel.einheiten.ikarus += ki;
      ziel.einheiten.ajax += ka;
      nachricht(s, s.spieler[f.besitzer], 'Zu wenig Träger: ' + wi + ' Ikarus und ' + wa + ' Ajax mussten zurückbleiben und sind verloren.');
      if (ki + ka) nachricht(s, ziel, 'Vom Angreifer ' + s.spieler[f.besitzer].name + ' zurückgelassen und gekapert: ' + ki + ' Ikarus und ' + ka + ' Ajax.');
    }
  }

  // ---------------- Technologie ----------------
  function einheitForschung(typ) {
    return Object.keys(B).find((k) => B[k].einheit === typ) || null;
  }

  // [N] Steuern nur an die eigene Galaxie, Satz 0–40 % legt der Kommandant fest.
  // [Lesart] Der Satz gilt auf Minen- und Roboterertrag je Tick, abgerundet; NPCs zahlen auch.
  function einkommen(sp, s) {
    const out = {};
    const gal = s ? galaxieVon(s, sp) : null;
    for (const sorte of ['metall', 'kristall']) {
      const satz = gal ? steuerSatz(gal, sorte) : 0;
      let mine = null;
      for (const [k, w] of TECH.FOERDERUNG[sorte]) if (sp.tech[k]) mine = { key: k, wert: w };
      // [N] Sabotage „Minenstörung“: die Förderung dieser Sorte fällt aus
      if (mine && s && sabotageAktiv(s, sp, 'mine') && sp.sabotage.mine.sorte === sorte) mine = { key: mine.key, wert: 0 };
      const rob = sp.roboter[sorte] * C.ERTRAG_JE_ROBOTER;
      // [N] Bonus „Mehr Produktion“ aus seltenen Galaxien
      const bonus = s ? Math.floor(((mine ? mine.wert : 0) + rob) * bonusWert(s, sp, 'produktion')) : 0;
      const steuer = Math.floor(((mine ? mine.wert : 0) + rob + bonus) * satz / 100);
      out[sorte] = { mine: mine ? mine.wert : 0, mineName: mine ? B[mine.key].name : '–', roboter: rob, bonus, steuer, summe: (mine ? mine.wert : 0) + rob + bonus - steuer };
    }
    return out;
  }

  // Ist ein Eintrag erfüllt? Einheiten (blau) sind erfüllt, sobald alles davor erfüllt ist.
  function erfuellt(sp, k) {
    const b = B[k];
    if (b.art === 'einheit') return b.braucht.every((x) => erfuellt(sp, x));
    return !!sp.tech[k];
  }
  const fehlend = (sp, k) => B[k].braucht.filter((x) => !erfuellt(sp, x)).map((x) => B[x].name).join(', ');

  // Zustand eines Eintrags: 'fertig' | 'laeuft' | 'moeglich' | 'gesperrt' | 'ausgeschlossen' | 'aus' | 'frei'
  function techStatus(sp, k) {
    const b = B[k];
    if (b.art === 'einheit') return erfuellt(sp, k) ? 'frei' : 'gesperrt';
    if (sp.tech[k]) return 'fertig';
    if ((sp.forschung && sp.forschung.key === k) || (sp.konstruktion && sp.konstruktion.key === k)) return 'laeuft';
    if (inSchlange(sp, k)) return 'geplant';
    if (b.aus) return 'aus';
    if (b.oder && Object.keys(B).some((o) => o !== k && B[o].oder === b.oder && (sp.tech[o] || vorgemerkt(sp, o)))) return 'ausgeschlossen';
    return b.braucht.every((x) => erfuellt(sp, x)) ? 'moeglich' : 'gesperrt';
  }

  // ---------------- Bauschleife ----------------
  // [Nuter-Wunsch] Mehrere Aufträge nacheinander.
  // [Lesart] Bezahlt wird erst, wenn ein Auftrag wirklich startet. Fehlen dann Rohstoffe,
  //          wartet er, bis genug da ist. Keine Höchstzahl in der Schleife (noch offen).
  const schlange = (sp, slot) => {
    if (!sp.warteschlange) sp.warteschlange = { konstruktion: [], forschung: [] };
    return sp.warteschlange[slot];
  };
  const slotVon = (k) => (B[k].art === 'forschung' ? 'forschung' : 'konstruktion');
  const inSchlange = (sp, k) => schlange(sp, slotVon(k)).includes(k);
  const laeuft = (sp, k) => (sp.forschung && sp.forschung.key === k) || (sp.konstruktion && sp.konstruktion.key === k);
  const vorgemerkt = (sp, k) => laeuft(sp, k) || inSchlange(sp, k);
  // Erfüllt oder kommt sicher, weil es läuft oder vorgemerkt ist
  function kommt(sp, k) {
    const b = B[k];
    if (b.art === 'einheit') return b.braucht.every((x) => kommt(sp, x));
    return !!sp.tech[k] || vorgemerkt(sp, k);
  }

  // Kann k jetzt in die Schleife? Voraussetzungen müssen fertig sein, laufen oder schon vorgemerkt sein.
  function vormerken(s, id, k) {
    const sp = s.spieler[id];
    const b = B[k];
    if (!b) fehler('Unbekannt.');
    if (b.art === 'einheit') fehler(b.name + ' wird nicht erforscht, sondern automatisch frei.');
    const st = techStatus(sp, k);
    if (st === 'fertig') fehler(b.name + ' ist schon fertig.');
    if (st === 'laeuft') fehler(b.name + ' läuft schon.');
    if (st === 'geplant') fehler(b.name + ' ist schon vorgemerkt.');
    if (st === 'aus') fehler(b.name + ' ist nicht im Spiel.');
    if (st === 'ausgeschlossen') fehler(b.name + ' ist durch deine Entscheidung ausgeschlossen.');
    const fehlt = b.braucht.filter((x) => !kommt(sp, x));
    if (fehlt.length) fehler('Erst vormerken: ' + fehlt.map((x) => B[x].name).join(', ') + '.');
    const slot = slotVon(k);
    // Andere Slot-Art: die Voraussetzung muss dort laufen oder vorgemerkt sein, das ist erlaubt.
    schlange(sp, slot).push(k);
    if (!sp[slot]) naechsteAusSchlange(s, sp, slot);
  }

  function ausSchlange(s, id, k) {
    const sp = s.spieler[id];
    const q = schlange(sp, slotVon(k));
    const i = q.indexOf(k);
    if (i < 0) fehler('Nicht in der Warteschlange.');
    q.splice(i, 1);
    schlangeBereinigen(sp);
  }

  // Was in der Schleife auf etwas Entferntes aufbaute, fliegt mit raus
  function schlangeBereinigen(sp) {
    let geaendert = true;
    while (geaendert) {
      geaendert = false;
      for (const slot of ['konstruktion', 'forschung']) {
        const q = schlange(sp, slot);
        const i = q.findIndex((x) => !B[x].braucht.every((v) => kommt(sp, v)));
        if (i >= 0) { q.splice(i, 1); geaendert = true; }
      }
    }
  }

  // Startet den ersten Auftrag der Schleife, wenn möglich. Fehlende Rohstoffe: warten.
  function naechsteAusSchlange(s, sp, slot) {
    const q = schlange(sp, slot);
    while (q.length && !sp[slot]) {
      const k = q[0];
      const b = B[k];
      if (!b.braucht.every((x) => erfuellt(sp, x))) {
        // Voraussetzung läuft noch (z. B. in der anderen Schleife) → warten; fehlt sie ganz → entfernen
        if (b.braucht.every((x) => kommt(sp, x))) return;
        q.shift();
        nachricht(s, sp, 'Aus der Warteschlange entfernt: ' + b.name + ' (Voraussetzung fehlt).');
        continue;
      }
      if (b.kosten.metall > sp.metall || b.kosten.kristall > sp.kristall) return;
      q.shift();
      sp.metall -= b.kosten.metall;
      sp.kristall -= b.kosten.kristall;
      sp[slot] = { key: k, start: s.tick, fertig: s.tick + b.dauer };
    }
  }

  function starteTech(s, id, k) {
    const sp = s.spieler[id];
    const b = B[k];
    if (!b) fehler('Unbekannt.');
    if (b.art === 'einheit') fehler(b.name + ' wird nicht erforscht, sondern automatisch frei.');
    const st = techStatus(sp, k);
    if (st === 'fertig') fehler(b.name + ' ist schon fertig.');
    if (st === 'laeuft') fehler(b.name + ' läuft schon.');
    if (st === 'aus') fehler(b.name + ' ist nicht im Spiel.');
    if (st === 'ausgeschlossen') fehler(b.name + ' ist durch deine Entscheidung ausgeschlossen.');
    if (st === 'gesperrt') fehler('Voraussetzungen fehlen: ' + fehlend(sp, k) + '.');
    // [Lesart] Gleichzeitig eine Konstruktion und eine Forschung.
    const slot = b.art === 'forschung' ? 'forschung' : 'konstruktion';
    if (sp[slot]) fehler('Es läuft schon ' + (slot === 'forschung' ? 'eine Forschung' : 'eine Konstruktion') + ': ' + B[sp[slot].key].name + '.');
    if (b.kosten.metall > sp.metall || b.kosten.kristall > sp.kristall) fehler('Nicht genug Rohstoffe (' + b.kosten.metall + ' Metall, ' + b.kosten.kristall + ' Kristall nötig).');
    sp.metall -= b.kosten.metall;
    sp.kristall -= b.kosten.kristall;
    sp[slot] = { key: k, start: s.tick, fertig: s.tick + b.dauer };
  }

  // [GN] Abbruch: nicht Verbautes zurück plus 20 % des bereits Verbauten.
  function brichAb(s, id, slot) {
    const sp = s.spieler[id];
    const a = sp[slot];
    if (!a) fehler('Nichts zum Abbrechen.');
    const b = B[a.key];
    const fortschritt = Math.min(1, (s.tick - a.start) / (a.fertig - a.start));
    const quote = 1 - fortschritt + 0.2 * fortschritt;
    sp.metall += Math.floor(b.kosten.metall * quote + 1e-6);
    sp.kristall += Math.floor(b.kosten.kristall * quote + 1e-6);
    sp[slot] = null;
    schlangeBereinigen(sp);
    return quote;
  }

  function allesFreischalten(s, id) {
    const sp = s.spieler[id];
    for (const k of Object.keys(B)) if (!B[k].aus && !B[k].oder && B[k].art !== 'einheit') sp.tech[k] = true;
    if (!sp.tech.offensive_flotte && !sp.tech.defensive_flotte) sp.tech.offensive_flotte = true;
    sp.forschung = null;
    sp.konstruktion = null;
    sp.warteschlange = { konstruktion: [], forschung: [] };
  }

  function macht(s, id) {
    let p = 0;
    const sp = s.spieler[id];
    for (const [t, n] of Object.entries(sp.einheiten)) if (!E[t].geschuetz) p += n * kosten(t);
    for (const f of s.flotten) if (f.besitzer === id) for (const [t, n] of Object.entries(f.einheiten)) p += n * kosten(t);
    return p;
  }

  // ---------------- Galaxie: Kommandant, Steuer, Kasse, Ausschluss ----------------
  // [N] Wahlen sind jederzeit offen, jeder sieht, wer wen wählt, man darf sich selbst wählen.
  //     Es braucht eine Mehrheit. Bei Gleichstand bleibt der bisherige Kommandant.
  //     Gibt es keinen (oder ist er weg), bleibt das Amt frei bis zu einer Mehrheit.
  //     Inaktive dürfen nicht blockieren.
  // [Lesart] Mehrheit = mehr als die Hälfte der aktiven menschlichen Mitglieder.
  //          Gleichstand = der bisherige hat genau die Hälfte: er bleibt. Unter der Hälfte ist er
  //          abgewählt; dann bleibt das Amt frei, bis jemand mehr als die Hälfte hat.
  //          NPCs wählen nicht und zählen nicht mit; Stimmen Inaktiver zählen nicht.
  const waehler = (s, gid) => mitglieder(s, gid).filter((p) => !p.npc && !p.inaktiv);
  function kommandantErmitteln(s, gid) {
    const g = s.galaxien.find((x) => x.id === gid);
    g.stimmen = g.stimmen || {};
    const aktiv = waehler(s, gid);
    const zaehl = {};
    for (const p of aktiv) {
      const k = g.stimmen[p.id];
      if (k && s.spieler[k] && s.spieler[k].galaxie === gid) zaehl[k] = (zaehl[k] || 0) + 1;
    }
    const noetig = Math.floor(aktiv.length / 2) + 1;
    const mitMehrheit = Object.keys(zaehl).find((k) => zaehl[k] >= noetig);
    const alt = g.kommandant && s.spieler[g.kommandant] && s.spieler[g.kommandant].galaxie === gid ? g.kommandant : null;
    let neu = null;
    const test = s.testKommandant && s.spieler[s.testKommandant] && s.spieler[s.testKommandant].galaxie === gid ? s.testKommandant : null;
    if (test) neu = test; // Testschalter schlägt die Wahl
    else if (mitMehrheit) neu = mitMehrheit;
    else if (alt && (zaehl[alt] || 0) * 2 >= aktiv.length && zaehl[alt] > 0) neu = alt;
    if (neu !== (g.kommandant || null)) {
      for (const p of mitglieder(s, gid)) nachricht(s, p, neu ? 'Neuer Kommandant der Galaxie: ' + s.spieler[neu].name + '.' : 'Die Galaxie hat keinen Kommandanten mehr (keine Mehrheit).');
    }
    g.kommandant = neu;
    return { zaehl, noetig, aktiv: aktiv.length, kommandant: neu };
  }
  function waehle(s, id, kandidat) {
    const sp = s.spieler[id];
    if (sp.npc) fehler('NPCs wählen nicht.');
    const g = galaxieVon(s, sp);
    if (kandidat) {
      const k = s.spieler[kandidat];
      if (!k || k.galaxie !== g.id) fehler('Nur Mitglieder der eigenen Galaxie sind wählbar.');
      if (k.npc) fehler('NPCs sind nicht wählbar.');
    }
    g.stimmen = g.stimmen || {};
    if (kandidat) g.stimmen[id] = kandidat; else delete g.stimmen[id];
    return kommandantErmitteln(s, g.id);
  }
  function setzeTestKommandant(s, id) {
    const alt = s.testKommandant && s.spieler[s.testKommandant];
    s.testKommandant = id || null;
    if (alt) kommandantErmitteln(s, alt.galaxie);
    if (id) kommandantErmitteln(s, s.spieler[id].galaxie);
  }
  function istKommandant(s, id) {
    const g = galaxieVon(s, s.spieler[id]);
    return g.kommandant === id;
  }
  // ---------------- Sabotage [N] ----------------
  // [N] (Nuter, 04.12.2026) Agenten-Sabotage auf Spieler, Galaxie und Allianz. Abwehr durch Forschung,
  //     ein gescheiterter Versuch wird entdeckt und zeigt dem Opfer den Täter.
  // [Lesart] Chance = Grundchance − Abwehr, mindestens SABOTAGE_MIN_CHANCE. Abwehr = Optoelektrische
  //          Störfelder: beim Spieler ganz, bei Galaxie und Allianz nach dem Anteil der Mitglieder, die sie haben.
  //          Kosten werden auch beim Scheitern fällig. Nicht gegen die eigene Galaxie oder Allianz.
  //          Gelingt sie, erfährt das Opfer nur, was passiert ist, nicht von wem.
  const SABOTAGE_SPERRE = { lagebild: ['taktikzentrum', 'operationszentrale'], funk: ['relaisstation'] };
  function sabotageAktiv(s, ebene, art) { return !!(ebene && ebene.sabotage && ebene.sabotage[art] && ebene.sabotage[art].bis > s.tick); }
  function gebaeudeWirkt(s, g, key) {
    if (!gebaeudeStufe(g, key)) return false;
    return !Object.entries(SABOTAGE_SPERRE).some(([art, keys]) => keys.includes(key) && sabotageAktiv(s, g, art));
  }
  function sabotageZiel(s, art, ziel) {
    const e = C.SABOTAGE[art].ebene;
    if (e === 'spieler') return s.spieler[ziel];
    if (e === 'galaxie') return s.galaxien.find((x) => String(x.id) === String(ziel) && !x.selten && !x.weg);
    return (s.allianzen || []).find((x) => x.id === ziel);
  }
  function sabotageChance(s, art, ziel) {
    const e = C.SABOTAGE[art].ebene, z = sabotageZiel(s, art, ziel);
    if (!z) return 0;
    const leute = e === 'spieler' ? [z] : e === 'galaxie' ? mitglieder(s, z.id).filter((q) => !q.npc) : allianzMitglieder(s, z).filter((q) => !q.npc);
    const anteil = leute.length ? leute.filter((q) => q.tech && q.tech.stoerfelder).length / leute.length : 0;
    return Math.max(C.SABOTAGE_MIN_CHANCE, C.SABOTAGE_CHANCE - C.SABOTAGE_ABWEHR_STOERFELDER * anteil);
  }
  function sabotageOpfer(s, art, z) {
    const e = C.SABOTAGE[art].ebene;
    if (e === 'spieler') return [z];
    if (e === 'galaxie') return mitglieder(s, z.id).filter((q) => !q.npc);
    return allianzMitglieder(s, z).filter((q) => !q.npc);
  }
  function sabotieren(s, id, art, ziel, sorte) {
    const sp = s.spieler[id], d = C.SABOTAGE[art];
    if (!d) fehler('Unbekannte Sabotage.');
    if (sp.npc) fehler('NPCs sabotieren nicht.');
    const z = sabotageZiel(s, art, ziel);
    if (!z) fehler('Ziel unbekannt.');
    const meineAl = allianzVonSpieler(s, sp);
    if (d.ebene === 'spieler') {
      if (z.id === id) fehler('Dich selbst sabotierst du nicht.');
      if (z.npc) fehler('NPCs haben nichts zu sabotieren.');
      if (z.galaxie === sp.galaxie) fehler('Nicht gegen die eigene Galaxie.');
      if (meineAl && allianzVonSpieler(s, z) === meineAl) fehler('Nicht gegen die eigene Allianz.');
    } else if (d.ebene === 'galaxie') {
      if (z.id === sp.galaxie) fehler('Nicht gegen die eigene Galaxie.');
      if (meineAl && allianzVon(s, z) === meineAl) fehler('Nicht gegen die eigene Allianz.');
    } else if (meineAl === z) fehler('Nicht gegen die eigene Allianz.');
    if (art === 'mine' && sorte !== 'metall' && sorte !== 'kristall') fehler('Metall- oder Kristallmine?');
    if (sp.sabotageZuletzt != null && s.tick < sp.sabotageZuletzt + C.SABOTAGE_PAUSE) fehler('Deine Agenten brauchen noch ' + (sp.sabotageZuletzt + C.SABOTAGE_PAUSE - s.tick) + ' Ticks Pause.');
    if (sabotageAktiv(s, z, art)) fehler('Dort läuft diese Sabotage schon.');
    if (sp.metall < d.kosten || sp.kristall < d.kosten) fehler('Die Agenten kosten ' + d.kosten + ' Metall und ' + d.kosten + ' Kristall.');
    sp.metall -= d.kosten; sp.kristall -= d.kosten;
    sp.sabotageZuletzt = s.tick;
    const chance = sabotageChance(s, art, ziel);
    const erfolg = zufall(s) < chance;
    const opfer = sabotageOpfer(s, art, z);
    const wo = d.ebene === 'spieler' ? 'bei dir' : d.ebene === 'galaxie' ? 'in eurer Galaxie' : 'in eurer Allianz';
    if (!erfolg) {
      for (const q of opfer) systemBrief(s, q.id, 'Sabotage abgewehrt: ' + d.name, 'Agenten von ' + sp.name + ' (' + sp.galaxie + ':' + sp.platz + ') wollten ' + wo + ' „' + d.name + '“ ausführen und wurden entdeckt.', { art: 'system' });
      systemBrief(s, id, 'Sabotage gescheitert: ' + d.name, 'Deine Agenten wurden entdeckt. Das Opfer weiß jetzt, dass du es warst.', { art: 'system' });
      return { erfolg: false, chance };
    }
    let mehr = '';
    if (art === 'kasse') {
      const kasse = z.kasse || { metall: 0, kristall: 0 };
      const beute = {};
      for (const r of ['metall', 'kristall']) { beute[r] = Math.min(d.max, Math.floor(kasse[r] * d.anteil)); kasse[r] -= beute[r]; sp[r] += beute[r]; }
      mehr = ' Gestohlen: ' + beute.metall + ' Metall, ' + beute.kristall + ' Kristall.';
      systemBrief(s, id, 'Sabotage gelungen: ' + d.name, 'Deine Agenten haben die Allianzkasse von ' + z.name + ' angezapft.' + mehr, { art: 'system' });
    } else {
      z.sabotage = z.sabotage || {};
      const eintrag = { bis: s.tick + d.dauer, von: s.tick };
      if (art === 'mine') eintrag.sorte = sorte;
      if (art === 'propaganda') {
        const m = allianzMitglieder(s, z);
        const echt = m.length ? Math.round(m.reduce((x, q) => x + punkte(s, q.id), 0) / m.length) : 0;
        eintrag.schnitt = Math.round(echt * (zufall(s) < 0.5 ? 0.4 : 2.5));
        eintrag.motto = ['Wir lösen uns auf.', 'Suchen dringend Schutz.', 'Unbesiegbar seit Tag 1.', 'Alle Kassen leer.'][zufallInt(s, 0, 3)];
      }
      z.sabotage[art] = eintrag;
      systemBrief(s, id, 'Sabotage gelungen: ' + d.name, 'Wirkt bis Tick ' + eintrag.bis + '.', { art: 'system' });
    }
    for (const q of opfer) systemBrief(s, q.id, 'Sabotage: ' + d.name, d.text + (d.dauer ? ' Bis Tick ' + (s.tick + d.dauer) + '.' : '') + mehr + ' Die Täter sind unbekannt.', { art: 'system' });
    return { erfolg: true, chance };
  }
  // Laufende Sabotagen, die einen Spieler betreffen (eigene, Galaxie, Allianz)
  function sabotageGegen(s, id) {
    const sp = s.spieler[id], g = galaxieVon(s, sp), a = allianzVonSpieler(s, sp);
    const out = [];
    for (const [ebene, obj] of [['spieler', sp], ['galaxie', g], ['allianz', a]]) for (const art of Object.keys((obj && obj.sabotage) || {})) if (sabotageAktiv(s, obj, art)) out.push({ ebene, art, ...obj.sabotage[art] });
    return out;
  }

  // ---------------- Expeditionen und Sternentor [N] ----------------
  // [N] (Nuter, 04.12.2026) Expeditionen bringen Schiffe und überbrücken die Anfangsbauzeit.
  // [Lesart] Jede Expedition braucht ein freies Team und eine Begleitflotte (mindestens 1 Schiff).
  //          Bei der Rückkehr bringt sie Schiffe EINES zufälligen Typs mit, im Wert von wert × Faktor
  //          (Faktor steigt mit den Punkten bis zur Grenze, Punkte beim Start). Je teurer ein Typ, desto seltener.
  //          Die Begleitflotte verliert zufällig 0 bis Höchstverlust (hängt vom Fundwert ab).
  function expFaktor(s, id) { return Math.min(C.EXP_GRENZE, 1 + punkte(s, id) / C.EXP_PUNKTE_JE_PLUS); }
  const expTypen = () => C.SCHIFFE.filter((t) => !E[t].nurGalaxie);
  // Wahrscheinlichkeit je Schiffstyp für ein Ziel
  function expChancen(ziel) {
    const z = C.EXP_ZIELE[ziel];
    const w = expTypen().map((t) => [t, Math.pow(1 / kosten(t), z.selten)]);
    const sum = w.reduce((a, [, x]) => a + x, 0);
    return Object.fromEntries(w.map(([t, x]) => [t, x / sum]));
  }
  function expTypZiehen(s, ziel) {
    const ch = expChancen(ziel);
    let r = zufall(s);
    for (const [t, p] of Object.entries(ch)) { r -= p; if (r < 0) return t; }
    return Object.keys(ch)[0];
  }
  function expRisiko(fundWert, begleitWert) { return Math.min(C.EXP_RISIKO_MAX, begleitWert > 0 ? C.EXP_RISIKO * fundWert / begleitWert : C.EXP_RISIKO_MAX); }
  // [N] Ein Team kostet eine Tagesproduktion.
  function teamKosten(s, id) {
    const e = einkommen(s.spieler[id], s);
    return { metall: Math.max(0, e.metall.summe) * 96 * C.EXP_TEAM_TAGE, kristall: Math.max(0, e.kristall.summe) * 96 * C.EXP_TEAM_TAGE };
  }
  function expTeams(sp) { return sp.sternentor ? (sp.expTeams || 1) : 0; }
  function expeditionenVon(s, id) { return (s.expeditionen || []).filter((x) => x.besitzer === id); }
  function teamEinstellen(s, id) {
    const sp = s.spieler[id];
    if (!sp.sternentor) fehler('Ohne Sternentor keine Expeditionen.');
    const n = expTeams(sp);
    if (n >= C.EXP_TEAMS.length) fehler('Mehr als ' + C.EXP_TEAMS.length + ' Teams gibt es nicht.');
    const k = teamKosten(s, id);
    if (sp.metall < k.metall || sp.kristall < k.kristall) fehler('Ein neues Team kostet eine Tagesproduktion: ' + k.metall + ' Metall und ' + k.kristall + ' Kristall.');
    sp.metall -= k.metall; sp.kristall -= k.kristall;
    sp.expTeams = n + 1;
    return C.EXP_TEAMS[n];
  }
  function expeditionStarten(s, id, ziel, begleitung) {
    const sp = s.spieler[id], z = C.EXP_ZIELE[ziel];
    if (!sp.sternentor) fehler('Ohne Sternentor keine Expeditionen.');
    if (!z) fehler('Ziel: nah, mittel oder fern.');
    const unterwegs = expeditionenVon(s, id).filter((x) => x.art === 'expedition');
    const frei = [...Array(expTeams(sp)).keys()].find((i) => !unterwegs.some((x) => x.team === i));
    if (frei === undefined) fehler('Alle Teams sind unterwegs.');
    const einh = {};
    for (const [t, n0] of Object.entries(begleitung || {})) {
      const n = Math.floor(Number(n0) || 0);
      if (!n) continue;
      if (!E[t] || E[t].geschuetz) fehler('Geschütze können nicht fliegen.');
      if (n < 0 || n > (sp.einheiten[t] || 0)) fehler('Nicht genug ' + E[t].name + ' im Orbit.');
      einh[t] = n;
    }
    if (!Object.keys(einh).length) fehler('Eine Expedition braucht eine Begleitflotte (mindestens 1 Schiff).');
    for (const [t, n] of Object.entries(einh)) sp.einheiten[t] -= n;
    s.expeditionen = s.expeditionen || [];
    const x = { id: 'ex' + s.naechsteId++, art: 'expedition', besitzer: id, team: frei, ziel, start: s.tick, ende: s.tick + z.dauer, begleitung: einh, faktor: expFaktor(s, id) };
    s.expeditionen.push(x);
    return x;
  }
  // [N] Fundorte: für alle sichtbar (2 Std), wer zuerst da ist, holt sie. Kommen mehrere im selben Tick an:
  // [Lesart] ein Kampftick nach dem normalen Kampfsystem, die größte Flotte (Rohstoffwert) gilt als
  //          Verteidiger, alle anderen als Angreifer. Wer danach den meisten Wert hat, holt den Fund.
  //          Flug hin und zurück je FUNDORT_FLUG Ticks.
  function fundortAnfliegen(s, id, fid, begleitung) {
    const sp = s.spieler[id], fo = (s.fundorte || []).find((x) => x.id === fid && !x.weg);
    if (!fo) fehler('Diesen Fundort gibt es nicht mehr.');
    if (!sp.sternentor) fehler('Fundorte erreichst du nur durch das Sternentor.');
    const einh = {};
    for (const [t, n0] of Object.entries(begleitung || {})) {
      const n = Math.floor(Number(n0) || 0);
      if (!n) continue;
      if (!E[t] || E[t].geschuetz) fehler('Geschütze können nicht fliegen.');
      if (n < 0 || n > (sp.einheiten[t] || 0)) fehler('Nicht genug ' + E[t].name + ' im Orbit.');
      einh[t] = n;
    }
    if (!Object.keys(einh).length) fehler('Keine Schiffe ausgewählt.');
    const dauer = C.FUNDORT_FLUG;
    if (s.tick + dauer > fo.bis) fehler('Zu spät: der Fundort ist weg, bevor du ankommst.');
    for (const [t, n] of Object.entries(einh)) sp.einheiten[t] -= n;
    const x = { id: 'ex' + s.naechsteId++, art: 'bergung', besitzer: id, fundort: fid, ziel: fo.ziel, start: s.tick, ankunft: s.tick + dauer, ende: s.tick + 2 * dauer, begleitung: einh };
    s.expeditionen = s.expeditionen || [];
    s.expeditionen.push(x);
    return x;
  }
  const wertVonEinh = (e) => Object.entries(e).reduce((a, [t, n]) => a + n * kosten(t), 0);
  function zuHause(sp, e) { for (const [t, n] of Object.entries(e)) sp.einheiten[t] = (sp.einheiten[t] || 0) + n; }
  function bestenlisteMerken(s, sp, wert, wie, ziel) {
    s.expBestenliste = (s.expBestenliste || []).concat([{ spieler: sp.id, name: sp.name, wert, wie, ziel, tick: s.tick }]).sort((a, b) => b.wert - a.wert).slice(0, 50);
  }
  function expeditionZurueck(s, x) {
    const sp = s.spieler[x.besitzer], z = C.EXP_ZIELE[x.ziel];
    // Fund: Schiffe eines Typs, teure seltener
    const typ = expTypZiehen(s, x.ziel);
    const anzahl = Math.max(1, Math.floor(z.wert * x.faktor / kosten(typ)));
    const fund = { [typ]: anzahl };
    // Risiko für die Begleitflotte hängt von der Höhe der Belohnung ab
    const hoechst = expRisiko(wertVonEinh(fund), wertVonEinh(x.begleitung));
    const verlust = {};
    for (const [t, n] of Object.entries(x.begleitung)) {
      const v = Math.floor(n * zufall(s) * hoechst);
      if (v > 0) verlust[t] = v;
      x.begleitung[t] = n - v;
    }
    zuHause(sp, x.begleitung); zuHause(sp, fund);
    const wert = wertVonEinh(fund);
    bestenlisteMerken(s, sp, wert, 'Expedition', x.ziel);
    stat(sp).expeditionen = (stat(sp).expeditionen || 0) + 1;
    let fundortText = '';
    if (zufall(s) < z.fundChance) {
      const fo = fundortAnlegen(s, x.ziel, sp);
      fundortText = '\nDein Team hat außerdem ' + fo.name + ' entdeckt (' + einheitenListe([fo.schiffe]) + '). Alle können es sehen: wer zuerst da ist, holt es!';
    }
    systemBrief(s, sp.id, 'Expedition zurück: Team ' + C.EXP_TEAMS[x.team] + ' (' + z.name + ')',
      'Gefunden: ' + anzahl + ' ' + E[typ].name + '.\nVerluste der Begleitflotte: ' + (Object.keys(verlust).length ? einheitenListe([verlust]) : 'keine') + '.' + fundortText, { art: 'fertig' });
    x.ergebnis = { fund, verlust };
  }
  function fundortAnlegen(s, ziel, finder) {
    const z = C.EXP_ZIELE[ziel];
    const typ = expTypZiehen(s, ziel);
    const anzahl = Math.max(1, Math.floor(z.wert * C.FUNDORT_WERT_FAKTOR / kosten(typ)));
    s.fundorte = s.fundorte || [];
    const art = zufall(s) < 0.5 ? 'Wrackfeld' : 'Verlassene Flotte';
    const fo = { id: 'fo' + s.naechsteId++, name: art + ' ' + (s.fundorte.length + 1), ziel, schiffe: { [typ]: anzahl }, finder: finder.id, seit: s.tick, bis: s.tick + C.FUNDORT_OFFEN, weg: false };
    s.fundorte.push(fo);
    for (const q of Object.values(s.spieler)) if (!q.npc && q.id !== finder.id) systemBrief(s, q.id, 'Fundort entdeckt: ' + fo.name, finder.name + ' hat einen Fundort (' + z.name + ') entdeckt: ' + einheitenListe([fo.schiffe]) + '. Wer zuerst mit seiner Flotte da ist, holt ihn (Menü Flotten → Expeditionen).', { art: 'gemeinschaft' });
    return fo;
  }
  function fundortAnkunft(s, fo, liste) {
    const t = s.tick;
    if (fo.weg) { for (const x of liste) x.ergebnis = { leer: true }; return; }
    let sieger = liste[0];
    if (liste.length > 1) {
      const sortiert = [...liste].sort((a, b) => wertVonEinh(b.begleitung) - wertVonEinh(a.begleitung));
      const v = sortiert[0], ang = sortiert.slice(1);
      const erg = K.kampftick(C, { phase: 'voll', angreifer: ang.map((x) => ({ id: x.id, einheiten: { ...x.begleitung } })), verteidiger: [{ id: v.id, einheiten: { ...v.begleitung } }], roboter: { metall: 0, kristall: 0 }, schutzProzent: 0 });
      ang.forEach((x, i) => verlustAbziehen(x.begleitung, erg.verlusteAngreifer[i]));
      verlustAbziehen(v.begleitung, erg.verlusteVerteidiger[0]);
      sieger = [...liste].sort((a, b) => wertVonEinh(b.begleitung) - wertVonEinh(a.begleitung))[0];
      if (!wertVonEinh(sieger.begleitung)) sieger = null;
      const namen = liste.map((x) => s.spieler[x.besitzer].name).join(', ');
      for (const x of liste) systemBrief(s, x.besitzer, 'Kampf am Fundort: ' + fo.name, 'Im selben Tick kamen an: ' + namen + '.\nVerluste: ' + einheitenListe([...erg.verlusteAngreifer, ...erg.verlusteVerteidiger]) + '\n' + (sieger ? s.spieler[sieger.besitzer].name + ' holt den Fund.' : 'Niemand hat überlebt, der Fund bleibt liegen.'), { art: 'kampf' });
    }
    if (!sieger) return;
    for (const [tt, n] of Object.entries(fo.schiffe)) sieger.begleitung[tt] = (sieger.begleitung[tt] || 0) + n;
    sieger.ergebnis = { fund: { ...fo.schiffe } };
    fo.weg = true; fo.geholtVon = sieger.besitzer; fo.geholt = t;
    const sp = s.spieler[sieger.besitzer];
    bestenlisteMerken(s, sp, wertVonEinh(fo.schiffe), fo.name, fo.ziel);
    for (const x of liste) if (x !== sieger) x.ergebnis = { verloren: true };
    for (const x of (s.expeditionen || []).filter((y) => y.art === 'bergung' && y.fundort === fo.id && y.ankunft > t)) x.zuSpaet = true;
  }
  function expeditionTick(s) {
    const t = s.tick;
    // Auch wenn die Metallmine anders fertig wurde (Testwerkzeug „alles fertig“, alter Spielstand): Fund einplanen.
    for (const sp of Object.values(s.spieler)) if (!sp.npc && !sp.selten && sp.tech && sp.tech.metallmine && !sp.sternentor && sp.sternentorFund == null) sp.sternentorFund = t + zufallInt(s, C.STERNENTOR_FUND_TICKS[0], C.STERNENTOR_FUND_TICKS[1]);
    for (const sp of Object.values(s.spieler)) if (sp.sternentorFund != null && !sp.sternentor && t >= sp.sternentorFund) {
      sp.sternentor = { gefunden: t }; sp.expTeams = 1;
      systemBrief(s, sp.id, 'Artefakt gefunden: Sternentor', 'Beim Graben für deine Metallmine sind deine Arbeiter auf ein uraltes Tor gestoßen: das Sternentor.\nDurch das Tor kannst du Expeditionen schicken, die Schiffe mitbringen (Menü Flotten → Expeditionen). Team ' + C.EXP_TEAMS[0] + ' steht bereit.', { art: 'fertig' });
    }
    if (!s.expeditionen) return;
    // Ankunft an Fundorten (gruppiert)
    const ankunft = {};
    for (const x of s.expeditionen) if (x.art === 'bergung' && x.ankunft === t) (ankunft[x.fundort] = ankunft[x.fundort] || []).push(x);
    for (const [fid, liste] of Object.entries(ankunft)) fundortAnkunft(s, (s.fundorte || []).find((f) => f.id === fid) || { weg: true }, liste);
    for (const x of s.expeditionen.filter((y) => y.ende <= t)) {
      if (x.art === 'expedition') expeditionZurueck(s, x);
      else {
        const sp = s.spieler[x.besitzer];
        zuHause(sp, x.begleitung);
        systemBrief(s, sp.id, 'Bergungsflotte zurück', x.ergebnis && x.ergebnis.fund ? 'Mitgebracht: ' + einheitenListe([x.ergebnis.fund]) + '.' : 'Der Fundort war schon leer oder verloren. Die Flotte ist zurück.', { art: 'fertig' });
      }
    }
    s.expeditionen = s.expeditionen.filter((y) => y.ende > t);
    for (const fo of s.fundorte || []) if (!fo.weg && t >= fo.bis) fo.weg = true;
    s.fundorte = (s.fundorte || []).filter((fo) => !fo.weg || t < (fo.geholt || fo.bis) + 96);
  }

  // ---------------- Einsatzplaner [N] ----------------
  // [N] (Nuter, 04.12.2026) Gemeinsame Angriffe und Verteidigungen planen.
  // [Lesart] Ein Plan gehört zur Galaxie oder zur Allianz, hat ein Ziel und einen gemeinsamen
  //          Ankunftstick. Teilnehmer sagen Schiffe zu. Jeder sieht, wer was schickt und wann er
  //          losfliegen muss (Abflug = Ankunft − eigene Flugzeit). Die Schiffe bleiben bis zum Abflug
  //          zu Hause. Mit „automatisch starten“ fliegen sie im Abflugtick von selbst los, sonst kommt
  //          im Abflugtick eine Erinnerung. Wer zu spät startet, kommt später an.
  function planBereichOk(s, id, bereich) {
    const sp = s.spieler[id];
    if (bereich === 'galaxie:' + sp.galaxie) return true;
    const al = allianzVonSpieler(s, sp);
    return !!(al && bereich === 'allianz:' + al.id);
  }
  function planMitglieder(s, bereich) {
    const [art, wer] = bereich.split(':');
    if (art === 'galaxie') return mitglieder(s, Number(wer));
    const a = (s.allianzen || []).find((x) => x.id === wer);
    return a ? allianzMitglieder(s, a) : [];
  }
  function planAbflug(s, plan, pid) {
    const sp = s.spieler[pid], zp = s.spieler[plan.ziel];
    return plan.ankunft - flugzeit(s, pid, plan.art, sp.galaxie === zp.galaxie);
  }
  function planeFuer(s, id) {
    return (s.plaene || []).filter((pl) => planBereichOk(s, id, pl.bereich));
  }
  function planAnlegen(s, id, { art, ziel, ankunft, bereich, notiz }) {
    const sp = s.spieler[id], zp = s.spieler[ziel];
    if (sp.npc) fehler('NPCs planen nicht.');
    if (art !== 'angriff' && art !== 'verteidigung') fehler('Angriff oder Verteidigung?');
    if (!zp || zp.weg) fehler('Ziel unbekannt.');
    if (!planBereichOk(s, id, bereich)) fehler('Planen kannst du nur für deine Galaxie oder deine Allianz.');
    ankunft = Math.floor(Number(ankunft));
    if (!(ankunft > s.tick)) fehler('Die Ankunft muss in der Zukunft liegen.');
    if (art === 'angriff' && zp.galaxie === sp.galaxie && !zp.selten) fehler('Angriffe auf die eigene Galaxie sind nicht möglich.');
    s.plaene = s.plaene || [];
    const plan = { id: 'pl' + s.naechsteId++, art, ziel, ankunft, bereich, notiz: String(notiz || '').slice(0, 300), ersteller: id, angelegt: s.tick, zusagen: {} };
    s.plaene.push(plan);
    const was = (art === 'angriff' ? 'Angriff auf ' : 'Verteidigung von ') + zp.name + ' (' + zp.galaxie + ':' + zp.platz + ')';
    for (const q of planMitglieder(s, bereich)) if (q.id !== id && !q.npc) systemBrief(s, q.id, 'Einsatzplan: ' + was, sp.name + ' plant einen gemeinsamen ' + (art === 'angriff' ? 'Angriff' : 'Einsatz zur Verteidigung') + '. Ankunft: Tick ' + ankunft + '.' + (plan.notiz ? '\n' + plan.notiz : '') + '\nZusagen im Menü Flotten → Einsatzplaner.', { art: 'gemeinschaft', plan: plan.id });
    return plan;
  }
  function planHolen(s, id, planId) {
    const plan = (s.plaene || []).find((x) => x.id === planId);
    if (!plan || !planBereichOk(s, id, plan.bereich)) fehler('Plan nicht gefunden.');
    return plan;
  }
  function planZusagen(s, id, planId, einheiten, auto) {
    const plan = planHolen(s, id, planId), sp = s.spieler[id], zp = s.spieler[plan.ziel];
    if (sp.npc) fehler('NPCs sagen nicht zu.');
    if (plan.ziel === id) fehler('Du bist selbst das Ziel.');
    if (plan.art === 'angriff' && zp.galaxie === sp.galaxie && !zp.selten) fehler('Angriffe auf die eigene Galaxie sind nicht möglich.');
    const z = plan.zusagen[id];
    if (z && z.status !== 'zugesagt') fehler('Deine Flotte ist schon gestartet.');
    const einh = {};
    for (const [t, n0] of Object.entries(einheiten || {})) {
      const n = Math.floor(Number(n0) || 0);
      if (!n) continue;
      if (!E[t] || E[t].geschuetz) fehler('Geschütze können nicht fliegen.');
      if (n < 0 || n > (sp.einheiten[t] || 0)) fehler('Nicht genug ' + E[t].name + ' im Orbit.');
      einh[t] = n;
    }
    if (!Object.keys(einh).length) fehler('Keine Schiffe ausgewählt.');
    if (planAbflug(s, plan, id) < s.tick) fehler('Zu spät: deine Flugzeit reicht nicht mehr bis zur Ankunft.');
    plan.zusagen[id] = { einheiten: einh, auto: !!auto, status: 'zugesagt', zeit: s.tick };
    return plan.zusagen[id];
  }
  function planAbsagen(s, id, planId) {
    const plan = planHolen(s, id, planId);
    const z = plan.zusagen[id];
    if (!z) fehler('Du hast nicht zugesagt.');
    if (z.status === 'gestartet') fehler('Deine Flotte ist schon gestartet; ruf sie zurück.');
    delete plan.zusagen[id];
  }
  // Selbst starten (im oder nach dem Abflugtick, vor der Ankunft)
  function planStarten(s, id, planId) {
    const plan = planHolen(s, id, planId), z = plan.zusagen[id];
    if (!z || z.status !== 'zugesagt') fehler('Keine offene Zusage.');
    if (s.tick < planAbflug(s, plan, id)) fehler('Noch zu früh: Abflug ist in Tick ' + planAbflug(s, plan, id) + '.');
    if (s.tick >= plan.ankunft) fehler('Der Einsatz ist schon vorbei.');
    return planSenden(s, plan, id);
  }
  function planSenden(s, plan, id) {
    const sp = s.spieler[id], z = plan.zusagen[id];
    // [Lesart] Was nicht mehr da ist, fliegt nicht mit; der Rest startet.
    const einh = {};
    for (const [t, n] of Object.entries(z.einheiten)) { const m = Math.min(n, sp.einheiten[t] || 0); if (m > 0) einh[t] = m; }
    const f = sendeFlotte(s, id, plan.ziel, plan.art, einh);
    z.status = 'gestartet'; z.flotte = f.id; z.start = s.tick; z.ankunft = f.ankunft;
    return f;
  }
  function planTick(s) {
    if (!s.plaene) return;
    for (const plan of s.plaene) {
      const zp = s.spieler[plan.ziel];
      for (const [pid, z] of Object.entries(plan.zusagen)) {
        if (z.status !== 'zugesagt' || !s.spieler[pid] || !zp) continue;
        const ab = planAbflug(s, plan, pid);
        const was = (plan.art === 'angriff' ? 'Angriff auf ' : 'Verteidigung von ') + zp.name;
        if (s.tick >= plan.ankunft) { z.status = 'verpasst'; continue; }
        if (s.tick !== ab) continue;
        if (z.auto) {
          try { planSenden(s, plan, pid); systemBrief(s, pid, 'Einsatz gestartet: ' + was, 'Deine zugesagte Flotte ist planmäßig gestartet. Ankunft: Tick ' + plan.ankunft + '.', { art: 'gemeinschaft', plan: plan.id }); }
          catch (e) { if (!e.spielFehler) throw e; z.fehler = e.message; systemBrief(s, pid, 'Einsatz NICHT gestartet: ' + was, 'Automatischer Start ging nicht: ' + e.message + '\nDu kannst noch selbst starten, kommst dann aber später an.', { art: 'gemeinschaft', plan: plan.id }); }
        } else systemBrief(s, pid, 'Jetzt starten: ' + was, 'Für die gemeinsame Ankunft in Tick ' + plan.ankunft + ' musst du JETZT losfliegen (Menü Flotten → Einsatzplaner).', { art: 'gemeinschaft', plan: plan.id });
      }
    }
    // [Lesart] Ein Plan bleibt nach der Ankunft noch einen Tag sichtbar.
    s.plaene = s.plaene.filter((pl) => s.tick <= pl.ankunft + 96);
  }
  function planLoeschen(s, id, planId) {
    const plan = planHolen(s, id, planId);
    const [art, wer] = plan.bereich.split(':');
    const chef = art === 'galaxie' ? galaxieVon(s, s.spieler[id]).kommandant === id : istAllianzChef(s, id);
    if (plan.ersteller !== id && !chef) fehler('Löschen darf, wer den Plan angelegt hat, oder der Kommandant.');
    void wer;
    s.plaene = s.plaene.filter((x) => x !== plan);
    for (const pid of Object.keys(plan.zusagen)) if (pid !== id && plan.zusagen[pid].status === 'zugesagt') systemBrief(s, pid, 'Einsatzplan abgesagt', s.spieler[id].name + ' hat den Plan gelöscht. Deine Zusage ist hinfällig.', { art: 'gemeinschaft' });
  }

  // ---------------- Bauquests [N] ----------------
  // [N] Ziele und Meilensteine (Liste in C.BAUQUESTS, [Lesart]). Belohnung 50 % der Bausumme in
  // Rohstoffen, bei großen Meilensteinen zusätzlich Ehre [PLATZHALTER]. Man holt sie selbst ab (wie GN R84).
  function bauquestSumme(q) {
    if (q.art === 'tech') return { metall: B[q.key].kosten.metall, kristall: B[q.key].kosten.kristall };
    const typen = q.art === 'einheit' ? [[q.typ, q.anzahl]] : q.liste.map((x) => [x, 1]);
    return typen.reduce((a, [x, n]) => ({ metall: a.metall + E[x].kosten.metall * n, kristall: a.kristall + E[x].kosten.kristall * n }), { metall: 0, kristall: 0 });
  }
  function bauquestBelohnung(q) {
    const b = bauquestSumme(q);
    return { metall: Math.floor(b.metall * C.BAUQUEST_ANTEIL), kristall: Math.floor(b.kristall * C.BAUQUEST_ANTEIL), ehre: q.gross ? C.BAUQUEST_EHRE_GROSS : 0 };
  }
  // Fortschritt: [erreicht, ziel]
  function bauquestFortschritt(sp, q) {
    const g = sp.gebaut || {};
    if (q.art === 'tech') return [[q.key, ...(q.oder || [])].some((k) => sp.tech[k]) ? 1 : 0, 1];
    if (q.art === 'einheit') return [Math.min(q.anzahl, g[q.typ] || 0), q.anzahl];
    return [q.liste.filter((x) => (g[x] || 0) > 0).length, q.liste.length];
  }
  function bauquestsPruefen(s, sp) {
    for (const q of C.BAUQUESTS) {
      if ((sp.bauquests || {})[q.id]) continue;
      const [a, z] = bauquestFortschritt(sp, q);
      if (a < z) continue;
      (sp.bauquests || (sp.bauquests = {}))[q.id] = 'abholbar';
      const b = bauquestBelohnung(q);
      systemBrief(s, sp.id, 'Bauquest erfüllt: ' + q.name, 'Belohnung zum Abholen (Menü Bauquests): ' + b.metall + ' Metall, ' + b.kristall + ' Kristall' + (b.ehre ? ', ' + b.ehre + ' Ehre' : '') + '.', { art: 'fertig' });
    }
  }
  // Liste mit Status: abholbar, abgeholt, offen
  function bauquests(s, id) {
    const sp = s.spieler[id];
    return C.BAUQUESTS.map((q) => {
      const [a, z] = bauquestFortschritt(sp, q);
      return { ...q, status: (sp.bauquests || {})[q.id] || 'offen', erreicht: a, ziel: z, belohnung: bauquestBelohnung(q), summe: bauquestSumme(q) };
    });
  }
  function bauquestAbholen(s, id, qid) {
    const sp = s.spieler[id];
    const liste = qid ? [qid] : Object.keys(sp.bauquests || {}).filter((x) => sp.bauquests[x] === 'abholbar');
    if (!liste.length) fehler('Keine Belohnung zum Abholen.');
    const summe = { metall: 0, kristall: 0, ehre: 0 };
    for (const x of liste) {
      const q = C.BAUQUESTS.find((y) => y.id === x);
      if (!q || !sp.bauquests || sp.bauquests[x] !== 'abholbar') fehler('Diese Belohnung ist nicht abholbar.');
      const b = bauquestBelohnung(q);
      sp.metall += b.metall; sp.kristall += b.kristall; sp.ehre = (sp.ehre || 0) + b.ehre;
      for (const r of ['metall', 'kristall', 'ehre']) summe[r] += b[r];
      sp.bauquests[x] = 'abgeholt';
    }
    return summe;
  }

  // ---------------- Umzug [N] ----------------
  // [N] Der erste Umzug ist umsonst, ab dem zweiten kostet er Metall je nach Größe (wie GN) und Ehre.
  // [GN] Metall = Gebäudeanzahl × 4.000, das Koloniezentrum zählt nicht.
  // [Lesart] Wie GN: zufällig in eine offene Galaxie mit freiem Platz oder in eine neue Galaxie,
  //          in der man zunächst allein ist. Private Galaxien mit Kennwort gibt es noch nicht.
  function umzugKosten(s, id) {
    const sp = s.spieler[id];
    const gebaeude = Object.keys(sp.tech || {}).filter((k) => sp.tech[k] && B[k] && B[k].art === 'gebaeude' && k !== 'koloniezentrum').length;
    const frei = !(sp.umzuege > 0);
    return { frei, gebaeude, metall: frei ? 0 : gebaeude * C.UMZUG_METALL_JE_GEBAEUDE, ehre: frei ? 0 : C.UMZUG_EHRE };
  }
  // [Lesart] Bedingungen wie die GN-Liste (grün/rot): nicht angegriffen, keine Flotte unterwegs,
  //          kein Gebäude im Bau, genug Metall und Ehre.
  function umzugBedingungen(s, id) {
    const sp = s.spieler[id], k = umzugKosten(s, id);
    return [
      { text: 'Niemand greift dich gerade an', ok: !s.flotten.some((f) => f.ziel === id && f.auftrag === 'angriff' && f.status !== 'rueckflug') },
      { text: 'Keine eigene Flotte unterwegs', ok: !s.flotten.some((f) => f.besitzer === id) },
      { text: 'Kein Gebäude im Bau', ok: !sp.konstruktion },
      { text: k.frei ? 'Erster Umzug: kostenlos' : 'Genug Metall (' + k.metall + ')', ok: sp.metall >= k.metall },
      { text: k.frei ? 'Erster Umzug: keine Ehre nötig' : 'Genug Ehre (' + k.ehre + ')', ok: (sp.ehre || 0) >= k.ehre },
    ];
  }
  function umziehen(s, id, art) {
    const sp = s.spieler[id];
    if (sp.npc) fehler('NPCs ziehen nicht um.');
    if (art !== 'offen' && art !== 'neu') fehler('Unbekannte Umzugsart.');
    const rot = umzugBedingungen(s, id).filter((b) => !b.ok);
    if (rot.length) fehler('Umzug noch nicht möglich: ' + rot.map((b) => b.text).join(', ') + '.');
    const k = umzugKosten(s, id);
    const alt = galaxieVon(s, sp), altAllianz = allianzVon(s, alt);
    let neu = null;
    if (art === 'offen') {
      const ziele = s.galaxien.filter((x) => !x.selten && !x.weg && x.id !== alt.id && mitglieder(s, x.id).length < C.GALAXIE_MAX_SPIELER);
      if (!ziele.length) fehler('Keine offene Galaxie hat gerade einen freien Platz.');
      neu = ziele[Math.floor(zufall(s) * ziele.length)];
    } else {
      const nr = neueGalaxieNr(s); neu = { id: nr, name: 'Galaxie ' + nr, troja: 0 }; s.galaxien.push(neu);
    }
    sp.metall -= k.metall; sp.ehre = (sp.ehre || 0) - k.ehre;
    sp.umzuege = (sp.umzuege || 0) + 1;
    // Ämter und Stimmen in der alten Galaxie enden
    alt.stimmen = alt.stimmen || {};
    delete alt.stimmen[id];
    for (const w of Object.keys(alt.stimmen)) if (alt.stimmen[w] === id) delete alt.stimmen[w];
    if (alt.ausschluss) { delete alt.ausschluss[id]; for (const z of Object.keys(alt.ausschluss)) alt.ausschluss[z] = alt.ausschluss[z].filter((w) => w !== id); }
    alt.vertreter = (alt.vertreter || []).filter((v) => v !== id);
    if (alt.kassenchef === id) alt.kassenchef = null;
    if (alt.kommandant === id) alt.kommandant = null;
    sp.galaxie = neu.id;
    sp.platz = Math.max(0, ...mitglieder(s, neu.id).filter((p) => p !== sp).map((p) => p.platz || 0)) + 1;
    // Wer die Allianz verlässt, verliert dort seine Ämter; zugeteilte SV gehen in den Vorrat
    const neuAllianz = allianzVon(s, neu);
    if (altAllianz && altAllianz !== neuAllianz) {
      const x = (altAllianz.scanner || []).find((y) => y.id === id);
      if (x) { altAllianz.sv = (altAllianz.sv || 0) + x.sv; altAllianz.scanner = altAllianz.scanner.filter((y) => y !== x); }
      altAllianz.vertreter = (altAllianz.vertreter || []).filter((v) => v !== id);
      if (altAllianz.kassenchef === id) altAllianz.kassenchef = null;
      if (altAllianz.kommandant === id) altAllianz.kommandant = null;
      for (const w of Object.keys(altAllianz.stimmen || {})) if (w === id || altAllianz.stimmen[w] === id) delete altAllianz.stimmen[w];
    }
    kommandantErmitteln(s, alt.id);
    kommandantErmitteln(s, neu.id);
    const preis = k.frei ? 'kostenlos (erster Umzug)' : k.metall + ' Metall und ' + k.ehre + ' Ehre';
    systemBrief(s, id, 'Umzug nach ' + neu.name, 'Du bist von ' + alt.name + ' nach ' + neu.name + ' umgezogen (Platz ' + sp.platz + '). Kosten: ' + preis + '.', { art: 'system' });
    for (const q of mitglieder(s, alt.id)) systemBrief(s, q.id, sp.name + ' hat die Galaxie verlassen', sp.name + ' ist nach ' + neu.name + ' umgezogen.', { art: 'system' });
    for (const q of mitglieder(s, neu.id)) if (q.id !== id) systemBrief(s, q.id, 'Neues Mitglied: ' + sp.name, sp.name + ' ist aus ' + alt.name + ' zu euch gezogen (Platz ' + sp.platz + ').', { art: 'system' });
    return { galaxie: neu.id, platz: sp.platz, kosten: k };
  }

  // [N] Der Kommandant legt Galaxiename und -bild fest, das Bild aus einer vorgegebenen Auswahl.
  // [Lesart] Alle Mitglieder bekommen eine Mitteilung.
  function galaxieGestalten(s, id, name, bild) {
    if (!istKommandant(s, id)) fehler('Nur der Kommandant legt Name und Bild der Galaxie fest.');
    const g = galaxieVon(s, s.spieler[id]);
    name = String(name == null ? g.name : name).replace(/\s+/g, ' ').trim();
    if (name.length < C.GALAXIE_NAME_MIN || name.length > C.GALAXIE_NAME_MAX) fehler('Der Name braucht ' + C.GALAXIE_NAME_MIN + ' bis ' + C.GALAXIE_NAME_MAX + ' Zeichen.');
    if (s.galaxien.some((x) => x.id !== g.id && !x.weg && x.name.toLowerCase() === name.toLowerCase())) fehler('Diesen Namen trägt schon eine andere Galaxie.');
    if (bild != null && bild !== '' && !C.GALAXIE_BILDER[bild]) fehler('Dieses Bild gibt es nicht in der Auswahl.');
    const alt = { name: g.name, bild: g.bild || null };
    g.name = name;
    if (bild != null) g.bild = bild || null;
    const teile = [];
    if (alt.name !== g.name) teile.push('Name: „' + alt.name + '“ → „' + g.name + '“');
    if (alt.bild !== (g.bild || null)) teile.push('Bild: ' + (g.bild ? C.GALAXIE_BILDER[g.bild] : 'keins'));
    if (teile.length) for (const q of mitglieder(s, g.id)) systemBrief(s, q.id, 'Galaxie ' + g.id + ' neu gestaltet', s.spieler[id].name + ' hat eure Galaxie geändert.\n' + teile.join('\n'), { art: 'system' });
    return g;
  }
  // [N] Eingehende Angriffe auf Mitglieder der eigenen Galaxie sieht man erst mit der
  // Militärischen Operationszentrale (Nuter, 04.12.2026). Angriffe auf einen selbst und eigene
  // Flotten sieht man immer. [Lesart] Fremde Galaxien bleiben wie bisher sichtbar.
  function flotteSichtbar(s, id, f) {
    if (f.besitzer === id || f.ziel === id) return true;
    const z = s.spieler[f.ziel], p = s.spieler[id];
    if (!z || !p) return true;
    if (z.selten) return true; // [Lesart] Anflüge auf Bonusgalaxie-Posten sieht jeder (Bonusseite „Im Anflug“)
    // [N] Eigene Galaxie: Angriffe auf Mitglieder zeigt erst die Operationszentrale; Verteidigungen sieht man (wie bisher).
    if (z.galaxie === p.galaxie) return f.auftrag !== 'angriff' || gebaeudeWirkt(s, galaxieVon(s, p), 'operationszentrale');
    // [N] (Nuter, 04.12.2026) Bei anderen sieht man anfliegende und verteidigende Flotten nur mit Militärscan.
    // [Lesart] Militärscan des Ziels (zeigt, wer anfliegt) oder des Besitzers (zeigt seine Flotten), nach dem Start der Flotte.
    // [N] (Nuter, 04.12.2026) Andere Galaxien der eigenen Allianz: sichtbar mit dem Allianz-Lagezentrum.
    const al = allianzVonSpieler(s, p);
    if (al && al === allianzVonSpieler(s, z) && gebaeudeStufe(al, 'lagezentrum') > 0) return true;
    return militaerZeigt(s, id, f);
  }
  function militaerZeigt(s, id, f) {
    const v = s.spieler[f.besitzer];
    const zs = bekannteScans(s, id, f.ziel).militaer;
    if (zs && zs.bericht.tick >= f.start && (zs.bericht.daten.anflug || []).some((x) => x.von === (v && v.name) && x.ankunft === f.ankunft && x.auftrag === f.auftrag)) return true;
    // [N] (Nuter, 04.12.2026) Bei Fremden sieht man es mit einem aktuellen Nachrichtenscan des Ziels: dort steht „… fliegt dich an, Ankunft Tick …“.
    const ns = bekannteScans(s, id, f.ziel).nachrichten;
    if (ns && ns.bericht.tick >= f.start && v && (ns.bericht.daten.nachrichten || []).some((n) => n.text.includes(v.name + ' fliegt dich an, Ankunft Tick ' + f.ankunft))) return true;
    const bs = bekannteScans(s, id, f.besitzer).militaer;
    return !!(bs && bs.bericht.tick >= f.start && (bs.bericht.daten.raus || []).some((x) => x.ankunft === f.ankunft));
  }
  // [N] Steuer für Metall und Kristall getrennt einstellbar (Nuter, 04.12.2026), je 0 bis 40 %.
  // Alte Spielstände mit einem Satz für beide werden weiter gelesen.
  function steuerSatz(g, sorte) {
    if (!g || !g.steuer) return 0;
    return typeof g.steuer === 'number' ? g.steuer : (g.steuer[sorte] || 0);
  }
  function steuerText(g) {
    const m = steuerSatz(g, 'metall'), k = steuerSatz(g, 'kristall');
    return m === k ? m + ' %' : 'Metall ' + m + ' %, Kristall ' + k + ' %';
  }
  // sorte: 'metall', 'kristall' oder weglassen für beide
  function setzeSteuer(s, id, satz, sorte) {
    if (!istKommandant(s, id)) fehler('Nur der Kommandant legt die Steuer fest.');
    satz = Math.floor(Number(satz));
    if (!(satz >= 0 && satz <= C.STEUER_MAX_PROZENT)) fehler('Steuersatz 0 bis ' + C.STEUER_MAX_PROZENT + ' %.');
    if (sorte && sorte !== 'metall' && sorte !== 'kristall') fehler('Unbekannter Rohstoff.');
    const g = galaxieVon(s, s.spieler[id]);
    const alt = { metall: steuerSatz(g, 'metall'), kristall: steuerSatz(g, 'kristall') };
    const neu = { ...alt };
    for (const r of sorte ? [sorte] : ['metall', 'kristall']) neu[r] = satz;
    g.steuer = neu;
    // [GN] Bei einer Änderung des Steuersatzes bekommt jedes Mitglied eine Mitteilung.
    for (const r of ['metall', 'kristall']) {
      if (alt[r] === neu[r]) continue;
      const name = r === 'metall' ? 'Metall' : 'Kristall';
      for (const q of mitglieder(s, g.id)) systemBrief(s, q.id, 'Galaxiesteuer ' + name + ': ' + neu[r] + ' %', s.spieler[id].name + ' hat die Galaxiesteuer auf ' + name + ' von ' + alt[r] + ' % auf ' + neu[r] + ' % geändert. Sie wird bei jedem Tick an die Galaxiekasse überwiesen.', { art: 'system' });
    }
  }
  // [N] Galaxiegebäude werden aus der Kasse gebaut, Troja nur von Galaxie oder Allianz [N: Meta gestrichen].
  function galaxieBaut(s, id, typ, anzahl) {
    if (!istKommandant(s, id)) fehler('Nur der Kommandant baut für die Galaxie.');
    if (typ !== 'troja' && typ !== 'blocker') fehler('Die Galaxie kann im Prototyp nur Troja und Scanblocker bauen.');
    anzahl = Math.floor(anzahl);
    if (!(anzahl > 0)) fehler('Anzahl muss mindestens 1 sein.');
    const g = galaxieVon(s, s.spieler[id]);
    g.kasse = g.kasse || { metall: 0, kristall: 0 };
    const preis = typ === 'blocker' ? C.BLOCKER_KOSTEN : E[typ].kosten;
    const m = preis.metall * anzahl, k = preis.kristall * anzahl;
    if (m > g.kasse.metall || k > g.kasse.kristall) fehler('Nicht genug in der Galaxiekasse (' + m + ' Metall, ' + k + ' Kristall nötig).');
    g.kasse.metall -= m;
    g.kasse.kristall -= k;
    // [N] Blocker der Galaxie zählen für alle Mitglieder; sofort fertig wie die eigenen [Lesart].
    if (typ === 'blocker') { g.blocker = (g.blocker || 0) + anzahl; return; }
    g.bau = g.bau || [];
    g.bau.push({ typ, anzahl, fertig: s.tick + E[typ].bauzeit });
  }
  // ---------------- Galaxiegebäude [N] ----------------
  // [N] Gebäude der Galaxie werden aus der Galaxiekasse gebaut, vom Kommandanten.
  // [Lesart] Eines nach dem anderen; Stufen nur bei der Kommandozentrale.
  function gebaeudeStufe(ebene, key) { return ((ebene && ebene.gebaeude) || {})[key] || 0; }
  function gebaeudeBauen(s, ebene, liste, key, kasseName) {
    const b = liste[key];
    if (!b) fehler('Unbekanntes Gebäude.');
    ebene.gebaeude = ebene.gebaeude || {};
    if (ebene.gebaeudeBau) fehler('Es wird schon gebaut: ' + liste[ebene.gebaeudeBau.key].name + '.');
    const stufe = gebaeudeStufe(ebene, key);
    if (stufe >= b.stufen) fehler(b.name + ' ist schon fertig ausgebaut.');
    if (b.braucht && !gebaeudeStufe(ebene, b.braucht)) fehler('Erst ' + liste[b.braucht].name + ' bauen.');
    ebene.kasse = ebene.kasse || { metall: 0, kristall: 0 };
    const m = b.kosten.metall * (stufe + 1), k = b.kosten.kristall * (stufe + 1); // [PLATZHALTER] je Stufe teurer
    if (ebene.kasse.metall < m || ebene.kasse.kristall < k) fehler('Nicht genug in der ' + kasseName + ' (' + m + ' Metall, ' + k + ' Kristall nötig).');
    ebene.kasse.metall -= m; ebene.kasse.kristall -= k;
    ebene.gebaeudeBau = { key, stufe: stufe + 1, start: s.tick, fertig: s.tick + b.bauzeit };
    return ebene.gebaeudeBau;
  }
  function galaxieGebaeudeBauen(s, id, key) {
    if (!istKommandant(s, id)) fehler('Galaxiegebäude baut der Kommandant.');
    return gebaeudeBauen(s, galaxieVon(s, s.spieler[id]), C.GALAXIE_GEBAEUDE, key, 'Galaxiekasse');
  }
  function gebaeudeFertig(s, ebene, liste, an) {
    const b = ebene.gebaeudeBau;
    if (!b || b.fertig > s.tick) return;
    ebene.gebaeude = ebene.gebaeude || {};
    ebene.gebaeude[b.key] = b.stufe;
    ebene.gebaeudeBau = null;
    ebene.gebaeudeFertig = { key: b.key, stufe: b.stufe, tick: s.tick };
    const wo = liste === C.ALLIANZ_GEBAEUDE ? 'Allianzgebäude' : 'Galaxiegebäude';
    for (const sp of an) systemBrief(s, sp.id, wo + ' fertig: ' + liste[b.key].name + (liste[b.key].stufen > 1 ? ' Stufe ' + b.stufe : ''), liste[b.key].text, { art: 'fertig', gebaeude: b.key });
  }
  // [N] Kommandozentrale: 1 % der Roboter je Stufe vor Kapern geschützt (gilt für die Galaxie).
  const roboterSchutzProzent = (s, sp) => { const g = galaxieVon(s, sp), w = gebaeudeStufe(g, 'kommandozentrale'); return sabotageAktiv(s, g, 'kommando') ? w * C.SABOTAGE.kommando.schutzFaktor : w; };
  // [GN] Subraum-Relaisstation: Nachricht an die ganze Galaxie
  function galaxieRundbrief(s, id, betreff, text) {
    const sp = s.spieler[id], g = galaxieVon(s, sp);
    if (!gebaeudeStufe(g, 'relaisstation')) fehler('Dafür braucht die Galaxie die Subraum-Relaisstation.');
    if (sabotageAktiv(s, g, 'funk')) fehler('Funkstille: die Subraum-Relaisstation ist sabotiert (bis Tick ' + g.sabotage.funk.bis + ').');
    text = String(text || '').trim();
    if (!text) fehler('Bitte einen Text eingeben.');
    let n = 0;
    for (const q of mitglieder(s, g.id)) if (!q.npc && q.id !== id) { s.briefe.unshift({ id: 'm' + s.naechsteId++, von: id, an: q.id, tick: s.tick, betreff: '[Galaxie] ' + (String(betreff || '').trim() || 'Rundbrief').slice(0, 100), text: text.slice(0, 4000), gelesen: false, art: 'rundbrief' }); n++; }
    return n;
  }

  // ---------------- Allianzen [N] ----------------
  // [N] Eine Galaxie schließt sich einer Allianz an: demokratisch, jedes Galaxiemitglied stimmt ab.
  // [N] Bis zu 6 Galaxien. Bis zu 3 Chefs (1 Kommandant + 2 Vertreter). Für die Allianz stimmen nur
  //     die Galaxiekommandanten; hat eine Galaxie keinen, entfällt ihre Stimme.
  // [Lesart] Gründen ist ebenfalls eine Abstimmung der Galaxie (Vorschlag mit Name und Kürzel).
  //          Mehrheit = mehr als die Hälfte der aktiven menschlichen Mitglieder.
  //          Der Allianzkommandant ernennt die 2 Vertreter (wie in der Galaxie).
  //          Bis zur ersten Wahl ist der Kommandant der Gründergalaxie Allianzkommandant.
  const allianzVon = (s, g) => (g && g.allianz ? (s.allianzen || []).find((a) => a.id === g.allianz) : null);
  const allianzVonSpieler = (s, sp) => allianzVon(s, galaxieVon(s, sp));
  function istAllianzChef(s, id) {
    const a = allianzVonSpieler(s, s.spieler[id]);
    return !!a && (a.kommandant === id || (a.vertreter || []).includes(id));
  }
  function galaxieAbstimmung(s, id, vorschlag) {
    const sp = s.spieler[id];
    if (sp.npc) fehler('NPCs stimmen nicht ab.');
    const g = galaxieVon(s, sp);
    if (g.allianz) fehler('Deine Galaxie ist schon in einer Allianz.');
    // Neuer Vorschlag ersetzt einen anderen (Stimmen beginnen neu)
    const gleich = g.allianzAntrag && g.allianzAntrag.art === vorschlag.art && (vorschlag.art === 'gruenden' ? g.allianzAntrag.name === vorschlag.name : g.allianzAntrag.allianz === vorschlag.allianz);
    if (!gleich) g.allianzAntrag = { ...vorschlag, stimmen: [] };
    const st = new Set(g.allianzAntrag.stimmen);
    if (st.has(id)) st.delete(id); else st.add(id);
    g.allianzAntrag.stimmen = [...st];
    const aktiv = waehler(s, g.id);
    const ja = aktiv.filter((p) => st.has(p.id)).length;
    const noetig = Math.floor(aktiv.length / 2) + 1;
    if (ja >= noetig) {
      const v = g.allianzAntrag;
      g.allianzAntrag = null;
      if (v.art === 'gruenden') return { ergebnis: 'gegruendet', allianz: allianzAnlegen(s, v.name, v.tag, [g.id], g.kommandant || id) };
      const a = (s.allianzen || []).find((x) => x.id === v.allianz);
      if (!a || !(a.einladungen || []).includes(g.id)) fehler('Die Einladung gibt es nicht mehr.');
      if (a.galaxien.length >= C.ALLIANZ_MAX_GALAXIEN) fehler('Die Allianz ist voll (' + C.ALLIANZ_MAX_GALAXIEN + ' Galaxien).');
      a.einladungen = a.einladungen.filter((x) => x !== g.id);
      a.galaxien.push(g.id);
      g.allianz = a.id;
      allianzBrief(s, a, 'Neue Galaxie in der Allianz', g.name + ' ist der Allianz ' + a.name + ' beigetreten.');
      return { ergebnis: 'beigetreten', allianz: a };
    }
    return { ergebnis: 'offen', ja, noetig };
  }
  function allianzGruendenStimme(s, id, name, tag) {
    name = String(name || '').trim(); tag = String(tag || '').trim().toUpperCase();
    if (name.length < 3) fehler('Der Name braucht mindestens 3 Zeichen.');
    if (!/^[A-Z0-9]{2,5}$/.test(tag)) fehler('Das Kürzel hat 2 bis 5 Buchstaben oder Ziffern.');
    if ((s.allianzen || []).some((a) => a.name.toLowerCase() === name.toLowerCase() || a.tag === tag)) fehler('Name oder Kürzel ist schon vergeben.');
    return galaxieAbstimmung(s, id, { art: 'gruenden', name, tag });
  }
  function beitrittStimme(s, id, aid) {
    const a = (s.allianzen || []).find((x) => x.id === aid);
    if (!a || !(a.einladungen || []).includes(s.spieler[id].galaxie)) fehler('Deine Galaxie hat keine Einladung dieser Allianz.');
    return galaxieAbstimmung(s, id, { art: 'beitreten', allianz: aid });
  }
  function allianzAnlegen(s, name, tag, gids, kommandant) {
    s.allianzen = s.allianzen || [];
    const a = { id: 'al' + s.naechsteId++, name, tag, galaxien: [...gids], kommandant: kommandant || null, vertreter: [], stimmen: {}, steuer: 0,
      kasse: { metall: 0, kristall: 0 }, kassenchef: null, gebaeude: {}, gebaeudeBau: null, einladungen: [], gegruendet: s.tick };
    s.allianzen.push(a);
    for (const gid of gids) { const g = s.galaxien.find((x) => x.id === gid); g.allianz = a.id; g.allianzAntrag = null; }
    allianzBrief(s, a, 'Allianz gegründet: ' + name + ' [' + tag + ']', 'Die Allianz ' + name + ' ist gegründet. Allianzkommandant: ' + (kommandant && s.spieler[kommandant] ? s.spieler[kommandant].name : 'noch keiner') + '.');
    return a;
  }
  function allianzMitglieder(s, a) { return a.galaxien.flatMap((gid) => mitglieder(s, gid)); }
  function allianzBrief(s, a, betreff, text) { for (const sp of allianzMitglieder(s, a)) systemBrief(s, sp.id, betreff, text, { art: 'system' }); }
  function allianzEinladen(s, id, gid) {
    if (!istAllianzChef(s, id)) fehler('Einladen können nur die Allianzchefs.');
    const a = allianzVonSpieler(s, s.spieler[id]);
    const g = s.galaxien.find((x) => x.id === Number(gid));
    if (!g || g.selten) fehler('Galaxie unbekannt.');
    if (g.allianz) fehler(g.name + ' ist schon in einer Allianz.');
    if (a.galaxien.length + (a.einladungen || []).length >= C.ALLIANZ_MAX_GALAXIEN) fehler('Höchstens ' + C.ALLIANZ_MAX_GALAXIEN + ' Galaxien je Allianz (Einladungen zählen mit).');
    a.einladungen = a.einladungen || [];
    if (a.einladungen.includes(g.id)) fehler('Schon eingeladen.');
    a.einladungen.push(g.id);
    for (const sp of mitglieder(s, g.id)) systemBrief(s, sp.id, 'Einladung in die Allianz ' + a.name, 'Die Allianz ' + a.name + ' [' + a.tag + '] lädt deine Galaxie ein. Abstimmen unter Allianz.', { art: 'system' });
    return a.einladungen;
  }
  // [N] Allianzkommandant: gewählt von den Galaxiekommandanten, Mehrheit nötig.
  // [Lesart] Wie in der Galaxie: Gleichstand → bisheriger bleibt; Stimmen von Galaxien ohne Kommandant entfallen.
  function allianzKommandantErmitteln(s, a) {
    const kommandanten = a.galaxien.map((gid) => s.galaxien.find((x) => x.id === gid).kommandant).filter(Boolean);
    const zaehl = {};
    for (const k of kommandanten) { const w = a.stimmen[k]; if (w && allianzVonSpieler(s, s.spieler[w]) === a) zaehl[w] = (zaehl[w] || 0) + 1; }
    const noetig = Math.floor(kommandanten.length / 2) + 1;
    const mehr = Object.keys(zaehl).find((k) => zaehl[k] >= noetig);
    // [Lesart] Der Allianzkommandant wechselt nur, wenn jemand eine Mehrheit hat.
    if (mehr && mehr !== a.kommandant) { a.kommandant = mehr; allianzBrief(s, a, 'Neuer Allianzkommandant', s.spieler[mehr].name + ' führt jetzt die Allianz ' + a.name + '.'); }
    a.vertreter = (a.vertreter || []).filter((v) => v !== a.kommandant);
    return { zaehl, noetig, waehler: kommandanten.length, kommandant: a.kommandant };
  }
  function allianzWaehlen(s, id, wen) {
    const a = allianzVonSpieler(s, s.spieler[id]);
    if (!a) fehler('Deine Galaxie ist in keiner Allianz.');
    if (galaxieVon(s, s.spieler[id]).kommandant !== id) fehler('Für die Allianz stimmen nur die Galaxiekommandanten.');
    if (wen) { const w = s.spieler[wen]; if (!w || w.npc || allianzVonSpieler(s, w) !== a) fehler('Wählbar sind Spieler der Allianz.'); a.stimmen[id] = wen; } else delete a.stimmen[id];
    return allianzKommandantErmitteln(s, a);
  }
  function allianzVertreter(s, id, wen) {
    const a = allianzVonSpieler(s, s.spieler[id]);
    if (!a || a.kommandant !== id) fehler('Vertreter ernennt der Allianzkommandant.');
    const w = s.spieler[wen];
    if (!w || w.npc || allianzVonSpieler(s, w) !== a || wen === id) fehler('Vertreter muss ein anderer Spieler der Allianz sein.');
    if (a.vertreter.includes(wen)) { a.vertreter = a.vertreter.filter((x) => x !== wen); return false; }
    if (a.vertreter.length >= C.ALLIANZ_MAX_VERTRETER) fehler('Höchstens ' + C.ALLIANZ_MAX_VERTRETER + ' Vertreter (3 Chefs insgesamt).');
    a.vertreter.push(wen);
    return true;
  }
  function allianzSteuer(s, id, satz) {
    if (!istAllianzChef(s, id)) fehler('Die Allianzsteuer legen die Allianzchefs fest.');
    satz = Math.floor(Number(satz));
    if (!(satz >= 0 && satz <= C.STEUER_MAX_PROZENT)) fehler('Steuersatz 0 bis ' + C.STEUER_MAX_PROZENT + ' %.');
    allianzVonSpieler(s, s.spieler[id]).steuer = satz;
  }
  function allianzGebaeudeBauen(s, id, key) {
    if (!istAllianzChef(s, id)) fehler('Allianzgebäude bauen die Allianzchefs.');
    return gebaeudeBauen(s, allianzVonSpieler(s, s.spieler[id]), C.ALLIANZ_GEBAEUDE, key, 'Allianzkasse');
  }
  // [N, Konzept 2.2] Troja und Blocker kann auch die Allianz bauen, für eine ihrer Galaxien bzw. für alle.
  function allianzRundbrief(s, id, betreff, text) {
    const a = allianzVonSpieler(s, s.spieler[id]);
    if (!istAllianzChef(s, id)) fehler('Rundbriefe schicken die Allianzchefs.');
    if (!gebaeudeStufe(a, 'kommunikation')) fehler('Dafür braucht die Allianz das Allianz-Kommunikationsnetzwerk.');
    text = String(text || '').trim();
    if (!text) fehler('Bitte einen Text eingeben.');
    let n = 0;
    for (const q of allianzMitglieder(s, a)) if (!q.npc && q.id !== id) { s.briefe.unshift({ id: 'm' + s.naechsteId++, von: id, an: q.id, tick: s.tick, betreff: '[Allianz] ' + (String(betreff || '').trim() || 'Rundbrief').slice(0, 100), text: text.slice(0, 4000), gelesen: false, art: 'rundbrief' }); n++; }
    return n;
  }

  // ---------------- Kassenchefs und Aufbauhilfe [N] ----------------
  // [N Punkt 4] Kassenchef ist ein eigenes Amt je Ebene, ernannt von den Chefs. [Lesart] Solange keiner
  //             ernannt ist, entscheidet der Kommandant der Ebene.
  function kassenchefErnennen(s, id, ebene, wen) {
    const sp = s.spieler[id];
    const w = wen ? s.spieler[wen] : null;
    if (ebene === 'galaxie') {
      const g = galaxieVon(s, sp);
      if (g.kommandant !== id) fehler('Den Kassenchef der Galaxie ernennt der Kommandant.');
      if (w && (w.galaxie !== g.id || w.npc)) fehler('Kassenchef muss ein Spieler der Galaxie sein.');
      g.kassenchef = wen || null;
    } else {
      const a = allianzVonSpieler(s, sp);
      if (!istAllianzChef(s, id)) fehler('Den Kassenchef der Allianz ernennen die Allianzchefs.');
      if (w && (allianzVonSpieler(s, w) !== a || w.npc)) fehler('Kassenchef muss ein Spieler der Allianz sein.');
      a.kassenchef = wen || null;
    }
  }
  const galaxieKassenchef = (g) => g.kassenchef || g.kommandant || null;
  const allianzKassenchef = (a) => (a ? a.kassenchef || a.kommandant || null : null);
  // Eigene Verluste eines Spielers in einer Reihe von Kampfberichten (vor der Reparatur [N Punkt 4])
  function eigeneVerluste(s, id, berichtIds) {
    const v = {};
    for (const bid of berichtIds) {
      const b = s.berichte.find((x) => x.id === bid);
      if (!b) continue;
      for (const g of [...b.angreifer, ...b.verteidiger]) if (g.besitzer === id) for (const [t, n] of Object.entries(g.verluste || {})) v[t] = (v[t] || 0) + n;
    }
    return v;
  }
  // [N Punkt 11] Die letzte Zeile des Kampfberichts: was von welcher Kasse höchstens beantragt werden kann.
  function aufbauhilfeRechnung(s, id, berichtIds) {
    const v = eigeneVerluste(s, id, berichtIds);
    const wert = { metall: 0, kristall: 0 };
    for (const [t, n] of Object.entries(v)) { wert.metall += n * E[t].kosten.metall; wert.kristall += n * E[t].kosten.kristall; }
    const sp = s.spieler[id];
    const a = allianzVonSpieler(s, sp);
    const teil = (q) => ({ metall: Math.floor(wert.metall * q), kristall: Math.floor(wert.kristall * q) });
    const angegriffen = berichtIds.every((b) => (s.berichte.find((x) => x.id === b) || {}).ziel === id);
    return { verluste: v, wert, angegriffen, galaxie: angegriffen ? teil(C.AUFBAUHILFE.galaxie) : null, allianz: a ? teil(C.AUFBAUHILFE.allianz) : null, allianzName: a ? a.name : null,
      eingereicht: (s.antraege || []).some((x) => x.spieler === id && x.berichte.some((b) => berichtIds.includes(b))) };
  }
  // [N Punkt 11] Ablauf: einreichen → Kassenchef gibt frei oder lehnt ab → Empfänger hebt ab oder verzichtet.
  function kbEinreichen(s, id, berichtIds) {
    const sp = s.spieler[id];
    if (sp.npc) fehler('NPCs reichen nichts ein.');
    if (!berichtIds.length || berichtIds.some((b) => !s.berichte.some((x) => x.id === b && x.beteiligte.includes(id)))) fehler('Kampfbericht nicht gefunden.');
    // [N] (Nuter, 04.12.2026) Bei der Galaxiekasse reicht nur der Angegriffene ein; bei der Allianzkasse jeder.
    // [Lesart] „jeder“ = jeder Kampfbeteiligte mit Verlusten (Angreifer, Helfer).
    const r = aufbauhilfeRechnung(s, id, berichtIds);
    if (!r.galaxie && !r.allianz) fehler('Bei der Galaxiekasse reicht nur der Angegriffene ein, und du bist in keiner Allianz.');
    if (r.eingereicht) fehler('Diesen Kampf hast du schon eingereicht.');
    if (r.wert.metall + r.wert.kristall <= 0) fehler('Du hattest in diesem Kampf keine Verluste.');
    s.antraege = s.antraege || [];
    const a = allianzVonSpieler(s, sp);
    const antrag = { id: 'an' + s.naechsteId++, spieler: id, tick: s.tick, berichte: [...berichtIds], verluste: r.verluste, wert: r.wert,
      galaxie: r.galaxie ? { id: sp.galaxie, betrag: r.galaxie, status: 'offen' } : null,
      allianz: a ? { id: a.id, betrag: r.allianz, status: 'offen' } : null };
    s.antraege.unshift(antrag);
    const kg = galaxieKassenchef(galaxieVon(s, sp));
    if (kg && r.galaxie) systemBrief(s, kg, 'Kampfbericht eingereicht: ' + sp.name, sp.name + ' bittet um Aufbauhilfe aus der Galaxiekasse: bis zu ' + r.galaxie.metall + ' Metall und ' + r.galaxie.kristall + ' Kristall. Freigeben unter Galaxie, Verwaltung.', { art: 'system' });
    const ka = allianzKassenchef(a);
    if (ka) systemBrief(s, ka, 'Kampfbericht eingereicht: ' + sp.name, sp.name + ' bittet um Aufbauhilfe aus der Allianzkasse: bis zu ' + r.allianz.metall + ' Metall und ' + r.allianz.kristall + ' Kristall. Freigeben unter Allianz.', { art: 'system' });
    return antrag;
  }
  function antragTeil(s, aid, ebene) {
    const an = (s.antraege || []).find((x) => x.id === aid);
    if (!an || !an[ebene]) fehler('Antrag nicht gefunden.');
    return { an, teil: an[ebene] };
  }
  function antragEntscheiden(s, id, aid, ebene, freigeben) {
    const { an, teil } = antragTeil(s, aid, ebene);
    const chef = ebene === 'galaxie' ? galaxieKassenchef(s.galaxien.find((x) => x.id === teil.id)) : allianzKassenchef((s.allianzen || []).find((x) => x.id === teil.id));
    if (chef !== id) fehler('Das entscheidet der Kassenchef der ' + (ebene === 'galaxie' ? 'Galaxie' : 'Allianz') + '.');
    if (teil.status !== 'offen') fehler('Darüber ist schon entschieden.');
    teil.status = freigeben ? 'freigegeben' : 'abgelehnt';
    teil.entschieden = s.tick;
    systemBrief(s, an.spieler, 'Aufbauhilfe ' + (freigeben ? 'freigegeben' : 'abgelehnt'), 'Dein eingereichter Kampfbericht wurde von der ' + (ebene === 'galaxie' ? 'Galaxiekasse' : 'Allianzkasse') + (freigeben ? ' freigegeben. Abheben: Menü Kampf → Kampfberichte, beim Bericht ganz unten „Abheben“.' : ' abgelehnt.'), { art: 'system' });
    return teil.status;
  }
  function antragAbheben(s, id, aid, ebene, annehmen) {
    const { an, teil } = antragTeil(s, aid, ebene);
    if (an.spieler !== id) fehler('Abheben kann nur, wer eingereicht hat.');
    if (teil.status !== 'freigegeben') fehler('Noch nicht freigegeben.');
    if (!annehmen) { teil.status = 'verzichtet'; return 0; } // [N] Er kann sich noch umentscheiden und ablehnen.
    const kasse = ebene === 'galaxie' ? s.galaxien.find((x) => x.id === teil.id).kasse : (s.allianzen || []).find((x) => x.id === teil.id).kasse;
    if (!kasse || kasse.metall < teil.betrag.metall || kasse.kristall < teil.betrag.kristall) fehler('In der Kasse ist gerade nicht genug. Später nochmal versuchen.'); // [Lesart]
    kasse.metall -= teil.betrag.metall; kasse.kristall -= teil.betrag.kristall;
    const sp = s.spieler[id];
    sp.metall += teil.betrag.metall; sp.kristall += teil.betrag.kristall;
    teil.status = 'abgehoben';
    return teil.betrag.metall + teil.betrag.kristall;
  }
  // Anträge, über die id entscheiden darf
  function antraegeFuer(s, id) {
    return (s.antraege || []).flatMap((an) => ['galaxie', 'allianz'].filter((e) => an[e] && an[e].status === 'offen' && (e === 'galaxie'
      ? galaxieKassenchef(s.galaxien.find((x) => x.id === an[e].id)) === id
      : allianzKassenchef((s.allianzen || []).find((x) => x.id === an[e].id)) === id)).map((e) => ({ antrag: an, ebene: e })));
  }

  // [N] Ausschluss per offener Abstimmung, jeder sieht sie, kein Zeitlimit, nicht abstimmen = Nein.
  // [Lesart] Ausgeschlossen, sobald mehr als die Hälfte der aktiven menschlichen Mitglieder
  //          (ohne den Betroffenen) Ja sagt. Er kommt in eine andere Galaxie mit Platz.
  function stimmeAusschluss(s, id, ziel, ja) {
    const sp = s.spieler[id], zp = s.spieler[ziel];
    if (sp.npc) fehler('NPCs stimmen nicht ab.');
    if (!zp || zp.galaxie !== sp.galaxie) fehler('Nur Mitglieder der eigenen Galaxie.');
    if (ziel === id) fehler('Über dich selbst stimmst du nicht ab.');
    const g = galaxieVon(s, sp);
    g.ausschluss = g.ausschluss || {};
    const liste = new Set(g.ausschluss[ziel] || []);
    if (ja) liste.add(id); else liste.delete(id);
    g.ausschluss[ziel] = [...liste];
    return ausschlussPruefen(s, g.id, ziel);
  }
  function ausschlussPruefen(s, gid, ziel) {
    const g = s.galaxien.find((x) => x.id === gid);
    const basis = waehler(s, gid).filter((p) => p.id !== ziel);
    const ja = (g.ausschluss && g.ausschluss[ziel] || []).filter((w) => basis.some((p) => p.id === w)).length;
    const noetig = Math.floor(basis.length / 2) + 1;
    if (basis.length && ja >= noetig) {
      const zp = s.spieler[ziel];
      const ziele = s.galaxien.filter((x) => !x.selten && x.id !== gid && mitglieder(s, x.id).length < C.GALAXIE_MAX_SPIELER);
      let neu = ziele.length ? ziele[Math.floor(zufall(s) * ziele.length)] : null;
      if (!neu) { const nr = neueGalaxieNr(s); neu = { id: nr, name: 'Galaxie ' + nr, troja: 0 }; s.galaxien.push(neu); }
      zp.galaxie = neu.id;
      zp.platz = Math.max(0, ...mitglieder(s, neu.id).filter((p) => p !== zp).map((p) => p.platz || 0)) + 1;
      delete g.ausschluss[ziel];
      g.stimmen = g.stimmen || {};
      delete g.stimmen[ziel];
      for (const w of Object.keys(g.stimmen)) if (g.stimmen[w] === ziel) delete g.stimmen[w];
      nachricht(s, zp, 'Du wurdest aus ' + g.name + ' ausgeschlossen und bist jetzt in ' + neu.name + '.');
      for (const p of mitglieder(s, gid)) nachricht(s, p, zp.name + ' wurde aus der Galaxie ausgeschlossen.');
      kommandantErmitteln(s, gid);
      kommandantErmitteln(s, neu.id);
      return { ausgeschlossen: true, ja, noetig };
    }
    return { ausgeschlossen: false, ja, noetig };
  }
  function setzeInaktiv(s, id, inaktiv) {
    const sp = s.spieler[id];
    sp.inaktiv = !!inaktiv;
    kommandantErmitteln(s, sp.galaxie);
    const g = galaxieVon(s, sp);
    for (const z of Object.keys(g.ausschluss || {})) if (s.spieler[z] && s.spieler[z].galaxie === g.id) ausschlussPruefen(s, g.id, z);
  }

  // ---------------- Aufklärung ----------------
  const SCANS = {
    sektor: { name: 'Sektorscan', kurz: 'S', tech: ['sektorscan'] },
    einheiten: { name: 'Einheitenscan', kurz: 'E', tech: ['einheitenscan', 'einheitenscan_2'] },
    geschuetz: { name: 'Geschützscan', kurz: 'G', tech: ['geschuetzscan', 'geschuetzscan_2'] },
    militaer: { name: 'Militärscan', kurz: 'M', tech: ['militaerscan'] },
    nachrichten: { name: 'Nachrichtenscan', kurz: 'N', tech: ['nachrichtenscan'] },
  };
  const kannScan = (sp, typ) => SCANS[typ].tech.some((k) => sp.tech[k]);
  // [N] Blocker der Galaxie zählen für alle Mitglieder, gleich verteilt.
  function blockerVon(s, id) {
    const sp = s.spieler[id];
    const g = galaxieVon(s, sp);
    if (sabotageAktiv(s, sp, 'scanner')) return 0; // [N] Scannerblendung
    const b = (sp.blocker || 0) + Math.floor((g.blocker || 0) / Math.max(1, mitglieder(s, g.id).length));
    return Math.floor(b * (1 + bonusWert(s, sp, 'scan'))); // [N] Bonus „Stärkerer Scanschutz“
  }
  // [N] Genauigkeit (V − B) / V, linear; B ≥ V: Scan scheitert. Ohne Verstärker kein Scan.
  function genauigkeit(v, b) {
    if (!(v > 0) || b >= v) return 0;
    return (v - b) / v;
  }
  // [Lesart] Verzerrung: jede Zahl wird um bis zu (1 − Genauigkeit) nach oben oder unten verschoben.
  const verzerre = (s, n, g) => Math.max(0, Math.round(n * (1 + (2 * zufall(s) - 1) * (1 - g))));
  function baueAufklaerung(s, id, was, anzahl) {
    const sp = s.spieler[id];
    anzahl = Math.floor(anzahl);
    if (!(anzahl > 0)) fehler('Anzahl muss mindestens 1 sein.');
    if (was !== 'verstaerker' && was !== 'blocker') fehler('Unbekannt.');
    // [Lesart] Verstärker brauchen den Sektorscan, Blocker die Optoelektrischen Störfelder
    //          (der Name passt zu GNs EloKa-Satelliten). Beide sofort fertig.
    if (was === 'verstaerker' && !sp.tech.sektorscan) fehler('Scanverstärker brauchen die Forschung Sektorscan.');
    if (was === 'blocker' && !sp.tech.stoerfelder) fehler('Scanblocker brauchen die Forschung Optoelektrische Störfelder.');
    const k = was === 'verstaerker' ? C.VERSTAERKER_KOSTEN : C.BLOCKER_KOSTEN;
    if (k.metall * anzahl > sp.metall || k.kristall * anzahl > sp.kristall) fehler('Nicht genug Rohstoffe (' + k.metall * anzahl + ' Metall, ' + k.kristall * anzahl + ' Kristall nötig).');
    sp.metall -= k.metall * anzahl;
    sp.kristall -= k.kristall * anzahl;
    sp[was] = (sp[was] || 0) + anzahl;
  }
  function scanne(s, id, ziel, typ) {
    const sp = s.spieler[id], zp = s.spieler[ziel];
    if (!zp) fehler('Ziel unbekannt.');
    if (ziel === id) fehler('Dich selbst musst du nicht scannen.');
    if (!SCANS[typ]) fehler('Unbekannte Scanart.');
    if (!kannScan(sp, typ)) fehler(SCANS[typ].name + ' ist noch nicht erforscht.');
    const vstk = sabotageAktiv(s, sp, 'scanner') ? 0 : (sp.verstaerker || 0) + allianzSVFuer(s, id, typ); // [GN] plus zugeteilte Allianz-SV; [N] Scannerblendung
    if (!(vstk > 0)) fehler('Ohne Scanverstärker kein Scan. Baue zuerst Verstärker.');
    const kosten = C.SCAN_KOSTEN[typ];
    if (kosten > sp.kristall) fehler('Nicht genug Kristall (' + kosten + ' nötig).');
    sp.kristall -= kosten;
    const b = blockerVon(s, ziel);
    const g = genauigkeit(vstk, b);
    if (g <= 0) {
      // [GN] Der Gegner erfährt vom gescheiterten Scan und von wem er kam.
      nachricht(s, zp, 'Deine Scanblocker haben einen ' + SCANS[typ].name + ' von ' + sp.name + ' abgewehrt.');
      systemBrief(s, ziel, 'Scan abgewehrt: ' + SCANS[typ].name + ' von ' + sp.name, 'Deine Scanblocker haben einen ' + SCANS[typ].name + ' von ' + sp.name + ' abgewehrt.', { art: 'scan' });
      const fb = scanSpeichern(s, id, { erfolg: false, typ, ziel, tick: s.tick, genauigkeit: 0, verstaerker: vstk });
      systemBrief(s, id, SCANS[typ].name + ' bei ' + zp.name + ' gescheitert', 'Die Scanblocker von ' + zp.name + ' waren stärker als deine Verstärker. ' + scanLink(fb), { art: 'scan', gelesen: true });
      return fb;
    }
    const z = (n) => verzerre(s, n, g);
    const einh = (liste, quelle) => { const o = {}; for (const t of liste) { const n = z(quelle[t] || 0); if (n) o[t] = n; } return o; };
    const unterwegs = s.flotten.filter((f) => f.besitzer === ziel);
    const schiffeGesamt = {};
    for (const t of C.SCHIFFE) schiffeGesamt[t] = (zp.einheiten[t] || 0) + unterwegs.reduce((a, f) => a + (f.einheiten[t] || 0), 0);
    let daten;
    if (typ === 'sektor') {
      daten = {
        punkte: z(punkte(s, ziel)), roboterMetall: z(zp.roboter.metall), roboterKristall: z(zp.roboter.kristall),
        schiffe: z(Object.values(schiffeGesamt).reduce((a, n) => a + n, 0)),
        geschuetze: z(C.GESCHUETZE.reduce((a, t) => a + (zp.einheiten[t] || 0), 0)),
        metall: z(zp.metall), kristall: z(zp.kristall),
      };
    } else if (typ === 'einheiten') {
      daten = { einheiten: einh(C.SCHIFFE, schiffeGesamt) };
    } else if (typ === 'geschuetz') {
      daten = { einheiten: einh(C.GESCHUETZE, zp.einheiten) };
    } else if (typ === 'militaer') {
      const erw = !!sp.tech.erw_militaerscan;
      daten = {
        flotten: [{ ort: 'Orbit (zu Hause)', einheiten: einh(C.SCHIFFE, zp.einheiten) },
          ...unterwegs.map((f) => ({
            ort: erw && zufall(s) < g ? (f.auftrag === 'angriff' ? 'Angriff auf ' : 'Verteidigung bei ') + s.spieler[f.ziel].name + ' (' + (f.status === 'hinflug' ? 'Hinflug' : f.status === 'im_ziel' ? 'im Ziel' : 'Rückflug') + ')'
              : erw ? '#?%&§ (unlesbar)' : 'unterwegs (Ort braucht den Erweiterten Militärscan)',
            einheiten: einh(C.SCHIFFE, f.einheiten),
          }))],
        // [N] Stand zum Zeitpunkt des Scans (Nuter, 04.12.2026): wer ihn anfliegt und wohin er fliegt, mit Ankunftstick.
        // [Lesart] Wer ihn anfliegt, zeigt schon der normale Militärscan; das Ziel seiner eigenen Flotten erst der erweiterte.
        anflug: s.flotten.filter((f) => f.ziel === ziel && f.status !== 'rueckflug').map((f) => {
          const v = s.spieler[f.besitzer];
          return { von: v.name, sektor: v.galaxie + ':' + v.platz, auftrag: f.auftrag, status: f.status, ankunft: f.ankunft, einheiten: einh(C.SCHIFFE, f.einheiten) };
        }),
        raus: unterwegs.map((f) => {
          const zz = s.spieler[f.ziel], lesbar = erw;
          return { ziel: lesbar ? zz.name : null, sektor: lesbar ? zz.galaxie + ':' + zz.platz : null, auftrag: lesbar ? f.auftrag : null, status: f.status, ankunft: f.ankunft, einheiten: einh(C.SCHIFFE, f.einheiten) };
        }),
      };
    } else {
      // [Lesart] Jede Nachricht ist mit der Wahrscheinlichkeit der Genauigkeit lesbar, sonst verstümmelt.
      daten = { nachrichten: zp.nachrichten.slice(0, 15).map((n) => ({ tick: n.tick, text: zufall(s) < g ? n.text : n.text.replace(/[^ ]/g, (c) => (zufall(s) < g ? c : '#')) })) };
    }
    const bericht = scanSpeichern(s, id, { erfolg: true, typ, ziel, tick: s.tick, genauigkeit: g, verstaerker: vstk, daten });
    // [Lesart] Jeder eigene Scan landet als gelesene Nachricht im Reiter „Scans“ (mit Link zum Bericht).
    systemBrief(s, id, SCANS[typ].name + ' bei ' + zp.name + ' (' + Math.round(g * 100) + ' % genau)', 'Scanbericht: ' + scanLink(bericht), { art: 'scan', gelesen: true });
    return bericht;
  }
  // [N] Scanergebnisse werden automatisch gespeichert: je Ziel und Scanart die letzten 10, neueste zuerst.
  function scanSpeichern(s, id, bericht) {
    if (!s.scans) s.scans = {};
    bericht.id = 'sc' + s.naechsteId++;
    bericht.von = id;
    const db = s.scans[id] || (s.scans[id] = {});
    const zu = db[bericht.ziel] || (db[bericht.ziel] = {});
    const l = zu[bericht.typ] || (zu[bericht.typ] = []);
    l.unshift(bericht);
    if (l.length > C.SCAN_HISTORIE) l.length = C.SCAN_HISTORIE;
    return bericht;
  }
  // [N] Scans lassen sich per Link teilen (in Chat, Briefen, Forum): [scan:<id>]
  const scanLink = (b) => '[scan:' + b.id + ']';
  function scanNachId(s, sid) {
    for (const db of Object.values(s.scans || {})) for (const zu of Object.values(db)) for (const l of Object.values(zu)) {
      const b = l.find((x) => x.id === sid);
      if (b) return b;
    }
    return null;
  }
  // Neuester erfolgreicher Scan je Typ für ein Ziel
  function letzterScan(s, id, ziel, typ) {
    const l = (((s.scans || {})[id] || {})[ziel] || {})[typ] || [];
    return l.find((b) => b.erfolg) || null;
  }

  // [N] Spielerinfos: eigene Galaxie offen, fremde erst nach Scan oder eingefügtem Scan.
  // [N] Ohne Scan sieht man nur sich selbst. Auch in der eigenen Galaxie bleibt alles verschwommen,
  //     bis die Gebäude stehen. [Lesart nach GN-Taktikschirm]: Taktikzentrum = wo die Flotten sind
  //     (Militär ohne Zusammensetzung), Führungssystem = Schiffe und Geschütze mit Auflistung.
  //     Roboter: Führungssystem (nach GN-Screenshot Galaxie Taktik). Rohstoffe, Blocker und Nachrichten zeigt kein Gebäude, nur ein Scan.
  // [Lesart nach GN-Screenshot Galaxie Taktik, 04.12.2026] Extraktoren (bei uns Roboter) der Mitglieder: mit Führungssystem.
  const GEBAEUDE_SICHT = { militaer: 'taktikzentrum', einheiten: 'fuehrungssystem', geschuetz: 'fuehrungssystem', roboter: 'fuehrungssystem' };
  function offenSichtbar(s, id, ziel, typ) {
    if (id === ziel) return true;
    const sp = s.spieler[id], zp = s.spieler[ziel];
    if (!typ || !sp || !zp || sp.galaxie !== zp.galaxie || !GEBAEUDE_SICHT[typ]) return false;
    return gebaeudeWirkt(s, galaxieVon(s, sp), GEBAEUDE_SICHT[typ]);
  }
  // [N] Einen geteilten Scan (Link [scan:…]) in die eigene Übersicht einfügen.
  function scanEinfuegen(s, id, text) {
    const m = String(text || '').match(/sc\d+/);
    if (!m) fehler('Das ist kein Scan-Link. Er sieht so aus: [scan:sc123]');
    const b = scanNachId(s, m[0]);
    if (!b) fehler('Diesen Scan gibt es nicht mehr.');
    if (!b.erfolg) fehler('Dieser Scan ist gescheitert und zeigt nichts.');
    if (!s.eingefuegt) s.eingefuegt = {};
    const l = s.eingefuegt[id] || (s.eingefuegt[id] = []);
    if (!l.includes(b.id)) l.push(b.id);
    return b;
  }
  // Neuester bekannter Scan je Scanart: eigene, eingefügte und, mit der Interstellaren
  // Datenbank, die der Galaxiemitglieder. Ergebnis { typ: { bericht, quelle } }
  function bekannteScans(s, id, ziel) {
    const sp = s.spieler[id];
    const raus = {};
    const nimm = (b, quelle) => {
      if (!b || !b.erfolg || b.ziel !== ziel) return;
      const alt = raus[b.typ];
      if (!alt || b.tick > alt.bericht.tick || (b.tick === alt.bericht.tick && quelle === 'eigen')) raus[b.typ] = { bericht: b, quelle };
    };
    const von = (qid, quelle) => { for (const l of Object.values((((s.scans || {})[qid] || {})[ziel]) || {})) for (const b of l) nimm(b, quelle); };
    von(id, 'eigen');
    for (const sid of ((s.eingefuegt || {})[id] || [])) nimm(scanNachId(s, sid), 'eingefuegt');
    if (sp && gebaeudeStufe(galaxieVon(s, sp), 'datenbank')) for (const q of mitglieder(s, sp.galaxie)) if (q.id !== id) von(q.id, 'datenbank');
    return raus;
  }

  // Liste mehrerer Verlust-Objekte als Text
  function einheitenListe(liste) {
    const o = {};
    for (const v of liste) for (const [t, n] of Object.entries(v)) if (n) o[t] = (o[t] || 0) + n;
    return Object.entries(o).map(([t, n]) => n + ' ' + E[t].name).join(', ') || 'keine';
  }
  // Systemnachricht ins Postfach (nur Menschen, NPCs lesen nicht)
  function systemBrief(s, an, betreff, text, extra) {
    const sp = s.spieler[an];
    if (!sp || sp.npc) return;
    if (!s.briefe) s.briefe = [];
    s.briefe.unshift({ id: 'm' + s.naechsteId++, von: 'system', an, tick: s.tick, betreff, text, gelesen: false, ...extra });
    // [PLATZHALTER] höchstens 1.000 Systemnachrichten insgesamt im Prototyp-Speicher
    let n = 0;
    s.briefe = s.briefe.filter((b) => b.von !== 'system' || b.gespeichert || ++n <= 1000);
  }
  // [N] Am Ende eines Angriffs ein Abschlussbericht für alle Beteiligten.
  function abschlussbericht(s, f) {
    if (f.auftrag !== 'angriff' || f.abschluss) return;
    const teile = s.berichte.filter((b) => (b.flottenIds || []).includes(f.id));
    if (!teile.length) return;
    f.abschluss = true;
    const zp = s.spieler[f.ziel];
    const verlA = [], verlV = [], beteiligte = new Set();
    for (const b of teile) {
      verlA.push(b.angreifer[b.flottenIds.indexOf(f.id)].verluste);
      for (const v of b.verteidiger) verlV.push(v.verluste);
      for (const p of b.beteiligte) beteiligte.add(p);
    }
    const daten = {
      angreifer: s.spieler[f.besitzer].name, ziel: zp.name, von: Math.min(...teile.map((b) => b.tick)), bis: Math.max(...teile.map((b) => b.tick)),
      verlusteAngreifer: einheitenListe(verlA), verlusteVerteidiger: einheitenListe(verlV),
      roboter: { ...f.beute }, uebrig: Object.entries(f.einheiten).filter(([, n]) => n).map(([t, n]) => n + ' ' + E[t].name).join(', ') || 'nichts',
      ticks: teile.length, berichtIds: teile.map((b) => b.id),
    };
    // [N] Erfahrung für den Flottenkommandanten und Artefaktfund am Ende eines Angriffs.
    // [Lesart] Sieg Angreifer = Roboter gekapert oder Gegner verlor mehr Rohstoffwert. Je Angriffsflotte
    //          einmal: Erfahrung und Fundwurf für ihren Besitzer und für alle Verteidiger.
    const wertL = (liste) => liste.reduce((a, v) => a + Object.entries(v || {}).reduce((b, [ty, n]) => b + n * kosten(ty), 0), 0);
    const siegA = f.beute.metall + f.beute.kristall > 0 || wertL(verlV) > wertL(verlA);
    const seiteA = new Set(), seiteV = new Set();
    for (const b of teile) { (b.seiteA || []).forEach((x) => seiteA.add(x)); (b.seiteV || []).forEach((x) => seiteV.add(x)); }
    const X = C.KOMMANDEUR_XP;
    const xpA = Math.round((X.kampf + (siegA ? X.sieg : 0)) * (seiteA.size > 1 ? X.gemeinsam : 1));
    const xpV = Math.round((X.kampf + (siegA ? 0 : X.sieg)) * (seiteV.size > 1 ? X.gemeinsam : 1));
    const wo = daten.angreifer + ' → ' + daten.ziel;
    const letzter = teile[0]; // neuester Teilbericht trägt das Ergebnis [für den lesbaren Kampfbericht]
    letzter.ende = letzter.ende || {};
    const merke = (pid, xp, art) => { const e = letzter.ende[pid] || (letzter.ende[pid] = { xp: 0, artefakte: [] }); e.xp += xp; if (art) e.artefakte.push(art); };
    const nichtNpc = (pid) => s.spieler[pid] && !s.spieler[pid].npc;
    erfahrungGeben(s, s.spieler[f.besitzer], xpA, 'Angriff ' + wo);
    if (nichtNpc(f.besitzer)) merke(f.besitzer, xpA, artefaktWurf(s, s.spieler[f.besitzer], wo));
    for (const pid of seiteV) { erfahrungGeben(s, s.spieler[pid], xpV, 'Verteidigung ' + wo); if (nichtNpc(pid)) merke(pid, xpV, artefaktWurf(s, s.spieler[pid], wo)); }
    letzter.sieger = letzter.sieger || {};
    letzter.sieger[f.id] = siegA ? 'angreifer' : 'verteidiger';
    stat(s.spieler[f.besitzer])[siegA ? 'siege' : 'niederlagen']++;
    for (const pid of seiteV) if (s.spieler[pid]) stat(s.spieler[pid])[siegA ? 'niederlagen' : 'siege']++;
    daten.xp = { angreifer: xpA, verteidiger: xpV, siegA };
    // [N] Trümmer je Empfänger, damit man sieht, was eingesammelt wurde.
    daten.truemmer = {};
    for (const b of teile) for (const [pid, g] of Object.entries(b.gewinn || {})) {
      const t = daten.truemmer[pid] || (daten.truemmer[pid] = { metall: 0, kristall: 0, verfallen: false });
      t.metall += g.truemmer.metall; t.kristall += g.truemmer.kristall; t.verfallen = t.verfallen || g.truemmerVerfallen;
    }
    for (const pid of beteiligte) {
      const tr = daten.truemmer[pid];
      const trText = tr && tr.metall + tr.kristall ? '\nTrümmer für dich: ' + tr.metall + ' Metall, ' + tr.kristall + ' Kristall' : tr && tr.verfallen ? '\nTrümmer für dich: verfallen (Bergungstechnologie fehlt)' : '';
      systemBrief(s, pid, 'Abschlussbericht: ' + daten.angreifer + ' → ' + daten.ziel + ' (Tick ' + daten.von + '–' + daten.bis + ')',
        'Kampfticks: ' + daten.ticks + '\nVerluste Angreifer: ' + daten.verlusteAngreifer + '\nVerluste Verteidiger: ' + daten.verlusteVerteidiger +
        '\nGekaperte Roboter: ' + (f.beute.metall + f.beute.kristall) + ' (' + f.beute.metall + ' Metall, ' + f.beute.kristall + ' Kristall)\nAngreifer behält: ' + daten.uebrig + trText,
        { art: 'abschluss', abschluss: daten });
    }
  }

  // ---------------- Briefe ----------------
  // [N] Briefe zwischen Spielern.
  function sendeBrief(s, von, an, betreff, text) {
    if (!s.spieler[an]) fehler('Empfänger unbekannt.');
    if (an === von) fehler('Du kannst dir nicht selbst schreiben.');
    betreff = String(betreff || '').trim();
    text = String(text || '').trim();
    if (!text) fehler('Bitte einen Text eingeben.');
    if (blockiert(s, an, von)) fehler(s.spieler[an].name + ' nimmt keine Nachrichten von dir an.');
    if (!s.briefe) s.briefe = [];
    const b = { id: 'm' + s.naechsteId++, von, an, tick: s.tick, betreff: (betreff || '(ohne Betreff)').slice(0, 120), text: text.slice(0, 4000), gelesen: false };
    s.briefe.unshift(b);
    return b;
  }
  const posteingang = (s, id) => (s.briefe || []).filter((b) => b.an === id);
  const berichtNachId = (s, bid) => s.berichte.find((b) => b.id === bid) || null;
  const postausgang = (s, id) => (s.briefe || []).filter((b) => b.von === id && !b.ausgangWeg);
  // [N] (Nuter, 04.12.2026) Nachrichten in vorsortierten Reitern. [Lesart] Reiter:
  // Briefe von Spielern, Kampfberichte, Scans, Fertig gebaut, Galaxie & Allianz (Wahlen,
  // Einladungen, Rundbriefe, Aufbauhilfe, Bonusgalaxien, Kommandant), Gespeichert.
  function briefKategorie(b) {
    if (b.art === 'kampf' || b.art === 'abschluss') return 'kampf';
    if (b.art === 'fertig') return 'fertig';
    if (b.art === 'scan') return 'scan';
    if (b.art === 'rundbrief' || b.von === 'system') return 'gemeinschaft';
    return 'briefe';
  }
  // [N] Nachrichten speichern. [Lesart] Gespeichert = ins eigene Logbuch: bleibt dauerhaft,
  // fällt nie aus der Speichergrenze und wird beim Sammel-Löschen übersprungen.
  function briefSpeichern(s, id, bid, an) {
    const b = (s.briefe || []).find((x) => x.id === bid && (x.an === id || x.von === id));
    if (!b) fehler('Brief nicht gefunden.');
    if (b.an === id) b.gespeichert = an !== false; else b.ausgangGespeichert = an !== false;
    return b;
  }
  // [N] Mehrere Nachrichten löschen. Gespeicherte bleiben, außer man löscht sie einzeln.
  function briefeLoeschen(s, id, bids) {
    const weg = new Set(bids);
    let n = 0;
    for (const b of s.briefe || []) {
      if (!weg.has(b.id)) continue;
      if (b.an === id && !b.gespeichert) { b.geloeschtVonEmpfaenger = true; n++; }
      else if (b.von === id && b.an !== id && !b.ausgangGespeichert) { b.ausgangWeg = true; n++; }
    }
    s.briefe = (s.briefe || []).filter((b) => !b.geloeschtVonEmpfaenger);
    return n;
  }
  function briefLesen(s, id, bid) {
    const b = (s.briefe || []).find((x) => x.id === bid && (x.an === id || x.von === id));
    if (!b) fehler('Brief nicht gefunden.');
    if (b.an === id) b.gelesen = true;
    return b;
  }
  function briefLoeschen(s, id, bid) {
    const b = (s.briefe || []).find((x) => x.id === bid && (x.an === id || x.von === id));
    if (!b) fehler('Brief nicht gefunden.');
    if (b.an === id) s.briefe = s.briefe.filter((x) => x !== b);
    else b.ausgangWeg = true;
  }

  // ---------------- Blockieren ----------------
  // [N] Spieler können andere Nutzer blockieren.
  // [Lesart] Blockierte können dir keine Briefe und keine Privatchats schicken; ihre
  //          Chatnachrichten siehst du nicht. Spielhandlungen (Angriffe usw.) bleiben unberührt.
  const blockiert = (s, wer, von) => ((s.spieler[wer] && s.spieler[wer].blockiert) || []).includes(von);
  function blockieren(s, id, wen, an) {
    const sp = s.spieler[id];
    if (!s.spieler[wen]) fehler('Spieler unbekannt.');
    if (wen === id) fehler('Du kannst dich nicht selbst blockieren.');
    const liste = new Set(sp.blockiert || []);
    if (an) liste.add(wen); else liste.delete(wen);
    sp.blockiert = [...liste];
  }

  // ---------------- Chat ----------------
  // [N] Ein Chat für alles, umschaltbar: Alle, Galaxie, privat zu zweit (Allianz später; Meta gestrichen [N]).
  // Kanäle: 'alle', 'galaxie:<id>', 'privat:<idA>|<idB>' (Ids sortiert).
  const privatKanal = (a, b) => 'privat:' + [a, b].sort().join('|');
  function chatDarf(s, id, kanal) {
    const sp = s.spieler[id];
    if (!sp) return false;
    if (kanal === 'alle') return true;
    if (kanal.startsWith('galaxie:')) return sp.galaxie === Number(kanal.slice(8));
    if (kanal.startsWith('allianz:')) return allianzChatOffen(s, sp, kanal.slice(8));
    if (kanal.startsWith('privat:')) return kanal.slice(7).split('|').includes(id);
    return false;
  }
  function chatLesen(s, id, kanal) {
    if (!chatDarf(s, id, kanal)) fehler('Kein Zugang zu diesem Chat.');
    if (!s.chat) s.chat = {};
    return (s.chat[kanal] || []).filter((m) => !blockiert(s, id, m.von));
  }
  function chatSchreiben(s, id, kanal, text) {
    if (!chatDarf(s, id, kanal)) fehler('Kein Zugang zu diesem Chat.');
    text = String(text || '').trim();
    if (!text) fehler('Bitte etwas eingeben.');
    if (kanal.startsWith('privat:')) {
      const anderer = kanal.slice(7).split('|').find((x) => x !== id);
      if (blockiert(s, anderer, id)) fehler(s.spieler[anderer].name + ' nimmt keine Nachrichten von dir an.');
    }
    if (!s.chat) s.chat = {};
    const liste = s.chat[kanal] || (s.chat[kanal] = []);
    liste.push({ von: id, tick: s.tick, text: text.slice(0, 500) });
    if (liste.length > 200) liste.splice(0, liste.length - 200);
  }
  // [GN] Allianzforum und -chat gibt es mit dem Komplexen Kommunikationsnetzwerk.
  function allianzChatOffen(s, sp, aid) {
    const a = allianzVonSpieler(s, sp);
    return !!a && a.id === aid && gebaeudeStufe(a, 'kommunikation_komplex') > 0;
  }
  // Private Chats, an denen id beteiligt ist
  const privatChats = (s, id) => Object.keys(s.chat || {}).filter((k) => k.startsWith('privat:') && k.slice(7).split('|').includes(id));

  // ---------------- Forum ----------------
  // [Nuter-Wunsch] Kleines internes Forum je Bereich (Galaxie, später Allianz; Meta gestrichen [N]).
  // Bereich-Schlüssel: 'galaxie:<id>'. Lesen und schreiben dürfen nur Mitglieder.
  function forumDarf(s, id, bereich) {
    const sp = s.spieler[id];
    if (!sp) return false;
    const [art, wert] = bereich.split(':');
    if (art === 'galaxie') return sp.galaxie === Number(wert);
    if (art === 'allianz') return allianzChatOffen(s, sp, wert);
    return false;
  }
  function forum(s, id, bereich) {
    if (!forumDarf(s, id, bereich)) fehler('Dieses Forum ist nur für Mitglieder.');
    if (!s.foren) s.foren = {};
    if (!s.foren[bereich]) s.foren[bereich] = [];
    return s.foren[bereich];
  }
  function forumThema(s, id, bereich, titel, text) {
    titel = String(titel || '').trim();
    text = String(text || '').trim();
    if (!titel) fehler('Bitte einen Titel eingeben.');
    if (!text) fehler('Bitte einen Text eingeben.');
    const liste = forum(s, id, bereich);
    const thema = { id: 't' + s.naechsteId++, titel: titel.slice(0, 120), beitraege: [{ autor: id, tick: s.tick, text: text.slice(0, 4000) }] };
    liste.unshift(thema);
    return thema;
  }
  // [GN] Board: eigene Beiträge ändern oder löschen; Kommandant und Vertreter (in der Allianz die
  //      Allianzchefs) löschen auch fremde Beiträge und ganze Themen. Beiträge ins Logbuch übernehmen.
  // [Lesart] Ein gelöschter Beitrag bleibt als „gelöscht“ stehen, damit die Reihenfolge stimmt.
  function forumModerator(s, id, bereich) {
    const [art, wert] = bereich.split(':');
    if (art === 'galaxie') { const g = s.galaxien.find((x) => x.id === Number(wert)); return !!g && (g.kommandant === id || (g.vertreter || []).includes(id)); }
    if (art === 'allianz') return istAllianzChef(s, id) && (allianzVonSpieler(s, s.spieler[id]) || {}).id === wert;
    return false;
  }
  function forumBeitrag(s, id, bereich, themaId, nr) {
    const thema = forum(s, id, bereich).find((x) => x.id === themaId);
    if (!thema || !thema.beitraege[nr] || thema.beitraege[nr].geloescht) fehler('Beitrag nicht gefunden.');
    return { thema, b: thema.beitraege[nr] };
  }
  function forumAendern(s, id, bereich, themaId, nr, text) {
    const { b } = forumBeitrag(s, id, bereich, themaId, nr);
    if (b.autor !== id) fehler('Nur eigene Beiträge kannst du ändern.');
    text = String(text || '').trim();
    if (!text) fehler('Bitte einen Text eingeben.');
    b.text = text.slice(0, 4000); b.geaendert = s.tick;
  }
  function forumLoeschen(s, id, bereich, themaId, nr) {
    const { thema, b } = forumBeitrag(s, id, bereich, themaId, nr);
    if (b.autor !== id && !forumModerator(s, id, bereich)) fehler('Fremde Beiträge löschen nur Kommandant und Vertreter.');
    b.geloescht = { von: id, tick: s.tick }; b.text = ''; b.daumen = {};
    // Ist nichts mehr übrig, fällt das Thema weg
    if (thema.beitraege.every((x) => x.geloescht)) s.foren[bereich] = s.foren[bereich].filter((x) => x !== thema);
  }
  function forumThemaLoeschen(s, id, bereich, themaId) {
    const liste = forum(s, id, bereich);
    const thema = liste.find((x) => x.id === themaId);
    if (!thema) fehler('Thema nicht gefunden.');
    const nurEigene = thema.beitraege.every((x) => x.geloescht || x.autor === id);
    if (!forumModerator(s, id, bereich) && !nurEigene) fehler('Ganze Themen löschen nur Kommandant und Vertreter.');
    s.foren[bereich] = liste.filter((x) => x !== thema);
  }
  function forumLogbuch(s, id, bereich, themaId, nr) {
    const { thema, b } = forumBeitrag(s, id, bereich, themaId, nr);
    const autor = s.spieler[b.autor] ? s.spieler[b.autor].name : 'ehemaliges Mitglied';
    systemBrief(s, id, 'Logbuch: ' + thema.titel, autor + ' (Tick ' + b.tick + '):\n' + b.text, { art: 'logbuch', gespeichert: true, gelesen: true });
  }

  // [N] Daumen hoch/runter je Beitrag. Nochmal klicken nimmt die Stimme zurück.
  function forumBewerten(s, id, bereich, themaId, nr, wert) {
    const thema = forum(s, id, bereich).find((t) => t.id === themaId);
    if (!thema || !thema.beitraege[nr]) fehler('Beitrag nicht gefunden.');
    const b = thema.beitraege[nr];
    b.daumen = b.daumen || {};
    if (b.daumen[id] === wert) delete b.daumen[id]; else b.daumen[id] = wert;
  }
  function forumAntwort(s, id, bereich, themaId, text) {
    text = String(text || '').trim();
    if (!text) fehler('Bitte einen Text eingeben.');
    const thema = forum(s, id, bereich).find((t) => t.id === themaId);
    if (!thema) fehler('Thema nicht gefunden.');
    thema.beitraege.push({ autor: id, tick: s.tick, text: text.slice(0, 4000) });
    // Thema mit neuer Antwort nach oben
    const liste = s.foren[bereich];
    liste.splice(liste.indexOf(thema), 1);
    liste.unshift(thema);
  }

  // ---------------- Kampfvorschau ----------------
  // [N] (Nuter, 04.12.2026) Die Vorschau rechnet nur mit gescannten oder selbst eingetragenen
  // Werten, nie mit den echten verdeckten Werten des Ziels.
  // Vorschlag für die Annahme aus dem, was man weiß: offen (eigene Galaxie mit Gebäude) oder Scan.
  // [Lesart] Schiffe im Orbit: Militärscan (Zeile „Orbit“), sonst Einheitenscan (enthält auch
  // Schiffe, die gerade unterwegs sind). Geschütze: Geschützscan. Roboter: Sektorscan.
  function vorschauAnnahme(s, id, ziel) {
    const zp = s.spieler[ziel];
    if (!zp) fehler('Ziel unbekannt.');
    const scans = bekannteScans(s, id, ziel);
    const einheiten = {}, quellen = {};
    const nimm = (liste, quelle) => { for (const t of Object.keys(liste)) if (liste[t] > 0) einheiten[t] = liste[t]; };
    const info = (x) => ({ tick: x.bericht.tick, quelle: x.quelle, scan: x.bericht.typ, genauigkeit: x.bericht.genauigkeit });
    if (offenSichtbar(s, id, ziel, 'einheiten')) {
      const o = {}; for (const t of C.SCHIFFE) o[t] = zp.einheiten[t] || 0; nimm(o); quellen.schiffe = { offen: true };
    } else if (scans.militaer) {
      const orbit = (scans.militaer.bericht.daten.flotten || [])[0];
      nimm((orbit && orbit.einheiten) || {}); quellen.schiffe = info(scans.militaer);
    } else if (scans.einheiten) {
      nimm(scans.einheiten.bericht.daten.einheiten || {}); quellen.schiffe = { ...info(scans.einheiten), mitUnterwegs: true };
    }
    if (offenSichtbar(s, id, ziel, 'geschuetz')) {
      const o = {}; for (const t of C.GESCHUETZE) o[t] = zp.einheiten[t] || 0; nimm(o); quellen.geschuetze = { offen: true };
    } else if (scans.geschuetz) {
      nimm(scans.geschuetz.bericht.daten.einheiten || {}); quellen.geschuetze = info(scans.geschuetz);
    }
    let roboter = { metall: 0, kristall: 0 };
    if (offenSichtbar(s, id, ziel, 'roboter')) { roboter = { ...zp.roboter }; quellen.roboter = { offen: true }; }
    else if (scans.sektor) { const d = scans.sektor.bericht.daten; roboter = { metall: d.roboterMetall || 0, kristall: d.roboterKristall || 0 }; quellen.roboter = info(scans.sektor); }
    return { einheiten, roboter, quellen };
  }
  // Rechnet einen Angriff durch: Vorfeuer 3, 2, 1 Tick vorher, dann alle Kampfticks.
  // annahme = { einheiten: {typ: n}, roboter: {metall, kristall} } (gescannt oder selbst eingetragen).
  // Ohne annahme nimmt sie vorschauAnnahme. [Lesart] Offen und darum eingerechnet: Troja der
  // Zielgalaxie und Kommandozentrale (stehen in der Galaxieübersicht). Nicht eingerechnet:
  // Verteidigungsflotten anderer, Kommandeur-Fähigkeiten des Ziels, andere Angreifer,
  // was das Ziel bis dahin baut, Reparatur.
  function kampfVorschau(s, id, ziel, einheiten, annahme) {
    const zp = s.spieler[ziel];
    if (!zp) fehler('Ziel unbekannt.');
    const an = annahme || vorschauAnnahme(s, id, ziel);
    const gal = galaxieVon(s, zp);
    const ankunft = s.tick + flugzeit(s, id, 'angriff', false);
    const helfer = [];
    const zielE = {};
    for (const [t, n] of Object.entries(an.einheiten || {})) if (E[t] && !E[t].nurGalaxie && n > 0) zielE[t] = Math.floor(n);
    const ziel1 = { id: zp.id, einheiten: zielE, staerkeGeschuetz: 1 };
    const troja = gal.troja > 0 ? { id: 'gal', einheiten: { troja: gal.troja } } : null;
    const a = { ...angreiferGruppe(s, { id: 'a', besitzer: id, einheiten: {} }), einheiten: {} };
    for (const [t, n] of Object.entries(einheiten)) if (n > 0) a.einheiten[t] = Math.floor(n);
    const start = { metall: Math.max(0, Math.floor((an.roboter || {}).metall || 0)), kristall: Math.max(0, Math.floor((an.roboter || {}).kristall || 0)) };
    const roboter = { ...start };
    const schritte = [];
    const phasen = ['vor3', 'vor2', 'vor1'];
    for (let i = 0; i < (zp.selten ? C.OP_ANGRIFF_SELTEN : C.OP_ANGRIFF); i++) phasen.push('voll');
    phasen.forEach((phase, i) => {
      const t = ankunft - 3 + i; // vor3 = Ankunft - 3, voll ab Ankunft
      const verteidiger = [ziel1];
      if (troja) verteidiger.push(troja);
      if (phase === 'vor1' || phase === 'voll') for (const h of helfer) if (h.ankunft <= t && h.opEnde >= t) verteidiger.push(h);
      const erg = K.kampftick(C, { phase, angreifer: [a], verteidiger, roboter: { ...roboter }, schutzProzent: roboterSchutzProzent(s, zp) });
      verlustAbziehen(a.einheiten, erg.verlusteAngreifer[0]);
      verteidiger.forEach((g, j) => verlustAbziehen(g.einheiten, erg.verlusteVerteidiger[j]));
      roboter.metall -= erg.gekapert.metall;
      roboter.kristall -= erg.gekapert.kristall;
      schritte.push({ phase, tick: t, verlusteAngreifer: erg.verlusteAngreifer[0], verlusteVerteidiger: erg.verlusteVerteidiger, gekapert: erg.gekapert });
    });
    const summe = (liste) => { const o = {}; for (const v of liste) for (const [t, n] of Object.entries(v)) o[t] = (o[t] || 0) + n; return o; };
    return {
      ankunft, schritte, rest: a.einheiten,
      verlusteAngreifer: summe(schritte.map((x) => x.verlusteAngreifer)),
      verlusteVerteidiger: summe(schritte.flatMap((x) => x.verlusteVerteidiger)),
      gekapert: { metall: start.metall - roboter.metall, kristall: start.kristall - roboter.kristall },
      helfer: helfer.length, annahme: an,
    };
  }

  // ---------------- Verteidigungsrechner [N] ----------------
  // [N] (Nuter, 04.12.2026) „automatische Berechnung, mit wie viel die Angreifer kommen, falls Scans vorhanden sind,
  //     damit ich weiß, wie viele Schiffe verteidigen sollen“.
  // [Lesart] Angreiferstärke je anfliegender Flotte, in dieser Reihenfolge:
  //   1. Militärscan des Ziels (zeigt, wer es anfliegt, mit Schiffen), gemacht nach dem Start der Flotte,
  //   2. Militärscan des Angreifers (seine Flotte unterwegs mit gleicher Ankunft), nach dem Start,
  //   3. Einheitenscan des Angreifers: alle seine Schiffe (höchstens so viel),
  //   sonst unbekannt. Verteidiger: was du über das Ziel weißt (wie die Kampfvorschau) plus deine eigenen
  //   Verteidigungsflotten dort. Vorschlag: der kleinste Anteil deiner Schiffe im Orbit, mit dem kein Roboter verloren geht.
  function angreiferBekannt(s, id, f) {
    const v = s.spieler[f.besitzer];
    if (f.besitzer === id) return { einheiten: { ...f.einheiten }, quelle: 'deine Flotte' };
    const zs = bekannteScans(s, id, f.ziel).militaer;
    if (zs && zs.bericht.tick >= f.start && zs.bericht.daten.anflug) {
      const e = zs.bericht.daten.anflug.find((x) => x.von === v.name && x.ankunft === f.ankunft && x.auftrag === 'angriff');
      if (e) return { einheiten: e.einheiten, quelle: 'Militärscan des Ziels', tick: zs.bericht.tick };
    }
    const as = bekannteScans(s, id, f.besitzer);
    if (as.militaer && as.militaer.bericht.tick >= f.start && as.militaer.bericht.daten.raus) {
      const e = as.militaer.bericht.daten.raus.find((x) => x.ankunft === f.ankunft);
      if (e) return { einheiten: e.einheiten, quelle: 'Militärscan des Angreifers', tick: as.militaer.bericht.tick };
    }
    if (as.einheiten) return { einheiten: as.einheiten.bericht.daten.einheiten || {}, quelle: 'Einheitenscan des Angreifers (alle seine Schiffe, höchstens)', tick: as.einheiten.bericht.tick, hoechstens: true };
    return null;
  }
  function simuliereAbwehr(s, zp, angreifer, verteidigerE, eigene, roboter, neu = {}, ab = 2) {
    // neu = Schiffe, die man jetzt losschickt; ab = Phase (0 = vor3, 2 = vor1), ab der sie mitkämpfen (zu spät = später)
    const gal = galaxieVon(s, zp);
    const a = angreifer.map((x, i) => ({ id: 'a' + i, einheiten: { ...x } }));
    const v = [{ id: 'v', einheiten: { ...verteidigerE }, staerkeGeschuetz: 1 }];
    if (gal.troja > 0) v.push({ id: 'gal', einheiten: { troja: gal.troja } });
    const hilfe = { id: 'h', einheiten: { ...eigene } };
    const nachzug = { id: 'n', einheiten: { ...neu } };
    const rob = { metall: roboter.metall || 0, kristall: roboter.kristall || 0 };
    const start = rob.metall + rob.kristall;
    const phasen = ['vor3', 'vor2', 'vor1'];
    for (let i = 0; i < (zp.selten ? C.OP_ANGRIFF_SELTEN : C.OP_ANGRIFF); i++) phasen.push('voll');
    phasen.forEach((phase, i) => {
      const vert = phase === 'vor3' || phase === 'vor2' ? [...v] : [...v, hilfe];
      if (i >= ab) vert.push(nachzug);
      const erg = K.kampftick(C, { phase, angreifer: a, verteidiger: vert, roboter: { ...rob }, schutzProzent: roboterSchutzProzent(s, zp) });
      a.forEach((g, i) => verlustAbziehen(g.einheiten, erg.verlusteAngreifer[i]));
      vert.forEach((g, j) => verlustAbziehen(g.einheiten, erg.verlusteVerteidiger[j]));
      rob.metall -= erg.gekapert.metall; rob.kristall -= erg.gekapert.kristall;
    });
    return { verloren: start - rob.metall - rob.kristall, eigeneRest: nachzug.einheiten };
  }
  function verteidigungsRechnung(s, id, ziel) {
    const sp = s.spieler[id], zp = s.spieler[ziel];
    if (!zp) fehler('Ziel unbekannt.');
    const angriffe = s.flotten.filter((f) => f.ziel === ziel && f.auftrag === 'angriff' && f.status !== 'rueckflug' && flotteSichtbar(s, id, f));
    if (!angriffe.length) return { angriffe: 0 };
    // die nächste Welle: alle, die als Erste ankommen (oder schon im Orbit sind)
    const erste = Math.min(...angriffe.map((f) => (f.status === 'im_ziel' ? s.tick : f.ankunft)));
    const welle = angriffe.filter((f) => (f.status === 'im_ziel' ? s.tick : f.ankunft) === erste);
    const bekannt = welle.map((f) => ({ f, b: angreiferBekannt(s, id, f) }));
    const unbekannt = bekannt.filter((x) => !x.b).map((x) => ({ id: x.f.besitzer, name: s.spieler[x.f.besitzer].name }));
    const an = id === ziel ? { einheiten: { ...zp.einheiten }, roboter: { ...zp.roboter } } : vorschauAnnahme(s, id, ziel);
    const verteidigerE = {};
    for (const [t, n] of Object.entries(an.einheiten || {})) if (E[t] && !E[t].nurGalaxie && n > 0) verteidigerE[t] = Math.floor(n);
    // [Lesart] Roboterzahl unbekannt: gerechnet wird mit ROBOTER_ANNAHME, damit man sieht, ob Kaperschiffe durchkommen.
    const roboterUnbekannt = id !== ziel && !(an.quellen && an.quellen.roboter);
    const roboter = roboterUnbekannt ? { metall: C.GESCHUETZTE_ROBOTER + 1000, kristall: 1000 } : an.roboter || { metall: 0, kristall: 0 };
    const schonDa = {};
    for (const f of s.flotten.filter((x) => x.besitzer === id && x.ziel === ziel && x.auftrag === 'verteidigung' && x.status !== 'rueckflug')) for (const [t, n] of Object.entries(f.einheiten)) schonDa[t] = (schonDa[t] || 0) + n;
    const flug = flugzeit(s, id, 'verteidigung', zp.galaxie === sp.galaxie);
    const rechtzeitig = id === ziel || s.tick + flug <= erste - 1; // [Lesart] spätestens 1 Tick vorher, wie das Vorfeuer der Flotte
    // Phase, ab der neu losgeschickte Schiffe mitkämpfen: Phase i entspricht Tick (erste - 3 + i)
    const ab = Math.max(2, s.tick + flug - erste + 3);
    const ergebnis = { angriffe: angriffe.length, welle: welle.length, ankunft: erste, bekannt: bekannt.filter((x) => x.b).map((x) => ({ id: x.f.besitzer, name: s.spieler[x.f.besitzer].name, einheiten: x.b.einheiten, quelle: x.b.quelle, tick: x.b.tick, hoechstens: !!x.b.hoechstens })), unbekannt, rechtzeitig, flug, roboter: (roboter.metall || 0) + (roboter.kristall || 0), roboterUnbekannt, quellen: an.quellen || {} };
    if (!ergebnis.bekannt.length) return ergebnis;
    const angreifer = ergebnis.bekannt.map((x) => x.einheiten);
    const orbit = {};
    if (id !== ziel) for (const t of C.SCHIFFE) if (sp.einheiten[t] > 0 && !E[t].nurGalaxie) orbit[t] = sp.einheiten[t];
    const teil = (x) => { const o = {}; for (const [t, n] of Object.entries(orbit)) { const m = Math.ceil(n * x); if (m > 0) o[t] = m; } return o; };
    ergebnis.ohne = simuliereAbwehr(s, zp, angreifer, verteidigerE, schonDa, roboter).verloren;
    if (id === ziel) return ergebnis;
    ergebnis.mitAllen = simuliereAbwehr(s, zp, angreifer, verteidigerE, schonDa, roboter, orbit, ab).verloren;
    if (ergebnis.ohne === 0) ergebnis.vorschlag = {};
    else if (ergebnis.mitAllen > 0) ergebnis.vorschlag = null;
    else {
      let lo = 0, hi = 1;
      for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (simuliereAbwehr(s, zp, angreifer, verteidigerE, schonDa, roboter, teil(m), ab).verloren === 0) hi = m; else lo = m; }
      ergebnis.vorschlag = teil(Math.min(1, hi * 1.1)); // [Lesart] 10 % Sicherheitsaufschlag
    }
    return ergebnis;
  }

  // [N] Ehre für erfolgreiche Verteidigung.
  // [Lesart] Erfolgreich = der Angreifer hat keinen einzigen Roboter gekapert
  //          (Flotte zieht ab oder wurde ganz vernichtet).
  //          Ehre bekommen das Ziel und jede Verteidigungsflotte vor Ort.
  function abwehrPruefen(s, f) {
    if (f.auftrag === 'angriff' && f.beute.metall + f.beute.kristall === 0) {
      const ziel = s.spieler[f.ziel];
      const empfaenger = [ziel, ...s.flotten.filter((h) => h.ziel === f.ziel && h.auftrag === 'verteidigung' && h.status === 'im_ziel').map((h) => s.spieler[h.besitzer])];
      for (const sp of new Set(empfaenger)) {
        sp.ehre = (sp.ehre || 0) + C.EHRE_ERFOLGREICHE_VERTEIDIGUNG;
        nachricht(s, sp, 'Angriff von ' + s.spieler[f.besitzer].name + ' auf ' + ziel.name + ' abgewehrt: +' + C.EHRE_ERFOLGREICHE_VERTEIDIGUNG + ' Ehre.');
      }
    }
  }

  const SPIEL = {
    neuesSpiel, neuerSpieler, auffuellen, testAngriffsWelle, gebaeudeStufe, galaxieGebaeudeBauen, galaxieRundbrief, roboterSchutzProzent, allianzVon, allianzVonSpieler, istAllianzChef, allianzGruendenStimme, beitrittStimme, allianzAnlegen, allianzMitglieder, allianzEinladen, allianzWaehlen, allianzKommandantErmitteln, allianzVertreter, allianzSteuer, allianzGebaeudeBauen, allianzRundbrief, kassenchefErnennen, galaxieKassenchef, allianzKassenchef, eigeneVerluste, aufbauhilfeRechnung, kbEinreichen, antragEntscheiden, antragAbheben, antraegeFuer, kommandeurInfo, faehigkeitLernen, erfahrungGeben, artefaktWurf, seltenAnlegen, seltenErscheinen, seltenVerschwinden, seltenTick, seltenEnde, postenLage, seltenePosten, aktiveBoni, bonusWert, flugzeit, eroberungPruefen, darfPostenBauen, ernenneVertreter, postenBauen, tick, punkte, roboterPreis, roboterGesamtpreis, roboterEhre, kaufeRoboter,
    baue, sendeFlotte, rueckruf, mitglieder, galaxieVon, globalerDurchschnitt, istNeuling, kosten,
    einkommen, techStatus, erfuellt, starteTech, brichAb, allesFreischalten, einheitForschung, macht,
    vormerken, ausSchlange, kampfVorschau, vorschauAnnahme, verlauf, ranglisten, allianzPraesentation, allianzInfo, SCANRICHTUNG, allianzScannerErnennen, allianzScannerEntfernen, allianzSVBauen, allianzSVVerteilen, allianzSVFuer, forum, forumDarf, forumThema, forumModerator, forumAendern, forumLoeschen, forumThemaLoeschen, forumLogbuch, forumAntwort, forumBewerten,
    SCANS, kannScan, blockerVon, genauigkeit, baueAufklaerung, scanne, letzterScan, scanLink, scanNachId, offenSichtbar, GEBAEUDE_SICHT, scanEinfuegen, bekannteScans,
    verteidigungsRechnung, angreiferBekannt, sendeBrief, berichtNachId, posteingang, postausgang, briefLesen, briefLoeschen, briefeLoeschen, briefSpeichern, briefKategorie,
    blockieren, blockiert, privatKanal, chatDarf, chatLesen, chatSchreiben, privatChats,
    waehle, kommandantErmitteln, istKommandant, setzeTestKommandant, setzeSteuer, steuerSatz, steuerText, flotteSichtbar, galaxieGestalten, umzugKosten, umzugBedingungen, umziehen, sabotieren, sabotageChance, sabotageAktiv, sabotageGegen, gebaeudeWirkt, expFaktor, expChancen, expRisiko, teamKosten, expTeams, expeditionenVon, teamEinstellen, expeditionStarten, fundortAnfliegen, planAnlegen, planZusagen, planAbsagen, planStarten, planLoeschen, planeFuer, planAbflug, planMitglieder, bauquestSumme, bauquestBelohnung, bauquestsPruefen, bauquests, bauquestAbholen, galaxieBaut, stimmeAusschluss, setzeInaktiv,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SPIEL;
  else root.SPIEL = SPIEL;
})(typeof globalThis !== 'undefined' ? globalThis : this);
