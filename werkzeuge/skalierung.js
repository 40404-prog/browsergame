/*
 * Skalierungswerkzeug [N] (Nuter, 04.12.2026): „es muss so skaliert sein, dass man nach 5 Wochen alles fertig haben kann“.
 * Start: node werkzeuge/skalierung.js
 *
 * Simuliert EINEN aktiv spielenden Spieler mit der echten Spiellogik (spiel/spiel.js), Tick für Tick.
 * [Lesart] Annahmen für „normales aktives Spielen“ (offen sichtbar, damit man sie prüfen kann):
 *  - Beide Bauplätze (Konstruktion und Forschung) laufen immer, sobald genug Rohstoffe da sind.
 *  - Gewählt wird jeweils das billigste Gebäude bzw. die billigste Forschung, die gerade möglich ist.
 *    Bei „oder“-Gruppen das erste in der Liste. Abgeschaltete Teile („aus“) zählen nicht.
 *  - Roboter werden gekauft, wenn sie sich innerhalb von ROBOTER_AMORTISATION Ticks bezahlt machen,
 *    und nur mit Rohstoffen, die über der Rücklage für die nächsten Aufträge liegen. Höchstens bis zur Ehre-Grenze.
 *  - Bauquest-Belohnungen werden sofort abgeholt. Keine Steuern, keine Kämpfe, keine Expeditionen,
 *    keine Bonusgalaxien (also eher vorsichtig gerechnet).
 *  - Ziel: „alles fertig“ = alle Gebäude und Forschungen, die man mit den gewählten „oder“ haben kann.
 */
const C = require('../spiel/config.js');
const TECH = require('../spiel/techbaum.js');
const S = require('../spiel/spiel.js');

const ROBOTER_AMORTISATION = 96 * 2; // [Lesart] 2 Tage
const ZIEL_TICKS = 96 * 35; // 5 Wochen

function simuliere(opt = {}) {
  if (opt.kosten) TECH.kostenSetzen(opt.kosten);
  const B = TECH.BAUM;
  const s = S.neuesSpiel({ testspieler: 1, npcs: 0, galaxien: 1, seed: opt.seed || 7 });
  s.testAngriffe = false;
  const sp = Object.values(s.spieler).find((p) => !p.npc);
  const id = sp.id;
  const preis = (k) => B[k].kosten.metall + B[k].kosten.kristall;
  const slotArt = { konstruktion: 'gebaeude', forschung: 'forschung' };
  const alle = Object.keys(B).filter((k) => B[k].art !== 'einheit');
  // erreichbar: nicht aus, nicht durch ein gewähltes „oder“ ausgeschlossen, Voraussetzungen erreichbar
  const erreichbar = (k) => { const st = S.techStatus(sp, k); return st !== 'aus' && st !== 'ausgeschlossen' && B[k].braucht.every((x) => B[x].art === 'einheit' || erreichbar(x)); };
  const offen = () => alle.filter((k) => ['moeglich', 'gesperrt', 'laeuft', 'geplant'].includes(S.techStatus(sp, k)) && erreichbar(k));
  const max = opt.maxTicks || 96 * 120;
  const meilen = {};
  for (let t = 0; t < max; t++) {
    // Bauquests abholen
    for (const q of S.bauquests(s, id)) if (q.status === 'abholbar') S.bauquestAbholen(s, id, q.id);
    // Bauplätze füllen
    const naechste = {};
    for (const slot of ['konstruktion', 'forschung']) {
      const kand = alle.filter((k) => B[k].art === slotArt[slot] && S.techStatus(sp, k) === 'moeglich').sort((a, b) => preis(a) - preis(b));
      if (!kand.length) continue;
      naechste[slot] = kand[0];
      if (!sp[slot] && sp.metall >= B[kand[0]].kosten.metall && sp.kristall >= B[kand[0]].kosten.kristall) { S.starteTech(s, id, kand[0]); naechste[slot] = null; }
    }
    // Roboter mit dem Überschuss
    if (S.erfuellt(sp, 'extraktoren')) {
      const ruecklage = { metall: 0, kristall: 0 };
      for (const k of Object.values(naechste)) if (k) { ruecklage.metall += B[k].kosten.metall; ruecklage.kristall += B[k].kosten.kristall; }
      for (let i = 0; i < 200; i++) {
        const n = sp.roboter.metall + sp.roboter.kristall;
        if (n >= C.EHRE_AB_ROBOTER) break;
        const p = S.roboterPreis(s, id);
        if (p > ROBOTER_AMORTISATION * C.ERTRAG_JE_ROBOTER) break;
        // Roboter kosten Metall [PLATZHALTER „in Metall“]; abwechselnd Sorte, die weniger hat
        if (sp.metall - p < ruecklage.metall) break;
        const sorte = sp.roboter.metall <= sp.roboter.kristall ? 'metall' : 'kristall';
        try { S.kaufeRoboter(s, id, sorte, 1); } catch (e) { break; }
      }
    }
    S.tick(s);
    const rest = offen();
    for (const k of ['metallmine', 'automatische_metallmine', 'extraktoren', 'nanofabriken', 'maktol_werften']) if (meilen[k] == null && S.erfuellt(sp, k)) meilen[k] = s.tick;
    if (!rest.length) return { fertigTick: s.tick, tage: s.tick / 96, roboter: sp.roboter.metall + sp.roboter.kristall, meilen };
  }
  return { fertigTick: null, tage: null, rest: offen(), roboter: sp.roboter.metall + sp.roboter.kristall, meilen };
}

if (require.main === module) {
  const k0 = { ...TECH.KOSTEN_STUFE };
  const r = simuliere();
  console.log('Kosten je Stufe:', JSON.stringify(k0));
  console.log('Alles fertig nach', r.fertigTick, 'Ticks =', r.tage && r.tage.toFixed(1), 'Tagen (Ziel: höchstens', ZIEL_TICKS / 96, 'Tage). Roboter:', r.roboter);
  console.log('Meilensteine (Tag):', Object.fromEntries(Object.entries(r.meilen).map(([k, v]) => [k, (v / 96).toFixed(1)])));
  if (!r.fertigTick) console.log('Offen:', r.rest.join(', '));
}
module.exports = { simuliere, ZIEL_TICKS, ROBOTER_AMORTISATION };
