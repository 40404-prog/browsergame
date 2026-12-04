/*
 * Automatische Prüfungen. Start: node tests/tests.js
 * Jede Prüfung nennt die Regel und ihre Quelle.
 */
const assert = require('assert');
const C = require('../spiel/config.js');
const K = require('../spiel/kampf.js');
const S = require('../spiel/spiel.js');
const TECH = require('../spiel/techbaum.js');

let ok = 0, fail = 0;
function pruefe(name, fn) {
  try { fn(); ok++; console.log('  OK    ' + name); }
  catch (e) { fail++; console.log('  FEHLER ' + name + '\n         ' + e.message); }
}
const voll = (angreifer, verteidiger, roboter = { metall: 0, kristall: 0 }) =>
  K.kampftick(C, { phase: 'voll', angreifer: [{ id: 'a', einheiten: angreifer }], verteidiger: [{ id: 'v', einheiten: verteidiger }], roboter });

console.log('\nKampfsystem');

pruefe('[GN] Beispiel Feuerverteilung: 2500 Achilles gegen 200 Odysseus + 1500 Autolykos → 11 Odysseus und 491 Autolykos', () => {
  assert.deepStrictEqual(K.feuer(C.EINHEITEN.achilles.ziele, 2500, { odysseus: 200, autolykos: 1500 }), { odysseus: 11, autolykos: 491 });
});

pruefe('[N] Alles feuert gleichzeitig: die Reihenfolge der Einheiten ändert nichts', () => {
  const ein = { phase: 'voll', angreifer: [{ id: 'a', einheiten: { jason: 300, odysseus: 200, leonidas: 80, autolykos: 400 } }], verteidiger: [{ id: 'v', einheiten: { achilles: 2000, hektor: 600, perseus: 500, patroklos: 300, jason: 150 } }], roboter: { metall: 0, kristall: 0 } };
  const r1 = K.kampftick(C, ein);
  const alt = C.REIHENFOLGE.slice(); C.REIHENFOLGE.reverse();
  try { const r2 = K.kampftick(C, ein); assert.deepStrictEqual(r2.verlusteAngreifer, r1.verlusteAngreifer); assert.deepStrictEqual(r2.verlusteVerteidiger, r1.verlusteVerteidiger); }
  finally { C.REIHENFOLGE.splice(0, C.REIHENFOLGE.length, ...alt); }
});
pruefe('[GN] Beispiel im vollen Kampftick (ohne Roboter): Verluste 11 Odysseus, 491 Autolykos', () => {
  const e = voll({ odysseus: 200, autolykos: 1500 }, { achilles: 2500 });
  assert.deepStrictEqual(e.verlusteAngreifer[0], { odysseus: 11, autolykos: 491 });
  assert.deepStrictEqual(e.verlusteVerteidiger[0], {});
});

pruefe('[GN] Nur ein Zieltyp da: er bekommt 100 % (2500 Achilles gegen 1000 Autolykos → 800)', () => {
  assert.deepStrictEqual(K.feuer(C.EINHEITEN.achilles.ziele, 2500, { autolykos: 1000 }), { autolykos: 800 });
});

pruefe('[GN] Nur ganze Abschüsse (10 Achilles gegen 100 Odysseus → 0)', () => {
  assert.deepStrictEqual(K.feuer(C.EINHEITEN.achilles.ziele, 10, { odysseus: 100 }), {});
});

pruefe('Nicht mehr Abschüsse als Ziele da sind (2500 Achilles gegen 50 Autolykos → 50)', () => {
  assert.deepStrictEqual(K.feuer(C.EINHEITEN.achilles.ziele, 2500, { autolykos: 50 }), { autolykos: 50 });
});

pruefe('[GN] Schutzschiffe und Kaperschiffe schießen nicht', () => {
  const e = voll({ autolykos: 1000, patroklos: 1000 }, { hektor: 0, patroklos: 500 });
  assert.deepStrictEqual(e.verlusteVerteidiger[0], {});
  assert.deepStrictEqual(e.verlusteAngreifer[0], {});
});

pruefe('[GN] Alle 16 Einheiten haben die GN-Kampfwerte und Feuerverteilungen', () => {
  const soll = {
    achilles: [['odysseus', 0.0114, 40], ['autolykos', 0.32, 60]],
    hektor: [['ikarus', 0.3, 60], ['autolykos', 1.28, 40]],
    perseus: [['ajax', 1.2, 40], ['jason', 0.5334, 60]],
    theseus: [['odysseus', 0.9143, 40], ['leonidas', 0.4267, 60]],
    herakles: [['prometheus', 0.5, 50], ['atlas', 0.375, 50]],
    troja: [['agamemnon', 0.32, 60], ['autolykos', 125, 40]],
    ikarus: [['troja', 0.005, 35], ['ajax', 0.4, 30], ['leonidas', 0.0263, 35]],
    ajax: [['herakles', 0.008, 25], ['prometheus', 0.01, 25], ['atlas', 0.0075, 25], ['agamemnon', 0.004, 25]],
    jason: [['achilles', 4.5, 60], ['ikarus', 0.9, 40]],
    odysseus: [['hektor', 3.5, 60], ['jason', 1.2444, 40]],
    leonidas: [['perseus', 2.0, 35], ['odysseus', 0.8571, 30], ['patroklos', 10.0, 35]],
    prometheus: [['theseus', 1.0, 20], ['leonidas', 1.0666, 20], ['prometheus', 0.4, 20], ['atlas', 0.3019, 20], ['agamemnon', 0.16, 20]],
    atlas: [['autolykos', 25.0, 50], ['patroklos', 14.0, 50]],
    agamemnon: [['troja', 0.5, 40], ['atlas', 1.2, 30], ['patroklos', 120.0, 30]],
    patroklos: [], autolykos: [],
  };
  assert.deepStrictEqual(Object.keys(C.EINHEITEN).sort(), Object.keys(soll).sort());
  for (const [t, z] of Object.entries(soll)) assert.deepStrictEqual(C.EINHEITEN[t].ziele, z, t);
  for (const t of Object.keys(soll)) {
    const sum = C.EINHEITEN[t].ziele.reduce((a, z) => a + z[2], 0);
    assert.ok(sum === 100 || sum === 0, t + ' Summe ' + sum);
  }
});

pruefe('[N] Vorfeuer einen Tick nach vorne gerückt (3/2/1 Tick vorher): Herakles 20/60/100 %, Troja 25/50/100 %, Perseus und Theseus 0/50/100 %', () => {
  assert.deepStrictEqual(C.EINHEITEN.herakles.vorfeuer, [0.2, 0.6, 1]);
  assert.deepStrictEqual(C.EINHEITEN.troja.vorfeuer, [0.25, 0.5, 1]);
  assert.deepStrictEqual(C.EINHEITEN.perseus.vorfeuer, [0, 0.5, 1]);
  assert.deepStrictEqual(C.EINHEITEN.theseus.vorfeuer, [0, 0.5, 1]);
  for (const t of ['achilles', 'hektor']) assert.ok(!C.EINHEITEN[t].vorfeuer);
  assert.strictEqual(C.VORFEUER_FLOTTE, 0.1);
});

pruefe('[N] 3 Ticks vorher: 1000 Herakles mit 20 % gegen 1000 Prometheus → 100', () => {
  const e = K.kampftick(C, { phase: 'vor3', angreifer: [{ id: 'a', einheiten: { prometheus: 1000 } }], verteidiger: [{ id: 'v', einheiten: { herakles: 1000, hektor: 1000 } }] });
  assert.deepStrictEqual(e.verlusteAngreifer[0], { prometheus: 100 });
});

pruefe('[N] 2 Ticks vorher: Herakles 60 %, Hektor schießt noch nicht', () => {
  const e = K.kampftick(C, { phase: 'vor2', angreifer: [{ id: 'a', einheiten: { prometheus: 1000, autolykos: 100 } }], verteidiger: [{ id: 'v', einheiten: { herakles: 1000, hektor: 1000 } }] });
  assert.deepStrictEqual(e.verlusteAngreifer[0], { prometheus: 300 });
});

pruefe('[N] 1 Tick vorher: Herakles mit voller Wirkung (früher Ankunftstick)', () => {
  const e = K.kampftick(C, { phase: 'vor1', angreifer: [{ id: 'a', einheiten: { prometheus: 1000 } }], verteidiger: [{ id: 'v', einheiten: { herakles: 1000 } }] });
  assert.deepStrictEqual(e.verlusteAngreifer[0], { prometheus: 500 });
});

pruefe('[GN] Im Vorfeuer werden Bomber (in Trägern) nicht getroffen: Perseus schießt nur auf Jason', () => {
  const e = K.kampftick(C, { phase: 'vor2', angreifer: [{ id: 'a', einheiten: { ajax: 1000, jason: 1000, atlas: 10 } }], verteidiger: [{ id: 'v', einheiten: { perseus: 1000 } }] });
  // 1000 × 50 % = 500 Schützen, nur Jason da → 500 × 0,5334 = 266
  assert.deepStrictEqual(e.verlusteAngreifer[0], { jason: 266 });
});

pruefe('[N] Verteidigende Flotte feuert 1 Tick vorher, 2 Ticks vorher noch nicht', () => {
  const ein = (phase) => K.kampftick(C, { phase, angreifer: [{ id: 'a', einheiten: { odysseus: 1000 } }], verteidiger: [{ id: 'v', einheiten: { leonidas: 100 } }] });
  assert.deepStrictEqual(ein('vor2').verlusteAngreifer[0], {});
  // 100 Leonidas, nur Odysseus da → 100 × 0,8571 × Wirksamkeit
  assert.deepStrictEqual(ein('vor1').verlusteAngreifer[0], { odysseus: Math.floor(100 * 0.8571 * C.VORFEUER_FLOTTE) });
});


pruefe('[GN] Verteidiger schießt im Vorfeuer, Angreifer nicht', () => {
  const e = K.kampftick(C, { phase: 'vor2', angreifer: [{ id: 'a', einheiten: { odysseus: 1000 } }], verteidiger: [{ id: 'v', einheiten: { hektor: 1000 } }] });
  assert.deepStrictEqual(e.verlusteVerteidiger[0], {});
});

pruefe('[N] Abgeschossener Träger im Anflug: Jäger/Bomber sterben nicht mit', () => {
  // 100 Herakles × 20 % = 20 Schützen, nur Atlas treffbar → 20 × 0,375 = 7 Träger.
  const e = K.kampftick(C, { phase: 'vor3', angreifer: [{ id: 'a', einheiten: { atlas: 10, ikarus: 1000 } }], verteidiger: [{ id: 'v', einheiten: { herakles: 100 } }] });
  assert.deepStrictEqual(e.verlusteAngreifer[0], { atlas: 7 });
});


pruefe('Beide Seiten schießen gleichzeitig mit dem Bestand vom Tickbeginn', () => {
  const e = voll({ jason: 100 }, { achilles: 1000 });
  // 100 Jason gegen nur Achilles: 100 × 4,5 = 450. Achilles schießt nicht auf Jason.
  assert.deepStrictEqual(e.verlusteVerteidiger[0], { achilles: 450 });
  assert.deepStrictEqual(e.verlusteAngreifer[0], {});
});

console.log('\nKapern');

pruefe('[N] Keine Roboter verloren, wenn Schutzschiffe ≥ Kaperschiffe', () => {
  const e = voll({ autolykos: 100 }, { patroklos: 100 }, { metall: 1000, kristall: 1000 });
  assert.deepStrictEqual(e.gekapert, { metall: 0, kristall: 0 });
});

pruefe('[N] Roboter verloren, wenn weniger Schutzschiffe als Kaperschiffe (Prozentsatz je Sorte, abgerundet)', () => {
  const e = voll({ autolykos: 1000 }, { patroklos: 10 }, { metall: 1000, kristall: 500 });
  const p = C.KAPER_PROZENT_JE_TICK / 100;
  assert.deepStrictEqual(e.gekapert, { metall: Math.floor(1000 * p), kristall: Math.floor(500 * p) });
});

pruefe('[GN] Jedes Kaperschiff kapert nur einen Roboter und zählt danach als Verlust', () => {
  const e = voll({ autolykos: 1000 }, {}, { metall: 1000, kristall: 1000 });
  const g = e.gekapert.metall + e.gekapert.kristall;
  assert.ok(g > 0);
  assert.strictEqual(e.verlusteAngreifer[0].autolykos, g);
});

pruefe('[Lesart] Höchstens so viele Roboter wie Kaperschiffe über die Schutzschiffe hinaus', () => {
  const e = voll({ autolykos: 15 }, { patroklos: 10 }, { metall: 10000, kristall: 10000 });
  assert.strictEqual(e.gekapert.metall + e.gekapert.kristall, 5);
});

pruefe('[N] Die ersten ' + C.GESCHUETZTE_ROBOTER + ' Roboter insgesamt sind geschützt', () => {
  const g = C.GESCHUETZTE_ROBOTER;
  let e = voll({ autolykos: 1000 }, {}, { metall: g / 2, kristall: g / 2 });
  assert.deepStrictEqual(e.gekapert, { metall: 0, kristall: 0 });
  e = voll({ autolykos: 1000 }, {}, { metall: g, kristall: 5 }); // 205 insgesamt → höchstens 5
  assert.strictEqual(e.gekapert.metall + e.gekapert.kristall, 5);
  e = voll({ autolykos: 1000 }, {}, { metall: 10000, kristall: 0 }); // weit darüber: volle Quote
  assert.strictEqual(e.gekapert.metall, Math.floor(10000 * C.KAPER_PROZENT_JE_TICK / 100));
});

pruefe('[GN] Beute mehrerer Angreifer nach Anzahl ihrer Kaperschiffe geteilt', () => {
  const e = K.kampftick(C, { phase: 'voll', angreifer: [{ id: 'a', einheiten: { autolykos: 300 } }, { id: 'b', einheiten: { autolykos: 100 } }], verteidiger: [{ id: 'v', einheiten: {} }], roboter: { metall: 4000, kristall: 0 } });
  const g = e.gekapert.metall;
  assert.strictEqual(e.beute[0].metall + e.beute[1].metall, g);
  assert.strictEqual(e.beute[0].metall, g * 3 / 4);
});

pruefe('[N] Gemeinsame Angreifer: Roboter nach Kaperschiffen über den Schutzschiffen geteilt', () => {
  // 300 + 100 Kaperschiffe gegen 200 Schutzschiffe: 200 frei, davon 150 bei a und 50 bei b
  const e = K.kampftick(C, { phase: 'voll', angreifer: [{ id: 'a', einheiten: { autolykos: 300 } }, { id: 'b', einheiten: { autolykos: 100 } }], verteidiger: [{ id: 'v', einheiten: { patroklos: 200 } }], roboter: { metall: 100000, kristall: 0 } });
  assert.strictEqual(e.kaperInfo.frei, 200);
  assert.strictEqual(e.gekapert.metall, 200);
  assert.strictEqual(e.beute[0].metall, 150);
  assert.strictEqual(e.beute[1].metall, 50);
});

pruefe('[GN] Kampf vor dem Kapern: abgeschossene Kaperschiffe kapern nicht', () => {
  const e = voll({ autolykos: 100 }, { hektor: 1000 }, { metall: 1000, kristall: 1000 });
  assert.strictEqual(e.verlusteAngreifer[0].autolykos, 100);
  assert.deepStrictEqual(e.gekapert, { metall: 0, kristall: 0 });
});

console.log('\nSpielablauf');

const neu = (frei = true) => {
  const s = S.neuesSpiel({ testspieler: 4, npcs: 6, galaxien: 3, seed: 42 });
  if (frei) for (const p of Object.values(s.spieler)) if (!p.npc) S.allesFreischalten(s, p.id);
  return s;
};
const T = require('../spiel/techbaum.js');

pruefe('[N] Galaxien haben höchstens 8 Spieler; neue Galaxie, wenn alle voll sind', () => {
  const s = S.neuesSpiel({ testspieler: 30, npcs: 0, galaxien: 2, seed: 1 });
  for (const g of s.galaxien) assert.ok(S.mitglieder(s, g.id).length <= C.GALAXIE_MAX_SPIELER);
  assert.ok(s.galaxien.length >= 3);
});

pruefe('[GN-Text] Neuer Spieler: nur Koloniezentrum, 500 Metall + 500 Kristall + Roboter', () => {
  const s = neu(false);
  const p = s.spieler.p1;
  assert.deepStrictEqual(Object.keys(p.tech), ['koloniezentrum']);
  const m0 = p.metall, k0 = p.kristall;
  S.tick(s);
  assert.strictEqual(p.metall - m0, 500 + p.roboter.metall * 50);
  assert.strictEqual(p.kristall - k0, 500 + p.roboter.kristall * 50);
});

pruefe('Minen ersetzen sich: es zählt die höchste Stufe (1.000 / 2.000 / 4.000 / 10.000)', () => {
  const s = neu(false);
  const p = s.spieler.p1;
  p.tech.metallmine = true;
  assert.strictEqual(S.einkommen(p).metall.mine, 1000);
  p.tech.zweite_metallmine = true; p.tech.tiefe_metallmine = true;
  assert.strictEqual(S.einkommen(p).metall.mine, 4000);
  assert.strictEqual(S.einkommen(p).kristall.mine, 500);
});

pruefe('Forschung braucht ihre Voraussetzungen, kostet Rohstoffe und wird nach der Dauer fertig', () => {
  const s = neu(false);
  const p = s.spieler.p1;
  assert.throws(() => S.starteTech(s, 'p1', 'metallmine'), /Voraussetzungen/);
  const m0 = p.metall;
  S.starteTech(s, 'p1', 'bergbau');
  assert.strictEqual(m0 - p.metall, T.BAUM.bergbau.kosten.metall);
  assert.throws(() => S.starteTech(s, 'p1', 'bergbau'), /läuft/);
  for (let i = 0; i < T.BAUM.bergbau.dauer; i++) S.tick(s);
  assert.ok(p.tech.bergbau);
  assert.strictEqual(S.techStatus(p, 'metallmine'), 'moeglich');
});

pruefe('[Lesart] Eine Konstruktion und eine Forschung gleichzeitig, nicht zwei von einer Art', () => {
  const s = neu(false);
  const p = s.spieler.p1;
  p.tech.bergbau = true;
  S.starteTech(s, 'p1', 'metallmine');
  assert.throws(() => S.starteTech(s, 'p1', 'kristallmine'), /Konstruktion/);
  S.starteTech(s, 'p1', 'raumfahrt');
});

pruefe('[GN] Abbruch: nicht Verbautes zurück plus 20 % des Verbauten (40 % Fortschritt → 68 %)', () => {
  const s = neu(false);
  const p = s.spieler.p1;
  p.tech.bergbau = true; p.tech.robotik = true; p.tech.fortgeschrittene_robotik = true; p.metall = p.kristall = 1e9;
  S.starteTech(s, 'p1', 'bergungstechnologie'); // Dauer 8 Ticks bei Stufe 4
  const d = T.BAUM.bergungstechnologie.dauer;
  const m0 = p.metall;
  s.tick += d * 0.4;
  const q = S.brichAb(s, 'p1', 'forschung');
  assert.ok(Math.abs(q - 0.68) < 1e-9, String(q));
  assert.strictEqual(p.metall - m0, Math.round(T.BAUM.bergungstechnologie.kosten.metall * 0.68));
});

pruefe('[GN] Offensive oder Defensive Flotte: nur eines davon', () => {
  const s = neu(false);
  const p = s.spieler.p1;
  p.tech.marineakademie = true;
  p.metall = p.kristall = 1e9;
  S.starteTech(s, 'p1', 'offensive_flotte');
  assert.strictEqual(S.techStatus(p, 'defensive_flotte'), 'ausgeschlossen');
  assert.throws(() => S.starteTech(s, 'p1', 'defensive_flotte'), /ausgeschlossen/);
});

pruefe('[N] Planetarer Schild ist nicht im Spiel', () => {
  const s = neu(false);
  const p = s.spieler.p1;
  Object.assign(p.tech, { raumstation: true });
  assert.throws(() => S.starteTech(s, 'p1', 'planetarer_schild'), /nicht im Spiel/);
});

pruefe('Jede Einheit ist erst frei, wenn ihre Pfeile im Baum erfüllt sind; Roboter brauchen „Extraktoren“', () => {
  const s = neu(false);
  for (const t of C.REIHENFOLGE) assert.ok(S.einheitForschung(t), t);
  assert.throws(() => S.baue(s, 'p1', 'hektor', 1), /Wiederverwendbare Trägersysteme/);
  assert.throws(() => S.kaufeRoboter(s, 'p1', 'metall', 1), /Extraktoren/);
});

pruefe('[GN-Bild] Techbaum: Stichproben aus dem Screenshot', () => {
  const B = T.BAUM;
  assert.deepStrictEqual(B.robotik.braucht, ['kristallmine', 'metallmine']);
  assert.deepStrictEqual(B.marineakademie.braucht, ['raumfahrt']);
  assert.deepStrictEqual(B.extraktoren.braucht, ['bergbaulaser', 'observatorium']);
  assert.deepStrictEqual(B.agamemnon.braucht, ['antimaterieantrieb', 'antimaterietorpedos', 'kristalline_ki']);
  assert.deepStrictEqual(B.hangar.braucht, ['bergungstechnologie', 'raumstation']);
  const oder = Object.values(B).filter((b) => b.oder).length;
  assert.strictEqual(oder, 8); // 4 Gruppen à 2 = die 8 "oder" im Bild
  const arten = (a) => Object.values(B).filter((b) => b.art === a).length;
  assert.strictEqual(arten('einheit'), 17); // 16 Einheiten + Extraktoren
});

pruefe('[GN-Bild] Scan-oder: Einheitenscan schließt Geschützscan aus, danach Geschützscan oder Militärscan', () => {
  const s = neu(false);
  const p = s.spieler.p1;
  p.tech.sektorscan = true; p.metall = p.kristall = 1e9;
  S.starteTech(s, 'p1', 'einheitenscan');
  assert.strictEqual(S.techStatus(p, 'geschuetzscan'), 'ausgeschlossen');
  for (let i = 0; i <= T.BAUM.einheitenscan.dauer; i++) S.tick(s);
  S.starteTech(s, 'p1', 'militaerscan');
  assert.strictEqual(S.techStatus(p, 'geschuetzscan_2'), 'ausgeschlossen');
  assert.strictEqual(S.techStatus(p, 'nachrichtenscan'), 'gesperrt');
});

pruefe('Alle Verweise im Techbaum zeigen auf vorhandene Einträge, keine Kreise', () => {
  for (const [k, b] of Object.entries(T.BAUM)) for (const x of b.braucht) assert.ok(T.BAUM[x], k + ' → ' + x);
  for (const b of Object.values(T.BAUM)) assert.ok(Number.isFinite(b.stufe));
});

pruefe('[GN] Ohne Marineakademie kann man keine Schiffe losschicken', () => {
  const s = neu(false);
  const a = s.spieler.p1;
  const b = Object.values(s.spieler).find((p) => p.galaxie !== a.galaxie);
  a.einheiten.autolykos = 10;
  assert.throws(() => S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 10 }), /Marineakademie/);
});

pruefe('[Lesart] Flotten unterwegs: 1, mit Anbau 2; die zweite nur für ihren Zweck', () => {
  const s = neu(false);
  const a = s.spieler.p1;
  const b = Object.values(s.spieler).find((p) => !p.npc && p.galaxie !== a.galaxie);
  b.roboter.metall = 1000;
  a.tech.marineakademie = true;
  a.einheiten.autolykos = 30;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 10 });
  assert.throws(() => S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 10 }), /unterwegs/);
  a.tech.defensive_flotte = true;
  assert.throws(() => S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 10 }), /defensiv/);
  S.sendeFlotte(s, a.id, b.id, 'verteidigung', { autolykos: 10 });
});

pruefe('[GN] Bergung: Opfer mit Bergungstechnologie erhält 40 % des Werts zerstörter Angreiferschiffe', () => {
  const s = neu();
  const a = s.spieler.p1;
  const b = Object.values(s.spieler).find((p) => !p.npc && p.galaxie !== a.galaxie);
  b.roboter.metall = 1000; b.einheiten.hektor = 1000;
  a.einheiten.autolykos = 100;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 100 });
  for (let i = 0; i < C.FLUG_ANGRIFF - 1; i++) S.tick(s);
  const m0 = b.metall;
  S.tick(s);
  const e = S.einkommen(b).metall.summe;
  assert.strictEqual(b.metall - m0 - e, Math.floor(100 * C.EINHEITEN.autolykos.kosten.metall * 0.4));
});

pruefe('[N] Trümmer landen beim Angegriffenen, automatisch nur mit Bergungstechnologie', () => {
  const s = neu();
  const a = s.spieler.p1;
  const b = Object.values(s.spieler).find((p) => !p.npc && p.galaxie !== a.galaxie);
  b.roboter.metall = 1000; b.einheiten.hektor = 1000; b.tech.bergungstechnologie = false;
  a.einheiten.autolykos = 100;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 100 });
  for (let i = 0; i < C.FLUG_ANGRIFF - 1; i++) S.tick(s);
  const m0 = b.metall, am0 = a.metall;
  S.tick(s);
  assert.ok(s.berichte[0].angreifer[0].verluste.autolykos > 0, 'keine Verluste');
  assert.strictEqual(b.metall - m0, S.einkommen(b, s).metall.summe);
  assert.strictEqual(a.metall - am0, S.einkommen(a, s).metall.summe);
});

pruefe('[N] Eingesammelte Trümmer stehen im Kampfbericht und im Abschlussbericht', () => {
  const s = neu();
  const a = s.spieler.p1;
  const b = Object.values(s.spieler).find((p) => !p.npc && p.galaxie !== a.galaxie);
  b.roboter.metall = 1000; b.einheiten.hektor = 1000; b.tech.bergungstechnologie = true;
  a.einheiten.autolykos = 100;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 100 });
  for (let i = 0; i < C.FLUG_ANGRIFF + C.OP_ANGRIFF + 2; i++) S.tick(s);
  const tick = s.briefe.find((x) => x.an === b.id && x.art === 'kampf' && /Trümmer für dich: \d/.test(x.text));
  assert.ok(tick, 'Kampfbericht mit Trümmern');
  const ab = s.briefe.find((x) => x.an === b.id && x.art === 'abschluss');
  assert.ok(ab && ab.abschluss.truemmer[b.id].metall + ab.abschluss.truemmer[b.id].kristall > 0, 'Abschlussbericht mit Trümmern');
  assert.ok(/Trümmer für dich/.test(ab.text));
});
pruefe('[N] Trümmer: Angegriffener 60 %, helfende Verteidiger teilen sich 40 % gleichmäßig', () => {
  const s = neu();
  const a = s.spieler.p1;
  const b = Object.values(s.spieler).find((p) => !p.npc && p.galaxie !== a.galaxie);
  const [h, h2] = Object.values(s.spieler).filter((p) => p.galaxie === b.galaxie && p !== b);
  assert.ok(h && h2, 'zu wenige Helfer in der Galaxie');
  for (const q of [a, b, h, h2]) for (const t of Object.keys(q.einheiten)) q.einheiten[t] = 0;
  b.roboter.metall = 1000; b.einheiten.hektor = 1000;
  for (const q of [b, h, h2]) q.tech.bergungstechnologie = true;
  h.einheiten.jason = 50; h2.einheiten.jason = 500; // ungleich groß, trotzdem gleiche Anteile
  S.sendeFlotte(s, h.id, b.id, 'verteidigung', { jason: 50 }, true);
  S.sendeFlotte(s, h2.id, b.id, 'verteidigung', { jason: 500 }, true);
  a.einheiten.autolykos = 100;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 100 }, true);
  for (let i = 0; i < C.FLUG_ANGRIFF - 1; i++) S.tick(s);
  const bm = b.metall, hm = h.metall, h2m = h2.metall;
  S.tick(s);
  const ber = s.berichte.find((x) => x.phase === 'voll' && x.ziel === b.id);
  assert.ok(ber, 'kein Kampftick');
  assert.ok(ber.verteidiger.some((g) => g.name.includes(h.name)) || ber.verteidiger.length > 1, 'Helfer nicht im Kampf');
  const n = ber.angreifer[0].verluste.autolykos;
  assert.ok(n > 0, 'keine Verluste');
  const feld = Math.floor(n * C.EINHEITEN.autolykos.kosten.metall * C.BERGUNG_OPFER);
  const opfer = Math.floor(feld * 0.6);
  assert.strictEqual(b.metall - bm - S.einkommen(b, s).metall.summe, opfer);
  const g1 = h.metall - hm - S.einkommen(h, s).metall.summe, g2 = h2.metall - h2m - S.einkommen(h2, s).metall.summe;
  assert.strictEqual(g1 + g2, feld - opfer);
  assert.ok(Math.abs(g1 - g2) <= 1, 'nicht gleichmäßig: ' + g1 + ' / ' + g2);
});

pruefe('[N] Testbetrieb: Bots greifen gemeinsam an, beim Start schon unterwegs; ohne Schalter nie', () => {
  const C2 = C;
  const ohne = S.neuesSpiel({ seed: 7, galaxien: 4, testspieler: 1, npcs: 0, auffuellen: C.GALAXIE_MAX_SPIELER, npcAlleEinheiten: true });
  for (let i = 0; i < C2.TEST_ANGRIFF_INTERVALL * 3; i++) S.tick(ohne);
  assert.ok(!ohne.flotten.some((f) => f.auftrag === 'angriff' && ohne.spieler[f.besitzer].npc), 'NPC greift ohne Schalter an');
  const s = S.neuesSpiel({ seed: 7, galaxien: 4, testspieler: 1, npcs: 0, auffuellen: C.GALAXIE_MAX_SPIELER, npcAlleEinheiten: true, testAngriffe: true });
  const angr = s.flotten.filter((f) => f.auftrag === 'angriff');
  assert.ok(angr.length >= 2, 'keine Start-Wellen');
  // je Ziel: mehrere Angreifer aus einer anderen Galaxie, gleiche Ankunft
  const nachZiel = {};
  for (const f of angr) (nachZiel[f.ziel] = nachZiel[f.ziel] || []).push(f);
  const ankuenfte = new Set();
  for (const [z, fs] of Object.entries(nachZiel)) {
    assert.ok(fs.length >= 2, 'nicht gemeinsam');
    assert.strictEqual(new Set(fs.map((f) => f.ankunft)).size, 1, 'unterschiedliche Ankunft');
    for (const f of fs) assert.notStrictEqual(s.spieler[f.besitzer].galaxie, s.spieler[z].galaxie);
    const gemeinsam = fs.reduce((a, f) => a + S.punkte(s, f.besitzer), 0);
    assert.ok(S.punkte(s, z) >= gemeinsam * C2.ANGRIFFSGRENZE_GEMEINSAM, '1/6-Grenze');
    ankuenfte.add(fs[0].ankunft - s.tick);
  }
  assert.ok([...ankuenfte].every((n) => C2.TEST_ANGRIFF_START_WELLEN.includes(n)), 'Start-Ankunft falsch: ' + [...ankuenfte]);
  // Träger-Regel eingehalten
  for (const f of angr) assert.ok((f.einheiten.ikarus || 0) + (f.einheiten.ajax || 0) <= (f.einheiten.atlas || 0) * C2.TRAEGER_KAPAZITAET);
  // nach ein paar Ticks gibt es Kampfberichte, und es kommen neue Wellen
  for (let i = 0; i < C2.TEST_ANGRIFF_INTERVALL * 2; i++) S.tick(s);
  assert.ok(s.berichte.length > 0, 'keine Kämpfe');
  assert.ok(s.flotten.some((f) => f.auftrag === 'angriff' && f.start > 0), 'keine neue Welle');
});

pruefe('[N] Bis 2.000 Roboter nur Metall, danach zusätzlich Ehre', () => {
  const s = neu();
  const p = s.spieler.p1;
  p.metall = Infinity; // Platzhalter-Preisformel wird bei 2.000 Robotern riesig
  p.roboter = { metall: C.EHRE_AB_ROBOTER - 1, kristall: 0 };
  assert.strictEqual(S.roboterEhre(s, 'p1', 1), 0);
  assert.strictEqual(S.roboterEhre(s, 'p1', 3), 2 * C.EHRE_JE_ROBOTER);
  p.ehre = 0;
  S.kaufeRoboter(s, 'p1', 'kristall', 1); // der 2.000. kostet noch keine Ehre
  assert.throws(() => S.kaufeRoboter(s, 'p1', 'metall', 1), /Ehre/);
  p.ehre = C.EHRE_JE_ROBOTER;
  S.kaufeRoboter(s, 'p1', 'metall', 1);
  assert.strictEqual(p.ehre, 0);
});

pruefe('[N] Ehre für zerstörte Einheiten und für erfolgreiche Verteidigung', () => {
  const s = neu();
  const a = s.spieler.p1;
  const b = Object.values(s.spieler).find((p) => !p.npc && p.galaxie !== a.galaxie);
  b.roboter.metall = 1000; b.einheiten.hektor = 1000;
  a.einheiten.autolykos = 100;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 100 });
  for (let i = 0; i < C.FLUG_ANGRIFF; i++) S.tick(s);
  const wert = 100 * S.kosten('autolykos');
  // Flotte ganz vernichtet: Ehre für Abschüsse und für die erfolgreiche Verteidigung
  assert.strictEqual(b.ehre, Math.floor(wert * C.EHRE_JE_ZERSTOERT) + C.EHRE_ERFOLGREICHE_VERTEIDIGUNG);
  assert.strictEqual(a.ehre, 0);
  // Angreifer bekommt Ehre für zerstörte Verteidigung
  const s2 = neu();
  const a2 = s2.spieler.p1;
  const b2 = Object.values(s2.spieler).find((p) => !p.npc && p.galaxie !== a2.galaxie);
  b2.roboter.metall = 1000; b2.einheiten.hektor = 100;
  a2.einheiten.odysseus = 100;
  S.sendeFlotte(s2, a2.id, b2.id, 'angriff', { odysseus: 100 });
  for (let i = 0; i < C.FLUG_ANGRIFF; i++) S.tick(s2);
  assert.strictEqual(a2.ehre, Math.floor(100 * S.kosten('hektor') * C.EHRE_JE_ZERSTOERT));
});

pruefe('[GN] Einkommen: +50 je Roboter je Tick plus Grundeinkommen', () => {
  const s = neu();
  const p = s.spieler.p1;
  const m0 = p.metall;
  S.tick(s);
  assert.strictEqual(p.metall - m0, 10000 + p.roboter.metall * 50); // Automatische Metallmine
});

pruefe('[N] Jeder weitere eigene Roboter ist prozentual teurer', () => {
  const s = neu();
  assert.ok(S.roboterPreis(s, 'p1', 1) > S.roboterPreis(s, 'p1', 0));
});

pruefe('[N] Grundpreis steigt mit dem globalen Durchschnitt', () => {
  const s = neu();
  const vorher = S.roboterPreis(s, 'p1');
  s.spieler.p2.roboter.metall += 1000;
  assert.ok(S.roboterPreis(s, 'p1') > vorher);
});

pruefe('[N] Neulinge erhalten Rabatt', () => {
  const s = neu();
  const mit = S.roboterPreis(s, 'p1');
  s.tick = C.NEULING_DAUER_TICKS;
  assert.ok(S.roboterPreis(s, 'p1') > mit);
});

pruefe('[GN] Bauzeit unabhängig von der Stückzahl', () => {
  const s = neu();
  S.baue(s, 'p1', 'hektor', 1);
  S.baue(s, 'p1', 'hektor', 20);
  assert.strictEqual(s.spieler.p1.bau[0].fertig, s.spieler.p1.bau[1].fertig);
  for (let i = 0; i < C.EINHEITEN.hektor.bauzeit; i++) S.tick(s);
  assert.strictEqual(s.spieler.p1.einheiten.hektor, 21);
});

pruefe('[N] Troja kann kein Spieler bauen (nur Galaxie/Allianz)', () => {
  const s = neu();
  assert.throws(() => S.baue(s, 'p1', 'troja', 1), /Galaxie/);
});

function zweiGalaxien() {
  const s = neu();
  const ps = Object.values(s.spieler).filter((p) => !p.npc);
  const a = ps[0];
  const b = Object.values(s.spieler).find((p) => !p.npc && p.galaxie !== a.galaxie);
  // Ziel groß genug für Kapern und Angriffsgrenze
  b.roboter.metall = 1000; b.roboter.kristall = 1000;
  return { s, a, b };
}

pruefe('[GN] Träger nötig: 100 Jäger/Bomber je Träger', () => {
  const { s, a, b } = zweiGalaxien();
  a.einheiten.ikarus = 150; a.einheiten.atlas = 1;
  assert.throws(() => S.sendeFlotte(s, a.id, b.id, 'angriff', { ikarus: 150, atlas: 1 }), /Träger/);
  a.einheiten.atlas = 2;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { ikarus: 150, atlas: 2 });
});

pruefe('[N] Höchstens ein Agamemnon je Flotte', () => {
  const { s, a, b } = zweiGalaxien();
  a.einheiten.agamemnon = 2;
  assert.throws(() => S.sendeFlotte(s, a.id, b.id, 'angriff', { agamemnon: 2 }), /Agamemnon/);
});

pruefe('[GN] Geschütze können nicht fliegen', () => {
  const { s, a, b } = zweiGalaxien();
  a.einheiten.hektor = 10;
  assert.throws(() => S.sendeFlotte(s, a.id, b.id, 'angriff', { hektor: 10 }), /Geschütze/);
});

pruefe('[N/GN] Angriffsgrenze: Ziel muss mind. 1/4 der eigenen Punkte haben', () => {
  const { s, a, b } = zweiGalaxien();
  a.einheiten.autolykos = 10;
  a.roboter.metall += 10000; // a wird viel größer
  assert.throws(() => S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 10 }), /Angriffsgrenze/);
});

pruefe('[GN] Flugzeit Angriff 30 Ticks (450 min), Verteidigung Galaxie 18 Ticks (270 min)', () => {
  const { s, a, b } = zweiGalaxien();
  a.einheiten.autolykos = 10;
  a.tech.offensive_flotte = false; a.tech.defensive_flotte = true;
  const f = S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 5 });
  assert.strictEqual(f.ankunft - f.start, 30);
  const c = Object.values(s.spieler).find((p) => p.galaxie === a.galaxie && p !== a);
  const g = S.sendeFlotte(s, a.id, c.id, 'verteidigung', { autolykos: 5 });
  assert.strictEqual(g.ankunft - g.start, 18);
});

pruefe('[GN] Rückruf: Rückflug dauert so lange wie schon geflogen', () => {
  const { s, a, b } = zweiGalaxien();
  a.einheiten.autolykos = 10;
  const f = S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 10 });
  for (let i = 0; i < 7; i++) S.tick(s);
  S.rueckruf(s, a.id, f.id);
  assert.strictEqual(f.rueckkehr, s.tick + 7);
  for (let i = 0; i < 7; i++) S.tick(s);
  assert.strictEqual(a.einheiten.autolykos, 10);
});

pruefe('[N] Ganzer Angriff: höchstens 6 Kampfticks im Orbit, dann automatischer Rückzug; Beute kommt mit nach Hause', () => {
  assert.strictEqual(C.OP_ANGRIFF, 6);
  const { s, a, b } = zweiGalaxien();
  a.einheiten.autolykos = 500;
  const robVorher = b.roboter.metall + b.roboter.kristall;
  const f = S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 500 });
  const aVorher = a.roboter.metall + a.roboter.kristall;
  for (let i = 0; i < C.FLUG_ANGRIFF * 2 + C.OP_ANGRIFF + 1; i++) S.tick(s);
  const kaperBerichte = s.berichte.filter((x) => x.ziel === b.id && x.phase === 'voll');
  assert.strictEqual(kaperBerichte.length, C.OP_ANGRIFF);
  const weg = robVorher - (b.roboter.metall + b.roboter.kristall);
  assert.ok(weg > 0, 'nichts gekapert');
  assert.ok(!s.flotten.includes(f), 'Flotte nicht zurück');
  // a hat zwischendurch nicht gekauft; NPCs kaufen nur für sich
  assert.strictEqual(a.roboter.metall + a.roboter.kristall - aVorher, weg);
});

pruefe('[N] Reparatur: 80 % der Geschütze, 30 % der Schiffe', () => {
  const { s, a, b } = zweiGalaxien();
  b.einheiten.theseus = 1000; b.einheiten.hektor = 1000; b.roboter.metall = 5000;
  a.einheiten.odysseus = 5000; a.einheiten.prometheus = 200;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { odysseus: 5000, prometheus: 200 });
  for (let i = 0; i < C.FLUG_ANGRIFF + 1; i++) S.tick(s);
  const verl = { ...b.reparatur.verluste };
  const vorher = { theseus: b.einheiten.theseus, hektor: b.einheiten.hektor };
  // Ab hier keine weiteren Kämpfe: Flotte auf Rückflug zwingen
  for (const f of s.flotten) if (f.ziel === b.id) { f.status = 'rueckflug'; f.rueckkehr = s.tick + 1000; }
  // Bis zur Reparatur laufen lassen
  for (let i = 0; i < 25; i++) S.tick(s);
  assert.strictEqual(b.reparatur, null);
  assert.ok(verl.hektor > 0 && verl.theseus > 0, JSON.stringify(verl));
  assert.strictEqual(b.einheiten.hektor - vorher.hektor, Math.floor(verl.hektor * 0.8));
  assert.strictEqual(b.einheiten.theseus - vorher.theseus, Math.floor(verl.theseus * 0.8));
});

pruefe('[GN] NPCs greifen nie an und bauen nur Einheiten, die Spieler schon gebaut haben', () => {
  const s = neu();
  for (let i = 0; i < C.NPC_BAU_INTERVALL * 3; i++) S.tick(s);
  assert.ok(!s.flotten.some((f) => s.spieler[f.besitzer].npc && f.auftrag === 'angriff'));
  for (const p of Object.values(s.spieler)) if (p.npc && !p.selten) for (const t of C.REIHENFOLGE) assert.strictEqual(p.einheiten[t], 0, t);
  S.baue(s, 'p1', 'hektor', 1);
  for (let i = 0; i < C.NPC_BAU_INTERVALL; i++) S.tick(s);
  assert.ok(Object.values(s.spieler).some((p) => p.npc && p.einheiten.hektor > 0));
});

pruefe('[N] Bots verteidigen blind auch einen angegriffenen Menschen ihrer Galaxie', () => {
  const s = neu();
  const opfer = Object.values(s.spieler).find((p) => !p.npc && S.mitglieder(s, p.galaxie).some((q) => q.npc));
  const a = Object.values(s.spieler).find((p) => !p.npc && p.galaxie !== opfer.galaxie);
  for (const p of S.mitglieder(s, opfer.galaxie)) if (p.npc) p.einheiten.jason = 100;
  a.einheiten.autolykos = 10;
  const f = S.sendeFlotte(s, a.id, opfer.id, 'angriff', { autolykos: 10 }, true);
  const hilfe = s.flotten.filter((x) => x.auftrag === 'verteidigung' && x.ziel === opfer.id);
  assert.ok(hilfe.length > 0, 'keine Bot-Verteidigung');
  assert.ok(hilfe.every((x) => x.ankunft < f.ankunft), 'Bots kommen rechtzeitig');
});
pruefe('[GN] Angriff auf NPC: andere NPCs der Galaxie schicken Verteidigung', () => {
  const s = neu();
  const npc = Object.values(s.spieler).find((p) => p.npc && S.mitglieder(s, p.galaxie).filter((q) => q.npc).length > 1);
  const a = Object.values(s.spieler).find((p) => !p.npc && p.galaxie !== npc.galaxie);
  for (const p of S.mitglieder(s, npc.galaxie)) if (p.npc) p.einheiten.jason = 100;
  a.einheiten.autolykos = 10;
  S.sendeFlotte(s, a.id, npc.id, 'angriff', { autolykos: 10 });
  assert.ok(s.flotten.some((f) => f.auftrag === 'verteidigung' && f.ziel === npc.id));
});

pruefe('[GN] Troja der Galaxie schützt jedes Mitglied', () => {
  const { s, a, b } = zweiGalaxien();
  S.galaxieVon(s, b).troja = 1;
  a.einheiten.autolykos = 100;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 100 });
  for (let i = 0; i < C.FLUG_ANGRIFF; i++) S.tick(s);
  const ber = s.berichte.filter((x) => x.ziel === b.id);
  assert.ok(ber.every((x) => x.verteidiger.some((v) => v.name.includes('Troja'))));
  // Vorfeuer: 3 Ticks vorher 25 % von 125 = 31, 2 Ticks vorher 50 % = 62, Rest 7 einen Tick vorher
  const verl = (ph) => ber.find((x) => x.phase === ph).angreifer[0].verluste.autolykos;
  assert.deepStrictEqual([verl('vor3'), verl('vor2'), verl('vor1')], [31, 62, 7]);
});

pruefe('[N] Rückzug mit zu wenig Trägern: Überschuss verloren, Verteidiger kapert 20 %', () => {
  const { s, a, b } = zweiGalaxien();
  a.einheiten.atlas = 10; a.einheiten.ikarus = 600; a.einheiten.ajax = 400;
  b.einheiten.herakles = 100; // schießt Träger ab
  S.sendeFlotte(s, a.id, b.id, 'angriff', { atlas: 10, ikarus: 600, ajax: 400 });
  for (let i = 0; i < C.FLUG_ANGRIFF + C.OP_ANGRIFF; i++) S.tick(s);
  // Alle 10 Träger sind im Vorfeuer gefallen (7 + 3), Jäger/Bomber kämpften weiter,
  // beim Rückzug sind alle 1.000 verloren, der Verteidiger kapert 20 %.
  assert.ok(!s.flotten.some((x) => x.besitzer === a.id));
  assert.strictEqual(b.einheiten.ikarus, 120);
  assert.strictEqual(b.einheiten.ajax, 80);
});

pruefe('[N] Kampf im Orbit: kein Vorfeuer gegen weitere Wellen, wenn mehr als 90 % schon im Orbit kämpfen', () => {
  const lauf = (vorne, hinten) => {
    const { s, a, b } = zweiGalaxien();
    const c = Object.values(s.spieler).find((p) => !p.npc && p !== a && p !== b && p.galaxie !== b.galaxie);
    b.einheiten.herakles = 1000; b.roboter.metall = 100000;
    a.einheiten.odysseus = vorne; c.einheiten.prometheus = hinten;
    S.sendeFlotte(s, a.id, b.id, 'angriff', { odysseus: vorne });
    S.tick(s); S.tick(s); S.tick(s); S.tick(s);
    S.sendeFlotte(s, c.id, b.id, 'angriff', { prometheus: hinten });
    for (let i = 0; i < C.FLUG_ANGRIFF - 1; i++) S.tick(s);
    return s.berichte.filter((x) => x.ziel === b.id && x.phase !== 'voll' && x.angreifer[0].name === c.name).length;
  };
  // Welle 1: 10.000 Odysseus (300 Mio. Wert) im Orbit, Welle 2: 100 Prometheus (12 Mio.) → über 90 %
  assert.strictEqual(lauf(10000, 100), 0);
  // Nur 1 Schiff vorausgeschickt → Vorfeuer findet statt
  assert.ok(lauf(1, 100) > 0);
});


pruefe('[Nuter-Wunsch] Bauschleife: Raumfahrt und Marineakademie nacheinander, bezahlt beim Start', () => {
  const s = neu(false);
  const p = Object.values(s.spieler).find((x) => !x.npc);
  p.metall = 1e9; p.kristall = 1e9;
  S.vormerken(s, p.id, 'raumfahrt');      // startet sofort (Forschung frei)
  assert.strictEqual(p.forschung.key, 'raumfahrt');
  S.vormerken(s, p.id, 'marineakademie'); // wartet, bis Raumfahrt fertig ist
  assert.strictEqual(p.konstruktion, null);
  assert.strictEqual(S.techStatus(p, 'marineakademie'), 'geplant');
  const ende = p.forschung.fertig;
  while (s.tick < ende - 1) S.tick(s);
  const vorher = p.metall, ek = S.einkommen(p).metall.summe;
  S.tick(s);
  assert.ok(p.tech.raumfahrt);
  assert.strictEqual(p.konstruktion.key, 'marineakademie');
  assert.strictEqual(p.konstruktion.start, s.tick);
  // Erst jetzt bezahlt: alter Stand + Einkommen − Kosten
  assert.strictEqual(p.metall, vorher + ek - T.BAUM.marineakademie.kosten.metall);
});

pruefe('[Nuter-Wunsch] Bauschleife: ohne Voraussetzung nicht vormerkbar, Abbruch entfernt Abhängiges', () => {
  const s = neu(false);
  const p = Object.values(s.spieler).find((x) => !x.npc);
  p.metall = 1e9; p.kristall = 1e9;
  assert.throws(() => S.vormerken(s, p.id, 'marineakademie'), /Raumfahrt/);
  S.vormerken(s, p.id, 'raumfahrt');
  S.vormerken(s, p.id, 'marineakademie');
  S.brichAb(s, p.id, 'forschung');
  assert.deepStrictEqual(p.warteschlange.konstruktion, []);
});

pruefe('[Nuter-Wunsch] Bauschleife: fehlen Rohstoffe, wartet der Auftrag', () => {
  const s = neu(false);
  const p = Object.values(s.spieler).find((x) => !x.npc);
  p.metall = 0; p.kristall = 0;
  S.vormerken(s, p.id, 'raumfahrt');
  assert.strictEqual(p.forschung, null);
  assert.deepStrictEqual(p.warteschlange.forschung, ['raumfahrt']);
  p.metall = 1e9; p.kristall = 1e9;
  S.tick(s);
  assert.strictEqual(p.forschung.key, 'raumfahrt');
  assert.deepStrictEqual(p.warteschlange.forschung, []);
});

pruefe('[Nuter-Wunsch] Kampfvorschau rechnet genau wie der echte Angriff, wenn die eingetragenen Werte stimmen', () => {
  const { s, a, b } = zweiGalaxien();
  b.einheiten.herakles = 300; b.einheiten.achilles = 2000; b.einheiten.patroklos = 50;
  a.einheiten.odysseus = 400; a.einheiten.autolykos = 1500;
  const vs = S.kampfVorschau(s, a.id, b.id, { odysseus: 400, autolykos: 1500 }, { einheiten: { ...b.einheiten }, roboter: { ...b.roboter } });
  const robVorher = b.roboter.metall + b.roboter.kristall;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { odysseus: 400, autolykos: 1500 });
  for (let i = 0; i < C.FLUG_ANGRIFF + C.OP_ANGRIFF; i++) S.tick(s);
  const ber = s.berichte.filter((x) => x.ziel === b.id).reverse();
  assert.strictEqual(ber.length, vs.schritte.length);
  ber.forEach((x, i) => {
    assert.strictEqual(x.phase, vs.schritte[i].phase);
    assert.deepStrictEqual(x.angreifer[0].verluste, vs.schritte[i].verlusteAngreifer);
  });
  assert.strictEqual(vs.gekapert.metall + vs.gekapert.kristall, robVorher - b.roboter.metall - b.roboter.kristall);
});

pruefe('[N] Kampfvorschau nimmt nie die echten verdeckten Werte, nur Scan oder Eingabe', () => {
  const { s, a, b } = zweiGalaxien();
  b.einheiten.achilles = 2000; b.roboter = { metall: 500, kristall: 500 };
  a.einheiten.autolykos = 1500;
  // ohne Scan: nichts bekannt
  const an0 = S.vorschauAnnahme(s, a.id, b.id);
  assert.deepStrictEqual(an0.einheiten, {});
  assert.deepStrictEqual(an0.roboter, { metall: 0, kristall: 0 });
  const v0 = S.kampfVorschau(s, a.id, b.id, { autolykos: 1500 });
  assert.strictEqual(v0.gekapert.metall + v0.gekapert.kristall, 0);
  assert.deepStrictEqual(v0.verlusteAngreifer, {});
  // mit Sektorscan: Roboter aus dem Scan, nicht die echten
  s.scans = { [a.id]: { [b.id]: { sektor: [{ id: 'sc1', erfolg: true, typ: 'sektor', ziel: b.id, tick: s.tick, genauigkeit: 1, daten: { roboterMetall: 40, roboterKristall: 10 } }],
    einheiten: [{ id: 'sc2', erfolg: true, typ: 'einheiten', ziel: b.id, tick: s.tick, genauigkeit: 1, daten: { einheiten: { achilles: 7 } } }] } } };
  const an1 = S.vorschauAnnahme(s, a.id, b.id);
  assert.deepStrictEqual(an1.roboter, { metall: 40, kristall: 10 });
  assert.deepStrictEqual(an1.einheiten, { achilles: 7 });
  assert.ok(an1.quellen.schiffe.mitUnterwegs);
  const v1 = S.kampfVorschau(s, a.id, b.id, { autolykos: 1500 });
  assert.ok(v1.gekapert.metall + v1.gekapert.kristall <= 50);
  // selbst eingetragene Werte gehen vor
  const v2 = S.kampfVorschau(s, a.id, b.id, { autolykos: 1500 }, { einheiten: {}, roboter: { metall: 3, kristall: 0 } });
  assert.ok(v2.gekapert.metall <= 3 && v2.gekapert.kristall === 0);
});

pruefe('[N] Nachricht ins Postfach, wenn Konstruktion, Forschung, Einheiten oder Galaxiegebäude fertig sind', () => {
  const { s, a } = zweiGalaxien();
  a.metall = 1e9; a.kristall = 1e9;
  const vor = (s.briefe || []).length;
  S.baue(s, a.id, 'ikarus', 3);
  for (let i = 0; i < C.EINHEITEN.ikarus.bauzeit; i++) S.tick(s);
  const b = s.briefe.filter((x) => x.an === a.id && x.art === 'fertig');
  assert.ok(b.some((x) => x.einheit === 'ikarus' && /3 Ikarus/.test(x.betreff)), 'Einheiten-Brief fehlt');
  assert.ok(s.briefe.length > vor);
  // Galaxiegebäude
  const g = s.galaxien.find((x) => x.id === a.galaxie);
  g.gebaeudeBau = { key: 'kommandozentrale', stufe: 1, fertig: s.tick + 1 };
  S.tick(s);
  assert.ok(s.briefe.some((x) => x.an === a.id && x.art === 'fertig' && x.gebaeude === 'kommandozentrale'));
});

pruefe('[N] Verlauf: jeder Tick wird gemerkt, alte Ticks ausgedünnt, Reihenfolge bleibt', () => {
  const { s, a } = zweiGalaxien();
  for (let i = 0; i < 30; i++) S.tick(s);
  const v = S.verlauf(s, a.id);
  assert.strictEqual(v.length, 30);
  assert.strictEqual(v[29].tick, s.tick);
  assert.strictEqual(v[29].punkte, S.punkte(s, a.id));
  assert.ok(v[29].rang >= 1, 'Rang');
  assert.ok(v[29].rohstoffe > v[0].rohstoffe, 'Rohstoffe gesammelt wächst');
  for (const k of ['siege', 'niederlagen', 'gekapert', 'verloren', 'truemmer', 'artefakte', 'erfahrung', 'metall', 'kristall']) assert.ok(k in v[29], k);
  for (let i = 0; i < 1500; i++) S.tick(s);
  const w = S.verlauf(s, a.id);
  assert.ok(w.length <= 1200, 'zu lang: ' + w.length);
  assert.strictEqual(w[0].tick, 1);
  assert.strictEqual(w[w.length - 1].tick, s.tick);
  for (let i = 1; i < w.length; i++) assert.ok(w[i].tick > w[i - 1].tick);
});

pruefe('[N] Nachrichten speichern und löschen; vorsortierte Reiter', () => {
  const { s, a, b } = zweiGalaxien();
  S.sendeBrief(s, b.id, a.id, 'Hallo', 'Text');
  S.sendeBrief(s, b.id, a.id, 'Wichtig', 'Text');
  const [w, h] = S.posteingang(s, a.id).filter((x) => x.von === b.id);
  assert.strictEqual(S.briefKategorie(h), 'briefe');
  S.briefSpeichern(s, a.id, w.id, true);
  const n = S.briefeLoeschen(s, a.id, [w.id, h.id]);
  assert.strictEqual(n, 1, 'gespeicherte wird übersprungen');
  assert.ok(S.posteingang(s, a.id).some((x) => x.id === w.id));
  assert.ok(!S.posteingang(s, a.id).some((x) => x.id === h.id));
  // einzeln geht auch gespeichert
  S.briefLoeschen(s, a.id, w.id);
  assert.ok(!S.posteingang(s, a.id).some((x) => x.id === w.id));
  // Gesendet: der Absender kann aus seinem Ausgang löschen
  S.sendeBrief(s, a.id, b.id, 'Raus', 'x');
  const r = S.postausgang(s, a.id)[0];
  S.briefeLoeschen(s, a.id, [r.id]);
  assert.strictEqual(S.postausgang(s, a.id).length, 0);
  assert.ok(S.posteingang(s, b.id).some((x) => x.id === r.id), 'Empfänger behält ihn');
  // Kategorien
  assert.strictEqual(S.briefKategorie({ art: 'kampf' }), 'kampf');
  assert.strictEqual(S.briefKategorie({ art: 'fertig' }), 'fertig');
  assert.strictEqual(S.briefKategorie({ art: 'scan' }), 'scan');
  assert.strictEqual(S.briefKategorie({ von: 'system', art: 'system' }), 'gemeinschaft');
});

pruefe('[GN] Ranglisten: Allianzen und Galaxien nach Durchschnitt, Spieler nach Punkten', () => {
  const { s, a, b } = zweiGalaxien();
  const al = S.allianzAnlegen(s, 'Test', 'TT', [a.galaxie], a.id);
  const r = S.ranglisten(s);
  for (let i = 1; i < r.galaxien.length; i++) assert.ok(r.galaxien[i - 1].schnitt >= r.galaxien[i].schnitt);
  for (let i = 1; i < r.spieler.length; i++) assert.ok(r.spieler[i - 1].punkte >= r.spieler[i].punkte);
  const n = S.allianzMitglieder(s, al).length;
  assert.strictEqual(r.allianzen.some((x) => x.id === al.id), n >= C.RANGLISTE_ALLIANZ_MIN);
  // Infoseite nur mit Propagandazentrum
  assert.throws(() => S.allianzInfo(s, al.id), /Propagandazentrum/);
  al.gebaeude.propaganda = 1;
  S.allianzPraesentation(s, a.id, { motto: 'Hallo', rekrutierung: true });
  const info = S.allianzInfo(s, al.id);
  assert.strictEqual(info.motto, 'Hallo'); assert.strictEqual(info.rekrutierung, true);
  assert.throws(() => S.allianzPraesentation(s, b.id, { motto: 'x' }));
});

pruefe('[GN] Allianzscanner: bis 6, SV aus der Kasse bauen und zuteilen, wirken nur in ihrer Richtung', () => {
  const { s, a, b } = zweiGalaxien();
  const al = S.allianzAnlegen(s, 'Test', 'TT', [a.galaxie], a.id);
  al.kasse = { metall: 20000, kristall: 50000 };
  S.allianzScannerErnennen(s, a.id, a.id, 'einheiten_militaer');
  assert.strictEqual(S.allianzSVBauen(s, a.id, 10), 10);
  assert.deepStrictEqual(al.kasse, { metall: 0, kristall: 0 });
  assert.throws(() => S.allianzSVBauen(s, a.id, 1), /Allianzkasse/);
  S.allianzSVVerteilen(s, a.id, a.id, 4, true);
  assert.strictEqual(S.allianzSVFuer(s, a.id, 'einheiten'), 4);
  assert.strictEqual(S.allianzSVFuer(s, a.id, 'geschuetz'), 0);
  assert.throws(() => S.allianzSVVerteilen(s, a.id, a.id, 7, true), /verfügbar/);
  S.allianzSVVerteilen(s, a.id, a.id, 1, false);
  assert.strictEqual(al.sv, 7);
  // Scan mit nur Allianz-SV klappt in der Richtung
  a.tech.einheitenscan = true; a.verstaerker = 0; a.kristall = 1e9;
  const ber = S.scanne(s, a.id, b.id, 'einheiten');
  assert.strictEqual(ber.verstaerker, 3);
  S.allianzScannerEntfernen(s, a.id, a.id);
  assert.strictEqual(al.sv, 10);
});

pruefe('[GN] Board: eigene Beiträge ändern/löschen, Kommandant löscht fremde, Logbuch', () => {
  const { s, a } = zweiGalaxien();
  const andere = S.mitglieder(s, a.galaxie).find((q) => q.id !== a.id);
  const bereich = 'galaxie:' + a.galaxie;
  const th = S.forumThema(s, andere.id, bereich, 'Plan', 'Erster Text');
  S.forumAntwort(s, a.id, bereich, th.id, 'Meine Antwort');
  S.forumAendern(s, a.id, bereich, th.id, 1, 'Geändert');
  assert.strictEqual(th.beitraege[1].text, 'Geändert');
  assert.throws(() => S.forumAendern(s, a.id, bereich, th.id, 0, 'x'), /eigene/);
  const g = s.galaxien.find((x) => x.id === a.galaxie);
  g.kommandant = null; g.vertreter = [];
  assert.throws(() => S.forumLoeschen(s, a.id, bereich, th.id, 0), /Kommandant/);
  g.kommandant = a.id;
  S.forumLoeschen(s, a.id, bereich, th.id, 0);
  assert.ok(th.beitraege[0].geloescht);
  S.forumLogbuch(s, a.id, bereich, th.id, 1);
  const lb = s.briefe.find((x) => x.an === a.id && x.art === 'logbuch');
  assert.ok(lb && lb.gespeichert && /Geändert/.test(lb.text));
  S.forumThemaLoeschen(s, a.id, bereich, th.id);
  assert.ok(!S.forum(s, a.id, bereich).some((x) => x.id === th.id));
});

pruefe('[GN] Steueränderung: jedes Mitglied bekommt eine Mitteilung', () => {
  const { s, a } = zweiGalaxien();
  const g = s.galaxien.find((x) => x.id === a.galaxie); g.kommandant = a.id;
  const vor = (s.briefe || []).length;
  S.setzeSteuer(s, a.id, 10);
  const neu = s.briefe.slice(0, s.briefe.length - vor).filter((x) => /Galaxiesteuer (Metall|Kristall): 10/.test(x.betreff));
  assert.ok(neu.length >= 2);
  const n = s.briefe.length; S.setzeSteuer(s, a.id, 10);
  assert.strictEqual(s.briefe.length, n, 'gleicher Satz: keine Mitteilung');
});

pruefe('[N] Angriffe auf Galaxiemitglieder erst mit der Operationszentrale sichtbar', () => {
  const { s, a, b } = zweiGalaxien();
  const c = Object.values(s.spieler).find((p) => p.galaxie === a.galaxie && p.id !== a.id);
  const f = { id: 'fx', besitzer: b.id, ziel: c.id, auftrag: 'angriff', status: 'hinflug', ankunft: s.tick + 5, einheiten: {} };
  const g = s.galaxien.find((x) => x.id === a.galaxie); g.gebaeude = {};
  assert.strictEqual(S.flotteSichtbar(s, a.id, f), false, 'ohne Operationszentrale verborgen');
  assert.strictEqual(S.flotteSichtbar(s, c.id, f), true, 'der Angegriffene sieht ihn immer');
  assert.strictEqual(S.flotteSichtbar(s, b.id, f), true, 'der Angreifer sieht seine Flotte');
  assert.strictEqual(S.flotteSichtbar(s, a.id, { ...f, auftrag: 'verteidigung' }), true);
  g.gebaeude.operationszentrale = 1;
  assert.strictEqual(S.flotteSichtbar(s, a.id, f), true, 'mit Operationszentrale sichtbar');
});

pruefe('[N] Kommandant legt Galaxiename und Bild aus der Auswahl fest', () => {
  const { s, a, b } = zweiGalaxien();
  const g = s.galaxien.find((x) => x.id === a.galaxie); g.kommandant = a.id;
  s.galaxien.find((x) => x.id === b.galaxie).kommandant = null;
  assert.throws(() => S.galaxieGestalten(s, b.id, 'Fremd', 'stern'), /Kommandant/);
  assert.throws(() => S.galaxieGestalten(s, a.id, 'Nord', 'eigenesbild'), /Auswahl/);
  assert.throws(() => S.galaxieGestalten(s, a.id, 'ab', 'stern'), /Zeichen/);
  const andere = s.galaxien.find((x) => x.id === b.galaxie);
  assert.throws(() => S.galaxieGestalten(s, a.id, andere.name.toUpperCase(), 'stern'), /schon/);
  const vor = s.briefe.length;
  S.galaxieGestalten(s, a.id, '  Nordstern  ', 'stern');
  assert.strictEqual(g.name, 'Nordstern'); assert.strictEqual(g.bild, 'stern');
  assert.ok(s.briefe.length > vor, 'Mitteilung an Mitglieder');
});

pruefe('[N] Umzug: erster umsonst, danach Metall je Gebäude (GN) und Ehre', () => {
  const { s, a } = zweiGalaxien();
  const altGal = a.galaxie;
  const g = s.galaxien.find((x) => x.id === altGal); g.kommandant = a.id; g.stimmen = { [a.id]: a.id };
  a.konstruktion = null; s.flotten = s.flotten.filter((f) => f.besitzer !== a.id && f.ziel !== a.id);
  const k1 = S.umzugKosten(s, a.id);
  assert.ok(k1.frei); assert.strictEqual(k1.metall, 0); assert.strictEqual(k1.ehre, 0);
  const m0 = a.metall, e0 = a.ehre || 0;
  const r = S.umziehen(s, a.id, 'neu');
  assert.notStrictEqual(a.galaxie, altGal); assert.strictEqual(r.platz, 1);
  assert.strictEqual(a.metall, m0); assert.strictEqual(a.ehre || 0, e0);
  assert.notStrictEqual(g.kommandant, a.id, 'Amt in der alten Galaxie endet');
  // zweiter Umzug kostet
  const k2 = S.umzugKosten(s, a.id);
  const gebaeude = Object.keys(a.tech).filter((x) => a.tech[x] && TECH.BAUM[x] && TECH.BAUM[x].art === 'gebaeude' && x !== 'koloniezentrum').length;
  assert.strictEqual(k2.metall, gebaeude * 4000); assert.strictEqual(k2.ehre, C.UMZUG_EHRE);
  a.ehre = 0;
  assert.throws(() => S.umziehen(s, a.id, 'offen'), /Ehre/);
  a.ehre = C.UMZUG_EHRE; a.metall = k2.metall + 5;
  S.umziehen(s, a.id, 'offen');
  assert.strictEqual(a.ehre, 0); assert.strictEqual(a.metall, 5); assert.strictEqual(a.umzuege, 2);
  // angegriffen: kein Umzug
  s.flotten.push({ id: 'fy', besitzer: 'x', ziel: a.id, auftrag: 'angriff', status: 'hinflug', ankunft: s.tick + 3, einheiten: {} });
  assert.ok(S.umzugBedingungen(s, a.id).some((b) => !b.ok));
});

pruefe('[N] Bauquests: 50 % der Bausumme, große Meilensteine mit Ehre, selbst abholen', () => {
  const { s, a } = zweiGalaxien();
  assert.ok(C.BAUQUESTS.filter((q) => q.abschnitt === 'Anfang').length > C.BAUQUESTS.filter((q) => q.abschnitt === 'Meilenstein').length, 'am Anfang viele');
  const q = C.BAUQUESTS.find((x) => x.id === 'metallmine');
  const k = TECH.BAUM.metallmine.kosten;
  a.tech.metallmine = true; a.bauquests = {};
  S.tick(s);
  assert.strictEqual(a.bauquests.metallmine, 'abholbar');
  const m0 = a.metall, k0 = a.kristall;
  S.bauquestAbholen(s, a.id, 'metallmine');
  assert.strictEqual(a.metall - m0, Math.floor(k.metall * 0.5)); assert.strictEqual(a.kristall - k0, Math.floor(k.kristall * 0.5));
  assert.throws(() => S.bauquestAbholen(s, a.id, 'metallmine'), /nicht abholbar/);
  // Einheiten: 10 Abfangjäger, gezählt beim Fertigwerden
  a.gebaut = { achilles: 10 }; S.bauquestsPruefen(s, a);
  const b = S.bauquestBelohnung(C.BAUQUESTS.find((x) => x.id === 'abfang10'));
  assert.strictEqual(b.metall, 10 * C.EINHEITEN.achilles.kosten.metall * 0.5);
  // Großer Meilenstein gibt Ehre
  const g = C.BAUQUESTS.find((x) => x.gross);
  assert.strictEqual(S.bauquestBelohnung(g).ehre, C.BAUQUEST_EHRE_GROSS);
  // Zweite Flotte: offensiv oder defensiv zählt
  a.tech.defensive_flotte = true; S.bauquestsPruefen(s, a);
  assert.strictEqual(a.bauquests.zweiteflotte, 'abholbar');
  void q;
});

pruefe('[N] Einsatzplaner: gemeinsame Ankunft, Abflug je Teilnehmer, automatischer Start', () => {
  const { s, a, b } = zweiGalaxien();
  const c = Object.values(s.spieler).find((p) => p.galaxie === a.galaxie && p.id !== a.id && !p.npc) || Object.values(s.spieler).find((p) => p.galaxie === a.galaxie && p.id !== a.id);
  for (const p of [a, c]) { p.tech.marineakademie = true; p.einheiten.jason = 50; }
  s.flotten = s.flotten.filter((f) => f.besitzer !== a.id && f.besitzer !== c.id);
  const ankunft = s.tick + C.FLUG_ANGRIFF + 5;
  assert.throws(() => S.planAnlegen(s, a.id, { art: 'angriff', ziel: c.id, ankunft, bereich: 'galaxie:' + a.galaxie }), /eigene Galaxie/);
  assert.throws(() => S.planAnlegen(s, a.id, { art: 'angriff', ziel: b.id, ankunft, bereich: 'galaxie:' + b.galaxie }), /deine Galaxie/);
  const plan = S.planAnlegen(s, a.id, { art: 'angriff', ziel: b.id, ankunft, bereich: 'galaxie:' + a.galaxie, notiz: 'Freitag' });
  assert.ok(S.planeFuer(s, c.id).includes(plan), 'Galaxiemitglied sieht den Plan');
  assert.ok(!S.planeFuer(s, b.id).includes(plan), 'Ziel sieht ihn nicht');
  S.planZusagen(s, a.id, plan.id, { jason: 20 }, true);
  S.planZusagen(s, c.id, plan.id, { jason: 10 }, false);
  assert.throws(() => S.planZusagen(s, a.id, plan.id, { jason: 999 }, true), /Nicht genug/);
  assert.strictEqual(S.planAbflug(s, plan, a.id), ankunft - S.flugzeit(s, a.id, 'angriff', false));
  assert.strictEqual(a.einheiten.jason, 50, 'Schiffe bleiben bis zum Abflug zu Hause');
  assert.throws(() => S.planStarten(s, c.id, plan.id), /zu früh/);
  while (s.tick < S.planAbflug(s, plan, a.id)) S.tick(s);
  const f = s.flotten.find((x) => x.besitzer === a.id && x.ziel === b.id);
  assert.ok(f, 'automatisch gestartet'); assert.strictEqual(f.ankunft, ankunft, 'kommt zum Plan-Tick an');
  assert.strictEqual(plan.zusagen[a.id].status, 'gestartet');
  assert.ok(s.briefe.some((x) => x.an === c.id && /Jetzt starten/.test(x.betreff)), 'Erinnerung für Teilnehmer ohne Automatik');
  const fc = S.planStarten(s, c.id, plan.id);
  assert.strictEqual(fc.ankunft, ankunft, 'selbst gestartet im Abflugtick: gleiche Ankunft');
  assert.throws(() => S.planLoeschen(s, c.id, plan.id), /angelegt/);
  S.planLoeschen(s, a.id, plan.id);
  assert.ok(!S.planeFuer(s, a.id).length);
});

pruefe('[N] Sternentor: nach der ersten Metallmine gefunden, schaltet Expeditionen frei', () => {
  const { s, a } = zweiGalaxien();
  assert.throws(() => S.expeditionStarten(s, a.id, 'nah', { jason: 1 }), /Sternentor/);
  a.tech.metallmine = false; a.konstruktion = { key: 'metallmine', start: s.tick, fertig: s.tick + 1 };
  S.tick(s);
  assert.ok(a.sternentorFund >= s.tick + C.STERNENTOR_FUND_TICKS[0] - 1 && a.sternentorFund <= s.tick + C.STERNENTOR_FUND_TICKS[1]);
  while (!a.sternentor) S.tick(s);
  assert.strictEqual(S.expTeams(a), 1);
  assert.ok(s.briefe.some((b) => b.an === a.id && /Sternentor/.test(b.betreff)));
});

pruefe('[N] Expedition: Begleitflotte nötig, bringt Schiffe, Risiko je Belohnung, höchstens 3 Teams', () => {
  const { s, a } = zweiGalaxien();
  a.sternentor = { gefunden: 0 }; a.expTeams = 1; a.einheiten.jason = 100;
  assert.strictEqual(C.EXP_ZIELE.nah.dauer, 4); assert.strictEqual(C.EXP_ZIELE.mittel.dauer, 24); assert.strictEqual(C.EXP_ZIELE.fern.dauer, 48);
  assert.throws(() => S.expeditionStarten(s, a.id, 'nah', {}), /Begleitflotte/);
  S.expeditionStarten(s, a.id, 'fern', { jason: 100 });
  assert.strictEqual(a.einheiten.jason, 0, 'Begleitflotte ist weg');
  a.einheiten.ikarus = 5;
  assert.throws(() => S.expeditionStarten(s, a.id, 'nah', { ikarus: 5 }), /Teams/);
  const k = S.teamKosten(s, a.id), e = S.einkommen(a, s);
  assert.strictEqual(k.metall, e.metall.summe * 96, 'ein Team kostet eine Tagesproduktion');
  a.metall = a.kristall = 1e9;
  assert.strictEqual(S.teamEinstellen(s, a.id), C.EXP_TEAMS[1]);
  assert.strictEqual(S.teamEinstellen(s, a.id), C.EXP_TEAMS[2]);
  assert.throws(() => S.teamEinstellen(s, a.id), /3 Teams/);
  S.expeditionStarten(s, a.id, 'nah', { ikarus: 5 });
  while (S.expeditionenVon(s, a.id).length) S.tick(s);
  const ergebnisse = s.briefe.filter((x) => x.an === a.id && /Expedition zurück/.test(x.betreff));
  assert.strictEqual(ergebnisse.length, 2, 'zwei Berichte');
  assert.ok(a.einheiten.jason <= 100 && a.einheiten.jason >= 100 * (1 - C.EXP_RISIKO_MAX) - 1, 'Verlust höchstens EXP_RISIKO_MAX');
  assert.ok((s.expBestenliste || []).length >= 2, 'Rangliste der Funde');
});

pruefe('[N] Expedition: alle Schiffstypen findbar, teure seltener, Risiko steigt mit der Belohnung', () => {
  const ch = S.expChancen('fern');
  const typen = Object.keys(ch);
  assert.ok(typen.length >= 5 && typen.every((t) => ch[t] > 0), 'alle Typen möglich');
  const nachKosten = typen.slice().sort((x, y) => S.kosten(x) - S.kosten(y));
  assert.ok(ch[nachKosten[0]] > ch[nachKosten[nachKosten.length - 1]], 'teure sind seltener');
  assert.ok(S.expChancen('nah')[nachKosten[nachKosten.length - 1]] < ch[nachKosten[nachKosten.length - 1]], 'fern findet eher teure');
  assert.ok(S.expRisiko(1000, 10000) < S.expRisiko(5000, 10000), 'größere Belohnung, höheres Risiko');
  assert.ok(S.expRisiko(1e9, 1) <= C.EXP_RISIKO_MAX);
});

pruefe('[N] Expedition: Ertrag steigt mit den eigenen Punkten bis zur Grenze', () => {
  const { s, a } = zweiGalaxien();
  const f1 = S.expFaktor(s, a.id);
  a.roboter.metall += 1e5;
  const f2 = S.expFaktor(s, a.id);
  assert.ok(f2 > f1, 'steigt');
  a.roboter.metall += 1e9;
  assert.strictEqual(S.expFaktor(s, a.id), C.EXP_GRENZE, 'Grenze');
});

pruefe('[N] Fundort: wer zuerst da ist, holt ihn; gleichzeitig = Kampf', () => {
  const { s, a, b } = zweiGalaxien();
  for (const p of [a, b]) { p.sternentor = { gefunden: 0 }; p.expTeams = 1; }
  s.fundorte = [{ id: 'foX', name: 'Wrackfeld X', ziel: 'nah', schiffe: { jason: 10 }, finder: a.id, seit: s.tick, bis: s.tick + 500, weg: false }];
  a.einheiten.odysseus = 50; b.einheiten.ikarus = 10;
  S.fundortAnfliegen(s, a.id, 'foX', { odysseus: 50 });
  S.fundortAnfliegen(s, b.id, 'foX', { ikarus: 10 });
  const ja = a.einheiten.jason;
  while ((s.expeditionen || []).length) S.tick(s);
  assert.strictEqual(a.einheiten.jason, ja + 10, 'die stärkere Flotte holt den Fund');
  assert.ok(s.fundorte[0].weg);
  assert.ok(s.briefe.some((x) => x.an === b.id && /Kampf am Fundort/.test(x.betreff)));
  assert.throws(() => S.fundortAnfliegen(s, a.id, 'foX', { odysseus: 1 }), /nicht mehr/);
});

pruefe('[N] Sabotage: Spieler, Galaxie, Allianz; Scheitern zeigt den Täter', () => {
  const { s, a, b } = zweiGalaxien();
  a.metall = a.kristall = 1e7;
  const c = Object.values(s.spieler).find((p) => p.galaxie === a.galaxie && p.id !== a.id);
  assert.throws(() => S.sabotieren(s, a.id, 'mine', c.id, 'metall'), /eigene Galaxie/);
  // Erfolg erzwingen über die Chance (Störfelder senken sie)
  b.tech.stoerfelder = false;
  const ch0 = S.sabotageChance(s, 'mine', b.id);
  b.tech.stoerfelder = true;
  assert.ok(S.sabotageChance(s, 'mine', b.id) < ch0, 'Störfelder wehren ab');
  b.tech.stoerfelder = false;
  let r; let n = 0;
  do { a.sabotageZuletzt = null; if (b.sabotage) delete b.sabotage.mine; r = S.sabotieren(s, a.id, 'mine', b.id, 'metall'); n++; } while (!r.erfolg && n < 50);
  assert.ok(r.erfolg);
  b.tech.metallmine = true;
  assert.strictEqual(S.einkommen(b, s).metall.mine, 0, 'Metallförderung fällt aus');
  assert.throws(() => S.sabotieren(s, a.id, 'scanner', b.id), /Pause/);
  // Scheitern: Opfer sieht Täter
  n = 0;
  do { a.sabotageZuletzt = null; r = S.sabotieren(s, a.id, 'scanner', b.id); if (r.erfolg) delete b.sabotage.scanner; n++; } while (r.erfolg && n < 50);
  assert.ok(s.briefe.some((x) => x.an === b.id && /abgewehrt/.test(x.betreff) && x.text.includes(a.name)));
  // Galaxie: Lagebild und Funkstille
  const gb = s.galaxien.find((x) => x.id === b.galaxie);
  gb.gebaeude = { taktikzentrum: 1, operationszentrale: 1, relaisstation: 1, kommandozentrale: 10 };
  gb.sabotage = { lagebild: { bis: s.tick + 5 }, funk: { bis: s.tick + 5 }, kommando: { bis: s.tick + 5 } };
  assert.strictEqual(S.gebaeudeWirkt(s, gb, 'operationszentrale'), false);
  assert.strictEqual(S.gebaeudeWirkt(s, gb, 'fuehrungssystem'), false, 'nicht gebaut');
  assert.strictEqual(S.roboterSchutzProzent(s, b), 10 * C.SABOTAGE.kommando.schutzFaktor);
  gb.kommandant = b.id;
  assert.throws(() => S.galaxieRundbrief(s, b.id, 'x', 'y'), /Funkstille/);
});

pruefe('[N] Skalierung: ein aktiver Spieler hat nach höchstens 5 Wochen alles fertig, aber nicht viel früher', () => {
  const { simuliere, ZIEL_TICKS } = require('../werkzeuge/skalierung.js');
  const r = simuliere({ maxTicks: 96 * 60 });
  assert.ok(r.fertigTick, 'wird fertig');
  assert.ok(r.fertigTick <= ZIEL_TICKS, 'höchstens 35 Tage, war ' + (r.fertigTick / 96).toFixed(1));
  assert.ok(r.fertigTick >= ZIEL_TICKS * 0.8, 'nicht viel früher als 4 Wochen, war ' + (r.fertigTick / 96).toFixed(1));
});

pruefe('[N] Steuer für Metall und Kristall getrennt, je höchstens 40 %', () => {
  const { s, a } = zweiGalaxien();
  const g = s.galaxien.find((x) => x.id === a.galaxie); g.kommandant = a.id;
  S.setzeSteuer(s, a.id, 20, 'metall'); S.setzeSteuer(s, a.id, 5, 'kristall');
  assert.strictEqual(S.steuerSatz(g, 'metall'), 20); assert.strictEqual(S.steuerSatz(g, 'kristall'), 5);
  const e = S.einkommen(a, s);
  const brutto = (r) => e[r].mine + e[r].roboter + e[r].bonus;
  assert.strictEqual(e.metall.steuer, Math.floor(brutto('metall') * 0.20));
  assert.strictEqual(e.kristall.steuer, Math.floor(brutto('kristall') * 0.05));
  assert.throws(() => S.setzeSteuer(s, a.id, C.STEUER_MAX_PROZENT + 1, 'kristall'));
  g.steuer = 7; assert.strictEqual(S.steuerSatz(g, 'kristall'), 7, 'alter Spielstand mit einem Satz');
});

pruefe('[Nuter-Wunsch] Galaxie-Forum: nur Mitglieder lesen und schreiben', () => {
  const { s, a, b } = zweiGalaxien();
  const bereich = 'galaxie:' + a.galaxie;
  const th = S.forumThema(s, a.id, bereich, 'Verteidigung', 'Wer hat Patroklos?');
  S.forumAntwort(s, a.id, bereich, th.id, 'Ich baue welche.');
  assert.strictEqual(S.forum(s, a.id, bereich)[0].beitraege.length, 2);
  assert.throws(() => S.forum(s, b.id, bereich), /nur für Mitglieder/);
  assert.throws(() => S.forumThema(s, b.id, bereich, 'x', 'y'), /nur für Mitglieder/);
  assert.throws(() => S.forumThema(s, a.id, bereich, '', 'y'), /Titel/);
});


// Eine Galaxie mit n menschlichen Mitgliedern, ohne NPCs
function galaxieMit(n) {
  const s = S.neuesSpiel({ testspieler: n, npcs: 0, galaxien: 1, seed: 7, selten: false });
  return { s, ps: Object.values(s.spieler), g: s.galaxien[0] };
}

pruefe('[N] Kommandant: braucht eine Mehrheit, Selbstwahl erlaubt, jeder sieht die Stimmen', () => {
  const { s, ps, g } = galaxieMit(5);
  S.waehle(s, ps[0].id, ps[0].id);
  S.waehle(s, ps[1].id, ps[0].id);
  assert.strictEqual(g.kommandant, null); // 2 von 5: keine Mehrheit
  S.waehle(s, ps[2].id, ps[0].id);
  assert.strictEqual(g.kommandant, ps[0].id); // 3 von 5
  assert.strictEqual(g.stimmen[ps[1].id], ps[0].id);
  // Abwahl: zwei wechseln, ohne Mehrheit für jemand anderen → kein Kommandant
  S.waehle(s, ps[1].id, ps[3].id);
  assert.strictEqual(g.kommandant, null);
});

pruefe('[N] Kommandant: bei Gleichstand bleibt der bisherige, ohne bisherigen bleibt das Amt frei', () => {
  const { s, ps, g } = galaxieMit(6);
  for (const i of [0, 1, 2, 3]) S.waehle(s, ps[i].id, ps[0].id);
  assert.strictEqual(g.kommandant, ps[0].id);
  S.waehle(s, ps[3].id, ps[4].id); S.waehle(s, ps[4].id, ps[4].id); S.waehle(s, ps[5].id, ps[4].id);
  assert.strictEqual(g.kommandant, ps[0].id); // 3:3, der bisherige bleibt
  const { s: s2, ps: q, g: g2 } = galaxieMit(6);
  for (const i of [0, 1, 2]) S.waehle(s2, q[i].id, q[0].id);
  for (const i of [3, 4, 5]) S.waehle(s2, q[i].id, q[3].id);
  assert.strictEqual(g2.kommandant, null); // 3:3 ohne bisherigen
});

pruefe('[N] Kommandant: Inaktive blockieren nicht', () => {
  const { s, ps, g } = galaxieMit(5);
  S.waehle(s, ps[0].id, ps[0].id); S.waehle(s, ps[1].id, ps[0].id);
  assert.strictEqual(g.kommandant, null);
  S.setzeInaktiv(s, ps[3].id, true); S.setzeInaktiv(s, ps[4].id, true);
  assert.strictEqual(g.kommandant, ps[0].id); // 2 von 3 aktiven
});

pruefe('[N] Steuer 0–40 % nur durch den Kommandanten, fließt in die Galaxiekasse', () => {
  const { s, ps, g } = galaxieMit(1);
  const p = ps[0];
  assert.throws(() => S.setzeSteuer(s, p.id, 10), /Nur der Kommandant/);
  S.waehle(s, p.id, p.id);
  assert.throws(() => S.setzeSteuer(s, p.id, 41), /0 bis 40/);
  S.setzeSteuer(s, p.id, 10);
  const brutto = S.einkommen(p).metall.summe;
  const m0 = p.metall;
  S.tick(s);
  assert.strictEqual(g.kasse.metall, Math.floor(brutto * 0.1));
  assert.strictEqual(p.metall - m0, brutto - Math.floor(brutto * 0.1));
});

pruefe('[N] Troja baut nur der Kommandant aus der Galaxiekasse', () => {
  const { s, ps, g } = galaxieMit(2);
  S.waehle(s, ps[0].id, ps[0].id); S.waehle(s, ps[1].id, ps[0].id);
  g.kasse = { metall: C.EINHEITEN.troja.kosten.metall, kristall: C.EINHEITEN.troja.kosten.kristall };
  assert.throws(() => S.galaxieBaut(s, ps[1].id, 'troja', 1), /Nur der Kommandant/);
  assert.throws(() => S.galaxieBaut(s, ps[0].id, 'troja', 2), /Galaxiekasse/);
  S.galaxieBaut(s, ps[0].id, 'troja', 1);
  for (let i = 0; i < C.EINHEITEN.troja.bauzeit; i++) S.tick(s);
  assert.strictEqual(g.troja, 1);
});

pruefe('[N] Ausschluss: offene Abstimmung, nicht abstimmen = Nein, Mehrheit schließt aus', () => {
  const s = S.neuesSpiel({ testspieler: 5, npcs: 0, galaxien: 2, seed: 3 });
  // alle in Galaxie 1 legen
  const ps = Object.values(s.spieler);
  ps.forEach((p, i) => { p.galaxie = 1; p.platz = i + 1; });
  const ziel = ps[4];
  S.stimmeAusschluss(s, ps[0].id, ziel.id, true);
  const r = S.stimmeAusschluss(s, ps[1].id, ziel.id, true);
  assert.strictEqual(r.ausgeschlossen, false); // 2 von 4
  const r2 = S.stimmeAusschluss(s, ps[2].id, ziel.id, true);
  assert.strictEqual(r2.ausgeschlossen, true); // 3 von 4
  assert.strictEqual(ziel.galaxie, 2);
});

pruefe('[N] Forum: Daumen hoch/runter, nochmal klicken nimmt zurück', () => {
  const { s, ps } = galaxieMit(2);
  const bereich = 'galaxie:1';
  const th = S.forumThema(s, ps[0].id, bereich, 'Hallo', 'Text');
  S.forumBewerten(s, ps[1].id, bereich, th.id, 0, 1);
  S.forumBewerten(s, ps[0].id, bereich, th.id, 0, -1);
  assert.deepStrictEqual(Object.values(th.beitraege[0].daumen).sort(), [-1, 1]);
  S.forumBewerten(s, ps[1].id, bereich, th.id, 0, 1);
  assert.deepStrictEqual(Object.values(th.beitraege[0].daumen), [-1]);
});


pruefe('[N] Rückruf jederzeit, auch aus dem Orbit: kein weiterer Kampftick, volle Flugzeit zurück', () => {
  const { s, a, b } = zweiGalaxien();
  a.einheiten.autolykos = 100;
  const f = S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 100 });
  for (let i = 0; i < C.FLUG_ANGRIFF; i++) S.tick(s);
  assert.strictEqual(f.status, 'im_ziel');
  const n = s.berichte.length;
  S.rueckruf(s, a.id, f.id);
  assert.strictEqual(f.status, 'rueckflug');
  assert.strictEqual(f.rueckkehr, s.tick + C.FLUG_ANGRIFF);
  S.tick(s);
  assert.strictEqual(s.berichte.length, n);
  assert.throws(() => S.rueckruf(s, a.id, f.id), /schon auf dem Rückflug/);
});


pruefe('[N] Verteidigung: Dauer frei wählbar bis 24 Stunden', () => {
  const { s, a } = zweiGalaxien();
  const c = S.mitglieder(s, a.galaxie).find((p) => p.id !== a.id);
  a.einheiten.jason = 10;
  assert.throws(() => S.sendeFlotte(s, a.id, c.id, 'verteidigung', { jason: 5 }, false, 97), /24 Stunden/);
  const f = S.sendeFlotte(s, a.id, c.id, 'verteidigung', { jason: 5 }, false, 96);
  assert.strictEqual(f.opEnde - f.ankunft + 1, 96);
  for (let i = 0; i < C.FLUG_VERT_GALAXIE + 95; i++) S.tick(s); // letzter Tick im Ziel
  assert.strictEqual(f.status, 'im_ziel');
  S.tick(s);
  assert.strictEqual(f.status, 'rueckflug');
});


pruefe('[N] Briefe: schreiben, lesen, nur Empfänger und Absender sehen sie', () => {
  const { s, ps } = galaxieMit(3);
  const b = S.sendeBrief(s, ps[0].id, ps[1].id, 'Hallo', 'Brauchst du Hilfe?');
  assert.strictEqual(S.posteingang(s, ps[1].id).length, 1);
  assert.strictEqual(S.postausgang(s, ps[0].id).length, 1);
  assert.strictEqual(S.posteingang(s, ps[2].id).length, 0);
  assert.throws(() => S.briefLesen(s, ps[2].id, b.id), /nicht gefunden/);
  S.briefLesen(s, ps[1].id, b.id);
  assert.strictEqual(b.gelesen, true);
  assert.throws(() => S.sendeBrief(s, ps[0].id, ps[0].id, 'x', 'y'), /selbst/);
});

pruefe('[N] Chat: Alle, Galaxie und privat; fremde Kanäle gesperrt', () => {
  const s = S.neuesSpiel({ testspieler: 3, npcs: 0, galaxien: 2, seed: 3 });
  const [a, b, c] = Object.values(s.spieler);
  b.galaxie = a.galaxie; c.galaxie = a.galaxie === 1 ? 2 : 1;
  S.chatSchreiben(s, a.id, 'alle', 'Hallo alle');
  S.chatSchreiben(s, a.id, 'galaxie:' + a.galaxie, 'Hallo Galaxie');
  const pk = S.privatKanal(a.id, b.id);
  S.chatSchreiben(s, b.id, pk, 'Nur für dich');
  assert.strictEqual(S.chatLesen(s, c.id, 'alle').length, 1);
  assert.throws(() => S.chatLesen(s, c.id, 'galaxie:' + a.galaxie), /Kein Zugang/);
  assert.throws(() => S.chatLesen(s, c.id, pk), /Kein Zugang/);
  assert.strictEqual(S.chatLesen(s, a.id, pk)[0].text, 'Nur für dich');
  assert.deepStrictEqual(S.privatChats(s, a.id), [pk]);
});


pruefe('[N] Blockieren: keine Briefe, keine Privatchats, Chatnachrichten ausgeblendet', () => {
  const { s, ps } = galaxieMit(2);
  const [a, b] = ps;
  S.blockieren(s, a.id, b.id, true);
  assert.throws(() => S.sendeBrief(s, b.id, a.id, 'x', 'y'), /keine Nachrichten/);
  assert.throws(() => S.chatSchreiben(s, b.id, S.privatKanal(a.id, b.id), 'hi'), /keine Nachrichten/);
  S.chatSchreiben(s, b.id, 'alle', 'Hallo');
  assert.strictEqual(S.chatLesen(s, a.id, 'alle').length, 0);
  assert.strictEqual(S.chatLesen(s, b.id, 'alle').length, 1);
  S.sendeBrief(s, a.id, b.id, 'x', 'a darf b schreiben');
  S.blockieren(s, a.id, b.id, false);
  S.sendeBrief(s, b.id, a.id, 'x', 'wieder erlaubt');
});


pruefe('[Test] Galaxien mit NPCs auffüllen: jede Galaxie ist danach voll (8 Mitglieder)', () => {
  assert.strictEqual(C.GALAXIE_MAX_SPIELER, 8); // [N] höchstens 8 Spieler je Galaxie
  const s = S.neuesSpiel({ testspieler: 4, npcs: 0, galaxien: 5, seed: 11, auffuellen: C.GALAXIE_MAX_SPIELER, npcAlleEinheiten: true });
  for (const g of s.galaxien.filter((x) => !x.selten)) assert.strictEqual(S.mitglieder(s, g.id).length, C.GALAXIE_MAX_SPIELER);
  assert.strictEqual(Object.values(s.spieler).filter((p) => !p.npc).length, 4);
  // Mit "alle Einheiten" haben NPCs gleich Verteidigung gebaut
  assert.ok(Object.values(s.spieler).some((p) => p.npc && Object.values(p.einheiten).some((n) => n > 0)));
  // Nochmal auffüllen ändert nichts
  assert.strictEqual(S.auffuellen(s, C.GALAXIE_MAX_SPIELER), 0);
});


pruefe('[N-Test] Haupttestspieler ist per Testschalter immer Kommandant', () => {
  const s = S.neuesSpiel({ testspieler: 3, npcs: 0, galaxien: 1, seed: 5, testKommandant: true });
  const [a, b, c] = Object.values(s.spieler);
  assert.strictEqual(s.galaxien[0].kommandant, a.id);
  S.waehle(s, b.id, b.id); S.waehle(s, c.id, b.id); // Mehrheit für b
  assert.strictEqual(s.galaxien[0].kommandant, a.id);
  S.setzeTestKommandant(s, null); // Schalter aus: die Wahl zählt wieder
  assert.strictEqual(s.galaxien[0].kommandant, b.id);
});


pruefe('[N] Scan: Genauigkeit (V−B)/V, ab B ≥ V gescheitert, Gegner erfährt es', () => {
  assert.strictEqual(S.genauigkeit(2, 1), 0.5);
  assert.strictEqual(S.genauigkeit(20, 1000), 0);
  assert.strictEqual(S.genauigkeit(1, 1), 0);
  assert.strictEqual(S.genauigkeit(10, 0), 1);
  const { s, a, b } = zweiGalaxien();
  assert.throws(() => S.scanne(s, a.id, b.id, 'sektor'), /Verstärker/);
  S.baueAufklaerung(s, a.id, 'verstaerker', 10);
  b.blocker = 10;
  const k0 = a.kristall;
  const r = S.scanne(s, a.id, b.id, 'sektor');
  assert.strictEqual(r.erfolg, false);
  assert.strictEqual(k0 - a.kristall, C.SCAN_KOSTEN.sektor); // [GN] 2.000 Kristall
  assert.ok(b.nachrichten[0].text.includes('abgewehrt') && b.nachrichten[0].text.includes(a.name));
});

pruefe('[N] Scan: ohne Blocker exakt, Ergebnisse bleiben alle gespeichert', () => {
  const { s, a, b } = zweiGalaxien();
  S.baueAufklaerung(s, a.id, 'verstaerker', 5);
  a.tech.geschuetzscan = true; a.tech.einheitenscan_2 = true; // eine der "oder"-Wahlen
  b.einheiten.hektor = 123; b.einheiten.jason = 45;
  const g = S.scanne(s, a.id, b.id, 'geschuetz');
  assert.strictEqual(g.genauigkeit, 1);
  assert.strictEqual(g.daten.einheiten.hektor, 123);
  assert.strictEqual(g.daten.einheiten.jason, undefined); // Schiffe nicht im Geschützscan
  const e = S.scanne(s, a.id, b.id, 'einheiten');
  assert.strictEqual(e.daten.einheiten.jason, 45);
  S.scanne(s, a.id, b.id, 'einheiten');
  assert.strictEqual(s.scans[a.id][b.id].einheiten.length, 2);
  assert.strictEqual(S.letzterScan(s, a.id, b.id, 'geschuetz'), g);
  // [N] Teilen per Link: jeder mit dem Link kann den Scan sehen
  assert.strictEqual(S.scanNachId(s, g.id), g);
  assert.strictEqual(S.scanLink(g), '[scan:' + g.id + ']');
  // [N] Höchstens die letzten 10 je Scanart
  a.kristall = 1e9;
  for (let i = 0; i < 12; i++) S.scanne(s, a.id, b.id, 'einheiten');
  assert.strictEqual(s.scans[a.id][b.id].einheiten.length, 10);
});

pruefe('[N] Scan: Galaxie-Blocker zählen für alle Mitglieder gleich verteilt', () => {
  const { s, a, b } = zweiGalaxien();
  const g = S.galaxieVon(s, b);
  const n = S.mitglieder(s, g.id).length;
  g.blocker = n * 10;
  assert.strictEqual(S.blockerVon(s, b.id), 10);
  S.baueAufklaerung(s, a.id, 'verstaerker', 20);
  const r = S.scanne(s, a.id, b.id, 'sektor');
  assert.strictEqual(r.genauigkeit, 0.5);
});


pruefe('[N] Kampfberichte im Postfach: jeder Tick plus Abschlussbericht', () => {
  const { s, a, b } = zweiGalaxien();
  b.einheiten.herakles = 50;
  a.einheiten.odysseus = 100; a.einheiten.autolykos = 500;
  S.sendeFlotte(s, a.id, b.id, 'angriff', { odysseus: 100, autolykos: 500 });
  for (let i = 0; i < C.FLUG_ANGRIFF + C.OP_ANGRIFF; i++) S.tick(s);
  const ticks = s.berichte.filter((x) => x.ziel === b.id).length;
  for (const p of [a, b]) {
    const ein = S.posteingang(s, p.id);
    assert.strictEqual(ein.filter((x) => x.art === 'kampf').length, ticks);
    const ab = ein.filter((x) => x.art === 'abschluss');
    assert.strictEqual(ab.length, 1);
    assert.strictEqual(ab[0].abschluss.ticks, ticks);
  }
});


pruefe('[Lesart] Verstärker brauchen Sektorscan, Blocker die Optoelektrischen Störfelder', () => {
  const s = neu(false);
  const p = Object.values(s.spieler).find((x) => !x.npc);
  assert.throws(() => S.baueAufklaerung(s, p.id, 'verstaerker', 1), /Sektorscan/);
  assert.throws(() => S.baueAufklaerung(s, p.id, 'blocker', 1), /Störfelder/);
  p.tech.stoerfelder = true;
  S.baueAufklaerung(s, p.id, 'blocker', 3);
  assert.strictEqual(p.blocker, 3);
});

console.log('\nBonusgalaxien (Capture the Flag)');

// Zwei Galaxien mit je zwei Testspielern, alle freigeschaltet, je 100 Autolykos. Eine Bonusgalaxie ohne Wache.
function bonusSpiel(wache = false) {
  const s = S.neuesSpiel({ testspieler: 4, npcs: 0, galaxien: 2, seed: 3, selten: false });
  const ps = Object.values(s.spieler);
  ps.forEach((p, i) => { p.galaxie = i < 2 ? 1 : 2; S.allesFreischalten(s, p.id); p.einheiten.autolykos = 100; });
  const pid = S.seltenErscheinen(s, 0);
  if (!wache) for (const t of C.REIHENFOLGE) s.spieler[pid].einheiten[t] = 0;
  return { s, ps, pid, g: s.galaxien.find((x) => x.id === s.spieler[pid].selten) };
}
const tickeBis = (s, bed, max = 400) => { for (let i = 0; i < max && !bed(); i++) S.tick(s); };

pruefe('[N] Bonusgalaxie: bleibt 24 Std offen; Auftauchen nur als blinkender Hinweis, keine Nachricht', () => {
  const { s, g } = bonusSpiel();
  assert.ok(!s.briefe.some((b) => /aufgetaucht/.test(b.betreff)));
  assert.strictEqual(g.offenBis - g.erschienen, 96);
  assert.strictEqual(C.SELTEN_OFFEN, 96);
});

pruefe('[N] Ohne Eroberung verschwindet sie nach 24 Std; Flotten dorthin kehren um', () => {
  const { s, ps, pid, g } = bonusSpiel();
  s.tick = g.offenBis - 5;
  const f = S.sendeFlotte(s, ps[0].id, pid, 'angriff', { autolykos: 10 });
  tickeBis(s, () => g.weg);
  assert.strictEqual(s.tick, g.offenBis);
  assert.ok(s.spieler[pid].weg);
  assert.strictEqual(s.flotten.find((x) => x.id === f.id).status, 'rueckflug');
  assert.throws(() => S.sendeFlotte(s, ps[1].id, pid, 'angriff', { autolykos: 10 }), /verschwunden/);
});

pruefe('[N] Halten: 8 Ticks ohne Gegner im Orbit; an Bonusgalaxien bleiben Angreifer länger (eine Flotte reicht) → Bonus 24 Std', () => {
  const { s, ps, pid, g } = bonusSpiel();
  assert.strictEqual(C.SELTEN_HALTEN, 8);
  const f = S.sendeFlotte(s, ps[0].id, pid, 'angriff', { autolykos: 10 });
  assert.strictEqual(f.opEnde - f.ankunft + 1, C.OP_ANGRIFF_SELTEN);
  assert.ok(C.OP_ANGRIFF_SELTEN > C.SELTEN_HALTEN && C.OP_ANGRIFF === 6);
  tickeBis(s, () => f.status === 'im_ziel');
  const an = s.tick;
  tickeBis(s, () => g.besitzer.length > 0);
  assert.strictEqual(s.tick - an + 1, 8);
  assert.deepStrictEqual(g.besitzer, [1]);
  const b = S.aktiveBoni(s, 1);
  assert.strictEqual(b.length, 1);
  assert.strictEqual(b[0].typ, g.bonus);
  assert.strictEqual(b[0].bis - b[0].von, 96);
  assert.strictEqual(S.aktiveBoni(s, 2).length, 0);
  assert.ok(s.flotten.every((x) => x.status === 'rueckflug')); // Erobernde Flotten fliegen heim
  assert.throws(() => S.sendeFlotte(s, ps[1].id, pid, 'angriff', { autolykos: 10 }), /hält/);
});

pruefe('[N] Halten unterbrochen: verlassen alle Angreifer den Orbit, beginnt der Zähler neu', () => {
  const { s, ps, pid, g } = bonusSpiel();
  const f = S.sendeFlotte(s, ps[0].id, pid, 'angriff', { autolykos: 10 });
  tickeBis(s, () => f.status === 'im_ziel');
  S.tick(s); S.tick(s);
  assert.ok(g.halten.ticks >= 2);
  S.rueckruf(s, ps[0].id, f.id);
  S.tick(s);
  assert.strictEqual(g.halten, null);
  assert.deepStrictEqual(g.besitzer, []);
});

pruefe('[N] Zähler steht, solange am Posten gekämpft wird (Wache da)', () => {
  const { s, ps, pid, g } = bonusSpiel();
  const f = S.sendeFlotte(s, ps[0].id, pid, 'angriff', { autolykos: 10 });
  tickeBis(s, () => f.status === 'im_ziel');
  s.spieler[pid].einheiten.hektor = 5;
  const vorher = g.halten.ticks;
  S.eroberungPruefen(s, pid); S.eroberungPruefen(s, pid);
  assert.strictEqual(g.halten.ticks, vorher);
  s.spieler[pid].einheiten.hektor = 0;
  S.eroberungPruefen(s, pid);
  assert.strictEqual(g.halten.ticks, vorher + 1);
});

// Flotten bleiben im Test länger im Orbit, damit das Halten ohne Ablösung geht.
function haltenMit(s, pid, ids) {
  const fl = ids.map((id) => S.sendeFlotte(s, id, pid, 'angriff', { autolykos: 10 }));
  const g = s.galaxien.find((x) => x.id === s.spieler[pid].selten);
  const alt = JSON.stringify(g.besitzer);
  tickeBis(s, () => JSON.stringify(g.besitzer) !== alt);
}

pruefe('[N] Spieler aus mehreren Galaxien erobern gemeinsam → alle Galaxien bekommen den Bonus', () => {
  const { s, ps, pid, g } = bonusSpiel();
  haltenMit(s, pid, [ps[0].id, ps[2].id]);
  assert.deepStrictEqual(g.besitzer, [1, 2]);
  assert.strictEqual(S.aktiveBoni(s, 1).length, 1);
  assert.strictEqual(S.aktiveBoni(s, 2).length, 1);
});

pruefe('[N] Wiedereroberung: Zähler beginnt für die neuen Halter bei 0; [Lesart] alter Bonus endet', () => {
  const { s, ps, pid, g } = bonusSpiel();
  haltenMit(s, pid, [ps[0].id]);
  const t1 = g.seit;
  tickeBis(s, () => !s.flotten.length);
  haltenMit(s, pid, [ps[2].id]);
  assert.deepStrictEqual(g.besitzer, [2]);
  assert.ok(g.seit > t1);
  assert.strictEqual(S.aktiveBoni(s, 1).length, 0);
  assert.strictEqual(S.aktiveBoni(s, 2)[0].bis, g.seit + 96);
  assert.strictEqual(S.seltenEnde(g), g.seit + 96); // 24 Std nach der letzten Eroberung
  tickeBis(s, () => g.weg, 200);
  assert.strictEqual(s.tick, g.seit + 96);
  assert.strictEqual(S.aktiveBoni(s, 2).length, 0);
});

pruefe('[N] 1 % Chance: dauerhafter Bonus bleibt auch nach dem Verschwinden', () => {
  assert.strictEqual(C.SELTEN_DAUERHAFT_CHANCE, 0.01);
  const alt = C.SELTEN_DAUERHAFT_CHANCE;
  C.SELTEN_DAUERHAFT_CHANCE = 1;
  try {
    const { s, ps, pid, g } = bonusSpiel();
    haltenMit(s, pid, [ps[0].id]);
    tickeBis(s, () => g.weg, 200);
    const b = S.aktiveBoni(s, 1);
    assert.strictEqual(b.length, 1);
    assert.strictEqual(b[0].bis, null);
  } finally { C.SELTEN_DAUERHAFT_CHANCE = alt; }
});

pruefe('[N] Bonus wirkt: mehr Produktion, kürzere Flüge, billigere Roboter', () => {
  const { s, ps } = bonusSpiel();
  const p = ps[0];
  p.roboter.metall = 50; p.roboter.kristall = 50;
  const ohne = { e: S.einkommen(p, s), f: S.flugzeit(s, p.id, 'angriff', false), r: S.roboterPreis(s, p.id) };
  const g1 = s.galaxien.find((x) => x.id === 1);
  g1.boni = ['produktion', 'flugzeit', 'roboterpreis'].map((typ) => ({ typ, quelle: 999, von: 0, bis: s.tick + 10 }));
  const mit = S.einkommen(p, s);
  assert.ok(mit.metall.bonus > 0 && mit.metall.summe > ohne.e.metall.summe);
  assert.strictEqual(S.flugzeit(s, p.id, 'angriff', false), Math.round(C.FLUG_ANGRIFF * 0.9));
  assert.ok(ohne.f > S.flugzeit(s, p.id, 'angriff', false));
  assert.ok(JSON.stringify(S.roboterPreis(s, p.id)) !== JSON.stringify(ohne.r));
});

pruefe('[N] Posten bauen nur Kommandant und ernannte Vertreter der Halter; [Lesart] aus der Galaxiekasse', () => {
  const { s, ps, pid } = bonusSpiel();
  const g1 = s.galaxien.find((x) => x.id === 1);
  g1.kommandant = ps[0].id;
  g1.kasse = { metall: 1e9, kristall: 1e9 };
  assert.throws(() => S.postenBauen(s, ps[0].id, pid, 'hektor', 1), /hält/);
  haltenMit(s, pid, [ps[0].id]);
  assert.strictEqual(S.postenBauen(s, ps[0].id, pid, 'hektor', 10), 10);
  assert.strictEqual(s.spieler[pid].einheiten.hektor, 10);
  assert.ok(g1.kasse.metall < 1e9);
  assert.throws(() => S.postenBauen(s, ps[1].id, pid, 'hektor', 1), /Kommandant/);
  assert.throws(() => S.ernenneVertreter(s, ps[1].id, ps[0].id), /Kommandant/);
  S.ernenneVertreter(s, ps[0].id, ps[1].id);
  assert.strictEqual(S.postenBauen(s, ps[1].id, pid, 'achilles', 2), 2);
  assert.throws(() => S.postenBauen(s, ps[0].id, pid, 'autolykos', 1), /Geschütze/);
  assert.throws(() => S.sendeFlotte(s, ps[2].id, pid, 'verteidigung', { autolykos: 1 }), /Halter/); // [Lesart]
});

pruefe('[N] Häufigkeit: etwa 1 Bonusgalaxie pro Tag je 10 Galaxien', () => {
  const s = S.neuesSpiel({ testspieler: 1, npcs: 0, galaxien: 10, seed: 9, selten: false });
  for (let i = 0; i < 96 * 100; i++) { s.tick++; S.seltenTick(s); }
  const n = s.galaxien.filter((g) => g.selten).length;
  assert.ok(n >= 75 && n <= 125, 'erschienen: ' + n); // erwartet 100 in 100 Tagen
});

console.log('\nArtefakte und Flottenkommandant');

// Ein Angriff bis zum Ende: Angreifer (Galaxie 1) gegen Ziel (Galaxie 2) mit Helfer
function kampfSpiel() {
  const s = S.neuesSpiel({ testspieler: 4, npcs: 0, galaxien: 2, seed: 5, selten: false });
  const ps = Object.values(s.spieler);
  ps.forEach((p, i) => { p.galaxie = i < 2 ? 1 : 2; S.allesFreischalten(s, p.id); });
  ps[0].einheiten.odysseus = 200; ps[0].einheiten.autolykos = 300;
  ps[2].einheiten.hektor = 50;
  ps[3].einheiten.jason = 50;
  return { s, ps };
}
function angriffBisEnde(s, a, z, helfer) {
  if (helfer) S.sendeFlotte(s, helfer.id, z.id, 'verteidigung', { jason: 50 }, true);
  const f = S.sendeFlotte(s, a.id, z.id, 'angriff', { odysseus: 200, autolykos: 300 }, true);
  for (let i = 0; i < 80 && s.flotten.some((x) => x.id === f.id && x.status !== 'rueckflug'); i++) S.tick(s);
  return f;
}

pruefe('[N] Artefakte: nach Kämpfen gefunden, dauerhaft beim Finder, Angreifer wie Verteidiger', () => {
  assert.deepStrictEqual(C.ARTEFAKT_STUFEN.map((x) => x.name), ['Gewöhnlich', 'Ungewöhnlich', 'Selten', 'Episch', 'Super selten']);
  const alt = C.ARTEFAKT_CHANCE; C.ARTEFAKT_CHANCE = 1;
  try {
    const { s, ps } = kampfSpiel();
    angriffBisEnde(s, ps[0], ps[2], ps[3]);
    for (const p of [ps[0], ps[2], ps[3]]) assert.strictEqual((p.artefakte || []).length, 1, p.name);
    assert.ok(!(ps[1].artefakte || []).length); // nicht beteiligt
    assert.ok(s.briefe.some((b) => b.an === ps[0].id && /Artefakt gefunden/.test(b.betreff)));
  } finally { C.ARTEFAKT_CHANCE = alt; }
});

pruefe('[N] Artefakte: Seltenheit nach Gewicht, Wirkung steigt mit der Seltenheit und zählt im Bonus', () => {
  const ws = C.ARTEFAKT_STUFEN.map((x) => x.wert);
  for (let i = 1; i < ws.length; i++) assert.ok(ws[i] > ws[i - 1]);
  const alt = C.ARTEFAKT_CHANCE; C.ARTEFAKT_CHANCE = 1;
  try {
    const { s, ps } = kampfSpiel();
    const n = [0, 0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) n[S.artefaktWurf(s, ps[0], 'Test').stufe]++;
    assert.ok(n[0] > n[1] && n[1] > n[2] && n[2] > n[3] && n[3] > n[4] && n[4] > 0, n.join(','));
    const p = ps[1];
    p.artefakte = [{ id: 'x', typ: 'flugzeit', stufe: 4, tick: 0, wo: '' }, { id: 'y', typ: 'flugzeit', stufe: 0, tick: 0, wo: '' }];
    assert.ok(Math.abs(S.bonusWert(s, p, 'flugzeit') - 0.11) < 1e-9);
    assert.strictEqual(S.flugzeit(s, p.id, 'angriff', false), Math.round(C.FLUG_ANGRIFF * 0.89));
  } finally { C.ARTEFAKT_CHANCE = alt; }
});

pruefe('[N] Flottenkommandant: Erfahrung aus Angriff und Verteidigung, mehr bei Sieg und gemeinsam', () => {
  const { s, ps } = kampfSpiel();
  angriffBisEnde(s, ps[0], ps[2], ps[3]);
  const xa = S.kommandeurInfo(ps[0]).xp, xz = S.kommandeurInfo(ps[2]).xp, xh = S.kommandeurInfo(ps[3]).xp;
  assert.ok(xa > 0 && xz > 0 && xh > 0);
  assert.strictEqual(xz, xh);
  const X = C.KOMMANDEUR_XP;
  // Verteidiger waren zu zweit → Faktor gemeinsam
  assert.ok(xz === Math.round((X.kampf) * X.gemeinsam) || xz === Math.round((X.kampf + X.sieg) * X.gemeinsam));
  // Sieger bekommt den Siegesbonus
  assert.ok(xa === X.kampf + X.sieg ? xz === Math.round(X.kampf * X.gemeinsam) : xz === Math.round((X.kampf + X.sieg) * X.gemeinsam));
});

pruefe('[N] Flottenkommandant: je Level ein Punkt, drei Zweige, nicht alles erreichbar', () => {
  const { s, ps } = kampfSpiel();
  const p = ps[0];
  assert.deepStrictEqual(Object.keys(C.KOMMANDEUR_ZWEIGE), ['angriff', 'verteidigung', 'wirtschaft']);
  assert.throws(() => S.faehigkeitLernen(s, p.id, 'angriff', 'feuerkraft'), /Kein freier/);
  S.erfahrungGeben(s, p, 10 ** 9, 'Test');
  const info = S.kommandeurInfo(p);
  assert.strictEqual(info.level, C.KOMMANDEUR_MAX_LEVEL);
  const alle = Object.values(C.KOMMANDEUR_ZWEIGE).reduce((a, z) => a + Object.values(z.faehigkeiten).reduce((b, f) => b + f.max, 0), 0);
  assert.ok(alle > info.level, 'es darf nicht für alles reichen');
  for (let i = 0; i < 5; i++) S.faehigkeitLernen(s, p.id, 'angriff', 'feuerkraft');
  assert.throws(() => S.faehigkeitLernen(s, p.id, 'angriff', 'feuerkraft'), /höchsten Stufe/);
  const ohne = S.einkommen(p, s).metall.summe;
  for (let i = 0; i < 5; i++) S.faehigkeitLernen(s, p.id, 'wirtschaft', 'produktion');
  assert.ok(S.einkommen(p, s).metall.summe > ohne);
  for (let i = 0; i < 5; i++) S.faehigkeitLernen(s, p.id, 'verteidigung', 'geschuetze');
  assert.strictEqual(S.kommandeurInfo(p).frei, 0);
  assert.throws(() => S.faehigkeitLernen(s, p.id, 'angriff', 'kapern'), /Kein freier/);
});

pruefe('[N] Flottenkommandant: Feuerkraft wirkt im Kampf (mehr Abschüsse)', () => {
  const g = (staerke) => K.kampftick(C, { phase: 'voll', angreifer: [{ id: 'a', einheiten: { jason: 1000 }, staerke }], verteidiger: [{ id: 'v', einheiten: { achilles: 100000 } }] });
  const ohne = Object.values(g(1).verlusteVerteidiger[0]).reduce((a, b) => a + b, 0);
  const mit = Object.values(g(1.1).verlusteVerteidiger[0]).reduce((a, b) => a + b, 0);
  assert.ok(mit > ohne, mit + ' > ' + ohne);
  const gs = (sg) => K.kampftick(C, { phase: 'voll', angreifer: [{ id: 'a', einheiten: { autolykos: 100000 } }], verteidiger: [{ id: 'v', einheiten: { hektor: 1000 }, staerkeGeschuetz: sg }] });
  assert.ok(Object.values(gs(1.1).verlusteAngreifer[0]).reduce((a, b) => a + b, 0) > Object.values(gs(1).verlusteAngreifer[0]).reduce((a, b) => a + b, 0));
});

console.log('\nAllianzen, Gebäude, Aufbauhilfe');

// 3 Galaxien je 2 Testspieler; Testspieler 1 jeder Galaxie ist Kommandant
function allianzSpiel() {
  const s = S.neuesSpiel({ testspieler: 6, npcs: 0, galaxien: 3, seed: 8, selten: false });
  const ps = Object.values(s.spieler);
  ps.forEach((p, i) => { p.galaxie = Math.floor(i / 2) + 1; S.allesFreischalten(s, p.id); });
  for (const g of s.galaxien) { const m = S.mitglieder(s, g.id); S.waehle(s, m[0].id, m[0].id); S.waehle(s, m[1].id, m[0].id); }
  return { s, ps, g: (n) => s.galaxien.find((x) => x.id === n) };
}

pruefe('[N] Allianz gründen und beitreten: jedes Galaxiemitglied stimmt ab, Mehrheit entscheidet', () => {
  const { s, ps, g } = allianzSpiel();
  assert.strictEqual(S.allianzGruendenStimme(s, ps[0].id, 'Nordlicht', 'NL').ergebnis, 'offen'); // 1 von 2 reicht nicht
  const r = S.allianzGruendenStimme(s, ps[1].id, 'Nordlicht', 'NL');
  assert.strictEqual(r.ergebnis, 'gegruendet');
  const a = r.allianz;
  assert.deepStrictEqual(a.galaxien, [1]);
  assert.strictEqual(a.kommandant, ps[0].id); // [Lesart] Kommandant der Gründergalaxie
  assert.throws(() => S.allianzEinladen(s, ps[1].id, 2), /Allianzchefs/);
  S.allianzEinladen(s, ps[0].id, 2);
  S.beitrittStimme(s, ps[2].id, a.id);
  assert.strictEqual(S.beitrittStimme(s, ps[3].id, a.id).ergebnis, 'beigetreten');
  assert.deepStrictEqual(a.galaxien, [1, 2]);
  assert.strictEqual(g(2).allianz, a.id);
  assert.throws(() => S.beitrittStimme(s, ps[4].id, a.id), /keine Einladung/); // Galaxie 3 nicht eingeladen
});

pruefe('[N] Allianz: höchstens 6 Galaxien, 3 Chefs (1 + 2 Vertreter), Wahl nur durch Galaxiekommandanten', () => {
  assert.strictEqual(C.ALLIANZ_MAX_GALAXIEN, 6);
  const { s, ps } = allianzSpiel();
  const a = S.allianzAnlegen(s, 'Test', 'TT', [1, 2, 3], ps[0].id);
  assert.throws(() => S.allianzWaehlen(s, ps[1].id, ps[1].id), /Galaxiekommandanten/);
  S.allianzWaehlen(s, ps[2].id, ps[4].id);
  assert.strictEqual(a.kommandant, ps[0].id); // 1 von 3 Stimmen reicht nicht
  S.allianzWaehlen(s, ps[4].id, ps[4].id);
  assert.strictEqual(a.kommandant, ps[4].id); // 2 von 3 Kommandanten
  S.allianzVertreter(s, ps[4].id, ps[0].id); S.allianzVertreter(s, ps[4].id, ps[2].id);
  assert.throws(() => S.allianzVertreter(s, ps[4].id, ps[3].id), /Höchstens 2/);
  assert.ok(S.istAllianzChef(s, ps[2].id) && !S.istAllianzChef(s, ps[3].id));
  for (let i = 4; i <= 9; i++) s.galaxien.push({ id: i, name: 'Galaxie ' + i, troja: 0 });
  for (let i = 4; i <= 6; i++) S.allianzEinladen(s, ps[4].id, i);
  assert.throws(() => S.allianzEinladen(s, ps[4].id, 7), /Höchstens 6/);
});

pruefe('[N] Allianzsteuer geht von den Galaxiesteuern ab; Galaxiekasse bleibt daneben bestehen', () => {
  const { s, ps, g } = allianzSpiel();
  const a = S.allianzAnlegen(s, 'Test', 'TT', [1], ps[0].id);
  S.setzeSteuer(s, ps[0].id, 20);
  S.allianzSteuer(s, ps[0].id, 25);
  assert.throws(() => S.allianzSteuer(s, ps[0].id, 41), /0 bis 40/);
  const e = S.einkommen(ps[0], s), e2 = S.einkommen(ps[1], s);
  const steuer = e.metall.steuer + e2.metall.steuer;
  S.tick(s);
  const erwartetA = Math.floor(e.metall.steuer * 0.25) + Math.floor(e2.metall.steuer * 0.25);
  assert.strictEqual(a.kasse.metall, erwartetA);
  assert.strictEqual(g(1).kasse.metall, steuer - erwartetA);
  assert.ok(g(1).kasse.metall > 0 && a.kasse.metall > 0);
});

pruefe('[N/GN] Galaxiegebäude: Kommandant baut aus der Galaxiekasse, schrittweise, Kommandozentrale schützt 1 % je Stufe', () => {
  const { s, ps, g } = allianzSpiel();
  g(1).kasse = { metall: 1e8, kristall: 1e8 };
  assert.throws(() => S.galaxieGebaeudeBauen(s, ps[1].id, 'kommandozentrale'), /Kommandant/);
  assert.throws(() => S.galaxieGebaeudeBauen(s, ps[0].id, 'taktikzentrum'), /Erst Kommandozentrale/);
  const b = S.galaxieGebaeudeBauen(s, ps[0].id, 'kommandozentrale');
  assert.throws(() => S.galaxieGebaeudeBauen(s, ps[0].id, 'relaisstation'), /schon gebaut/);
  for (let i = 0; i < C.GALAXIE_GEBAEUDE.kommandozentrale.bauzeit; i++) S.tick(s);
  assert.strictEqual(S.gebaeudeStufe(g(1), 'kommandozentrale'), 1);
  assert.strictEqual(b.fertig, C.GALAXIE_GEBAEUDE.kommandozentrale.bauzeit);
  g(1).gebaeude.kommandozentrale = 10;
  assert.strictEqual(S.roboterSchutzProzent(s, ps[0]), 10);
  assert.throws(() => S.galaxieGebaeudeBauen(s, ps[0].id, 'kommandozentrale'), /fertig ausgebaut/);
  // Kapern: 10 % von 1000 zusätzlich geschützt
  const r = (schutz) => K.kampftick(C, { phase: 'voll', angreifer: [{ id: 'a', einheiten: { autolykos: 5000 } }], verteidiger: [{ id: 'v', einheiten: {} }], roboter: { metall: 500, kristall: 500 }, schutzProzent: schutz });
  const ohne = r(0).gekapert, mit = r(10).gekapert;
  assert.ok(mit.metall + mit.kristall <= Math.max(0, 1000 - C.GESCHUETZTE_ROBOTER - 100));
  assert.ok(ohne.metall + ohne.kristall >= mit.metall + mit.kristall);
  // Relaisstation: Rundbrief an die ganze Galaxie
  assert.throws(() => S.galaxieRundbrief(s, ps[1].id, 'Hallo', 'Text'), /Relaisstation/);
  g(1).gebaeude.relaisstation = 1;
  assert.strictEqual(S.galaxieRundbrief(s, ps[1].id, 'Hallo', 'Text'), 1);
});

pruefe('[N/GN] Allianzgebäude: Chefs bauen aus der Allianzkasse; Kommunikationsnetzwerk → Rundbrief, komplexes → Forum und Chat', () => {
  const { s, ps } = allianzSpiel();
  const a = S.allianzAnlegen(s, 'Test', 'TT', [1, 2], ps[0].id);
  a.kasse = { metall: 1e8, kristall: 1e8 };
  assert.throws(() => S.allianzGebaeudeBauen(s, ps[1].id, 'kommunikation'), /Allianzchefs/);
  assert.throws(() => S.allianzGebaeudeBauen(s, ps[0].id, 'kommunikation_komplex'), /Erst/);
  assert.throws(() => S.allianzRundbrief(s, ps[0].id, 'x', 'y'), /Kommunikationsnetzwerk/);
  S.allianzGebaeudeBauen(s, ps[0].id, 'kommunikation');
  for (let i = 0; i < C.ALLIANZ_GEBAEUDE.kommunikation.bauzeit; i++) S.tick(s);
  assert.strictEqual(S.allianzRundbrief(s, ps[0].id, 'Hallo', 'Alle her'), 3);
  assert.throws(() => S.chatSchreiben(s, ps[2].id, 'allianz:' + a.id, 'hi'), /Kein Zugang/);
  a.gebaeude.kommunikation_komplex = 1;
  S.chatSchreiben(s, ps[2].id, 'allianz:' + a.id, 'hi');
  S.forumThema(s, ps[3].id, 'allianz:' + a.id, 'Plan', 'Text');
  assert.throws(() => S.chatSchreiben(s, ps[4].id, 'allianz:' + a.id, 'hi'), /Kein Zugang/); // Galaxie 3 nicht dabei
});

pruefe('[N] Kampfbericht einreichen: letzte Zeile 80 % Galaxiekasse + 20 % Allianzkasse; Kassenchef gibt frei; Empfänger hebt ab', () => {
  const { s, ps, g } = allianzSpiel();
  const a = S.allianzAnlegen(s, 'Test', 'TT', [2], ps[2].id);
  const opfer = ps[2];
  opfer.einheiten.hektor = 100;
  ps[0].einheiten.jason = 0; ps[0].einheiten.odysseus = 500; ps[0].einheiten.autolykos = 10;
  const f = S.sendeFlotte(s, ps[0].id, opfer.id, 'angriff', { odysseus: 500, autolykos: 10 }, true);
  for (let i = 0; i < 40 && s.flotten.some((x) => x.id === f.id && x.status !== 'rueckflug'); i++) S.tick(s);
  const ids = s.berichte.filter((b) => b.ziel === opfer.id).map((b) => b.id);
  const r = S.aufbauhilfeRechnung(s, opfer.id, ids);
  const v = r.verluste.hektor || 0;
  assert.ok(v > 0, 'Hektor verloren');
  assert.strictEqual(r.galaxie.metall, Math.floor(v * C.EINHEITEN.hektor.kosten.metall * 0.8));
  assert.strictEqual(r.allianz.metall, Math.floor(v * C.EINHEITEN.hektor.kosten.metall * 0.2));
  // [N] Nur der Angegriffene darf einreichen
  const rA = S.aufbauhilfeRechnung(s, ps[0].id, ids);
  assert.strictEqual(rA.galaxie, null, 'Angreifer bekommt nichts aus der Galaxiekasse');
  const an = S.kbEinreichen(s, opfer.id, ids);
  assert.throws(() => S.kbEinreichen(s, opfer.id, ids), /schon eingereicht/);
  // Kassenchef: Kommandant, bis einer ernannt ist [Lesart]; dann der ernannte
  S.kassenchefErnennen(s, ps[2].id, 'galaxie', ps[3].id);
  assert.throws(() => S.antragEntscheiden(s, ps[2].id, an.id, 'galaxie', true), /Kassenchef/);
  assert.strictEqual(S.antraegeFuer(s, ps[3].id).length, 1);
  S.antragEntscheiden(s, ps[3].id, an.id, 'galaxie', true);
  S.antragEntscheiden(s, ps[2].id, an.id, 'allianz', false);
  assert.throws(() => S.antragAbheben(s, opfer.id, an.id, 'allianz', true), /Noch nicht freigegeben/);
  g(2).kasse = { metall: 0, kristall: 0 };
  assert.throws(() => S.antragAbheben(s, opfer.id, an.id, 'galaxie', true), /nicht genug/);
  g(2).kasse = { metall: 1e9, kristall: 1e9 };
  const vorher = opfer.metall;
  S.antragAbheben(s, opfer.id, an.id, 'galaxie', true);
  assert.strictEqual(opfer.metall - vorher, r.galaxie.metall);
  assert.strictEqual(an.galaxie.status, 'abgehoben');
  assert.strictEqual(an.allianz.status, 'abgelehnt');
});

pruefe('[N] Kampfbericht zeigt Gewinn: Trümmer je Empfänger, Ehre, Sieger, Erfahrung und Artefakte', () => {
  const { s, ps } = allianzSpiel();
  const opfer = ps[2];
  opfer.einheiten.hektor = 300;
  ps[0].einheiten.odysseus = 100; ps[0].einheiten.autolykos = 10;
  const f = S.sendeFlotte(s, ps[0].id, opfer.id, 'angriff', { odysseus: 100, autolykos: 10 }, true);
  for (let i = 0; i < 40 && s.flotten.some((x) => x.id === f.id); i++) S.tick(s);
  const teile = s.berichte.filter((b) => b.ziel === opfer.id);
  const tr = teile.reduce((a, b) => a + ((b.gewinn[opfer.id] || {}).truemmer || { metall: 0 }).metall, 0);
  assert.ok(tr > 0, 'Trümmer beim Angegriffenen');
  assert.ok(teile.some((b) => (b.gewinn[opfer.id] || {}).ehre > 0), 'Ehre');
  const ende = teile.find((b) => b.ende);
  assert.ok(ende && ende.ende[opfer.id].xp > 0 && ende.ende[ps[0].id].xp > 0 && ['angreifer', 'verteidiger'].includes(ende.sieger[f.id]));
  assert.ok(teile.every((b) => b.angreifer.every((x) => x.besitzer === ps[0].id)));
});

console.log('\nSpielerinfos per Scan');
function sichtSpiel() {
  const s = S.neuesSpiel({ testspieler: 3, npcs: 0, galaxien: 2, seed: 5, selten: false });
  const ps = Object.values(s.spieler);
  ps.forEach((p, i) => { p.galaxie = i < 2 ? 1 : 2; S.allesFreischalten(s, p.id); for (const k of ['einheitenscan', 'geschuetzscan', 'militaerscan', 'nachrichtenscan']) p.tech[k] = true; p.verstaerker = 100; p.kristall = 1e6; });
  return { s, ps };
}
pruefe('[N] Auch die eigene Galaxie ist verschwommen, bis die Gebäude stehen; [Lesart] welches Gebäude was zeigt', () => {
  const { s, ps } = sichtSpiel();
  assert.ok(S.offenSichtbar(s, ps[0].id, ps[0].id, 'sektor'));
  for (const t of ['sektor', 'einheiten', 'geschuetz', 'militaer', 'nachrichten']) assert.ok(!S.offenSichtbar(s, ps[0].id, ps[1].id, t));
  const g = s.galaxien.find((x) => x.id === 1);
  g.gebaeude = { taktikzentrum: 1 };
  assert.ok(S.offenSichtbar(s, ps[0].id, ps[1].id, 'militaer'));
  assert.ok(!S.offenSichtbar(s, ps[0].id, ps[1].id, 'einheiten'));
  g.gebaeude = { taktikzentrum: 1, fuehrungssystem: 1 };
  assert.ok(S.offenSichtbar(s, ps[0].id, ps[1].id, 'einheiten') && S.offenSichtbar(s, ps[0].id, ps[1].id, 'geschuetz'));
  assert.ok(!S.offenSichtbar(s, ps[0].id, ps[1].id, 'sektor'));
  assert.ok(!S.offenSichtbar(s, ps[0].id, ps[2].id, 'militaer'));
  assert.deepStrictEqual(S.bekannteScans(s, ps[0].id, ps[2].id), {});
});
pruefe('[N] Nach eigenem Scan ist die Scanart bekannt', () => {
  const { s, ps } = sichtSpiel();
  S.scanne(s, ps[0].id, ps[2].id, 'sektor');
  const k = S.bekannteScans(s, ps[0].id, ps[2].id);
  assert.ok(k.sektor && k.sektor.quelle === 'eigen');
  assert.ok(!k.einheiten);
});
pruefe('[N] Geteilten Scan einfügen macht ihn für mich sichtbar; Unsinn wird abgelehnt', () => {
  const { s, ps } = sichtSpiel();
  const b = S.scanne(s, ps[1].id, ps[2].id, 'einheiten');
  assert.ok(!S.bekannteScans(s, ps[0].id, ps[2].id).einheiten);
  S.scanEinfuegen(s, ps[0].id, 'schau mal [scan:' + b.id + ']');
  assert.strictEqual(S.bekannteScans(s, ps[0].id, ps[2].id).einheiten.quelle, 'eingefuegt');
  assert.throws(() => S.scanEinfuegen(s, ps[0].id, 'hallo'), /kein Scan-Link/);
  assert.throws(() => S.scanEinfuegen(s, ps[0].id, '[scan:sc999999]'), /nicht mehr/);
});
pruefe('[GN] Mit der Interstellaren Datenbank zählen die Scans der Galaxiemitglieder', () => {
  const { s, ps } = sichtSpiel();
  S.scanne(s, ps[1].id, ps[2].id, 'geschuetz');
  assert.ok(!S.bekannteScans(s, ps[0].id, ps[2].id).geschuetz);
  s.galaxien.find((g) => g.id === 1).gebaeude = { datenbank: 1 };
  assert.strictEqual(S.bekannteScans(s, ps[0].id, ps[2].id).geschuetz.quelle, 'datenbank');
});

pruefe('[N Punkt 12] Verteidigungsgrenze 1/12 entfällt in der eigenen Allianz', () => {
  const { s, a, b } = zweiGalaxien();
  a.tech.marineakademie = true; a.einheiten.jason = 100;
  a.roboter.metall = 1e6; b.roboter = { metall: 10, kristall: 10 };
  b.einheiten = Object.fromEntries(Object.keys(b.einheiten).map((t) => [t, 0]));
  assert.ok(S.punkte(s, b.id) < S.punkte(s, a.id) / 12, 'Ziel unter 1/12');
  assert.throws(() => S.sendeFlotte(s, a.id, b.id, 'verteidigung', { jason: 10 }), /Verteidigungsgrenze/);
  S.allianzAnlegen(s, 'Test', 'TT', [a.galaxie, b.galaxie], a.id);
  S.sendeFlotte(s, a.id, b.id, 'verteidigung', { jason: 10 });
  assert.ok(s.flotten.some((f) => f.besitzer === a.id && f.ziel === b.id));
});
pruefe('[N] Voll laufendes Spiel: Vorlauf mit Automatik, du spielst danach selbst', () => {
  const SIMU = require('../spiel/simulation.js');
  const s = S.neuesSpiel({ seed: 11, galaxien: 5, npcs: 0, auffuellen: C.GALAXIE_MAX_SPIELER, npcAlleEinheiten: true, testKommandant: true, testAngriffe: true, testAllianz: true });
  SIMU.vorlauf(s, 4);
  assert.strictEqual(s.tick, 4 * 96);
  const ich = Object.values(s.spieler).find((p) => !p.npc);
  assert.ok(Object.values(ich.tech).filter(Boolean).length > 5, 'hat gebaut und geforscht');
  assert.ok(Object.values(s.spieler).filter((p) => !p.npc).every((p) => S.punkte(s, p.id) > 0));
  assert.ok(s.berichte.length > 0, 'es wurde gekämpft');
  assert.ok(s.briefe.every((b) => b.gelesen || b.tick >= s.tick - 96), 'alte Briefe gelesen');
  // danach: ich spiele selbst, die Automatik lässt meinen Spieler in Ruhe
  ich.konstruktion = null; ich.forschung = null; const m = ich.metall;
  SIMU.schritt(s, ich.id);
  assert.ok(!ich.konstruktion && !ich.forschung, 'meine Bauplätze bleiben leer');
  assert.ok(ich.metall >= m, 'mein Geld wird nicht ausgegeben');
});
pruefe('[N] Voll laufendes Spiel: nach dem ganzen Vorlauf hat jeder Testspieler Schiffe', () => {
  const SIMU = require('../spiel/simulation.js');
  const s = S.neuesSpiel({ seed: 12345, galaxien: 5, npcs: 0, auffuellen: C.GALAXIE_MAX_SPIELER, npcAlleEinheiten: true, testKommandant: true, testAngriffe: true, testAllianz: true });
  SIMU.vorlauf(s);
  for (const p of Object.values(s.spieler).filter((x) => !x.npc)) {
    const daheim = C.SCHIFFE.filter((t) => !C.EINHEITEN[t].geschuetz).reduce((a, t) => a + (p.einheiten[t] || 0), 0);
    const weg = [...s.flotten, ...(s.expeditionen || [])].filter((f) => f.besitzer === p.id).length;
    assert.ok(daheim > 0 || weg > 0, p.name + ' hat keine Schiffe');
  }
});
pruefe('[N] Testwerkzeuge: jede Situation lässt sich auf Klick erzeugen und das Spiel läuft weiter', () => {
  const SZ = require('../spiel/szenarien.js'), SIMU = require('../spiel/simulation.js');
  const s = S.neuesSpiel({ seed: 3, galaxien: 5, npcs: 0, auffuellen: C.GALAXIE_MAX_SPIELER, npcAlleEinheiten: true, testKommandant: true, testAngriffe: true, testAllianz: true });
  SIMU.vorlauf(s, 2);
  const ich = Object.values(s.spieler).find((p) => !p.npc).id;
  const vorher = s.briefe.length;
  for (const sz of SZ.SZENARIEN) {
    const text = SZ.ausloesen(s, ich, sz.key);
    assert.ok(typeof text === 'string' && text.length > 5, sz.key);
  }
  assert.ok(s.flotten.filter((f) => f.ziel === ich && f.auftrag === 'angriff').length >= 4, 'Angriffe auf mich');
  assert.ok(S.sabotageGegen(s, ich).length >= 1, 'Sabotage wirkt');
  assert.ok((s.spieler[ich].artefakte || []).length >= 1, 'Artefakt');
  assert.ok(S.bauquests(s, ich).some((q) => q.status === 'abholbar'), 'Bauquest abholbar');
  assert.ok(S.planeFuer(s, ich).length >= 1, 'Einsatzplan');
  assert.ok(s.briefe.length > vorher);
  for (let i = 0; i < 40; i++) SIMU.schritt(s, ich);
  assert.ok(s.berichte.some((b) => b.tick >= s.tick - 40), 'Kämpfe ausgetragen');
});
pruefe('[N] Sternentor auch nach „alles fertig“ oder mit altem Spielstand', () => {
  const { s, a } = zweiGalaxien();
  S.allesFreischalten(s, a.id);
  assert.ok(a.tech.metallmine && !a.sternentor);
  for (let i = 0; i <= C.STERNENTOR_FUND_TICKS[1] + 1; i++) S.tick(s);
  assert.ok(a.sternentor, 'Sternentor gefunden');
  assert.ok(s.briefe.some((b) => b.an === a.id && /Sternentor/.test(b.betreff)));
});
pruefe('[N] Fremde Anflüge und Verteidiger nur mit Militärscan sichtbar', () => {
  const { s, a, b } = zweiGalaxien();
  const c = Object.values(s.spieler).find((p) => !p.npc && p.galaxie !== a.galaxie && p.galaxie !== b.galaxie) || Object.values(s.spieler).find((p) => p.npc && p.galaxie !== a.galaxie && p.galaxie !== b.galaxie);
  a.einheiten.autolykos = 50;
  const f = S.sendeFlotte(s, a.id, b.id, 'angriff', { autolykos: 50 }, true);
  assert.ok(S.flotteSichtbar(s, a.id, f) && S.flotteSichtbar(s, b.id, f), 'Besitzer und Ziel sehen sie');
  assert.ok(!S.flotteSichtbar(s, c.id, f), 'ohne Scan verborgen');
  c.tech.militaerscan = true; c.tech.sektorscan = true; c.verstaerker = 1e6; c.kristall = 1e7; c.metall = 1e7;
  S.tick(s);
  S.scanne(s, c.id, b.id, 'militaer');
  assert.ok(S.flotteSichtbar(s, c.id, f), 'mit Militärscan des Ziels sichtbar');
  // Nachrichtenscan des Ziels reicht auch
  const d = Object.values(s.spieler).find((p) => p.id !== c.id && p.galaxie !== a.galaxie && p.galaxie !== b.galaxie);
  assert.ok(!S.flotteSichtbar(s, d.id, f));
  d.tech.nachrichtenscan = true; d.tech.sektorscan = true; d.verstaerker = 1e6; d.kristall = 1e7; d.metall = 1e7;
  S.scanne(s, d.id, b.id, 'nachrichten');
  assert.ok(S.flotteSichtbar(s, d.id, f), 'mit Nachrichtenscan des Ziels sichtbar');
});
pruefe('[N] Allianz-Lagezentrum zeigt Anflüge bei den anderen Galaxien der Allianz', () => {
  const { s, a, b } = zweiGalaxien();
  const c = Object.values(s.spieler).find((p) => p.galaxie !== a.galaxie && p.galaxie !== b.galaxie);
  c.einheiten.autolykos = 50;
  const f = S.sendeFlotte(s, c.id, b.id, 'angriff', { autolykos: 50 }, true);
  const al = S.allianzAnlegen(s, 'Test', 'TT', [a.galaxie, b.galaxie], a.id);
  assert.ok(!S.flotteSichtbar(s, a.id, f), 'ohne Lagezentrum verborgen');
  al.gebaeude = { lagezentrum: 1 };
  assert.ok(S.flotteSichtbar(s, a.id, f), 'mit Lagezentrum sichtbar');
});
pruefe('[N] Verteidigungsrechner: Angreifer laut Scan, Vorschlag reicht, ohne Scan unbekannt', () => {
  const { s, a, b } = zweiGalaxien();
  // c ist in b's Galaxie und will b verteidigen
  const c = Object.values(s.spieler).find((p) => p.galaxie === b.galaxie && p.id !== b.id && !p.selten);
  a.einheiten.odysseus = 300; a.einheiten.autolykos = 400;
  b.einheiten = Object.fromEntries(Object.keys(b.einheiten).map((t) => [t, 0]));
  c.einheiten.jason = 3000; c.einheiten.patroklos = 1000; c.einheiten.leonidas = 300;
  s.galaxien.find((g) => g.id === b.galaxie).gebaeude = { operationszentrale: 1 };
  S.sendeFlotte(s, a.id, b.id, 'angriff', { odysseus: 300, autolykos: 400 }, true);
  S.tick(s);
  const r0 = S.verteidigungsRechnung(s, c.id, b.id);
  assert.strictEqual(r0.angriffe, 1);
  assert.strictEqual(r0.unbekannt.length, 1, 'ohne Scan unbekannt');
  // Militärscan des Ziels nach dem Start
  c.tech.militaerscan = true; c.verstaerker = 1e6; c.kristall = 1e7;
  S.scanne(s, c.id, b.id, 'militaer');
  const r = S.verteidigungsRechnung(s, c.id, b.id);
  assert.strictEqual(r.bekannt.length, 1);
  assert.ok(r.ohne > 0, 'ohne Hilfe gehen Roboter verloren');
  assert.ok(r.vorschlag && Object.keys(r.vorschlag).length, 'Vorschlag');
  const ziel = S.verteidigungsRechnung(s, c.id, b.id);
  assert.deepStrictEqual(ziel.vorschlag, r.vorschlag);
  assert.ok(r.rechtzeitig);
  // Wer zu spät kommt, kämpft erst ab seiner Ankunft mit: mit allen Schiffen wird es nicht besser
  const f = s.flotten.find((x) => x.besitzer === a.id);
  f.ankunft = s.tick + 1; S.tick(s); S.scanne(s, c.id, b.id, 'militaer');
  const spaet = S.verteidigungsRechnung(s, c.id, b.id);
  assert.strictEqual(spaet.rechtzeitig, false); assert.strictEqual(spaet.bekannt.length, 1, JSON.stringify(spaet.unbekannt));
  assert.ok(spaet.mitAllen >= r.mitAllen, 'zu spät hilft nicht mehr als rechtzeitig');
});
console.log('\n' + ok + ' bestanden, ' + fail + ' fehlgeschlagen.');
process.exit(fail ? 1 : 0);
