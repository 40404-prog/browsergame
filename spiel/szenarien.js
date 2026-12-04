/*
 * Testwerkzeuge: Situationen auf Klick [N] (Nuter, 04.12.2026):
 * „brauche bessere Testwerkzeuge, einfach wo ich auf Klick mehr Situationen erzeugen kann“.
 * Jede Situation baut auf dem laufenden Spiel auf und nutzt die normalen Spielregeln (Flotten, Kampf, Briefe).
 * Nur Testbetrieb: hier darf getrickst werden (Schiffe schenken, Ankunftszeit verkürzen, Zufall erzwingen).
 * [Lesart] Wahl der Situationen und alle Zahlen hier sind Vorschläge, damit man schnell testen kann.
 */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./config.js') : root.CONFIG;
  const S = node ? require('./spiel.js') : root.SPIEL;
  const TECH = node ? require('./techbaum.js') : root.TECH;
  const E = C.EINHEITEN, B = TECH.BAUM;

  const ANKUNFT_IN = 4; // [PLATZHALTER] Angriffe kommen in 4 Ticks (1 Std) an
  const MIN_WERT = 300000; // [PLATZHALTER] Mindeststärke einer Testflotte (Rohstoffwert)

  function fehler(text) { const e = new Error(text); e.spielFehler = true; throw e; }
  let z = 1;
  const zufall = () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296; };
  const wahl = (liste) => liste[Math.floor(zufall() * liste.length)];
  const wertVon = (e) => Object.entries(e || {}).reduce((a, [t, n]) => a + n * S.kosten(t), 0);
  const kampfTypen = () => C.SCHIFFE.filter((t) => !E[t].nurGalaxie && !E[t].einzeln && !['ikarus', 'ajax', 'agamemnon'].includes(t));
  const normal = (s) => Object.values(s.spieler).filter((q) => !q.selten && !q.weg);
  const fremde = (s, gid) => normal(s).filter((q) => q.galaxie !== gid);

  // Schiffe im Wert „wert“ schenken (drei zufällige Typen) und zurückgeben, was geschenkt wurde.
  function ruesten(sp, wert) {
    const typen = kampfTypen(), e = {};
    for (let i = 0; i < 3; i++) {
      const t = wahl(typen), n = Math.max(1, Math.floor(wert / 3 / S.kosten(t)));
      e[t] = (e[t] || 0) + n;
      sp.einheiten[t] = (sp.einheiten[t] || 0) + n;
    }
    return e;
  }
  // Flotte so umbiegen, dass sie in „ankunftIn“ Ticks ankommt (wie die Test-Angriffswellen).
  function ankunftSetzen(s, f, ankunftIn) {
    const vor = f.ankunft - (s.tick + ankunftIn);
    f.start -= vor; f.ankunft -= vor; f.opEnde -= vor;
    return f;
  }
  function staerke(s, id) { return Math.max(MIN_WERT, wertVon(s.spieler[id].einheiten)); }
  // n Angreifer aus fremden Galaxien greifen „ziel“ gleichzeitig an.
  function angriff(s, zielId, n, ankunftIn, ausGalaxie) {
    const ziel = s.spieler[zielId];
    let kand = fremde(s, ziel.galaxie);
    if (ausGalaxie) kand = kand.filter((q) => q.galaxie === ausGalaxie);
    const gal = ausGalaxie || wahl([...new Set(kand.map((q) => q.galaxie))]);
    // erst Leute aus einer Galaxie (sieht aus wie ein echter gemeinsamer Angriff), dann alle anderen
    const reihe = [...kand.filter((q) => q.galaxie === gal).sort(() => zufall() - 0.5), ...kand.filter((q) => q.galaxie !== gal).sort(() => zufall() - 0.5)];
    const wert = staerke(s, zielId) * 0.8 / n;
    const leute = [], flotten = [];
    for (const q of reihe) {
      if (leute.length >= n) break;
      const e = ruesten(q, wert);
      try { flotten.push(ankunftSetzen(s, S.sendeFlotte(s, q.id, zielId, 'angriff', e, true), ankunftIn ?? ANKUNFT_IN)); leute.push(q); }
      catch (x) { if (!x.spielFehler) throw x; }
    }
    if (!leute.length) fehler('Gerade kann niemand angreifen (alle Flotten unterwegs).');
    return { leute, flotten };
  }
  const namen = (l) => l.map((q) => q.name).join(', ');

  const SZENARIEN = [
    { key: 'angriff', gruppe: 'Kampf', name: 'Ich werde angegriffen', text: 'Ein Gegner aus einer anderen Galaxie greift dich an. Ankunft in 1 Std.',
      los(s, ich) { const r = angriff(s, ich, 1); return r.leute[0].name + ' greift dich an. Ankunft in ' + ANKUNFT_IN + ' Ticks.'; } },
    { key: 'angriff3', gruppe: 'Kampf', name: 'Mehrere greifen mich an', text: 'Drei Gegner kommen im selben Tick an.',
      los(s, ich) { const r = angriff(s, ich, 3); return namen(r.leute) + ' greifen gemeinsam an. Ankunft in ' + ANKUNFT_IN + ' Ticks.'; } },
    { key: 'mitglied', gruppe: 'Kampf', name: 'Galaxiemitglied wird angegriffen', text: 'Jemand aus deiner Galaxie wird angegriffen. Du kannst verteidigen.',
      los(s, ich) {
        const sp = s.spieler[ich];
        const opfer = normal(s).filter((q) => q.galaxie === sp.galaxie && q.id !== ich);
        if (!opfer.length) fehler('In deiner Galaxie ist sonst niemand.');
        // so, dass eine Verteidigung aus der Galaxie noch rechtzeitig ankommt (Flug + 4 Ticks)
        const t = S.flugzeit(s, ich, 'verteidigung', true) + 4;
        const o = wahl(opfer), r = angriff(s, o.id, 2, t);
        const sicht = S.gebaeudeWirkt(s, s.galaxien.find((g) => g.id === sp.galaxie), 'operationszentrale') ? '' : ' Sehen kannst du das nur mit der Operationszentrale (Gebäude & Kasse).';
        return namen(r.leute) + ' greifen ' + o.name + ' an. Ankunft in ' + t + ' Ticks: Zeit zum Verteidigen (dein Flug dauert ' + (t - 4) + ' Ticks).' + sicht;
      } },
    { key: 'gemeinsam', gruppe: 'Kampf', name: 'Gemeinsamer Angriff läuft', text: 'Ein Einsatzplan gegen ein fremdes Ziel, deine Galaxie fliegt schon mit. Du kannst zusagen.',
      los(s, ich) {
        const sp = s.spieler[ich];
        const ziele = fremde(s, sp.galaxie);
        const ziel = wahl(ziele);
        const ankunft = s.tick + S.flugzeit(s, ich, 'angriff', false) + 4;
        const mensch = normal(s).find((q) => q.galaxie === sp.galaxie && !q.npc && q.id !== ich);
        const plan = S.planAnlegen(s, mensch ? mensch.id : ich, { art: 'angriff', ziel: ziel.id, ankunft, bereich: 'galaxie:' + sp.galaxie, notiz: 'Testsituation: alle zusammen!' });
        const mit = normal(s).filter((q) => q.galaxie === sp.galaxie && q.id !== ich && !s.flotten.some((f) => f.besitzer === q.id)).slice(0, 3);
        for (const q of mit) { try { ankunftSetzen(s, S.sendeFlotte(s, q.id, ziel.id, 'angriff', ruesten(q, staerke(s, ziel.id) / 3), true), ankunft - s.tick); } catch (x) { if (!x.spielFehler) throw x; } }
        if (!C.SCHIFFE.some((t) => sp.einheiten[t] > 0)) ruesten(sp, staerke(s, ziel.id) / 3);
        return 'Einsatzplan gegen ' + ziel.name + ', Ankunft Tick ' + ankunft + '. ' + (mit.length ? namen(mit) + ' fliegen schon. ' : '') + 'Zusagen unter Flotten → Einsatzplaner.' + (plan ? '' : '');
      } },
    { key: 'grossangriff', gruppe: 'Kampf', name: 'Großangriff auf meine Galaxie', text: 'Zwei fremde Galaxien greifen dich und zwei Mitglieder gleichzeitig an (so ähnlich wie ein Allianzkrieg).',
      los(s, ich) {
        const sp = s.spieler[ich];
        const opfer = [sp, ...normal(s).filter((q) => q.galaxie === sp.galaxie && q.id !== ich).slice(0, 2)];
        let n = 0;
        for (const o of opfer) n += angriff(s, o.id, 2, 6).flotten.length;
        return n + ' Flotten greifen ' + namen(opfer) + ' an. Ankunft in 6 Ticks.';
      } },
    { key: 'bonus', gruppe: 'Welt', name: 'Bonusgalaxie taucht auf', text: 'Eine neue Bonusgalaxie erscheint und kann erobert werden.',
      los(s) { S.seltenErscheinen(s); const g = s.galaxien[s.galaxien.length - 1]; return 'Bonusgalaxie „' + g.name + '“ ist aufgetaucht.'; } },
    { key: 'fundort', gruppe: 'Welt', name: 'Umkämpfter Fundort', text: 'Ein Fundort mit Schiffen, ein Gegner ist schon unterwegs. Fliegst du gleich los, kommt ihr gleichzeitig an.',
      los(s, ich) {
        const sp = s.spieler[ich];
        if (!sp.sternentor) { sp.sternentor = { gefunden: s.tick }; sp.expTeams = sp.expTeams || 1; }
        const typ = wahl(kampfTypen());
        const fo = { id: 'fo' + s.naechsteId++, name: 'Wrackfeld ' + ((s.fundorte || []).length + 1), ziel: 'mittel', schiffe: { [typ]: Math.max(1, Math.floor(C.EXP_ZIELE.mittel.wert * C.FUNDORT_WERT_FAKTOR / S.kosten(typ))) }, finder: ich, seit: s.tick, bis: s.tick + C.FUNDORT_OFFEN, weg: false };
        (s.fundorte = s.fundorte || []).push(fo);
        const g = wahl(fremde(s, sp.galaxie).filter((q) => !q.npc).concat(fremde(s, sp.galaxie).filter((q) => q.npc)).slice(0, 3));
        // [Lesart] Für den Test darf auch ein NPC zum Fundort fliegen; er bekommt dafür kurz ein Sternentor.
        const vorher = g.sternentor; g.sternentor = g.sternentor || { gefunden: s.tick };
        S.fundortAnfliegen(s, g.id, fo.id, ruesten(g, Math.max(MIN_WERT / 2, wertVon(sp.einheiten) * 0.3)));
        if (!vorher && g.npc) delete g.sternentor;
        if (!C.SCHIFFE.some((t) => sp.einheiten[t] > 0)) ruesten(sp, MIN_WERT / 2);
        return fo.name + ' (' + E[typ].name + ') ist offen. ' + g.name + ' fliegt schon hin. Flotten → Expeditionen.';
      } },
    { key: 'sternentor', gruppe: 'Welt', name: 'Sternentor finden', text: 'Du findest sofort das Sternentor (sonst kurz nach der ersten Metallmine).',
      los(s, ich) {
        const sp = s.spieler[ich];
        if (sp.sternentor) return 'Du hast das Sternentor schon (gefunden Tick ' + sp.sternentor.gefunden + '). Flotten → Expeditionen.';
        sp.sternentorFund = s.tick + 1;
        return 'Beim nächsten Tick findest du das Sternentor. Danach: Flotten → Expeditionen.';
      } },
    { key: 'sabotage', gruppe: 'Aufklärung', name: 'Sabotage gegen mich', text: 'Ein fremder Spieler legt deine Metallmine lahm.',
      los(s, ich) {
        const sp = s.spieler[ich];
        let taeter = fremde(s, sp.galaxie).find((q) => !q.npc);
        if (!taeter) fehler('Es gibt keinen Testspieler in einer anderen Galaxie (unter Testwerkzeuge „+1 Testspieler“).');
        const art = S.sabotageAktiv(s, sp, 'mine') ? 'scanner' : 'mine';
        for (let i = 0; i < 30; i++) {
          taeter.metall += 1e6; taeter.kristall += 1e6; taeter.sabotageZuletzt = null;
          const r = S.sabotieren(s, taeter.id, art, ich, 'metall');
          if (r.erfolg) return 'Sabotage „' + C.SABOTAGE[art].name + '“ wirkt jetzt bei dir. Aufklärung → Sabotage.';
        }
        fehler('Die Sabotage ist 30-mal gescheitert. Nochmal klicken.');
      } },
    { key: 'artefakt', gruppe: 'Aufklärung', name: 'Artefakt gefunden', text: 'Du findest sofort ein zufälliges Artefakt.',
      los(s, ich) {
        const alt = C.ARTEFAKT_CHANCE; C.ARTEFAKT_CHANCE = 1;
        try { const a = S.artefaktWurf(s, s.spieler[ich], 'im Testwerkzeug'); return 'Artefakt gefunden: ' + C.ARTEFAKT_NAMEN[a.typ] + ' (' + C.ARTEFAKT_STUFEN[a.stufe].name + ').'; }
        finally { C.ARTEFAKT_CHANCE = alt; }
      } },
    { key: 'scan', gruppe: 'Aufklärung', name: 'Scanergebnis da', text: 'Ein Sektor- und Einheitenscan eines Gegners liegt vor (ohne dass du die Scans erforschen musst).',
      los(s, ich) {
        const sp = s.spieler[ich], ziel = wahl(fremde(s, sp.galaxie));
        const tech = { ...sp.tech }, v = sp.verstaerker;
        for (const k of ['sektorscan', 'einheitenscan']) sp.tech[k] = true;
        sp.verstaerker = Math.max(v || 0, 50); sp.kristall += 1e5;
        try { for (const art of ['sektor', 'einheiten']) S.scanne(s, ich, ziel.id, art); }
        finally { sp.tech = tech; sp.verstaerker = v; }
        return 'Scans von ' + ziel.name + ' liegen vor. Aufklärung → Scannen.';
      } },
    { key: 'bauquest', gruppe: 'Planet', name: 'Bauquest abholbar', text: 'Die nächste offene Bauquest ist sofort erfüllt.',
      los(s, ich) {
        const sp = s.spieler[ich];
        const q = S.bauquests(s, ich).find((x) => x.status === 'offen');
        if (!q) fehler('Alle Bauquests sind schon erfüllt.');
        const d = C.BAUQUESTS.find((x) => x.id === q.id);
        const geben = (t, n) => { sp.einheiten[t] = (sp.einheiten[t] || 0) + n; sp.gebaut = sp.gebaut || {}; sp.gebaut[t] = (sp.gebaut[t] || 0) + n; };
        if (d.art === 'einheit') geben(d.typ, d.anzahl);
        else if (d.art === 'alle') for (const t of d.liste) { if (!(sp.gebaut || {})[t]) geben(t, 1); }
        else sp.tech[d.key] = true;
        S.bauquestsPruefen(s, sp);
        return 'Bauquest „' + d.name + '“ ist abholbar (bei Konstruktion oder Einheiten bauen).';
      } },
  ];

  function ausloesen(s, ich, key) {
    const sz = SZENARIEN.find((x) => x.key === key);
    if (!sz) fehler('Unbekannte Situation.');
    z = (s.tick * 7919 + s.naechsteId) >>> 0 || 1;
    return sz.los(s, ich);
  }

  const SZ = { SZENARIEN, ausloesen };
  if (node) module.exports = SZ;
  else root.SZENARIEN = SZ;
})(typeof window !== 'undefined' ? window : globalThis);
