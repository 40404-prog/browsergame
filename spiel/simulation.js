/*
 * Simulierte Mitspieler [N] (Nuter, 04.12.2026): „beim nächsten Start will ich ein voll laufendes simuliertes Spiel“.
 * [Lesart] Die Runde läuft beim Start schon VORLAUF_TAGE. In dieser Zeit spielen alle Testspieler (auch du) mit
 *          einer einfachen Automatik: bauen, forschen, Roboter kaufen, Einheiten bauen, angreifen, scannen,
 *          Expeditionen, Fundorte, Bauquests, ein paar Zeilen in Chat und Forum. NPCs greifen in Wellen an.
 *          Danach übernimmst du deinen Spieler; die anderen Testspieler spielen mit der Automatik weiter.
 *          Alle Zahlen hier sind Platzhalter, nur damit die Welt lebt.
 * Nutzt nur die öffentlichen Funktionen aus spiel.js, also dieselben Regeln wie beim echten Spielen.
 */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./config.js') : root.CONFIG;
  const S = node ? require('./spiel.js') : root.SPIEL;
  const TECH = node ? require('./techbaum.js') : root.TECH;
  const B = TECH.BAUM, E = C.EINHEITEN;

  const SIM = {
    VORLAUF_TAGE: 14, // [PLATZHALTER] so lange läuft die Runde schon beim Start
    ROBOTER_AMORTISATION: 96 * 2, // [PLATZHALTER] Roboter nur, wenn sie sich in 2 Tagen bezahlt machen
    EINHEITEN_ALLE: 8, // [PLATZHALTER] alle 8 Ticks Einheiten bauen
    EINHEITEN_ANTEIL: 0.5, // [PLATZHALTER] so viel vom Überschuss geht in Einheiten
    ANGRIFF_ALLE: 24, // [PLATZHALTER] alle 24 Ticks vielleicht ein Angriff
    ANGRIFF_CHANCE: 0.35, // [PLATZHALTER]
    ANGRIFF_ANTEIL: 0.4, // [PLATZHALTER] Teil der Flotte
    VERTEIDIGUNG_CHANCE: 0.5, // [PLATZHALTER] hilft einem angegriffenen Galaxiemitglied
    EXPEDITION_ANTEIL: 0.15, // [PLATZHALTER]
    SCAN_ALLE: 48, // [PLATZHALTER]
    CHAT_ALLE: 30, // [PLATZHALTER] im Schnitt alle 30 Ticks eine Chatzeile irgendwo
    FORUM_ALLE: 200, // [PLATZHALTER]
  };

  const CHAT = [
    'Moin zusammen!', 'Wer hat noch Kristall übrig?', 'Achtung, da kommt eine Welle aus Galaxie {g}.',
    'Ich brauche Deff, bin gerade ziemlich nackt.', 'Gleich geht meine Flotte raus.', 'Hat jemand einen Scan von {n}?',
    'Gute Nacht, bin morgen früh wieder da.', 'Expedition war ein Volltreffer!', 'Bonusgalaxie schon gesehen?',
    'Steuer passt so, danke Kommandant.', 'Wer fliegt mit zum Fundort?', 'Lol, die Roboter sind weg.', 'GG für den Kampf gestern.',
  ];
  const FORUM = [
    ['Verteidigungsplan', 'Wir sollten uns bei Angriffen gegenseitig decken. Wer ist wann online?'],
    ['Scans hier sammeln', 'Bitte alle Scans von Gegnern hier posten, dann muss nicht jeder selbst scannen.'],
    ['Galaxiegebäude', 'Was bauen wir als Nächstes aus der Kasse? Ich wäre für die Taktikzentrale.'],
    ['Bauquests', 'Tipp: die frühen Bauquests geben richtig viel zurück, gleich abholen!'],
    ['Allianz?', 'Sollen wir uns mit einer anderen Galaxie zusammentun?'],
  ];
  const ANTWORT = ['Bin dabei.', 'Gute Idee.', 'Sehe ich auch so.', 'Ich kann abends.', 'Hab grad keine Rohstoffe, später.'];

  // eigener Zufall, damit das Spiel selbst gleich bleibt
  function zufall(s) {
    s.sim = s.sim || { z: (s.seed ^ 0x5eed) >>> 0 };
    s.sim.z = (Math.imul(s.sim.z, 1664525) + 1013904223) >>> 0;
    return s.sim.z / 4294967296;
  }
  const wahl = (s, liste) => liste[Math.floor(zufall(s) * liste.length)];
  const versuch = (fn) => { try { return fn(); } catch (e) { if (!e.spielFehler) throw e; return null; } };
  const preis = (k) => B[k].kosten.metall + B[k].kosten.kristall;
  const alleTech = Object.keys(B).filter((k) => B[k].art !== 'einheit');
  const baubar = Object.keys(E).filter((t) => !E[t].nurGalaxie);
  // [Lesart] Testspieler forschen zuerst auf die ersten Schiffe hin, sonst hat nach 14 Tagen niemand eine Flotte.
  const ERSTE_SCHIFFE = ['jason', 'patroklos', 'autolykos', 'odysseus', 'leonidas'];
  const weg = (k, o = new Set()) => { if (!B[k] || o.has(k)) return o; o.add(k); for (const v of B[k].braucht || []) weg(v, o); return o; };
  const SCHIFFSWEG = ERSTE_SCHIFFE.reduce((o, t) => weg(S.einheitForschung(t), o), new Set());
  const hash = (id) => [...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0);

  function fliegbar(sp, anteil) {
    const e = {};
    for (const t of C.SCHIFFE) { const n = Math.floor((sp.einheiten[t] || 0) * anteil); if (n > 0 && !E[t].geschuetz && !E[t].nurGalaxie) e[t] = n; }
    if (e.agamemnon > 1) e.agamemnon = 1; // höchstens ein Agamemnon je Flotte
    // Träger: Jäger brauchen Atlas-Plätze, sonst bleiben sie daheim
    const last = (e.ikarus || 0) + (e.ajax || 0), platz = (e.atlas || 0) * C.TRAEGER_KAPAZITAET;
    if (last > platz) { const f = last ? platz / last : 0; for (const t of ['ikarus', 'ajax']) if (e[t]) e[t] = Math.floor(e[t] * f); }
    for (const t of Object.keys(e)) if (!e[t]) delete e[t];
    return e;
  }

  // Ein Testspieler spielt einen Tick lang mit der Automatik.
  function spielerZug(s, id) {
    const sp = s.spieler[id];
    if (!sp || sp.npc) return;
    const t = s.tick + hash(id);
    for (const q of S.bauquests(s, id)) if (q.status === 'abholbar') versuch(() => S.bauquestAbholen(s, id, q.id));
    // Wahl: ohne Kommandant stimmt jeder Testspieler für den stärksten Testspieler seiner Galaxie [Lesart]
    const gal = s.galaxien.find((g) => g.id === sp.galaxie);
    if (gal && !gal.kommandant && !(gal.stimmen || {})[id]) {
      const kand = Object.values(s.spieler).filter((q) => q.galaxie === sp.galaxie && !q.npc).sort((a, b) => S.punkte(s, b.id) - S.punkte(s, a.id))[0];
      if (kand) versuch(() => S.waehle(s, id, kand.id));
    }
    // Bauplätze: billigstes Mögliches
    const ruecklage = { metall: 0, kristall: 0 };
    for (const [slot, art] of [['konstruktion', 'gebaeude'], ['forschung', 'forschung']]) {
      if (sp[slot]) continue;
      const kand = alleTech.filter((k) => B[k].art === art && S.techStatus(sp, k) === 'moeglich').sort((a, b) => (SCHIFFSWEG.has(b) - SCHIFFSWEG.has(a)) || preis(a) - preis(b));
      if (!kand.length) continue;
      if (sp.metall >= B[kand[0]].kosten.metall && sp.kristall >= B[kand[0]].kosten.kristall) versuch(() => S.starteTech(s, id, kand[0]));
      else { ruecklage.metall += B[kand[0]].kosten.metall; ruecklage.kristall += B[kand[0]].kosten.kristall; }
    }
    // Roboter
    if (S.erfuellt(sp, 'extraktoren')) {
      for (let i = 0; i < 50; i++) {
        if (sp.roboter.metall + sp.roboter.kristall >= C.EHRE_AB_ROBOTER) break;
        const p = S.roboterPreis(s, id);
        if (p > SIM.ROBOTER_AMORTISATION * C.ERTRAG_JE_ROBOTER || sp.metall - p < ruecklage.metall) break;
        if (versuch(() => { S.kaufeRoboter(s, id, sp.roboter.metall <= sp.roboter.kristall ? 'metall' : 'kristall', 1); return true; }) === null) break;
      }
    }
    // Einheiten vom Überschuss
    if (t % SIM.EINHEITEN_ALLE === 0) {
      const m = (sp.metall - ruecklage.metall) * SIM.EINHEITEN_ANTEIL, k = (sp.kristall - ruecklage.kristall) * SIM.EINHEITEN_ANTEIL;
      const typen = baubar.filter((x) => { const f = S.einheitForschung(x); return !f || S.erfuellt(sp, f); });
      if (typen.length && m > 0 && k >= 0) {
        const typ = wahl(s, typen), e = E[typ].kosten;
        const n = Math.floor(Math.min(e.metall ? m / e.metall : Infinity, e.kristall ? k / e.kristall : Infinity));
        if (n > 0 && n < Infinity) versuch(() => S.baue(s, id, typ, n));
      }
    }
    // Verteidigen: angegriffenes Galaxiemitglied
    const bedroht = s.flotten.find((f) => f.auftrag === 'angriff' && f.status === 'hinflug' && s.spieler[f.ziel] && s.spieler[f.ziel].galaxie === sp.galaxie && f.ziel !== id);
    if (bedroht && t % 12 === 0 && zufall(s) < SIM.VERTEIDIGUNG_CHANCE && !s.flotten.some((f) => f.besitzer === id)) {
      const e = fliegbar(sp, 0.3);
      if (Object.keys(e).length) versuch(() => S.sendeFlotte(s, id, bedroht.ziel, 'verteidigung', e));
    }
    // Angreifen
    if (t % SIM.ANGRIFF_ALLE === 0 && zufall(s) < SIM.ANGRIFF_CHANCE && !s.flotten.some((f) => f.besitzer === id)) {
      const e = fliegbar(sp, SIM.ANGRIFF_ANTEIL);
      if (Object.keys(e).length) {
        const ziele = Object.values(s.spieler).filter((q) => q.galaxie !== sp.galaxie && !q.selten);
        for (let i = 0; i < 5 && ziele.length; i++) if (versuch(() => S.sendeFlotte(s, id, wahl(s, ziele).id, 'angriff', e))) break;
      }
    }
    // Scannen
    if (t % SIM.SCAN_ALLE === 0) {
      const ziele = Object.values(s.spieler).filter((q) => q.galaxie !== sp.galaxie && !q.selten);
      if (ziele.length) { const z = wahl(s, ziele).id; for (const art of ['sektor', 'einheiten']) versuch(() => S.scanne(s, id, z, art)); }
    }
    // Sternentor: Teams, Expeditionen, Fundorte
    if (sp.sternentor) {
      const k = S.teamKosten(s, id);
      if (S.expTeams(sp) < C.EXP_TEAMS.length && sp.metall > 3 * k.metall + ruecklage.metall && sp.kristall > 3 * k.kristall) versuch(() => S.teamEinstellen(s, id));
      const e = fliegbar(sp, SIM.EXPEDITION_ANTEIL);
      if (Object.keys(e).length) versuch(() => S.expeditionStarten(s, id, wahl(s, ['nah', 'nah', 'mittel', 'fern']), e));
      const fo = (s.fundorte || []).find((f) => !f.weg && f.bis > s.tick + C.FUNDORT_FLUG && !s.expeditionen.some((x) => x.besitzer === id && x.fundort === f.id));
      if (fo && zufall(s) < 0.1) { const e2 = fliegbar(sp, 0.2); if (Object.keys(e2).length) versuch(() => S.fundortAnfliegen(s, id, fo.id, e2)); }
    }
  }

  // Chat und Forum: Testspieler und NPCs schreiben ab und zu etwas.
  function gerede(s) {
    if (zufall(s) < 1 / SIM.CHAT_ALLE) {
      const leute = Object.values(s.spieler).filter((q) => !q.selten);
      const sp = wahl(s, leute);
      const text = wahl(s, CHAT).replace('{g}', wahl(s, s.galaxien.filter((g) => !g.selten)).id).replace('{n}', wahl(s, leute).name);
      versuch(() => S.chatSchreiben(s, sp.id, zufall(s) < 0.6 ? 'galaxie:' + sp.galaxie : 'alle', text));
    }
    if (zufall(s) < 1 / SIM.FORUM_ALLE) {
      const leute = Object.values(s.spieler).filter((q) => !q.selten);
      const sp = wahl(s, leute), bereich = 'galaxie:' + sp.galaxie;
      const liste = versuch(() => S.forum(s, sp.id, bereich)) || [];
      if (liste.length && zufall(s) < 0.6) versuch(() => S.forumAntwort(s, sp.id, bereich, wahl(s, liste).id, wahl(s, ANTWORT)));
      else { const [ti, tx] = wahl(s, FORUM); versuch(() => S.forumThema(s, sp.id, bereich, ti, tx)); }
    }
  }

  // Ein Tick der simulierten Welt: alle Testspieler außer „ohne“ spielen, dann läuft der Spieltick.
  function schritt(s, ohne) {
    for (const sp of Object.values(s.spieler)) if (!sp.npc && sp.id !== ohne) spielerZug(s, sp.id);
    gerede(s);
    S.tick(s);
  }

  // Die Runde vorlaufen lassen. Alte Briefe gelten danach als gelesen (nur der letzte Tag bleibt neu).
  function vorlauf(s, tage) {
    const n = Math.round((tage ?? SIM.VORLAUF_TAGE) * 96);
    for (let i = 0; i < n; i++) schritt(s, null);
    for (const b of s.briefe || []) if (b.tick < s.tick - 96) b.gelesen = true;
    s.simuliert = { seit: 0, vorlaufTicks: n };
    return s;
  }

  const SIMULATION = { SIM, spielerZug, gerede, schritt, vorlauf };
  if (node) module.exports = SIMULATION;
  else root.SIMULATION = SIMULATION;
})(typeof window !== 'undefined' ? window : globalThis);
