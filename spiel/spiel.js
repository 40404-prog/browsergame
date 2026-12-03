/*
 * SPIELABLAUF: Spieler, Galaxien, Bergbauroboter, Bau, Flotten, Tick, NPCs.
 * Läuft im Browser und in Node (für die Tests).
 */
(function (root) {
  const C = typeof module !== 'undefined' && module.exports ? require('./config.js') : root.CONFIG;
  const K = typeof module !== 'undefined' && module.exports ? require('./kampf.js') : root.KAMPF;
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
      version: 1,
      tick: 0,
      seed: (opt.seed ?? Date.now()) >>> 0,
      spieler: {},
      galaxien: [],
      flotten: [],
      berichte: [],
      bekannteTypen: [],
      naechsteId: 1,
    };
    for (let g = 1; g <= galaxien; g++) s.galaxien.push({ id: g, name: 'Galaxie ' + g, troja: 0 });

    const namen = [];
    for (let i = 1; i <= testspieler; i++) namen.push({ name: 'Testspieler ' + i, npc: false });
    for (let i = 1; i <= npcs; i++) namen.push({ name: 'NPC ' + i, npc: true });
    for (const n of namen) neuerSpieler(s, n.name, n.npc);
    return s;
  }

  // [N] Neue Spieler werden zufällig einer offenen Galaxie zugewiesen.
  // Prototyp: alle Galaxien gelten als offen (Allianzen gibt es noch nicht).
  function neuerSpieler(s, name, npc) {
    const frei = s.galaxien.filter((g) => mitglieder(s, g.id).length < C.GALAXIE_MAX_SPIELER);
    let gal = frei.length ? frei[Math.floor(zufall(s) * frei.length)] : null;
    if (!gal) {
      gal = { id: s.galaxien.length + 1, name: 'Galaxie ' + (s.galaxien.length + 1), troja: 0 };
      s.galaxien.push(gal);
    }
    const id = 'p' + s.naechsteId++;
    s.spieler[id] = {
      id, name, npc, galaxie: gal.id, startTick: s.tick,
      metall: C.START_METALL, kristall: C.START_KRISTALL,
      roboter: { metall: C.START_ROBOTER_METALL, kristall: C.START_ROBOTER_KRISTALL },
      einheiten: leer(),
      bau: [],
      reparatur: null,
      nachrichten: [],
      vorlage: npc ? zufallInt(s, 0, C.NPC_VORLAGEN.length - 1) : null,
    };
    return s.spieler[id];
  }

  const mitglieder = (s, gid) => Object.values(s.spieler).filter((p) => p.galaxie === gid);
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
    return Math.ceil(preis);
  }

  function roboterGesamtpreis(s, id, anzahl) {
    let summe = 0;
    for (let i = 0; i < anzahl; i++) summe += roboterPreis(s, id, i);
    return summe;
  }

  function kaufeRoboter(s, id, sorte, anzahl) {
    const sp = s.spieler[id];
    anzahl = Math.floor(anzahl);
    if (!(anzahl > 0)) fehler('Anzahl muss mindestens 1 sein.');
    if (sorte !== 'metall' && sorte !== 'kristall') fehler('Unbekannte Sorte.');
    const preis = roboterGesamtpreis(s, id, anzahl);
    if (preis > sp.metall) fehler('Nicht genug Metall (' + preis + ' nötig).');
    sp.metall -= preis;
    sp.roboter[sorte] += anzahl;
    return preis;
  }

  // ---------------- Bau ----------------
  function baue(s, id, typ, anzahl) {
    const sp = s.spieler[id];
    const e = E[typ];
    anzahl = Math.floor(anzahl);
    if (!e) fehler('Unbekannte Einheit.');
    if (e.nurGalaxie) fehler(e.name + ' kann nur von Galaxie, Allianz oder Meta gebaut werden.');
    if (!(anzahl > 0)) fehler('Anzahl muss mindestens 1 sein.');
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

  function sendeFlotte(s, id, ziel, auftrag, einheiten, ohnePruefung) {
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
    if (!ohnePruefung) {
      if (auftrag === 'angriff') {
        // [Lesart] Angriffe nur auf andere Galaxien (GN: "Angriffsflug zwischen Galaxien").
        if (gleicheGalaxie) fehler('Angriffe auf die eigene Galaxie sind nicht möglich.');
        if (punkte(s, ziel) < punkte(s, id) * C.ANGRIFFSGRENZE) fehler('Angriffsgrenze: Ziel hat weniger als 1/4 deiner Punkte.');
      } else if (auftrag === 'verteidigung') {
        if (!gleicheGalaxie && punkte(s, ziel) < punkte(s, id) * C.VERTEIDIGUNGSGRENZE) fehler('Verteidigungsgrenze: Ziel hat weniger als 1/12 deiner Punkte.');
      } else fehler('Unbekannter Auftrag.');
    }
    let flug, op;
    if (auftrag === 'angriff') { flug = C.FLUG_ANGRIFF; op = C.OP_ANGRIFF; }
    else if (gleicheGalaxie) { flug = C.FLUG_VERT_GALAXIE; op = C.OP_VERT_GALAXIE; }
    else { flug = C.FLUG_VERT_SONST; op = C.OP_VERT_SONST; }

    for (const [t, n] of Object.entries(einh)) sp.einheiten[t] -= n;
    const f = {
      id: 'f' + s.naechsteId++, besitzer: id, ziel, auftrag, einheiten: einh,
      start: s.tick, ankunft: s.tick + flug, opEnde: s.tick + flug + op - 1, flugzeit: flug,
      status: 'hinflug', rueckkehr: null, beute: { metall: 0, kristall: 0 },
    };
    s.flotten.push(f);
    nachricht(s, zp, (auftrag === 'angriff' ? 'ANGRIFF: ' : 'Verteidigung: ') + sp.name + ' fliegt dich an, Ankunft Tick ' + f.ankunft + '.');

    // [GN] NPCs verteidigen einander in der Galaxie mit einem zufälligen Teil der Flotte.
    if (auftrag === 'angriff' && zp.npc) npcHilfe(s, zp);
    return f;
  }

  function rueckruf(s, id, fid) {
    const f = s.flotten.find((x) => x.id === fid && x.besitzer === id);
    if (!f) fehler('Flotte nicht gefunden.');
    if (f.status !== 'hinflug') fehler('Nur Flotten im Hinflug können zurückgerufen werden.');
    // [GN] Der Angreifer kann im Ankunftstick nicht mehr zurückrufen.
    if (f.ankunft - s.tick <= 0) fehler('Zu spät für den Rückruf.');
    f.status = 'rueckflug';
    f.rueckkehr = s.tick + (s.tick - f.start); // [GN] Rückflug = bereits geflogene Zeit
    if (f.rueckkehr === s.tick) heimkehr(s, f);
  }

  function heimkehr(s, f) {
    const sp = s.spieler[f.besitzer];
    if (!sp) return;
    for (const [t, n] of Object.entries(f.einheiten)) sp.einheiten[t] += n;
    sp.roboter.metall += f.beute.metall;
    sp.roboter.kristall += f.beute.kristall;
    if (f.beute.metall + f.beute.kristall) nachricht(s, sp, 'Flotte zurück mit ' + (f.beute.metall + f.beute.kristall) + ' gekaperten Bergbaurobotern.');
    s.flotten = s.flotten.filter((x) => x !== f);
  }

  // ---------------- NPCs ----------------
  function npcHilfe(s, opfer) {
    for (const helfer of mitglieder(s, opfer.galaxie)) {
      if (!helfer.npc || helfer === opfer) continue;
      const [a, b] = C.NPC_VERTEIDIGUNG_ANTEIL;
      const anteil = a + zufall(s) * (b - a);
      const einh = {};
      for (const t of C.SCHIFFE) {
        if (E[t].traegerpflichtig) continue;
        einh[t] = Math.floor(helfer.einheiten[t] * anteil);
      }
      if (einh.agamemnon > 1) einh.agamemnon = 1;
      const platz = (einh.atlas || 0) * C.TRAEGER_KAPAZITAET;
      einh.ikarus = Math.min(Math.floor(helfer.einheiten.ikarus * anteil), platz);
      einh.ajax = Math.min(Math.floor(helfer.einheiten.ajax * anteil), platz - einh.ikarus);
      if (Object.values(einh).some((n) => n > 0)) {
        try { sendeFlotte(s, helfer.id, opfer.id, 'verteidigung', einh, true); } catch (e) { /* nichts */ }
      }
    }
  }

  function npcBaut(s, sp) {
    // [GN] Nur wenn keine angreifende Flotte im Orbit ist.
    if (s.flotten.some((f) => f.ziel === sp.id && f.auftrag === 'angriff' && f.status === 'im_ziel')) return;
    const v = C.NPC_VORLAGEN[sp.vorlage] || C.NPC_VORLAGEN[0];
    const budget = sp.metall + sp.kristall;
    // [GN] NPCs bauen nur Einheiten, die Spieler schon gebaut haben; sofort fertig.
    for (const [t, anteil] of Object.entries(v.einheiten)) {
      if (!s.bekannteTypen.includes(t)) continue;
      const n = Math.floor((budget * anteil) / kosten(t));
      const m = Math.min(n, Math.floor(sp.metall / E[t].kosten.metall), Math.floor(sp.kristall / E[t].kosten.kristall));
      if (m > 0) {
        sp.metall -= m * E[t].kosten.metall;
        sp.kristall -= m * E[t].kosten.kristall;
        sp.einheiten[t] += m;
      }
    }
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
      vor2: angriffe.filter((f) => f.status === 'hinflug' && f.ankunft - t === 2),
      vor1: angriffe.filter((f) => f.status === 'hinflug' && f.ankunft - t === 1),
      voll: angriffe.filter((f) => f.status === 'im_ziel'),
    };
    if (!gruppen.vor2.length && !gruppen.vor1.length && !gruppen.voll.length) return;

    const gal = galaxieVon(s, zp);
    const helfer = s.flotten.filter((f) => f.ziel === ziel && f.auftrag === 'verteidigung' && f.status === 'im_ziel');
    // [Lesart] Mehrere Angriffswellen in verschiedenen Phasen: jede Phase ist ein eigener
    //          Schusswechsel im selben Tick.
    for (const phase of ['vor2', 'vor1', 'voll']) {
      const fl = gruppen[phase];
      if (!fl.length) continue;
      const verteidiger = [{ id: ziel, einheiten: { ...zp.einheiten } }];
      if (gal.troja > 0) verteidiger.push({ id: 'gal' + gal.id, einheiten: { troja: gal.troja } });
      if (phase === 'voll') for (const h of helfer) verteidiger.push({ id: h.id, einheiten: { ...h.einheiten } });
      const angreifer = fl.map((f) => ({ id: f.id, einheiten: { ...f.einheiten } }));
      const erg = K.kampftick(C, { phase, angreifer, verteidiger, roboter: { ...zp.roboter } });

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

      const bericht = {
        id: 'b' + s.naechsteId++, tick: t, ziel, zielName: zp.name, phase,
        angreifer: angreifer.map((g, i) => ({ name: namenVon(s, g.id), vorher: g.einheiten, verluste: erg.verlusteAngreifer[i], beute: erg.beute[i] })),
        verteidiger: verteidiger.map((g, i) => ({ name: namenVon(s, g.id), vorher: g.einheiten, verluste: erg.verlusteVerteidiger[i] })),
        gekapert: erg.gekapert, kaperInfo: erg.kaperInfo,
        beteiligte: [...new Set([ziel, ...fl.map((f) => f.besitzer), ...(phase === 'voll' ? helfer.map((h) => h.besitzer) : [])])],
      };
      s.berichte.unshift(bericht);
      if (s.berichte.length > 300) s.berichte.length = 300;
    }
  }

  // ---------------- Tick ----------------
  function tick(s) {
    s.tick++;
    const t = s.tick;
    const alle = Object.values(s.spieler);

    // 1. Einkommen
    for (const sp of alle) {
      sp.metall += C.GRUNDEINKOMMEN_METALL + sp.roboter.metall * C.ERTRAG_JE_ROBOTER;
      sp.kristall += C.GRUNDEINKOMMEN_KRISTALL + sp.roboter.kristall * C.ERTRAG_JE_ROBOTER;
    }
    // 2. Bau fertig
    for (const sp of alle) {
      sp.bau = sp.bau.filter((b) => {
        if (b.fertig > t) return true;
        sp.einheiten[b.typ] += b.anzahl;
        return false;
      });
    }
    // 3. Flottenbewegung
    for (const f of [...s.flotten]) {
      if (f.status === 'hinflug' && f.ankunft === t) f.status = 'im_ziel';
      else if (f.status === 'im_ziel' && t > f.opEnde) startRueckflug(s, f);
      if (f.status === 'rueckflug' && f.rueckkehr <= t) heimkehr(s, f);
    }
    // 4. Kämpfe
    const ziele = [...new Set(s.flotten.filter((f) => f.auftrag === 'angriff').map((f) => f.ziel))];
    for (const z of ziele) kampfAmZiel(s, z);
    // Flotten ohne Schiffe auflösen
    s.flotten = s.flotten.filter((f) => Object.values(f.einheiten).some((n) => n > 0) || f.beute.metall + f.beute.kristall > 0);
    // 5. Reparatur
    for (const sp of alle) {
      const r = sp.reparatur;
      if (!r || r.abTick > t) continue;
      const rep = {};
      for (const [ty, n] of Object.entries(r.verluste)) {
        const voll = E[ty].geschuetz && ty !== 'achilles' && ty !== 'hektor';
        const x = Math.floor(n * (voll ? C.REPARATUR_GESCHUETZE : C.REPARATUR_SCHIFFE));
        if (x) { sp.einheiten[ty] += x; rep[ty] = x; }
      }
      sp.reparatur = null;
      const txt = Object.entries(rep).map(([ty, n]) => n + ' ' + E[ty].name).join(', ');
      nachricht(s, sp, 'Reparatur abgeschlossen: ' + (txt || 'nichts zu reparieren') + '.');
    }
    // 6. NPCs
    if (t % C.NPC_BAU_INTERVALL === 0) for (const sp of alle) if (sp.npc) npcBaut(s, sp);
  }

  function startRueckflug(s, f) {
    f.status = 'rueckflug';
    f.rueckkehr = s.tick + f.flugzeit;
    // [GN] Zu wenig Träger nach dem Kampf: überschüssige Jäger/Bomber bleiben zurück (verloren).
    const platz = (f.einheiten.atlas || 0) * C.TRAEGER_KAPAZITAET;
    const last = (f.einheiten.ikarus || 0) + (f.einheiten.ajax || 0);
    if (last > platz) {
      const [wi, wa] = K.verteile(last - platz, [f.einheiten.ikarus || 0, f.einheiten.ajax || 0]);
      f.einheiten.ikarus -= wi;
      f.einheiten.ajax -= wa;
      nachricht(s, s.spieler[f.besitzer], 'Zu wenig Träger: ' + wi + ' Ikarus und ' + wa + ' Ajax mussten zurückbleiben.');
    }
  }

  const SPIEL = {
    neuesSpiel, neuerSpieler, tick, punkte, roboterPreis, roboterGesamtpreis, kaufeRoboter,
    baue, sendeFlotte, rueckruf, mitglieder, galaxieVon, globalerDurchschnitt, istNeuling, kosten,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SPIEL;
  else root.SPIEL = SPIEL;
})(typeof globalThis !== 'undefined' ? globalThis : this);
