/* Spieloberfläche im Browser. Keine Spielregeln hier, nur Anzeige und Knöpfe. */
(function () {
  const C = window.CONFIG, S = window.SPIEL, K = window.KAMPF, E = C.EINHEITEN, T = window.TECH.BAUM;
  const SPEICHER = 'browsergame-prototyp-stand';

  let s = laden();
  const ersterBesuch = !s || s.version !== 2;
  const gespeichert = ersterBesuch ? null : { tick: s.tick };
  // [N] Zwei Startarten: frisch von vorne oder ein schon laufendes Testspiel.
  const START = {
    vorne: () => S.neuesSpiel({ seed: Date.now(), galaxien: 5, npcs: 0, auffuellen: C.GALAXIE_MAX_SPIELER, ohneVorsprung: true }),
    // [N] „voll laufendes simuliertes Spiel“: die Runde läuft schon einige Tage, alle Testspieler haben mit der Automatik gespielt.
    laufend: () => window.SIMULATION.vorlauf(S.neuesSpiel({ seed: Date.now(), galaxien: 5, npcs: 0, auffuellen: C.GALAXIE_MAX_SPIELER, npcAlleEinheiten: true, testKommandant: true, testAngriffe: true, testAllianz: true })),
  };
  if (ersterBesuch) s = START.laufend();
  if (!ersterBesuch && !s.seltenZaehler) S.seltenAnlegen(s); // alte Spielstände bekommen eine Bonusgalaxie
  let ich = Object.values(s.spieler).find((p) => !p.npc).id;
  let reiter = 'meinegalaxie'; // [N] gleich ins laufende Spiel
  let tempo = 0;
  let galAnsicht = null;
  let suchText = '';
  let vorschauHtml = '';
  let annahmen = {}; // [N] selbst eingetragene Werte für die Kampfvorschau, je Ziel
  let forumThema = null;
  let forumBereich = 'galaxie';
  let forumEdit = '';
  const forumKey = () => { const p = s.spieler[ich]; if (forumBereich === 'allianz') { const a = S.allianzVonSpieler(s, p); return a ? 'allianz:' + a.id : 'galaxie:' + p.galaxie; } return 'galaxie:' + p.galaxie; };
  let briefAnsicht = 'alle';
  let briefFilter = 'alle';
  const briefWahl = new Set();
  let scanAnsicht = null;
  let aufSchaetzung = 0;
  let chatOffen = false;
  let chatKanal = 'alle';
  let uhr = null;
  let rechner = { a: {}, v: {}, phase: 'voll', roboter: 1000, ergebnis: null };

  // ---------------- Hilfen ----------------
  const zahl = (n) => Math.floor(n).toLocaleString('de-DE');
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function spielzeit(t) {
    const min = t * C.TICK_MINUTEN;
    const tag = Math.floor(min / 1440) + 1;
    const h = Math.floor((min % 1440) / 60), m = min % 60;
    return 'Tag ' + tag + ', ' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }
  // Ticks als Spielzeit lesbar machen (1 Tick = 15 Minuten)
  function dauer(ticks) {
    const min = ticks * C.TICK_MINUTEN;
    const h = Math.floor(min / 60), m = min % 60;
    if (!h) return m + ' Min';
    return h + ' Std' + (m ? ' ' + m + ' Min' : '');
  }
  const tickText = (n) => n + (n === 1 ? ' Tick' : ' Ticks') + ' (' + dauer(n) + ')';
  function fortschritt(start, ende) {
    const p = Math.max(0, Math.min(100, Math.round(((s.tick - start) / Math.max(1, ende - start)) * 100)));
    return `<span class="balken"><span style="width:${p}%"></span></span>`;
  }
  // Was fehlt an Rohstoffen? "" wenn genug da ist
  function fehltText(p, m, k) {
    const f = [];
    if (m > p.metall) f.push(zahl(m - p.metall) + ' Metall');
    if (k > p.kristall) f.push(zahl(k - p.kristall) + ' Kristall');
    return f.length ? 'Es fehlen ' + f.join(' und ') + '.' : '';
  }
  function zielText(t) {
    const z = E[t].ziele;
    if (!z.length) return E[t].kaper ? 'Schießt nicht. Kapert je Schiff einen Bergbauroboter.' : E[t].schutz ? 'Schießt nicht. Hält je Tick ein Kaperschiff ab.' : '';
    return 'Schießt auf: ' + z.map(([ty, w, a]) => E[ty].name + ' (' + String(w).replace('.', ',') + ' je Tick, ' + a + ' %)').join(', ');
  }

  function laden() {
    try { const t = localStorage.getItem(SPEICHER); return t ? JSON.parse(t) : null; } catch (e) { return null; }
  }
  function speichern() {
    try { localStorage.setItem(SPEICHER, JSON.stringify(s)); } catch (e) { /* ohne Speicher weiter */ }
  }
  let meldTimer;
  function melde(text, ok) {
    const el = document.getElementById('meldung');
    el.textContent = text;
    el.className = ok ? 'ok' : '';
    el.hidden = false;
    clearTimeout(meldTimer);
    meldTimer = setTimeout(() => { el.hidden = true; }, 4000);
  }
  function versuche(fn, okText) {
    try { fn(); if (okText) melde(okText, true); speichern(); zeichne(); }
    catch (e) { if (e.spielFehler) melde(e.message); else { console.error(e); melde('Interner Fehler: ' + e.message); } }
  }
  const wert = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
  const zahlWert = (id) => Math.max(0, Math.floor(Number(wert(id)) || 0));

  // ---------------- Zeit ----------------
  function ticks(n) {
    const p = s.spieler[ich];
    const vorher = { k: p.konstruktion && p.konstruktion.key, f: p.forschung && p.forschung.key, bau: p.bau.map((b) => b), briefe: new Set((s.briefe || []).map((b) => b.id)) };
    // Im simulierten Spiel spielen die anderen Testspieler mit der Automatik weiter.
    for (let i = 0; i < n; i++) { if (s.simuliert && window.SIMULATION) window.SIMULATION.schritt(s, ich); else S.tick(s); }
    speichern();
    zeichne();
    // Bau-Feedback: kurz aufleuchten, was fertig geworden ist
    const fertig = [];
    for (const k of [vorher.k, vorher.f]) if (k && p.tech[k]) fertig.push([techSymbol(k), T[k].name, pxb(k, 36)]);
    for (const b of vorher.bau) if (!p.bau.includes(b)) fertig.push(['u-' + b.typ, b.anzahl + ' ' + E[b.typ].name, pxb(b.typ, 36)]);
    for (const b of s.briefe || []) if (b.an === ich && b.art === 'fertig' && b.gebaeude && !vorher.briefe.has(b.id)) fertig.push([null, b.betreff.replace(/ fertig:/, ':'), pxb(b.gebaeude, 36)]);
    if (fertig.length) zeigeFertig(fertig);
  }
  function zeigeFertig(liste) {
    let box = document.getElementById('fertigToast');
    if (!box) { box = document.createElement('div'); box.id = 'fertigToast'; document.body.appendChild(box); }
    for (const [sym, text, html] of liste.slice(0, 4)) {
      const d = document.createElement('div');
      d.innerHTML = (html || ic(sym)) + ' <span>Fertig: <b>' + esc(text) + '</b></span>';
      box.appendChild(d);
      setTimeout(() => d.remove(), 5200);
    }
    document.querySelectorAll('.baulauf, .ekachel').forEach((el) => { el.classList.remove('aufleuchten'); void el.offsetWidth; el.classList.add('aufleuchten'); });
  }
  let letzterTick = Date.now();
  function setzeTempo(sek) {
    tempo = sek;
    clearInterval(uhr);
    letzterTick = Date.now();
    if (sek > 0) uhr = setInterval(() => { letzterTick = Date.now(); ticks(1); }, sek * 1000);
    zeichne();
  }
  // Countdown "Nächster Tick" (im Prototyp in echten Sekunden, im Spiel 15 Minuten)
  setInterval(() => {
    const el = document.getElementById('tickUhr');
    if (!el || !tempo) return;
    const rest = Math.max(0, tempo * 1000 - (Date.now() - letzterTick));
    el.textContent = '0:' + String(Math.ceil(rest / 1000)).padStart(2, '0');
    const ring = document.getElementById('tickRing');
    if (ring) ring.setAttribute('stroke-dashoffset', (94.25 * rest / (tempo * 1000)).toFixed(1));
  }, 200);

  // ---------------- Kopf und Reiter ----------------
  function kopf() {
    const p = s.spieler[ich];
    const ek = S.einkommen(p, s);
    const optionen = Object.values(s.spieler).map((q) =>
      `<option value="${q.id}" ${q.id === ich ? 'selected' : ''}>${esc(q.name)}${q.npc ? ' (NPC)' : ''} – Galaxie ${q.galaxie}</option>`).join('');
    const tempoKnoepfe = C.TICK_SEKUNDEN_ECHT.map((t) =>
      `<button data-a="tempo" data-w="${t}" class="${t === tempo ? 'an' : ''}" title="${t === 0 ? 'Zeit anhalten' : 'Alle ' + t + ' Sekunden vergeht ein Tick (15 Minuten Spielzeit)'}">${t === 0 ? '⏸ Pause' : '▶ ' + t + ' s'}</button>`).join('');
    const lauf = (slot, wort, ziel) => {
      const a = p[slot];
      const n = schlangeVon(p, slot).length;
      const dahinter = n ? ` <span class="leise">+ ${n} vorgemerkt</span>` : '';
      return a ? `<a href="#" data-a="reiter" data-w="${ziel}">${wort}: <b>${T[a.key].name}</b> ${fortschritt(a.start, a.fertig)} noch ${tickText(a.fertig - s.tick)}${dahinter}</a>`
        : n ? `<a href="#" data-a="reiter" data-w="${ziel}" class="warn">${wort}: ${wartetText(p, schlangeVon(p, slot)[0])}</a>`
        : `<a href="#" data-a="reiter" data-w="${ziel}" class="warn">${wort}: nichts läuft – jetzt starten</a>`;
    };
    const angriffe = s.flotten.filter((f) => f.ziel === ich && f.auftrag === 'angriff' && f.status !== 'rueckflug');
    const naechster = angriffe.reduce((m, f) => Math.min(m, f.status === 'im_ziel' ? 0 : f.ankunft - s.tick), Infinity);
    // Alarm oben nur, wenn man nicht schon auf der Galaxiekarte ist (dort steht er groß rechts)
    const warnung = angriffe.length && reiter !== 'meinegalaxie' ? `<div class="alarm2d" style="margin:6px 0 4px"><span class="punkt"></span>
      <div><b>Angriffsalarm: ${angriffe.length === 1 ? 'eine Flotte' : angriffe.length + ' Flotten'} auf dich</b>
      <small>${angriffe.map((f) => esc(s.spieler[f.besitzer].name) + ' aus Galaxie ' + s.spieler[f.besitzer].galaxie + (f.status === 'im_ziel' ? ' · kämpft im Orbit' : ' · Ankunft in ' + tickText(f.ankunft - s.tick))).join(' · ')}</small></div>
      <span class="eta">${naechster === 0 ? 'Orbit' : naechster + ' T'}</span>
      <button data-a="reiter" data-w="meinegalaxie" class="angr">Zur Galaxie</button></div>` : '';
    const rob = p.roboter.metall + p.roboter.kristall;
    const blk = S.blockerVon(s, ich);
    return `<div class="kopfzeile" style="gap:10px 20px">
        <span class="spielname" title="Name folgt">[SPIELNAME]</span>
        <a href="#" data-a="reiter" data-w="planet" class="pille rob" title="Deine Bergbauroboter: ${p.roboter.metall} Metall, ${p.roboter.kristall} Kristall. Jeder bringt ${C.ERTRAG_JE_ROBOTER} je Tick. Die ersten ${C.GESCHUETZTE_ROBOTER} sind vor Kapern geschützt.">
          <span class="kreisel" aria-hidden="true"></span><span class="pk"><small>Deine Bergbauroboter</small><b>${zahl(rob)}</b></span></a>
        <a href="#" data-a="reiter" data-w="aufklaerung" class="pille schutz" title="Scanblocker (eigene plus Anteil der Galaxie) und Scanverstärker">
          <span class="pk"><small>Scanschutz</small><b>${zahl(blk)} Blocker</b></span><span class="pk"><small>Verstärker</small><b>${zahl(p.verstaerker || 0)}</b></span></a>
        ${bonusPille()}
        <span style="flex-grow:1"></span>
        <span class="wert-leise" title="Zuwachs je Tick: +${zahl(ek.metall.summe)}">Metall <b>${zahl(p.metall)}</b> <span class="gut klein">+${zahl(ek.metall.summe)}</span></span>
        <span class="wert-leise" title="Zuwachs je Tick: +${zahl(ek.kristall.summe)}">Kristall <b>${zahl(p.kristall)}</b> <span class="gut klein">+${zahl(ek.kristall.summe)}</span></span>
        <span class="wert-leise" title="Kampfwährung. Gibt es für Abschüsse und abgewehrte Angriffe. Ab ${zahl(C.EHRE_AB_ROBOTER)} Robotern nötig.">Ehre <b>${zahl(p.ehre || 0)}</b></span>
        <span class="wert-leise" title="Punkte: Roboter, Einheiten und 10 % der Rohstoffe">Punkte <b>${zahl(S.punkte(s, ich))}</b></span>
        <svg class="tickring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" fill="none" stroke="#22304F" stroke-width="4"/>
          <circle id="tickRing" cx="18" cy="18" r="15" fill="none" stroke="${tempo ? '#4CC9F0' : '#2C3B60'}" stroke-width="4" stroke-dasharray="94.25" stroke-dashoffset="${tempo ? 94.25 : 0}" transform="rotate(-90 18 18)" stroke-linecap="round"/></svg>
        <span class="uhr" title="Tick ${s.tick} · ${spielzeit(s.tick)}. 1 Tick = 15 Minuten Spielzeit"><small>${tempo ? 'Nächster Tick' : spielzeit(s.tick)}</small><b id="tickUhr">${tempo ? '' : 'Pause'}</b></span>
      </div>
      <div class="kopfzeile klein testleiste">
        <span class="leise">Test:</span> ${tempoKnoepfe}
        <button data-a="ticks" data-w="1" title="Einen Tick (15 Minuten) weiter">+1 Tick</button>
        <button data-a="ticks" data-w="4" title="Eine Stunde weiter">+1 Std</button>
        <button data-a="ticks" data-w="96" title="Einen Tag (96 Ticks) weiter">+1 Tag</button>
        <button data-a="startwahl" title="Weiter, neu von vorne oder laufendes Testspiel">⟲ Neu starten</button>
        <span class="zeile" title="Wechsle zwischen deinen Testspielern, um alle Seiten selbst zu spielen">👤 <select id="ichwahl">${optionen}</select></span>
        <span class="leise">|</span> ${lauf('konstruktion', 'Konstruktion', 'konstruktion')} ${lauf('forschung', 'Forschung', 'forschung')}
      </div>
      ${warnung}`;
  }
  // Menü wie im Entwurf: Gruppen mit Buchstaben-Kachel, einzeln aufklappbar, ganz einklappbar.
  const REITER = [
    ['G', 'Galaxie', '#9FDDF5', [['meinegalaxie', 'Übersicht'], ['ranglisten', 'Ranglisten'], ['bonusgalaxien', 'Bonusgalaxien'], ['verwaltung', 'Verwaltung & Wahl'], ['gebaeude', 'Gebäude & Kasse'], ['forum', 'Forum']]],
    ['A', 'Allianz', '#C9B8F5', [['allianz', 'Allianz & Verwaltung'], ['allianzforum', 'Allianzforum']]],
    ['P', 'Mein Planet', '#A8E0C8', [['planet', 'Gebäude & Roboter'], ['konstruktion', 'Konstruktion'], ['forschung', 'Forschung'], ['techbaum', 'Technologiebaum'], ['bauen', 'Einheiten bauen'], ['entwicklung', 'Entwicklung']]],
    ['F', 'Flotten', '#4CC9F0', [['flotte', 'Flottenübersicht'], ['einsatzplaner', 'Einsatzplaner'], ['expeditionen', 'Expeditionen'], ['kommandeur', 'Flottenkommandant']]],
    ['S', 'Aufklärung', '#9FDDF5', [['aufklaerung', 'Scannen & Scanschutz'], ['sabotage', 'Sabotage']]],
    ['N', 'Nachrichten', '#E8E3B0', [['briefe', 'Nachrichtenfach'], ['chat', 'Chat']]],
    ['K', 'Kampf', '#FF9F43', [['kampf', 'Kampf ansehen'], ['berichte', 'Kampfberichte'], ['rechner', 'Kampfrechner']]],
    ['W', 'Werkzeuge', '#9AA8C4', [['hilfe', 'Hilfe'], ['galaxien', 'Alle Galaxien (Liste)'], ['test', 'Testwerkzeuge'], ['werte', 'Werte'], ['neu', 'Neues Spiel']]],
  ];
  const MSYM = { allianz: 'allianz', allianzforum: 'forum', gebaeude: 't-station', kommandeur: 't-kommandeur', meinegalaxie: 'galaxie', bonusgalaxien: 't-flagge', taktik: 'kampf', ranglisten: 'punkte', verwaltung: 'wahl', forum: 'forum', planet: 'planet', konstruktion: 'bau', forschung: 'forschung', techbaum: 't-labor', bauen: 'u-hektor', einsatzplaner: 'uhr', sabotage: 'alarm', expeditionen: 'galaxie', entwicklung: 'punkte', flotte: 'flotte',
    aufklaerung: 'scan', briefe: 'brief', kampf: 'kampf', berichte: 'kampf', rechner: 'punkte', hilfe: 'werkzeug', galaxien: 'galaxie', test: 'werkzeug', werte: 'punkte', neu: 'werkzeug' };
  const MENUE = 'browsergame-prototyp-menue2';
  let menueZustand = (() => { try { return JSON.parse(localStorage.getItem(MENUE)) || null; } catch (e) { return null; } })() || { offen: true, auf: { G: true, P: true, S: true, N: true, K: true } };
  const menueMerken = () => { try { localStorage.setItem(MENUE, JSON.stringify(menueZustand)); } catch (e) { /* egal */ } };

  // ---------------- Neuigkeiten im Menü hervorheben [N] ----------------
  // Je Bereich: seit wann gesehen (Tick). Neu ist, was danach passiert ist. Alarm (rot) bleibt, solange er gilt.
  function gesehen(k) { const p = s.spieler[ich]; return ((p.gesehen || {})[k]) ?? -1; }
  function gesehenSetzen(k) { const p = s.spieler[ich]; if (!p) return; (p.gesehen || (p.gesehen = {}))[k] = s.tick; if (k === 'forum' || k === 'allianzforum') p.gesehen[k + 'Zahl'] = forumZahl(k); }
  function forumZahl(k) {
    const p = s.spieler[ich];
    const al = S.allianzVonSpieler(s, p);
    const bereich = k === 'forum' ? 'galaxie:' + p.galaxie : al ? 'allianz:' + al.id : null;
    return bereich ? ((s.foren || {})[bereich] || []).reduce((a, t) => a + t.beitraege.filter((x) => x.autor !== ich).length, 0) : 0;
  }
  function neuigkeiten() {
    const p = s.spieler[ich];
    const n = {};
    const nach = (k, tick) => tick !== undefined && tick !== null && tick > gesehen(k);
    // Kampf: neue Berichte, Angriff auf mich als Alarm
    const meine = s.berichte.filter((b) => b.beteiligte.includes(ich));
    const neueB = meine.filter((b) => nach('berichte', b.tick)).length;
    if (neueB) n.berichte = { text: 'neu', art: 'info' };
    if (meine.some((b) => nach('kampf', b.tick))) n.kampf = { text: 'neu', art: 'info' };
    const angriffe = s.flotten.filter((f) => f.ziel === ich && f.auftrag === 'angriff' && f.status !== 'rueckflug');
    if (angriffe.length) { n.flotte = { text: 'Angriff!', art: 'alarm' }; n.meinegalaxie = { text: 'Angriff!', art: 'alarm' }; }
    else if (s.flotten.some((f) => S.flotteSichtbar(s, ich, f) && S.galaxieVon(s, s.spieler[f.ziel] || p).id === p.galaxie && f.auftrag === 'angriff' && f.status !== 'rueckflug' && nach('meinegalaxie', f.start))) n.meinegalaxie = { text: 'neu', art: 'info' };
    // Fertig gewordene Bauaufträge
    const fz = p.fertigZuletzt || {};
    if (fz.konstruktion && nach('konstruktion', fz.konstruktion.tick)) n.konstruktion = { text: 'fertig', art: 'gut' };
    if (fz.forschung && nach('forschung', fz.forschung.tick)) n.forschung = { text: 'fertig', art: 'gut' };
    if (fz.einheiten && nach('bauen', fz.einheiten.tick)) n.bauen = { text: 'fertig', art: 'gut' };
    // Nichts läuft: leiser Hinweis
    if (!n.konstruktion && !p.konstruktion && !schlangeVon(p, 'konstruktion').length) n.konstruktion = { text: 'frei', art: 'leise' };
    if (!n.forschung && !p.forschung && !schlangeVon(p, 'forschung').length) n.forschung = { text: 'frei', art: 'leise' };
    // Foren: neue Beiträge anderer
    for (const k of ['forum', 'allianzforum']) { const z = forumZahl(k), alt = (p.gesehen || {})[k + 'Zahl'] ?? z; if (z > alt) n[k] = { text: (z - alt) + ' neu', art: 'info' }; }
    // Aufklärung: abgewehrte Scans gegen mich
    if (p.nachrichten.some((m) => /Scanblocker haben/.test(m.text) && nach('aufklaerung', m.tick))) n.aufklaerung = { text: 'Scan abgewehrt', art: 'info' };
    // Bonusgalaxien: neu aufgetaucht
    if (s.galaxien.some((g) => g.selten && !g.weg && nach('bonusgalaxien', g.erschienen))) n.bonusgalaxien = { text: 'neu!', art: 'gold' };
    // Allianz: Abstimmung in meiner Galaxie offen, bei der ich noch nicht gestimmt habe
    const g = S.galaxieVon(s, p);
    if (g.allianzAntrag && !(g.allianzAntrag.stimmen || []).includes(ich)) n.allianz = { text: 'Abstimmung', art: 'info' };
    if (g.gebaeudeFertig && nach('gebaeude', g.gebaeudeFertig.tick)) n.gebaeude = { text: 'fertig', art: 'gut' };
    const alz = S.allianzVonSpieler(s, p);
    if (alz && alz.gebaeudeFertig && nach('allianz', alz.gebaeudeFertig.tick)) n.allianz = { text: 'fertig', art: 'gut' };
    // Aufbauhilfe: Anträge, über die ich entscheiden darf
    try { const a = S.antraegeFuer(s, ich); if (a && a.length) n.gebaeude = { text: a.length + ' Antrag', art: 'info' }; } catch (e) { /* egal */ }
    return n;
  }

  function menue() {
    const zahlBerichte = s.berichte.filter((b) => b.beteiligte.includes(ich)).length;
    const themen = (s.foren && s.foren['galaxie:' + s.spieler[ich].galaxie] || []).length;
    const ungelesen = S.posteingang(s, ich).filter((b) => !b.gelesen).length;
    const nBonus = S.seltenePosten(s).length;
    const qAb = s.spieler[ich] ? S.bauquests(s, ich).filter((q) => q.status === 'abholbar') : [];
    const nSab = s.spieler[ich] ? S.sabotageGegen(s, ich).length : 0;
    const nFund = (s.fundorte || []).filter((f) => !f.weg).length;
    const nQuestT = qAb.filter((q) => q.art === 'tech').length, nQuestE = qAb.length - nQuestT;
    const kInfo = S.kommandeurInfo(s.spieler[ich]);
    const extra = { kommandeur: kInfo.frei > 0 ? kInfo.frei + ' Punkt' + (kInfo.frei > 1 ? 'e' : '') : '', bonusgalaxien: nBonus ? nBonus + ' offen' : '', briefe: ungelesen ? ungelesen + ' neu' : '', berichte: zahlBerichte || '', forum: themen ? themen + (themen === 1 ? ' Thema' : ' Themen') : '', sabotage: nSab ? nSab + ' gegen dich' : '', expeditionen: nFund ? nFund + ' Fundort' + (nFund > 1 ? 'e' : '') : (s.spieler[ich].sternentor && !(s.expBestenliste || []).some((x) => x.spieler === ich) && !S.expeditionenVon(s, ich).length ? 'neu' : ''), konstruktion: nQuestT ? 'Belohnung' : '', bauen: nQuestE ? 'Belohnung' : '' };
    const neu = neuigkeiten();
    if (ungelesen) neu.briefe = { text: ungelesen + ' neu', art: 'info' };
    if (kInfo.frei > 0) neu.kommandeur = { text: extra.kommandeur, art: 'gold' };
    const offen = menueZustand.offen;
    document.getElementById('reiter').className = offen ? '' : 'zu';
    const punkt = ([k, v]) => k === 'chat'
      ? `<button data-a="chatauf" class="mpunkt ${chatOffen ? 'aktiv' : ''}"><span>${ic('chat')} ${v}</span>${chatOffen ? ' <span class="neu">offen</span>' : ''}</button>`
      : `<button data-a="reiter" data-w="${k}" class="mpunkt ${k === reiter ? 'aktiv' : ''}${neu[k] && k !== reiter ? ' hat-neu n-' + neu[k].art : ''}"><span>${ic(MSYM[k] || 'galaxie')} ${v}</span>${neu[k] && k !== reiter ? ` <span class="nmarke n-${neu[k].art}">${neu[k].text}</span>` : extra[k] ? ' <span class="neu">' + extra[k] + '</span>' : ''}</button>`;
    return `<button data-a="menueklapp" class="menuknopf" title="Menü ein- oder ausklappen"><span style="width:20px;text-align:center;font-size:16px">${offen ? '«' : '»'}</span><span class="mtext">Menü einklappen</span></button>
      ${REITER.map(([b, name, farbe, liste, spaeter]) => {
        const hier = liste.some(([k]) => k === reiter);
        const auf = !!menueZustand.auf[b] || hier;
        const gneu = liste.map(([k]) => (k !== reiter && neu[k] && neu[k].art !== 'leise' ? neu[k].art : null)).filter(Boolean);
        const gart = gneu.includes('alarm') ? 'alarm' : gneu.includes('gold') ? 'gold' : gneu.includes('gut') ? 'gut' : gneu.length ? 'info' : '';
        return `<div class="mgruppe"><button data-a="menuegruppe" data-w="${b}" class="mkopf ${hier ? 'hier' : ''}" aria-expanded="${auf}" title="${name}">
            <span class="badge${gart ? ' bneu n-' + gart : ''}" style="background:${farbe}">${b}</span><span class="mtext">${name}</span>${gart && !auf ? `<span class="nmarke n-${gart}">${gneu.length}</span>` : ''}<span class="caret">${auf ? '▾' : '▸'}</span></button>
          ${auf ? (liste.length ? liste.map(punkt).join('') : `<p class="leise klein spaeter">${spaeter}</p>`) : ''}</div>`;
      }).join('')}
      <p class="leise klein mtext" style="padding:8px;margin-top:10px">Jeder Bereich bekommt sein eigenes kleines Forum.</p>`;
  }

  // ---------------- Seiten ----------------
  function planet() {
    const p = s.spieler[ich];
    const ek = S.einkommen(p, s);
    const g = S.galaxieVon(s, p);
    const rm = p.roboter.metall, rk = p.roboter.kristall, rob = rm + rk;
    const kzProzent = S.roboterSchutzProzent(s, p);
    const kzSchutz = Math.floor(rob * kzProzent / 100);
    const geschuetzt = Math.min(rob, C.GESCHUETZTE_ROBOTER + kzSchutz);
    // Roboter als Symbole auf zwei Ringen: innen Metall (Quadrate), außen Kristall (Rauten).
    // Zahl der Symbole wächst mit der Roboterzahl, höchstens 48 bzw. 64 (nur Bild, die Zahl steht darunter).
    const anz = (n, max) => (n <= 0 ? 0 : Math.max(1, Math.min(max, Math.round(Math.sqrt(n) * 2.2))));
    const ring = (n, r, form, farbe, cls) => {
      let out = '';
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, x = 200 + Math.cos(a) * r, y = 200 + Math.sin(a) * r, d = (a * 180) / Math.PI;
        out += form === 'q' ? `<rect x="${(x - 4).toFixed(1)}" y="${(y - 4).toFixed(1)}" width="8" height="8" rx="1.5" fill="${farbe}" transform="rotate(${d.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`
          : `<path d="M${x.toFixed(1)} ${(y - 6).toFixed(1)} l5 6 -5 6 -5 -6z" fill="${farbe}"/>`;
      }
      return `<g class="${cls}">${out}</g>`;
    };
    const angriffe = s.flotten.filter((f) => f.ziel === ich && f.auftrag === 'angriff' && f.status !== 'rueckflug');
    const bild = `<svg viewBox="0 0 400 400" role="img" aria-label="Dein Planet mit ${rob} Bergbaurobotern">
      <defs><radialGradient id="pgross" cx="35%" cy="30%"><stop offset="0" stop-color="#9FDDF5"/><stop offset=".55" stop-color="#2E5C8A"/><stop offset="1" stop-color="#0E1F3A"/></radialGradient>
        <radialGradient id="patmo"><stop offset=".75" stop-color="#4CC9F0" stop-opacity="0"/><stop offset="1" stop-color="#4CC9F0" stop-opacity=".25"/></radialGradient></defs>
      <circle cx="200" cy="200" r="150" fill="none" stroke="#F5C542" stroke-opacity=".12" stroke-dasharray="2 6"/>
      <circle cx="200" cy="200" r="118" fill="none" stroke="#F5C542" stroke-opacity=".12" stroke-dasharray="2 6"/>
      ${angriffe.length ? `<circle cx="200" cy="200" r="96" fill="none" stroke="#FF9F43" stroke-width="2" opacity=".7"><animate attributeName="r" values="92;112;92" dur="1.8s" repeatCount="indefinite"/><animate attributeName="opacity" values=".8;0;.8" dur="1.8s" repeatCount="indefinite"/></circle>` : ''}
      <circle cx="200" cy="200" r="96" fill="url(#patmo)"/>
      <circle cx="200" cy="200" r="84" fill="url(#pgross)"/>
      <path d="M130 170 q70 -24 140 0 M122 214 q78 22 156 0" stroke="#FFFFFF" stroke-opacity=".08" stroke-width="7" fill="none"/>
      ${ring(anz(rm, 48), 118, 'q', '#F5C542', 'ring-m')}
      ${ring(anz(rk, 64), 150, 'r', '#FFE08A', 'ring-k')}
      <text x="200" y="196" text-anchor="middle" fill="#E6ECF8" font-family="Space Grotesk, sans-serif" font-size="30" font-weight="700">${zahl(rob)}</text>
      <text x="200" y="218" text-anchor="middle" fill="#C9D3E8" font-size="12">Bergbauroboter</text></svg>`;
    const kauf = S.erfuellt(p, 'extraktoren') ? `<div class="robkauf">
        <div class="zeile"><input type="number" id="robAnz" min="1" value="1" style="width:80px">
          <select id="robSorte"><option value="metall">Metallroboter</option><option value="kristall">Kristallroboter</option></select>
          <button data-a="roboter" class="rob">${ic('roboter')} Kaufen</button></div>
        <span class="leise klein">Nächster kostet <b>${zahl(S.roboterPreis(s, ich))}</b> Metall <span class="platz">Platzhalter</span>${S.istNeuling(s, p) ? ' · <span class="gut">Neulingsrabatt</span>' : ''} <span id="robPreis"></span></span></div>`
      : `<div class="robkauf leise klein">${ic('roboter')} Kaufen kannst du, sobald Bergbaulaser und Observatorium fertig sind. <button class="mini" data-a="reiter" data-w="forschung">Zur Forschung</button></div>`;
    // Rechte Seite
    const lauf = (slot, wort, symbol, ziel) => {
      const a = p[slot];
      if (!a) return `<button class="baulauf leer" data-a="reiter" data-w="${ziel}">${ic(symbol)} <span><b>${wort}</b><small>läuft nichts, jetzt starten</small></span></button>`;
      const dauerT = T[a.key].dauer || 1, rest = a.fertig - s.tick, anteil = Math.max(0, Math.min(1, 1 - rest / dauerT));
      const schlange = schlangeVon(p, slot).length;
      return `<button class="baulauf" data-a="reiter" data-w="${ziel}">${tic(a.key)} <span><b>${T[a.key].name}</b><small>${wort} · noch ${tickText(rest)}${schlange ? ' · ' + schlange + ' vorgemerkt' : ''}</small>
        <i class="fortschritt"><i style="width:${Math.round(anteil * 100)}%"></i></i></span></button>`;
    };
    const kacheln = (liste, leer) => {
      const da = liste.filter((t) => p.einheiten[t] > 0);
      if (!da.length) return `<p class="leise klein">${leer}</p>`;
      return `<div class="einheiten-raster">${da.map((t) => `<div class="ekachel ${E[t].geschuetz ? 'geschuetz' : 'schiff'}" data-einheit="${t}">${uic(t)}<b>${zahl(p.einheiten[t])}</b><span>${E[t].name}</span></div>`).join('')}</div>`;
    };
    const imBau = p.bau.length ? `<p class="leise klein">${ic('bau')} Im Bau: ${p.bau.map((b) => `${b.anzahl} ${E[b.typ].name} (noch ${b.fertig - s.tick} T)`).join(', ')}</p>` : '';
    const anflug = s.flotten.filter((f) => f.ziel === ich && f.status !== 'rueckflug').map((f) => {
      const angr = f.auftrag === 'angriff';
      return `<div class="flotte ${angr ? 'angriff' : 'vert'}">${ic(angr ? 'angriff' : 'vert')} ${angr ? 'Angriff' : 'Verteidigung'} von ${esc(s.spieler[f.besitzer].name)} · <b>${f.status === 'im_ziel' ? 'im Orbit' : (f.ankunft - s.tick) + ' T'}</b></div>`;
    }).join('');
    const eigene = s.flotten.filter((f) => f.besitzer === ich).map((f) => {
      const angr = f.auftrag === 'angriff';
      const st = f.status === 'hinflug' ? 'Ankunft in ' + (f.ankunft - s.tick) + ' T' : f.status === 'im_ziel' ? 'im Ziel' : 'zurück in ' + (f.rueckkehr - s.tick) + ' T';
      return `<div class="flotte ${angr ? 'angriff' : 'vert'}">${ic('flotte')} ${angr ? 'greift' : 'verteidigt'} ${esc(s.spieler[f.ziel].name)} · <b>${st}</b> ${rueckrufKnopf(f)}</div>`;
    }).join('');
    const nachr = p.nachrichten.slice(0, 15).map((n) => `<tr><td class="leise">${n.tick}</td><td>${esc(n.text)}</td></tr>`).join('') || '<tr><td class="leise">Noch keine Nachrichten.</td></tr>';
    const res = (symbol, cls, name, wert, plus) => `<div class="res"><span class="${cls}">${ic(symbol)}</span><div><small>${name}</small><b>${zahl(wert)}</b>${plus !== undefined ? `<em>+${zahl(plus)}/T</em>` : ''}</div></div>`;
    return `<div class="bereich" style="--farbe:#A8E0C8">
      ${bereichKopf('planet', esc(p.name), `Koordinate ${p.galaxie}:${p.platz} · ${esc(g.name)} · ${zahl(S.punkte(s, ich))} Punkte`)}
      <div class="planet2d">
        <div class="planetbild">${bild}
          <div class="robzahlen">
            <div><small><span class="c-metall">${ic('metall')}</span> Metallroboter</small><b class="c-rob">${zahl(rm)}</b></div>
            <div><small><span class="c-kristall">${ic('kristall')}</span> Kristallroboter</small><b class="c-rob">${zahl(rk)}</b></div>
            <div class="schutz"><small>${ic('vert')} die ersten ${zahl(C.GESCHUETZTE_ROBOTER)} geschützt${kzProzent ? ` + ${kzProzent} % Kommandozentrale (${zahl(kzSchutz)})` : ''}</small><b>${zahl(geschuetzt)}</b><small>${zahl(Math.max(0, rob - geschuetzt))} kaperbar</small></div>
          </div>
          <p class="klein" style="margin:8px 0 4px">Deine Roboter bringen <b class="roboter-text">+${zahl(ek.metall.roboter + ek.kristall.roboter)}</b> Rohstoffe je Tick.</p>
          ${kauf}
        </div>
        <div class="planet-rechts">
          ${angriffe.length ? `<div class="alarm2d"><span class="punkt"></span><div><b>${angriffe.length} Angriff(e) auf dich</b><small>Baue Geschütze und Patroklos oder hol dir Hilfe aus der Galaxie.</small></div><button data-a="reiter" data-w="meinegalaxie" class="angr mini">Zur Karte</button></div>` : ''}
          <div class="resleiste">
            ${res('metall', 'c-metall', 'Metall', p.metall, ek.metall.summe)}
            ${res('kristall', 'c-kristall', 'Kristall', p.kristall, ek.kristall.summe)}
            ${res('ehre', 'c-ehre', 'Ehre', p.ehre || 0)}
          </div>
          <div class="karte-box"><span class="etikett">${ic('bau')} Bau und Forschung</span>
            ${lauf('konstruktion', 'Konstruktion', 'bau', 'konstruktion')}${lauf('forschung', 'Forschung', 'forschung', 'forschung')}</div>
          <div class="karte-box"><span class="etikett">${ic('u-hektor')} Geschütze <button class="mini" data-a="reiter" data-w="bauen" style="float:right">Bauen</button></span>
            ${kacheln(C.GESCHUETZE, 'Noch keine Geschütze. Sie schützen deinen Planeten und feuern schon vor Ankunft des Gegners.')}</div>
          <div class="karte-box"><span class="etikett">${ic('flotte')} Schiffe im Orbit</span>
            ${kacheln(C.SCHIFFE, 'Keine Schiffe im Orbit.')}${imBau}</div>
          ${anflug || eigene ? `<div class="karte-box"><span class="etikett">${ic('galaxie')} Flotten</span>${anflug}${eigene}</div>` : ''}
          ${artefaktBox(p)}
          ${kommandeurMini(p)}
          <details class="karte-box"><summary>Produktion je Tick im Detail</summary>
            <table><tr><th></th><th class="z">Metall</th><th class="z">Kristall</th></tr>
              <tr><td>Minen <span class="leise">(${esc(ek.metall.mineName)} / ${esc(ek.kristall.mineName)})</span></td><td class="z">${zahl(ek.metall.mine)}</td><td class="z">${zahl(ek.kristall.mine)}</td></tr>
              <tr><td>Bergbauroboter <span class="leise">(${rm} / ${rk} × ${C.ERTRAG_JE_ROBOTER})</span></td><td class="z">${zahl(ek.metall.roboter)}</td><td class="z">${zahl(ek.kristall.roboter)}</td></tr>
              ${ek.metall.bonus || ek.kristall.bonus ? `<tr><td>Boni <span class="leise">(Bonusgalaxien, Artefakte, Kommandant: +${Math.round(S.bonusWert(s, p, 'produktion') * 100)} %)</span></td><td class="z">${zahl(ek.metall.bonus)}</td><td class="z">${zahl(ek.kristall.bonus)}</td></tr>` : ''}
              <tr><td>Galaxiesteuer <span class="leise">(${S.steuerText(g)})</span></td><td class="z">− ${zahl(ek.metall.steuer)}</td><td class="z">− ${zahl(ek.kristall.steuer)}</td></tr>
              <tr><th>Summe</th><th class="z">${zahl(ek.metall.summe)}</th><th class="z">${zahl(ek.kristall.summe)}</th></tr>
              <tr><td class="leise">Pro Tag (96 Ticks)</td><td class="z leise">${zahl(ek.metall.summe * 96)}</td><td class="z leise">${zahl(ek.kristall.summe * 96)}</td></tr></table>
            <p class="leise klein">Ab ${zahl(C.EHRE_AB_ROBOTER)} Robotern kostet jeder weitere zusätzlich ${C.EHRE_JE_ROBOTER} Ehre <span class="platz">Platzhalter</span>. Globaler Durchschnitt: ${S.globalerDurchschnitt(s).toFixed(1)} Roboter je Spieler. Macht (Wert der Flotte): ${zahl(S.macht(s, ich))}.</p></details>
          <details class="karte-box"><summary>Ereignisse auf deinem Planeten</summary><table>${nachr}</table></details>
        </div></div></div>`;
  }

  // Was will das Spiel von mir? Ziel, Roboter auf einen Blick, Weg in Schritten
  function zielPanel(p) {
    const rob = p.roboter.metall + p.roboter.kristall;
    const ek = S.einkommen(p, s);
    const geschuetzt = Math.min(rob, C.GESCHUETZTE_ROBOTER);
    const angriffe = s.flotten.filter((f) => f.ziel === ich && f.auftrag === 'angriff' && f.status !== 'rueckflug');
    const kaufbar = S.erfuellt(p, 'extraktoren');
    const schritt = (fertig, text, knopf) => `<li class="${fertig ? 'erledigt' : ''}">${fertig ? '✓' : '○'} ${text}${!fertig && knopf ? ' ' + knopf : ''}</li>`;
    const zum = (w, t) => `<button data-a="reiter" data-w="${w}" class="mini">${t}</button>`;
    const geschuetze = C.GESCHUETZE.some((t) => p.einheiten[t] > 0);
    return `<div class="panel abschnitt ziel">
      <div class="ziel-raster">
        <div><h2>🎯 Dein Ziel: möglichst viele Bergbauroboter</h2>
          <p>Bergbauroboter bringen dir Rohstoffe. <b>Kaufe</b> sie, <b>kapere</b> sie von anderen mit Autolykos und <b>schütze</b> deine mit Patroklos und Geschützen.
          <b>Scanne</b> deine Ziele vorher und <b>blocke</b> fremde Scans. Deine Galaxie hilft dir beim Verteidigen.</p>
          <ol class="weg">
            ${schritt(kaufbar, 'Bergbauroboter freischalten (Bergbaulaser und Observatorium)', zum('forschung', 'Zur Forschung'))}
            ${schritt(rob > C.START_ROBOTER_METALL + C.START_ROBOTER_KRISTALL, 'Roboter kaufen', '')}
            ${schritt(p.tech.sektorscan && p.verstaerker > 0, 'Aufklären: Sektorscan erforschen und Scanverstärker bauen', zum('aufklaerung', 'Zur Aufklärung'))}
            ${schritt(S.blockerVon(s, ich) > 0, 'Tarnen: Scanblocker bauen (Optoelektrische Störfelder)', zum('aufklaerung', 'Zur Aufklärung'))}
            ${schritt(geschuetze || p.einheiten.patroklos > 0, 'Verteidigen: Geschütze und Patroklos bauen', zum('bauen', 'Zu den Einheiten'))}
            ${schritt(p.tech.marineakademie && p.einheiten.autolykos > 0, 'Angreifen: Marineakademie bauen, Autolykos schicken und Roboter kapern', zum('flotte', 'Zur Flotte'))}
          </ol></div>
        <div class="roboterbox"><span class="etikett">🤖 Deine Bergbauroboter</span>
          <b class="riesig">${zahl(rob)}</b>
          <span class="klein">${p.roboter.metall} Metall · ${p.roboter.kristall} Kristall</span>
          <span class="klein">bringen <b>+${zahl(ek.metall.roboter + ek.kristall.roboter)}</b> je Tick</span>
          <span class="klein">${zahl(geschuetzt)} geschützt, <b class="${rob > C.GESCHUETZTE_ROBOTER ? 'warn' : 'gut'}">${zahl(Math.max(0, rob - C.GESCHUETZTE_ROBOTER))} kaperbar</b></span>
          ${angriffe.length ? `<span class="schlecht klein"><b>⚠ ${angriffe.length} Angriff(e) unterwegs!</b></span>` : ''}
          ${kaufbar ? `<div class="zeile"><input type="number" id="robAnz" min="1" value="1" style="width:70px">
            <select id="robSorte"><option value="metall">Metall</option><option value="kristall">Kristall</option></select>
            <button data-a="roboter" class="an">Kaufen</button></div><span class="leise klein" id="robPreis"></span>
            <span class="leise klein">nächster: ${zahl(S.roboterPreis(s, ich))} Metall</span>`
            : '<span class="leise klein">Kaufen nach Bergbaulaser und Observatorium.</span>'}
        </div></div></div>`;
  }

  // "Was als Nächstes?" – konkrete Vorschläge mit Knopf
  function naechsteSchritte(p) {
    const tipps = [];
    const angriffe = s.flotten.filter((f) => f.ziel === ich && f.auftrag === 'angriff' && f.status !== 'rueckflug');
    if (angriffe.length) tipps.push(`<li class="schlecht">Du wirst angegriffen. Baue Geschütze und Patroklos (Schutzschiffe), oder bitte deine Galaxie um Verteidigung.
      <button data-a="reiter" data-w="bauen">Zu den Einheiten</button></li>`);
    const vorschlag = (art, slot, wort) => {
      if (p[slot] || schlangeVon(p, slot).length) return;
      const moeglich = Object.keys(T).filter((k) => T[k].art === art && S.techStatus(p, k) === 'moeglich').slice(0, 3);
      if (!moeglich.length) return;
      tipps.push(`<li>Keine ${wort} läuft. Vorschläge: ${moeglich.map((k) => {
        const b = T[k];
        const fehlt = fehltText(p, b.kosten.metall, b.kosten.kristall);
        return `<button data-a="tech" data-w="${k}" ${fehlt ? 'disabled' : ''} title="${esc((b.wirkung || 'noch ohne Wirkung') + ' · ' + zahl(b.kosten.metall) + ' Metall, ' + zahl(b.kosten.kristall) + ' Kristall, ' + tickText(b.dauer) + (fehlt ? ' · ' + fehlt : ''))}">${b.name}</button>`;
      }).join(' ')}</li>`);
    };
    vorschlag('gebaeude', 'konstruktion', 'Konstruktion');
    vorschlag('forschung', 'forschung', 'Forschung');
    if (S.erfuellt(p, 'extraktoren') && S.roboterPreis(s, ich) <= p.metall) tipps.push('<li>Du kannst Bergbauroboter kaufen (unten). Jeder bringt ' + C.ERTRAG_JE_ROBOTER + ' Rohstoffe je Tick.</li>');
    const schiffe = C.SCHIFFE.some((t) => p.einheiten[t] > 0);
    if (schiffe && !p.tech.marineakademie) tipps.push('<li>Du hast Schiffe, aber noch keine Marineakademie. Ohne sie kannst du keine Flotte losschicken.</li>');
    if (!p.forschung && !p.konstruktion && !tipps.length) tipps.push('<li>Alles läuft. Lass die Zeit laufen (oben ▶) oder spule vor.</li>');
    if (p.forschung && p.konstruktion && !angriffe.length) tipps.push('<li class="leise">Konstruktion und Forschung laufen. Lass die Zeit laufen (oben ▶ oder „+1 Std“).</li>');
    return `<div class="panel hinweis"><h2>Was als Nächstes?</h2><ul>${tipps.join('')}</ul></div>`;
  }

  // Warum startet der erste Auftrag der Warteschlange noch nicht?
  function wartetText(p, k) {
    const offen = T[k].braucht.filter((x) => !S.erfuellt(p, x)).map((x) => T[x].name);
    if (offen.length) return T[k].name + ' wartet, bis ' + offen.join(', ') + ' fertig ist.';
    return T[k].name + ' wartet auf Rohstoffe. ' + fehltText(p, T[k].kosten.metall, T[k].kosten.kristall);
  }
  const schlangeVon = (p, slot) => (p.warteschlange ? p.warteschlange[slot] : []);
  const STATUS = { fertig: ['fertig', 'gut'], laeuft: ['läuft', 'warn'], geplant: ['vorgemerkt', 'warn'], moeglich: ['möglich', ''], gesperrt: ['gesperrt', 'leise'], ausgeschlossen: ['ausgeschlossen (oder)', 'leise'], aus: ['nicht im Spiel', 'leise'], frei: ['frei', 'gut'] };


  // ---------------- Baustellen-Szenen: kleine Pixel-Leute bauen, forschen, schweißen [N] ----------------
  // Animationen laufen über die Uhrzeit weiter (negative Verzögerung), auch wenn die Seite neu gezeichnet wird.
  const phase = (d) => `animation-delay:-${((Date.now() / 1000) % d).toFixed(2)}s`;
  const PX = 3;
  const px = (x, y, w, h, f, extra = '') => `<rect x="${x * PX}" y="${y * PX}" width="${w * PX}" height="${h * PX}" fill="${f}"${extra}/>`;
  // Ein Pixel-Männchen. art: bau (Helm, Weste), labor (Kittel), werft (Overall, Schweißmaske)
  function maennchen(art, last) {
    const helm = { bau: '#F5C542', labor: '#E6ECF8', werft: '#7B8BB0' }[art];
    const koerper = { bau: '#FF9F43', labor: '#E6ECF8', werft: '#4CC9F0' }[art];
    const hose = { bau: '#3A4B70', labor: '#5A6788', werft: '#2C3B60' }[art];
    return `${px(0, 0, 4, 1, helm)}${px(0, 1, 4, 3, '#F2C9A0')}${px(2, 2, 1, 1, '#0B1020')}
      ${art === 'werft' ? px(1, 1, 3, 1, '#9FDDF5', ' opacity=".8"') : ''}
      ${px(0, 4, 4, 4, koerper)}${art === 'bau' ? px(1, 4, 2, 4, '#F5C542', ' opacity=".5"') : ''}
      <g class="arm">${px(-1, 4, 1, 3, koerper)}${px(4, 4, 1, 3, koerper)}</g>
      <g class="bein1">${px(0, 8, 1, 3, hose)}</g><g class="bein2">${px(3, 8, 1, 3, hose)}</g>
      ${last ? `<g class="last">${px(4, 2, 3, 3, last)}${px(4, 2, 3, 1, '#ffffff', ' opacity=".35"')}</g>` : ''}`;
  }
  // Läufer zwischen x1 und x2 (in Pixeln der Szene), Dauer d Sekunden
  const laeufer = (art, x1, x2, y, d, last) => `<g transform="translate(${x1},${y})"><g class="lauf" style="--dx:${x2 - x1}px;--d:${d}s;${phase(d)}"><g class="wende" style="--d:${d}s;${phase(d)}">${maennchen(art, last)}</g></g></g>`;
  const steher = (art, x, y, cls = '', last) => `<g transform="translate(${x},${y})"><g class="${cls}">${maennchen(art, last)}</g></g>`;
  const funken = (x, y) => `<g transform="translate(${x},${y})" class="funken">${[[0, 0], [5, -6], [-5, -4], [8, 2], [-7, 3], [2, -9]].map(([a, b], i) => `<rect x="${a}" y="${b}" width="3" height="3" fill="${i % 2 ? '#FFE08A' : '#FFFFFF'}" style="animation-delay:${(i * 0.07).toFixed(2)}s"/>`).join('')}</g>`;
  function sterne(n, seed) {
    let r = seed, o = '';
    const z = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    for (let i = 0; i < n * 2; i++) o += `<rect x="${Math.floor(z() * 1520) - 400}" y="${Math.floor(z() * 150) - 20}" width="2" height="2" fill="#fff" opacity="${(0.2 + z() * 0.6).toFixed(2)}"${z() < 0.25 ? ` class="funkeln" style="animation-delay:${(z() * 3).toFixed(1)}s"` : ''}/>`;
    return o;
  }
  const boden = (farbe) => `<rect x="-400" y="176" width="1520" height="60" fill="${farbe}"/>${Array.from({ length: 76 }, (_, i) => `<rect x="${i * 20 + (i % 3) * 4 - 400}" y="${180 + (i % 4) * 8}" width="${6 + (i % 3) * 4}" height="3" fill="#000" opacity=".18"/>`).join('')}<rect x="-400" y="176" width="1520" height="3" fill="#fff" opacity=".08"/>`;
  // Hauptfunktion: art = konstruktion | forschung | einheiten
  function baustelle(art) {
    const p = s.spieler[ich];
    let titel = '', anteil = 0, rest = '', symbol = '', name = '', naechste = [];
    if (art === 'einheiten') {
      const b = p.bau[0];
      if (b) { name = b.anzahl + ' × ' + E[b.typ].name; symbol = 'u-' + b.typ; anteil = Math.max(0, Math.min(1, 1 - (b.fertig - s.tick) / Math.max(1, E[b.typ].bauzeit))); rest = tickText(b.fertig - s.tick); }
      naechste = p.bau.slice(1, 4).map((x) => `${uic(x.typ)} ${x.anzahl} ${E[x.typ].name}`);
    } else {
      const a = p[art];
      if (a) { name = T[a.key].name; symbol = techSymbol(a.key); anteil = Math.max(0, Math.min(1, (s.tick - a.start) / Math.max(1, a.fertig - a.start))); rest = tickText(a.fertig - s.tick); }
      naechste = schlangeVon(p, art).slice(0, 3).map((k) => `${tic(k)} ${T[k].name}`);
    }
    const fz = (p.fertigZuletzt || {})[art];
    const frisch = fz && s.tick - fz.tick <= 1;
    const fertigName = frisch ? (art === 'einheiten' ? fz.anzahl + ' × ' + E[fz.typ].name : T[fz.key].name) : '';
    const laeuft = !!name;
    titel = { konstruktion: 'Baustelle', forschung: 'Labor', einheiten: 'Werft' }[art];
    const pz = Math.round(anteil * 100);
    let szene = '';
    if (art === 'konstruktion') {
      const h = 120, bx = 300, by = 176 - h;
      szene = `${sterne(40, 7)}<circle cx="640" cy="40" r="22" fill="#3A2E6B"/><circle cx="632" cy="34" r="22" fill="#121A2E" opacity=".5"/>${boden('#3B2F2A')}
        <!-- Gerüst -->
        <g stroke="#7B8BB0" stroke-width="3" opacity=".8">${[0, 1, 2, 3].map((i) => `<line x1="${bx - 16}" y1="${176 - i * 32}" x2="${bx + 136}" y2="${176 - i * 32}"/>`).join('')}<line x1="${bx - 16}" y1="176" x2="${bx - 16}" y2="${by}"/><line x1="${bx + 136}" y1="176" x2="${bx + 136}" y2="${by}"/>
          <line x1="${bx - 16}" y1="176" x2="${bx + 136}" y2="${by}" opacity=".4"/></g>
        <!-- Gebäude wächst -->
        <svg x="${bx}" y="${by}" width="${h}" height="${h}" class="geist"><use href="#${symbol || 't-kolonie'}"/></svg>
        <clipPath id="bauclip"><rect x="${bx}" y="${176 - h * anteil}" width="${h}" height="${h * anteil}"/></clipPath>
        ${laeuft ? `<g clip-path="url(#bauclip)"><svg x="${bx}" y="${by}" width="${h}" height="${h}" class="echt"><use href="#${symbol}"/></svg></g>` : ''}
        <!-- Kran -->
        <g fill="#F5C542"><rect x="520" y="30" width="8" height="146"/>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="520" y="${40 + i * 20}" width="8" height="2" fill="#8A6E22"/>`).join('')}<rect x="360" y="26" width="200" height="8"/><rect x="548" y="16" width="20" height="18" fill="#7B8BB0"/></g>
        <g class="kranlauf" style="${phase(9)}"><rect x="0" y="34" width="2" height="60" fill="#9AA8C4" class="seil" style="${phase(3)}"/><g class="haken" style="${phase(3)}"><rect x="-6" y="92" width="14" height="10" fill="#C9B8F5"/><rect x="-6" y="92" width="14" height="3" fill="#fff" opacity=".4"/></g></g>
        <!-- Steinstapel -->
        ${[0, 1, 2].map((i) => `<rect x="${60 + i * 14}" y="${162 - (i % 2) * 12}" width="12" height="12" fill="#C9B8F5"/>`).join('')}<rect x="66" y="150" width="12" height="12" fill="#A890E0"/>
        ${laeuft ? laeufer('bau', 90, 270, 143, 7, '#C9B8F5') + laeufer('bau', 260, 100, 143, 8.5) + laeufer('bau', 450, 600, 143, 6) + steher('bau', bx + 40, 34 + (1 - anteil) * 60, 'haemmern') + funken(bx + 62, 60 + (1 - anteil) * 60)
          : steher('bau', 160, 143, 'warten') + steher('bau', 190, 143, 'warten') + `<text x="214" y="132" class="zzz">z z z</text>`}`;
    } else if (art === 'forschung') {
      szene = `${sterne(30, 3)}<rect x="-400" y="-40" width="1520" height="216" fill="#0B1428" opacity=".55"/>${boden('#1E2A44')}
        <!-- Konsolen -->
        ${[40, 560].map((x, i) => `<g transform="translate(${x},96)"><rect width="120" height="80" fill="#22304F"/><rect x="8" y="8" width="104" height="44" fill="#0B1020"/>
          ${[0, 1, 2, 3].map((j) => `<rect x="14" y="${14 + j * 9}" width="${30 + ((j * 37 + i * 11) % 60)}" height="4" fill="${j % 2 ? '#4CC9F0' : '#6FD6A8'}" class="zeile${j}" style="animation-delay:${(j * 0.4 + i).toFixed(1)}s"/>`).join('')}
          ${[0, 1, 2, 3, 4].map((j) => `<rect x="${14 + j * 20}" y="60" width="10" height="6" fill="${['#FF6B6B', '#F5C542', '#6FD6A8', '#4CC9F0', '#C9B8F5'][j]}" class="lampe" style="animation-delay:${(j * 0.3).toFixed(1)}s"/>`).join('')}</g>`).join('')}
        <!-- Hologramm -->
        <polygon points="300,176 420,176 400,160 320,160" fill="#2C3B60"/><rect x="318" y="152" width="84" height="8" fill="#4CC9F0" opacity=".6"/>
        <polygon points="322,152 398,152 430,24 290,24" fill="#4CC9F0" opacity=".08"/>
        <g class="holo"><svg x="315" y="40" width="90" height="90" class="holobild"><use href="#${symbol || 't-labor'}"/></svg></g>
        <rect x="300" y="40" width="120" height="3" fill="#9FDDF5" opacity=".5" class="scanlinie"/>
        <!-- Kolben mit Blasen -->
        <g transform="translate(200,140)"><rect x="6" y="0" width="8" height="10" fill="#9AA8C4"/><polygon points="0,36 20,36 14,10 6,10" fill="#6FD6A8" opacity=".75"/>${[0, 1, 2].map((j) => `<rect x="${6 + j * 4}" y="20" width="3" height="3" fill="#E6ECF8" class="blase" style="animation-delay:${(j * 0.6).toFixed(1)}s"/>`).join('')}</g>
        ${laeuft ? laeufer('labor', 170, 290, 143, 6.5) + laeufer('labor', 470, 540, 143, 5) + steher('labor', 140, 143, 'tippen') + steher('labor', 530, 143, 'tippen')
          : steher('labor', 250, 143, 'warten') + `<text x="276" y="132" class="zzz">z z z</text>`}`;
    } else {
      szene = `${sterne(50, 11)}<circle cx="80" cy="60" r="34" fill="#24564A"/><circle cx="90" cy="52" r="34" fill="#0B1020" opacity=".45"/>
        <!-- Dock -->
        <rect x="150" y="150" width="440" height="10" fill="#2C3B60"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `<rect x="${154 + i * 40}" y="152" width="20" height="3" fill="#F5C542" opacity=".5"/>`).join('')}
        ${[170, 550].map((x) => `<g><rect x="${x}" y="20" width="14" height="140" fill="#3A4B70"/>${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${x}" y="${28 + i * 22}" width="14" height="3" fill="#22304F"/>`).join('')}<rect x="${x - 4}" y="16" width="22" height="8" fill="#7B8BB0"/></g>`).join('')}
        <rect x="170" y="20" width="394" height="8" fill="#7B8BB0"/>
        <g class="kranlauf2" style="${phase(8)}"><rect x="0" y="28" width="2" height="30" fill="#9AA8C4"/><rect x="-5" y="58" width="12" height="8" fill="#FF9F43"/></g>
        <!-- Schiff entsteht von links nach rechts -->
        <svg x="250" y="44" width="240" height="104" class="geist"><use href="#${symbol || 'u-jason'}"/></svg>
        <clipPath id="werftclip"><rect x="250" y="44" width="${240 * anteil}" height="104"/></clipPath>
        ${laeuft ? `<g clip-path="url(#werftclip)"><svg x="250" y="44" width="240" height="104" class="echt schiffbild"><use href="#${symbol}"/></svg></g><rect x="${250 + 240 * anteil - 2}" y="44" width="3" height="104" fill="#9FDDF5" opacity=".7" class="schweissnaht"/>` : ''}
        ${laeuft ? steher('werft', 200, 117, 'schweissen') + funken(222, 128) + steher('werft', Math.round(250 + 240 * anteil + 6), 117, 'schweissen') + funken(Math.round(250 + 240 * anteil), 110) + laeufer('werft', 230, 500, 117, 9, '#9AA8C4')
          : steher('werft', 330, 117, 'warten') + `<text x="356" y="106" class="zzz">z z z</text>`}`;
    }
    const knall = frisch ? `<g class="feuerwerk">${Array.from({ length: 16 }, (_, i) => { const w = i / 16 * Math.PI * 2; return `<rect x="360" y="90" width="5" height="5" fill="${['#F5C542', '#4CC9F0', '#6FD6A8', '#FF9F43'][i % 4]}" style="--fx:${(Math.cos(w) * 120).toFixed(0)}px;--fy:${(Math.sin(w) * 70).toFixed(0)}px"/>`; }).join('')}</g>` : '';
    return `<div class="baustelle b-${art}${laeuft ? ' laeuft' : ' leer'}">
      <svg viewBox="0 0 720 220" preserveAspectRatio="xMidYMax meet" shape-rendering="crispEdges" class="bszene">${szene}${knall}</svg>
      <div class="bs-oben"><span class="bs-titel">${titel}</span>${laeuft ? `<b>${esc(name)}</b>` : '<b class="leise">wartet auf einen Auftrag</b>'}</div>
      ${laeuft ? `<div class="bs-unten"><div class="bs-balken"><span style="width:${pz}%"></span></div><span><b>${pz} %</b> · fertig in ${rest}</span>${naechste.length ? `<span class="bs-next">danach: ${naechste.join(' · ')}</span>` : ''}</div>`
        : `<div class="bs-unten"><span>Wähle unten aus, was ${art === 'forschung' ? 'erforscht' : 'gebaut'} werden soll.</span></div>`}
      ${frisch ? `<div class="bs-fertig">${art === 'forschung' ? 'Erforscht' : 'Fertig'}: ${esc(fertigName)}!</div>` : ''}
    </div>`;
  }

  function techSeite(art) {
    const p = s.spieler[ich];
    const slot = art === 'forschung' ? 'forschung' : 'konstruktion';
    const wort = art === 'forschung' ? 'Forschung' : 'Konstruktion';
    const keys = Object.keys(T).filter((k) => T[k].art === art);
    const braucht = (b) => b.braucht.map((x) => `<span class="${S.erfuellt(p, x) ? 'gut' : 'schlecht'}">${S.erfuellt(p, x) ? '✓' : '✗'} ${T[x].name}</span>`).join(', ') || '–';
    const laufend = p[slot];
    const q = schlangeVon(p, slot);
    // Gesperrt, aber alles Fehlende läuft schon oder ist vorgemerkt → vormerkbar
    const kommt = (x) => S.erfuellt(p, x) || ['laeuft', 'geplant'].includes(S.techStatus(p, x));
    const planbar = (k) => S.techStatus(p, k) === 'gesperrt' && T[k].braucht.every(kommt);
    // Laufend und Warteschlange
    let ende = laufend ? laufend.fertig : s.tick;
    const schlangeZeilen = q.map((k, i) => {
      const b = T[k];
      ende += b.dauer;
      return `<tr><td class="z leise">${i + 1}.</td><td>${tic(k)} <b>${b.name}</b></td><td class="z">${zahl(b.kosten.metall)} / ${zahl(b.kosten.kristall)}</td>
        <td class="leise">${tickText(b.dauer)} · frühestens fertig Tick ${ende}</td><td><button data-a="ausschlange" data-w="${k}">Entfernen</button></td></tr>`;
    }).join('');
    const wartet = !laufend && q.length ? `<p class="warn">${wartetText(p, q[0])}</p>` : '';
    const oben = `<div class="panel abschnitt"><h2>${wort}: läuft und geplant</h2>
      ${laufend ? `<div class="laufend"><span class="pxrahmen">${pxb(laufend.key, 64)}</span><div><span class="etikett">Läuft gerade</span><br><b class="gross-wert">${T[laufend.key].name}</b></div>
        <div>${fortschritt(laufend.start, laufend.fertig)} fertig in <b>${tickText(laufend.fertig - s.tick)}</b> <span class="leise">(Tick ${laufend.fertig})</span></div>
        <button data-a="abbruch" data-w="${slot}" title="Nicht Verbautes zurück plus 20 % des Verbauten (GN). Was darauf aufbaut, fliegt aus der Warteschlange.">Abbrechen</button></div>`
        : `<p class="leise">Gerade läuft keine ${wort}.</p>`}
      ${wartet}
      <h3>Warteschlange (${q.length})</h3>
      ${q.length ? `<div class="overflow"><table>${schlangeZeilen}</table></div>` : '<p class="leise">Leer. Mit „Vormerken“ legst du fest, was danach automatisch startet.</p>'}
      <p class="leise klein">Bezahlt wird erst, wenn ein Auftrag startet. Fehlen dann Rohstoffe, wartet er, bis genug da ist. <span class="platz">Lesart</span></p></div>`;
    const karte = (k) => {
      const b = T[k];
      const jetzt = !laufend && !q.length && S.techStatus(p, k) === 'moeglich' && !fehltText(p, b.kosten.metall, b.kosten.kristall);
      const offen = b.braucht.filter((x) => !S.erfuellt(p, x)).map((x) => T[x].name);
      return `<div class="karte"><h3 class="mit-px">${pxb(k, 36)} ${b.name}${b.oder ? ' <span class="warn" title="Du kannst nur eines aus dieser Gruppe wählen">oder</span>' : ''}</h3>
        <p class="leise klein">${esc(b.wirkung || 'noch ohne Wirkung im Prototyp')}</p>
        <p class="werte"><b>${zahl(b.kosten.metall)}</b> Metall · <b>${zahl(b.kosten.kristall)}</b> Kristall<br><span class="leise">Dauer ${tickText(b.dauer)}</span></p>
        ${art === 'gebaeude' ? questChip(questsFuer('tech').find((x) => x.key === k || (x.oder || []).includes(k))) : ''}
        ${jetzt ? `<button data-a="tech" data-w="${k}" class="an">${art === 'forschung' ? 'Jetzt erforschen' : 'Jetzt bauen'}</button>`
          : `<button data-a="vormerken" data-w="${k}">Vormerken</button>`}
        ${offen.length ? `<p class="warn klein">Startet nach: ${offen.join(', ')}</p>` : !jetzt && fehltText(p, b.kosten.metall, b.kosten.kristall) ? `<p class="schlecht klein">${fehltText(p, b.kosten.metall, b.kosten.kristall)}</p>` : ''}</div>`;
    };
    const moeglich = keys.filter((k) => S.techStatus(p, k) === 'moeglich');
    const spaeter = keys.filter(planbar);
    const gesperrtKeys = keys.filter((k) => ['gesperrt', 'ausgeschlossen', 'aus'].includes(S.techStatus(p, k)) && !planbar(k));
    const gesperrt = gesperrtKeys.map((k) => {
      const b = T[k], st = S.techStatus(p, k);
      const qq = art === 'gebaeude' ? questsFuer('tech').find((x) => (x.key === k || (x.oder || []).includes(k)) && x.status === 'offen') : null;
      return `<tr><td>${tic(k)} <b>${b.name}</b>${qq ? ` <span class="bq-mini" title="Bauquest: ${esc(qq.name)}">${qq.gross ? '★' : '◆'} Bauquest</span>` : ''}<br><span class="leise">${esc(b.wirkung || '')}</span></td><td class="leise">${STATUS[st][0]}</td><td>${braucht(b)}</td><td class="z">${zahl(b.kosten.metall)} / ${zahl(b.kosten.kristall)}</td></tr>`;
    }).join('');
    const fertig = keys.filter((k) => S.techStatus(p, k) === 'fertig').map((k) => T[k].name);
    return `${baustelle(art === 'forschung' ? 'forschung' : 'konstruktion')}${art === 'gebaeude' ? questLeiste('tech') : ''}${oben}
      <div class="panel abschnitt"><h2>Jetzt möglich <span class="leise">(${moeglich.length})</span></h2>
      ${moeglich.length ? `<div class="karten">${moeglich.map(karte).join('')}</div>` : '<p class="leise">Gerade ist nichts Neues möglich. Schau unten, was fehlt.</p>'}</div>
      ${spaeter.length ? `<div class="panel abschnitt"><h2>Danach möglich <span class="leise">(${spaeter.length}, Voraussetzungen laufen oder sind vorgemerkt)</span></h2>
        <div class="karten">${spaeter.map(karte).join('')}</div></div>` : ''}
      <div class="panel"><details><summary>Noch gesperrt (${gesperrtKeys.length}) – was fehlt?</summary>
        <div class="overflow"><table><tr><th>Name</th><th>Status</th><th>Braucht</th><th class="z">Metall / Kristall</th></tr>${gesperrt}</table></div></details></div>
      <div class="panel"><details><summary>Fertig (${fertig.length})</summary><p>${fertig.join(', ') || '–'}</p></details></div>
      <p class="leise klein">Es läuft immer eine Konstruktion und eine Forschung gleichzeitig. Kosten und Dauer sind Platzhalter, die Voraussetzungen kommen aus dem GN-Technologiebaum.</p>`;
  }

  // Eine Galaxie als Tabelle, mit ein- und ausgehenden Flotten je Mitglied
  // [N] Umzug: erster umsonst, danach Metall je Größe (wie GN) und Ehre
  function umzugHtml() {
    const p = s.spieler[ich];
    if (p.npc) return '';
    const k = S.umzugKosten(s, ich), bed = S.umzugBedingungen(s, ich), alleOk = bed.every((b) => b.ok);
    return `<div class="panel abschnitt"><h2>Galaxie verlassen</h2>
      <p>${k.frei ? '<b class="gut">Dein erster Umzug ist umsonst.</b>' : `Umzug Nr. ${(p.umzuege || 0) + 1}: <b>${zahl(k.metall)} Metall</b> <span class="leise klein">(${k.gebaeude} Gebäude × ${zahl(C.UMZUG_METALL_JE_GEBAEUDE)})</span> und <b>${zahl(k.ehre)} Ehre</b> <span class="platz">Platzhalter</span>`}</p>
      <ul class="umzug-bed">${bed.map((b) => `<li class="${b.ok ? 'gut' : 'schlecht'}">${b.ok ? '✓' : '✕'} ${esc(b.text)}</li>`).join('')}</ul>
      ${alleOk ? `<div class="zeile"><button data-a="umzug" data-w="offen">In eine offene Galaxie (zufällig)</button><button data-a="umzug" data-w="neu">Neue Galaxie gründen</button></div>` : '<p class="leise klein">Sind alle Punkte grün, erscheinen die Knöpfe.</p>'}
      <p class="leise klein">Wie GN: Kosten in Metall = Gebäudeanzahl × ${zahl(C.UMZUG_METALL_JE_GEBAEUDE)}, das Koloniezentrum zählt nicht. Ab dem zweiten Umzug kommt Ehre dazu. Private Galaxien mit Kennwort gibt es noch nicht. <span class="platz">Lesart</span></p></div>`;
  }
  // [N] Galaxiebild aus der vorgegebenen Auswahl
  const galBild = (g, cls = '') => g && g.bild && C.GALAXIE_BILDER[g.bild] ? `<svg class="gb ${cls}" aria-label="${esc(C.GALAXIE_BILDER[g.bild])}"><use href="#gb-${g.bild}"/></svg>` : '';
  // [N] Angriffe auf Mitglieder der eigenen Galaxie erst mit der Operationszentrale
  const sichtbareFlotten = () => s.flotten.filter((f) => S.flotteSichtbar(s, ich, f));
  function galaxieTabelle(gid) {
    const p = s.spieler[ich];
    const liste = S.mitglieder(s, gid).sort((a, b) => S.punkte(s, b.id) - S.punkte(s, a.id));
    const flottenText = (fs, wer) => fs.map((f) => {
      const eta = f.status === 'im_ziel' ? '<b>im Orbit</b>' : 'in ' + tickText(f.ankunft - s.tick);
      return `<div class="flotte ${f.auftrag === 'angriff' ? 'angriff' : 'vert'}" title="${esc(einheitenText(f.einheiten))}">${f.auftrag === 'angriff' ? '⚔' : '🛡'} ${esc(s.spieler[wer(f)].name)} · ${eta} ${rueckrufKnopf(f)}</div>`;
    }).join('');
    const zeilen = liste.map((q, i) => {
      const rein = sichtbareFlotten().filter((f) => f.ziel === q.id && f.status !== 'rueckflug');
      const raus = sichtbareFlotten().filter((f) => f.besitzer === q.id && f.status !== 'rueckflug');
      const knoepfe = q.id === ich ? '<span class="leise">du</span>'
        : q.galaxie === p.galaxie ? `<button data-a="verteidigen" data-w="${q.id}">Verteidigen</button>`
        : `<button data-a="zielwahl" data-w="${q.id}">Angreifen</button>`;
      return `<tr class="${q.id === ich ? 'ich' : ''}"><td>${gid}:${q.platz}</td><td class="z">${i + 1}</td>
        <td><b>${esc(q.name)}</b>${q.npc ? ' <span class="leise">(NPC)</span>' : ''}</td>
        <td class="z">${zahl(S.punkte(s, q.id))}</td><td class="z">${roboterSicht(q) ? roboterSicht(q).text : '<span class="leise" title="Erst scannen">?</span>'}</td><td class="z">${S.offenSichtbar(s, ich, q.id, 'einheiten') && S.offenSichtbar(s, ich, q.id, 'geschuetz') ? zahl(S.macht(s, q.id)) : '<span class="leise" title="Sichtbar mit dem Führungssystem der eigenen Galaxie">?</span>'}</td>
        <td>${flottenText(rein.filter((f) => f.auftrag === 'angriff'), (f) => f.besitzer) || '<span class="leise">–</span>'}</td>
        <td>${flottenText(rein.filter((f) => f.auftrag === 'verteidigung'), (f) => f.besitzer) || '<span class="leise">–</span>'}</td>
        <td>${flottenText(raus, (f) => f.ziel) || '<span class="leise">–</span>'}</td>
        <td>${q.id !== ich ? scanKnoepfe(q.id) : ''}${knoepfe}${q.id !== ich ? ` <button data-a="schreiben" data-w="${q.id}" title="Brief schreiben">✉</button> <button data-a="chatprivat" data-w="${q.id}" title="Privatchat">💬</button>` : ''}${!q.npc && q.id !== ich ? ` <button data-a="werden" data-w="${q.id}" title="Diesen Testspieler übernehmen">👤</button>` : ''}</td></tr>`;
    }).join('');
    return `<div class="overflow"><table class="galaxie"><tr><th>Koord.</th><th class="z">Rang</th><th>Name</th><th class="z">Punkte</th><th class="z">Roboter</th><th class="z">Macht</th>
      <th>⚔ Angriffe auf ihn</th><th>🛡 Verteidiger unterwegs</th><th>Eigene Flotten unterwegs</th><th></th></tr>${zeilen}</table></div>`;
  }

  // Forum der eigenen Galaxie (Allianz folgt später)
  function forumSeite() {
    const p = s.spieler[ich];
    const bereich = forumKey();
    if (bereich.startsWith('galaxie:') && forumBereich === 'allianz') return '<div class="panel"><p class="leise">Deine Galaxie ist in keiner Allianz.</p></div>';
    if (!S.forumDarf(s, ich, bereich)) return '<div class="panel"><p class="leise">Das Allianzforum gibt es, sobald eure Allianz das Komplexe Kommunikationsnetzwerk gebaut hat.</p></div>';
    const liste = S.forum(s, ich, bereich);
    const name = (id) => (s.spieler[id] ? esc(s.spieler[id].name) : 'ehemaliges Mitglied');
    const textHtml = mitLinks;
    const thema = liste.find((t) => t.id === forumThema);
    if (thema) {
      const mod = S.forumModerator(s, ich, bereich);
      return `<div class="panel abschnitt"><p class="zeile"><button data-a="forumliste">◀ Alle Themen</button>${mod || thema.beitraege.every((x) => x.geloescht || x.autor === ich) ? `<button class="mini" data-a="fothemaweg" data-w="${thema.id}">Ganzes Thema löschen</button>` : ''}</p>
        <h2>${esc(thema.titel)}</h2>
        ${thema.beitraege.map((b, i) => {
          if (b.geloescht) return `<div class="beitrag geloescht"><span class="leise klein">Beitrag von ${name(b.autor)} gelöscht${b.geloescht.von !== b.autor ? ' von ' + name(b.geloescht.von) : ''}.</span></div>`;
          const d = Object.values(b.daumen || {});
          const mein = (b.daumen || {})[ich];
          const w = thema.id + '|' + i;
          const bearbeiten = forumEdit === w;
          const knoepfe = `<span class="fo-aktion">${b.autor === ich ? `<button class="mini" data-a="foaendern" data-w="${w}" title="Ändern">✎ Ändern</button>` : ''}${b.autor === ich || mod ? `<button class="mini" data-a="foloeschen" data-w="${w}" title="Löschen">✕ Löschen</button>` : ''}<button class="mini" data-a="fologbuch" data-w="${w}" title="Ins eigene Logbuch übernehmen (Postfach, Reiter Gespeichert)">★ Ins Logbuch</button></span>`;
          return `<div class="beitrag"><div class="beitrag-kopf"><b>${name(b.autor)}</b> <span class="leise klein">${spielzeit(b.tick)} · Tick ${b.tick}${b.geaendert ? ' · geändert Tick ' + b.geaendert : ''}</span>${knoepfe}</div>
            ${bearbeiten ? `<textarea id="foEdit" rows="4">${esc(b.text)}</textarea><p><button class="an" data-a="foaendernok" data-w="${w}">Speichern</button> <button data-a="foaendern" data-w="">Abbrechen</button></p>` : `<div>${textHtml(b.text)}</div>`}
            <div class="daumen"><button data-a="daumen" data-w="${thema.id}|${i}|1" class="${mein === 1 ? 'an' : ''}" title="Daumen hoch">👍 ${d.filter((x) => x === 1).length}</button>
              <button data-a="daumen" data-w="${thema.id}|${i}|-1" class="${mein === -1 ? 'an' : ''}" title="Daumen runter">👎 ${d.filter((x) => x === -1).length}</button></div></div>`;
        }).join('')}
        <h3>Antworten</h3>
        <textarea id="foAntwort" rows="4" placeholder="Deine Antwort"></textarea>
        <p><button data-a="forumantwort" data-w="${thema.id}" class="an">Antwort senden</button></p></div>`;
    }
    const zeilen = liste.map((t) => {
      const letzt = t.beitraege[t.beitraege.length - 1];
      return `<tr><td><a href="#" data-a="forumoeffnen" data-w="${t.id}"><b>${esc(t.titel)}</b></a><br><span class="leise klein">von ${name(t.beitraege[0].autor)}</span></td>
        <td class="z">${t.beitraege.length - 1}</td><td class="leise klein">${name(letzt.autor)}, Tick ${letzt.tick}</td></tr>`;
    }).join('');
    const bName = bereich.startsWith('allianz:') ? S.allianzVonSpieler(s, p).name : S.galaxieVon(s, p).name;
    return `<div class="panel abschnitt"><h2>Forum: ${esc(bName)} <span class="leise">(nur für Mitglieder)</span></h2>
        ${zeilen ? `<div class="overflow"><table><tr><th>Thema</th><th class="z">Antworten</th><th>Letzter Beitrag</th></tr>${zeilen}</table></div>` : '<p class="leise">Noch keine Themen. Schreib das erste.</p>'}</div>
      <div class="panel abschnitt"><h2>Neues Thema</h2>
        <p><input type="text" id="foTitel" placeholder="Titel" class="breit"></p>
        <p><textarea id="foText" rows="4" placeholder="Text"></textarea></p>
        <button data-a="forumneu" class="an">Thema eröffnen</button>
        <p class="leise klein">Wechsle oben den Spieler, um als anderes Mitglied zu antworten. Eigene Beiträge kannst du ändern und löschen; Kommandant und Vertreter löschen auch fremde. ★ übernimmt einen Beitrag ins eigene Logbuch (Postfach, Reiter Gespeichert).</p></div>`;
  }

  // Galaxiefunktionen: Kommandantenwahl, Steuer, Kasse, Galaxiegebäude, Ausschluss
  function verwaltungSeite() {
    const p = s.spieler[ich];
    const g = S.galaxieVon(s, p);
    const w = S.kommandantErmitteln(s, g.id);
    const ichKom = g.kommandant === ich;
    const stimmen = g.stimmen || {};
    const name = (id) => (s.spieler[id] ? esc(s.spieler[id].name) : '–');
    const menschen = S.mitglieder(s, g.id).filter((q) => !q.npc);
    const zeilen = menschen.sort((a, b) => (w.zaehl[b.id] || 0) - (w.zaehl[a.id] || 0)).map((q) => {
      const n = w.zaehl[q.id] || 0;
      const ja = (g.ausschluss && g.ausschluss[q.id]) || [];
      const ichJa = ja.includes(ich);
      const basis = menschen.filter((x) => !x.inaktiv && x.id !== q.id).length;
      return `<tr class="${q.id === ich ? 'ich' : ''}">
        <td><b>${esc(q.name)}</b>${g.kommandant === q.id ? ' <span class="platz">Kommandant</span>' : ''}${q.inaktiv ? ' <span class="leise">(inaktiv)</span>' : ''}</td>
        <td class="z"><b>${n}</b></td>
        <td>${stimmen[q.id] ? name(stimmen[q.id]) : '<span class="leise">–</span>'}</td>
        <td>${stimmen[ich] === q.id ? '<span class="gut">deine Stimme</span>' : `<button data-a="waehlen" data-w="${q.id}" ${q.id === ich ? 'title="Du darfst dich selbst wählen"' : ''}>Wählen</button>`}</td>
        <td class="klein">${q.id === ich ? '<span class="leise">–</span>' : `${ja.length} von ${Math.floor(basis / 2) + 1} nötig
          <button data-a="ausschluss" data-w="${q.id}|${ichJa ? 0 : 1}">${ichJa ? 'Ja zurückziehen' : 'Ja zum Ausschluss'}</button>`}
          ${ja.length ? `<br><span class="leise">Ja: ${ja.map(name).join(', ')}</span>` : ''}</td>
        <td>${(g.vertreter || []).includes(q.id) ? '<span class="gold klein">Vertreter</span> ' : ''}${ichKom && q.id !== ich ? `<button data-a="vertreter" data-w="${q.id}" class="mini">${(g.vertreter || []).includes(q.id) ? 'abberufen' : 'ernennen'}</button>` : ''}</td>
        <td><button data-a="inaktiv" data-w="${q.id}" title="Nur zum Testen: Inaktive zählen bei Wahlen nicht mit">${q.inaktiv ? 'aktiv setzen' : 'inaktiv setzen'}</button></td></tr>`;
    }).join('');
    const kasse = g.kasse || { metall: 0, kristall: 0 };
    const tr = E.troja;
    const imBau = (g.bau || []).map((b) => `${b.anzahl} Troja, fertig in ${tickText(b.fertig - s.tick)}`).join(', ');
    return `<div class="panel abschnitt"><h2>Kommandant von ${esc(g.name)}</h2>
        <div class="bilanz">
          <div><span class="etikett">Kommandant</span><b class="gross-wert">${g.kommandant ? name(g.kommandant) : '<span class="warn">unbesetzt</span>'}</b>${s.testKommandant === g.kommandant && g.kommandant ? '<span class="warn klein">per Testschalter</span>' : ''}</div>
          <div><span class="etikett">Mehrheit</span><b class="gross-wert">${w.noetig} Stimmen</b><span class="leise klein">von ${w.aktiv} aktiven Mitgliedern</span></div>
          <div><span class="etikett">Deine Stimme</span><b class="gross-wert">${stimmen[ich] ? name(stimmen[ich]) : '–'}</b>${stimmen[ich] ? '<button data-a="waehlen" data-w="" class="klein">zurückziehen</button>' : ''}</div>
        </div>
        <div class="overflow"><table><tr><th>Mitglied</th><th class="z">Stimmen</th><th>Wählt</th><th>Deine Wahl</th><th>Ausschluss</th><th title="Vertreter dürfen mit dem Kommandanten Posten in Bonusgalaxien bauen">Vertreter</th><th>Test</th></tr>${zeilen}</table></div>
        <p class="leise klein">Die Wahl ist jederzeit offen, jeder sieht, wer wen wählt, du darfst dich selbst wählen. Gewählt ist, wer mehr als die Hälfte der aktiven Mitglieder hinter sich hat.
          Bei Gleichstand (genau die Hälfte) bleibt der bisherige Kommandant. Ohne Mehrheit bleibt das Amt frei. Inaktive zählen nicht mit. NPCs wählen nicht. <span class="platz">Lesart</span><br>
          Ausschluss: offene Abstimmung ohne Zeitlimit, nicht abstimmen zählt als Nein. Wer ausgeschlossen wird, kommt in eine andere Galaxie.</p></div>
      <div class="raster">
        <div class="panel abschnitt"><h2>Steuer und Kasse</h2>
          <p><span class="etikett">Galaxiekasse</span><b>${zahl(kasse.metall)}</b> Metall · <b>${zahl(kasse.kristall)}</b> Kristall</p>
          <p><span class="etikett">Steuersatz Metall</span><b class="gross-wert">${S.steuerSatz(g, 'metall')} %</b></p>
          <p><span class="etikett">Steuersatz Kristall</span><b class="gross-wert">${S.steuerSatz(g, 'kristall')} %</b></p>
          ${ichKom ? `<div class="steuer-form"><label>Metall <input type="number" id="gSteuerM" min="0" max="${C.STEUER_MAX_PROZENT}" value="${S.steuerSatz(g, 'metall')}"> %</label>
            <label>Kristall <input type="number" id="gSteuerK" min="0" max="${C.STEUER_MAX_PROZENT}" value="${S.steuerSatz(g, 'kristall')}"> %</label><button data-a="steuer">Festlegen</button></div>`
            : '<p class="leise">Nur der Kommandant legt die Sätze fest.</p>'}
          <p class="leise klein">Je 0 bis ${C.STEUER_MAX_PROZENT} %, für Metall und Kristall getrennt. Jedes Mitglied zahlt sie je Tick auf seinen Ertrag aus Minen und Robotern. Bei jeder Änderung bekommen alle Mitglieder eine Mitteilung. Keine freien Auszahlungen an Mitglieder.</p></div>
        <div class="panel abschnitt"><h2>Name und Bild der Galaxie</h2>
          <p class="gb-kopf">${galBild(g, 'gb-gross')}<b class="gross-wert">${esc(g.name)}</b></p>
          ${ichKom ? `<div class="zeile"><span class="etikett">Name</span><input type="text" id="gName" maxlength="${C.GALAXIE_NAME_MAX}" value="${esc(g.name)}"></div>
            <div class="gb-wahl" role="radiogroup" aria-label="Galaxiebild">${Object.entries(C.GALAXIE_BILDER).map(([k, n]) => `<label class="gb-opt" title="${esc(n)}"><input type="radio" name="gBild" value="${k}" ${g.bild === k ? 'checked' : ''}><svg class="gb"><use href="#gb-${k}"/></svg><span>${esc(n)}</span></label>`).join('')}</div>
            <div class="zeile"><button data-a="galgestalten">Speichern</button></div>` : '<p class="leise">Name und Bild legt der Kommandant fest.</p>'}
          <p class="leise klein">Das Bild kommt aus einer festen Auswahl. Alle Mitglieder bekommen eine Mitteilung, wenn sich etwas ändert.</p></div>
        ${umzugHtml()}
        <div class="panel abschnitt"><h2>Galaxiegebäude</h2>
          <p><span class="etikett">Troja (Raumbasis)</span><b class="gross-wert">${zahl(g.troja)}</b><span class="leise klein">schützt alle Mitglieder</span></p>
          ${imBau ? `<p>Im Bau: ${imBau}</p>` : ''}
          ${ichKom ? `<div class="zeile"><input type="number" id="gTroja" min="1" value="1"><button data-a="galtroja">Troja bauen</button></div>
            <p class="leise klein">Je Troja ${zahl(tr.kosten.metall)} Metall und ${zahl(tr.kosten.kristall)} Kristall aus der Kasse, Bauzeit ${tickText(tr.bauzeit)}.</p>
            <p><span class="etikett">Scanblocker der Galaxie</span><b>${zahl(g.blocker || 0)}</b> <span class="leise klein">(je Mitglied ${zahl(Math.floor((g.blocker || 0) / Math.max(1, S.mitglieder(s, g.id).length)))})</span></p>
            <div class="zeile"><input type="number" id="gBlocker" min="1" value="100"><button data-a="galblocker">Scanblocker für alle bauen</button></div>`
            : '<p class="leise">Nur der Kommandant baut aus der Kasse.</p>'}</div>
        <div class="panel"><h2>Kommt später</h2>
          <ul class="klein"><li>Einladungen in geschlossene Galaxien (mit den Allianzen)</li><li>Kassenchef und Aufbauhilfe über eingereichte Kampfberichte</li>
          <li>Kommandozentrale (Schutz der Roboter)</li><li>Galaxieflotte</li></ul></div>
      </div>`;
  }

  // Text mit Scan-Links: [scan:sc12] wird zu einem Knopf, der den Scan zeigt
  const mitLinks = (t) => esc(t).replace(/\n/g, '<br>').replace(/\[scan:(sc\d+)\]/g, (m, id) => {
    const b = S.scanNachId(s, id);
    return b ? `<button data-a="scanzeigen" data-w="${id}" class="mini">🔭 ${S.SCANS[b.typ].name} ${esc(s.spieler[b.ziel] ? s.spieler[b.ziel].name : '')} (Tick ${b.tick})</button>` : '<span class="leise">[Scan nicht mehr vorhanden]</span>';
  });
  const personName = (id) => (id === 'system' ? 'System' : s.spieler[id] ? esc(s.spieler[id].name) : 'unbekannt');

  // Scan-Buchstaben S E G M N (nur erforschte), wie in GN; Farbe zeigt, ob schon ein Scan da ist
  function scanKnoepfe(ziel) {
    const p = s.spieler[ich];
    const k = Object.keys(S.SCANS).filter((t) => S.kannScan(p, t));
    if (!k.length) return '';
    return `<span class="scans">${k.map((t) => {
      const l = S.letzterScan(s, ich, ziel, t);
      return `<button data-a="scan" data-w="${ziel}|${t}" class="mini ${l ? 'hat' : ''}" title="${S.SCANS[t].name} (${zahl(C.SCAN_KOSTEN[t])} Kristall)${l ? ', letzter: Tick ' + l.tick : ''}">${S.SCANS[t].kurz}</button>`;
    }).join('')}</span> `;
  }

  // Ein Scanbericht als Dossier: Kopf mit Ziel und Genauigkeit, Reiter je Scanart, Inhalt als Kacheln
  const SCAN_SYM = { sektor: 'scan', einheiten: 'u-jason', geschuetz: 'u-hektor', militaer: 'flotte', nachrichten: 'brief' };
  function genauRing(g) {
    const u = 2 * Math.PI * 26, f = g >= 0.8 ? '#6FD6A8' : g >= 0.4 ? '#F5C542' : '#FF6B6B';
    return `<svg class="gring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="none" stroke="#22304F" stroke-width="7"/>
      <circle cx="32" cy="32" r="26" fill="none" stroke="${f}" stroke-width="7" stroke-dasharray="${(u * g).toFixed(1)} ${u.toFixed(1)}" transform="rotate(-90 32 32)" stroke-linecap="round"/>
      <text x="32" y="37" text-anchor="middle" fill="${f}">${Math.round(g * 100)}%</text></svg>`;
  }
  function scanBerichtHtml(b) {
    const zp = s.spieler[b.ziel];
    // Reiter: neuester Scan je Art für dieses Ziel (eigene, eingefügte, Datenbank)
    const bekannt = zp ? S.bekannteScans(s, ich, b.ziel) : {};
    const eigeneLetzte = {};
    for (const t of Object.keys(S.SCANS)) { const l = (((s.scans || {})[ich] || {})[b.ziel] || {})[t] || []; if (l[0]) eigeneLetzte[t] = l[0]; }
    const reiterHtml = Object.keys(S.SCANS).map((t) => {
      const x = t === b.typ ? b : (bekannt[t] && bekannt[t].bericht) || eigeneLetzte[t];
      const an = t === b.typ;
      if (x) return `<button class="sreiter${an ? ' aktiv' : ''}${x.erfolg ? '' : ' fehl'}" data-a="scanzeigen" data-w="${x.id}">${ic(SCAN_SYM[t])} ${S.SCANS[t].name}<small>${x.erfolg ? (s.tick - x.tick ? 'vor ' + (s.tick - x.tick) + ' T' : 'neu') : 'gescheitert'}</small></button>`;
      const grund = scanGrund(t);
      return `<button class="sreiter leer" data-a="scan" data-w="${b.ziel}|${t}" ${grund ? `disabled title="${esc(grund.text)}"` : `title="Jetzt scannen (${zahl(C.SCAN_KOSTEN[t])} Kristall)"`}>${ic(SCAN_SYM[t])} ${S.SCANS[t].name}<small>${grund ? 'gesperrt' : '+ scannen'}</small></button>`;
    }).join('');
    const kopf = `<div class="dossier-kopf">
        ${b.erfolg ? genauRing(b.genauigkeit) : `<div class="gring fehl">✗</div>`}
        <div class="dk-text"><span class="etikett">${ic(SCAN_SYM[b.typ])} ${S.SCANS[b.typ].name} · ${spielzeit(b.tick)} · von ${personName(b.von)}</span>
          <h2>${esc(zp ? zp.name : '?')} ${zp ? `<span class="leise">${zp.galaxie}:${zp.platz}${zp.npc ? ' · NPC' : ''}</span>` : ''}</h2>
          ${b.erfolg ? `<small class="leise">${b.genauigkeit < 1 ? 'Zahlen können um bis zu ' + Math.round((1 - b.genauigkeit) * 100) + ' % daneben liegen.' : 'Alle Zahlen genau.'}</small>` : ''}</div>
        ${zp ? `<div class="dk-knoepfe"><button class="mini" data-a="galspieler" data-w="${zp.id}">${ic('galaxie')} In der Galaxie zeigen</button>
          ${zp.galaxie !== s.spieler[ich].galaxie ? `<button class="mini angr" data-a="schnell" data-w="angriff|${zp.id}">${ic('angriff')} Angreifen</button>` : ''}</div>` : ''}
      </div><div class="sreiterleiste">${reiterHtml}</div>`;
    if (!b.erfolg) return `${kopf}<div class="scanfehl">${ic('blocker')}<div><b>Gescheitert.</b><p>Die Scanblocker des Ziels waren mindestens so viele wie deine Verstärker. Das Ziel weiß jetzt, dass du es versucht hast. Mehr Verstärker helfen.</p></div></div>`;
    const d = b.daten;
    const wert = (o) => Object.entries(o || {}).reduce((a, [t, n]) => a + n * (E[t].kosten.metall + E[t].kosten.kristall), 0);
    let inhalt = '';
    if (b.typ === 'sektor') {
      const kachel = (sym, cls, wort, w, unter) => `<div class="skachel ${cls}">${ic(sym)}<div><small>${wort}</small><b>${zahl(w)}</b>${unter ? `<em>${unter}</em>` : ''}</div></div>`;
      inhalt = `<div class="skacheln">
        ${kachel('roboter', 'rob', 'Bergbauroboter', d.roboterMetall + d.roboterKristall, `${zahl(d.roboterMetall)} Metall · ${zahl(d.roboterKristall)} Kristall`)}
        ${kachel('punkte', '', 'Punkte', d.punkte)}
        ${kachel('flotte', 'schiff', 'Schiffe', d.schiffe, 'alle, auch unterwegs')}
        ${kachel('vert', 'gesch', 'Geschütze', d.geschuetze)}
        ${kachel('metall', 'res', 'Rohstoffe', d.metall + d.kristall, `${zahl(d.metall)} Metall · ${zahl(d.kristall)} Kristall`)}</div>`;
    } else if (b.typ === 'einheiten' || b.typ === 'geschuetz') {
      const n = Object.values(d.einheiten).reduce((a, x) => a + x, 0);
      inhalt = `<div class="ssumme"><b>${zahl(n)}</b> ${b.typ === 'geschuetz' ? 'Geschütze' : 'Schiffe'} · Wert etwa <b>${zahl(wert(d.einheiten))}</b></div>
        <div class="sgross">${schiffKacheln(d.einheiten).replace('keine Schiffe', b.typ === 'geschuetz' ? 'keine Geschütze' : 'keine Schiffe')}</div>`;
    } else if (b.typ === 'militaer') {
      inhalt = `<div class="sflotten">${d.flotten.map((f, i) => {
        const angr = /^Angriff/.test(f.ort), vert = /^Verteidigung/.test(f.ort);
        return `<div class="fkarte ${i === 0 ? 'heim' : angr ? 'angr' : vert ? 'vert' : 'rueck'}"><div class="fkopf">${ic(i === 0 ? 'planet' : angr ? 'angriff' : vert ? 'vert' : 'flotte')}<div><b>${esc(f.ort)}</b><small>${zahl(Object.values(f.einheiten).reduce((a, x) => a + x, 0))} Schiffe · Wert etwa ${zahl(wert(f.einheiten))}</small></div></div>${schiffKacheln(f.einheiten)}</div>`;
      }).join('')}</div>`;
    } else {
      inhalt = d.nachrichten.length ? `<ul class="snachr">${d.nachrichten.map((n) => `<li><span class="stick">Tick ${n.tick}</span><span>${esc(n.text)}</span></li>`).join('')}</ul>` : '<p class="leise">Keine Nachrichten.</p>';
    }
    return `${kopf}<div class="dossier-inhalt">${inhalt}</div>
      <div class="dossier-fuss">${b.von !== ich ? `<button data-a="scanuebernehmen" data-w="${b.id}" class="an" title="Die Werte erscheinen dann in deiner Galaxieübersicht">In meine Übersicht einfügen</button>` : ''}<button data-a="scanteilen" data-w="${b.id}" title="Den Link in den Galaxie-Chat schreiben">${ic('chat')} Im Galaxie-Chat teilen</button>
        <button data-a="scankopieren" data-w="${b.id}" title="Link zum Einfügen in Chat, Brief oder Forum">Link kopieren</button> <code>${S.scanLink(b)}</code></div>`;
  }

  // Aufklärung: Verstärker, Blocker, scannen, Scan-Datenbank
  function aufklaerungSeite() {
    const p = s.spieler[ich];
    const g = S.galaxieVon(s, p);
    const anteil = S.blockerVon(s, ich) - (p.blocker || 0);
    const vk = C.VERSTAERKER_KOSTEN, bk = C.BLOCKER_KOSTEN;
    const typen = Object.keys(S.SCANS);
    const scanZeilen = typen.map((t) => {
      const grund = scanGrund(t);
      return `<button class="scankarte${grund ? ' zu' : ''}" data-a="scanform" data-w="${t}" ${grund ? `disabled title="${esc(grund.text)}"` : ''}>
        <span class="sk-sym">${ic(SCAN_SYM[t])}</span><b>${S.SCANS[t].name}</b><small>${SCAN_WAS[t]}</small>
        <span class="sk-preis">${grund ? (S.kannScan(p, t) ? (p.verstaerker > 0 ? 'zu wenig Kristall' : 'erst Verstärker bauen') : 'Forschung fehlt') : zahl(C.SCAN_KOSTEN[t]) + ' Kristall'}</span></button>`;
    }).join('');
    const offen = scanAnsicht ? S.scanNachId(s, scanAnsicht) : null;
    // [GN] Interstellare Datenbank: Scans aller Mitglieder für die ganze Galaxie
    let db = (s.scans || {})[ich] || {};
    if (S.gebaeudeStufe(S.galaxieVon(s, p), 'datenbank')) {
      db = {};
      for (const q of S.mitglieder(s, p.galaxie)) for (const [ziel, zu] of Object.entries((s.scans || {})[q.id] || {})) for (const [t, l] of Object.entries(zu)) {
        const z = db[ziel] || (db[ziel] = {});
        z[t] = (z[t] || []).concat(l).sort((x, y) => y.tick - x.tick);
      }
    }
    const dbZeilen = Object.entries(db).map(([ziel, zu]) => {
      const zp = s.spieler[ziel];
      const zellen = typen.map((t) => {
        const l = zu[t] || [];
        if (!l.length) return '<td class="leise">–</td>';
        const neu = l[0];
        return `<td><button data-a="scanzeigen" data-w="${neu.id}" class="dbchip ${neu.erfolg ? 'hat' : 'fehl'}${scanAnsicht === neu.id ? ' aktiv' : ''}" title="Tick ${neu.tick}">${neu.erfolg ? Math.round(neu.genauigkeit * 100) + ' %' : '✗'}<small>${s.tick - neu.tick ? 'vor ' + (s.tick - neu.tick) + ' T' : 'neu'}</small></button>
          ${l.length > 1 ? `<details class="klein"><summary>${l.length - 1} ältere</summary>${l.slice(1).map((x) => `<button data-a="scanzeigen" data-w="${x.id}" class="mini">T${x.tick}</button>`).join(' ')}</details>` : ''}</td>`;
      }).join('');
      return `<tr><td><b>${esc(zp ? zp.name : '?')}</b> <span class="leise">${zp ? zp.galaxie + ':' + zp.platz : ''}</span></td>${zellen}</tr>`;
    }).join('');
    const V = p.verstaerker || 0, B = S.blockerVon(s, ich);
    const schaetz = Math.min(aufSchaetzung, Math.max(V * 2, 10));
    const gen = V > 0 ? Math.max(0, (V - schaetz) / V) : 0;
    // Radar: jeder gescannte Spieler ist ein Punkt, je neuer der Scan, desto näher an der Mitte
    const punkte = Object.entries(db).slice(0, 24).map(([ziel, zu], i) => {
      const letzte = Math.max(...Object.values(zu).map((l) => (l[0] ? l[0].tick : 0)));
      const alter = Math.min(1, (s.tick - letzte) / 96);
      const a = (i * 137.5 * Math.PI) / 180, r = 30 + alter * 95;
      const ok = Object.values(zu).some((l) => l[0] && l[0].erfolg);
      return `<circle cx="${(140 + Math.cos(a) * r).toFixed(1)}" cy="${(140 + Math.sin(a) * r).toFixed(1)}" r="4" fill="${ok ? '#A8E0C8' : '#FF6B6B'}" class="blip"><title>${esc((s.spieler[ziel] || {}).name || '?')}</title></circle>`;
    }).join('');
    return `<div class="bereich" style="--farbe:#A8E0C8">
      ${bereichKopf('scan', 'Aufklärung', 'Sieh, was der Gegner hat, und verstecke, was du hast')}
      <h2 class="schritt"><span>1</span> Ziel wählen und scannen</h2>
      <div class="karte-box scanwahl">
        <div class="zeile"><label>Ziel <select id="scZiel">${spielerOptionen(scanAnsicht && S.scanNachId(s, scanAnsicht) ? S.scanNachId(s, scanAnsicht).ziel : undefined)}</select></label>
          <span class="leise klein">Schneller: in der Galaxieübersicht auf ein verschwommenes Feld klicken.</span></div>
        <div class="scankarten">${scanZeilen}</div>
        <p class="leise klein">Kosten [GN] in Kristall. Ein gescheiterter Scan kostet auch, und das Ziel erfährt, wer es war.</p></div>
      <h2 class="schritt"><span>2</span> Ergebnis</h2>
      ${offen ? `<div class="karte-box dossier" id="scanBericht">${scanBerichtHtml(offen)}</div>` : '<div class="karte-box"><p class="leise">Noch kein Scan ausgewählt. Scanne oben ein Ziel oder öffne unten einen gespeicherten Scan.</p></div>'}
      <h2 class="schritt"><span>3</span> Deine Ausrüstung</h2>
      <div class="ausruestung">
        <div class="karte-box auf-karte verst"><span class="etikett">${ic('scan')} Scanverstärker</span>
          <b class="gross-wert c-scan">${zahl(V)}</b>
          ${p.tech.sektorscan ? `<div class="zeile"><input type="number" id="aufV" min="1" value="10"><button data-a="aufbau" data-w="verstaerker" class="scan">${ic('scan')} Bauen</button></div>
            <p class="leise klein">Je ${zahl(vk.metall)} Metall und ${zahl(vk.kristall)} Kristall, sofort fertig. <span class="platz">Platzhalter</span></p>`
            : `<p class="warn">Braucht die Forschung Sektorscan.</p><button class="mini" data-a="techzeigen" data-w="sektorscan">${ic('t-labor')} Im Technologiebaum zeigen</button>`}</div>
        <div class="karte-box auf-karte block"><span class="etikett">${ic('blocker')} Scanblocker (dein Scanschutz)</span>
          <b class="gross-wert c-vert">${zahl(B)}</b><span class="leise klein">${zahl(p.blocker || 0)} eigene${anteil ? ' + ' + zahl(anteil) + ' Anteil der Galaxie' : ''}</span>
          ${p.tech.stoerfelder ? `<div class="zeile"><input type="number" id="aufB" min="1" value="10"><button data-a="aufbau" data-w="blocker" class="vert">${ic('blocker')} Bauen</button></div>`
            : `<p class="warn">Braucht die Forschung Optoelektrische Störfelder.</p><button class="mini" data-a="techzeigen" data-w="stoerfelder">${ic('t-labor')} Im Technologiebaum zeigen</button>`}
          <p class="leise klein">Je ${zahl(bk.metall)} Metall und ${zahl(bk.kristall)} Kristall. <span class="platz">Platzhalter</span> Die Galaxie kann aus der Kasse Blocker für alle bauen (${zahl(g.blocker || 0)} gebaut).</p></div>
        <div class="karte-box genau">
          <span class="etikett">So genau wird dein Scan</span>
          <div class="genau-zahl ${V && gen > 0 ? '' : 'schlecht'}">${V ? Math.round(gen * 100) + ' %' : '–'}</div>
          <div class="genau-balken"><i style="width:${Math.round(gen * 100)}%"></i></div>
          <label class="klein">Geschätzte Blocker des Ziels: <b id="aufSchaetzWert">${zahl(schaetz)}</b>
            <input type="range" id="aufSchaetz" min="0" max="${Math.max(V * 2, 10)}" value="${schaetz}" style="width:100%"></label>
          <p class="klein" style="margin:0">Genauigkeit = (Verstärker − Blocker) ÷ Verstärker. ${V ? `Ab <b>${zahl(V)}</b> Blockern beim Ziel scheitert dein Scan.` : 'Ohne Verstärker kein Scan.'}</p></div>
        <div class="radar klein-radar"><svg viewBox="0 0 280 280" role="img" aria-label="Radar">
          <defs><linearGradient id="sweepG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A8E0C8" stop-opacity="0"/><stop offset="1" stop-color="#A8E0C8" stop-opacity=".45"/></linearGradient></defs>
          <circle cx="140" cy="140" r="130" fill="#0A1A1C" stroke="#2A5A50"/>
          ${[95, 62, 30].map((r) => `<circle cx="140" cy="140" r="${r}" fill="none" stroke="#2A5A50" stroke-dasharray="3 5"/>`).join('')}
          <path d="M140 10 V270 M10 140 H270" stroke="#2A5A50" stroke-width=".8"/>
          <g class="sweep"><path d="M140 140 L140 10 A130 130 0 0 1 252.6 75 Z" fill="url(#sweepG)"/></g>
          ${punkte}
          <circle cx="140" cy="140" r="6" fill="#4CC9F0"/></svg>
          <span class="leise klein">Gescannte Spieler: grün geglückt, rot gescheitert, nahe der Mitte = frisch</span></div>
      </div>
      <h2 class="schritt"><span>4</span> Gespeicherte Scans</h2>
      <div class="karte-box"><p class="leise klein" style="margin-top:0">Automatisch gespeichert, je Ziel und Scanart die letzten ${C.SCAN_HISTORIE}. Klick öffnet den Scan oben unter „Ergebnis“.</p>
        ${dbZeilen ? `<div class="overflow"><table><tr><th>Ziel</th>${typen.map((t) => `<th>${S.SCANS[t].name}</th>`).join('')}</tr>${dbZeilen}</table></div>` : '<p class="leise">Noch keine Scans.</p>'}</div></div>`;
  }

  // Spielerauswahl für Briefe, Blockliste und Privatchat
  function spielerOptionen(gewaehlt) {
    return Object.values(s.spieler).filter((q) => q.id !== ich).sort((a, b) => (a.npc - b.npc) || a.name.localeCompare(b.name))
      .map((q) => `<option value="${q.id}" ${q.id === gewaehlt ? 'selected' : ''}>${esc(q.name)}${q.npc ? ' (NPC)' : ''} – ${q.galaxie}:${q.platz}</option>`).join('');
  }

  // Postfach: Briefe, Kampfberichte (je Tick und Abschluss), Gesendet
  function briefeSeite() {
    const p = s.spieler[ich];
    const name = personName;
    const ein = S.posteingang(s, ich), aus = S.postausgang(s, ich);
    let oben = '';
    const offen = (s.briefe || []).find((b) => b.id === briefAnsicht);
    if (offen) {
      const eingehend = offen.an === ich;
      let inhalt = `<div class="beitrag">${mitLinks(offen.text)}</div>`;
      if (offen.art === 'kampf') {
        const ber = S.berichtNachId(s, offen.berichtId);
        inhalt = ber ? `<p class="leise">${PHASEN[ber.phase]}</p>${berichtTabelle(ber)}` : inhalt;
      } else if (offen.art === 'abschluss') {
        const d = offen.abschluss;
        const r = d.roboter.metall + d.roboter.kristall;
        const ichAngr = d.angreifer === s.spieler[ich].name;
        inhalt = `<div class="bilanz">
            <div><span class="etikett">Roboter gekapert</span><b class="gross-wert ${!r ? '' : ichAngr ? 'gut' : 'schlecht'}">${zahl(r)}</b><span class="leise klein">${d.roboter.metall} Metall · ${d.roboter.kristall} Kristall</span></div>
            <div><span class="etikett">Kampfticks</span><b class="gross-wert">${d.ticks}</b><span class="leise klein">Tick ${d.von}–${d.bis}</span></div></div>
          <p><b>Verluste ${esc(d.angreifer)}:</b> <span class="schlecht">${esc(d.verlusteAngreifer)}</span></p>
          <p><b>Verluste Verteidiger:</b> ${esc(d.verlusteVerteidiger)}</p>
          <p><b>${esc(d.angreifer)} behält:</b> ${esc(d.uebrig)}</p>`;
      }
      oben = `<div class="panel abschnitt"><p><button data-a="briefliste" data-w="${eingehend ? briefFilter : 'ausgang'}">◀ Zurück</button></p>
        <span class="etikett">${eingehend ? 'Von ' + name(offen.von) : 'An ' + name(offen.an)} · ${spielzeit(offen.tick)}</span>
        <h2>${esc(offen.betreff)}</h2>${inhalt}
        <div class="zeile">${eingehend && offen.von !== 'system' ? `<button data-a="briefantwort" data-w="${offen.id}" class="an">Antworten</button>` : ''}
          <button data-a="briefspeichern" data-w="${offen.id}">${(eingehend ? offen.gespeichert : offen.ausgangGespeichert) ? '★ Gespeichert (aus dem Logbuch nehmen)' : '☆ Speichern'}</button>
          <button data-a="briefloeschen" data-w="${offen.id}">✕ Löschen</button></div></div>`;
    } else {
      const ansicht = briefAnsicht === 'ausgang' ? 'ausgang' : briefFilter;
      const kat = (b) => S.briefKategorie(b);
      const liste = ansicht === 'ausgang' ? aus : ansicht === 'alle' ? ein : ansicht === 'gespeichert' ? [...ein.filter((b) => b.gespeichert), ...aus.filter((b) => b.ausgangGespeichert)] : ein.filter((b) => kat(b) === ansicht);
      const symbol = (b) => (b.art === 'abschluss' ? '🏁' : b.art === 'kampf' ? '⚔' : b.art === 'fertig' ? (b.gebaeude ? tic(b.gebaeude) : b.tech ? tic(b.tech) : b.einheit ? uic(b.einheit) : '🏗') : b.art === 'scan' ? ic('scan') : kat(b) === 'gemeinschaft' ? ic('galaxie') : '✉');
      const gesp = (b) => (b.an === ich ? b.gespeichert : b.ausgangGespeichert);
      const zeilen = liste.slice(0, 200).map((b) => `<tr class="${!b.gelesen && b.an === ich ? 'ungelesen' : ''} ${briefWahl.has(b.id) ? 'gewaehlt' : ''}">
        <td class="bwahl"><input type="checkbox" data-briefwahl="${b.id}" ${briefWahl.has(b.id) ? 'checked' : ''} aria-label="auswählen"></td>
        <td>${b.an === ich ? name(b.von) : 'an ' + name(b.an)}</td>
        <td><a href="#" data-a="briefoeffnen" data-w="${b.id}"><span class="bsym">${symbol(b)}</span> ${!b.gelesen && b.an === ich ? '<b>' + esc(b.betreff) + '</b>' : esc(b.betreff)}</a></td>
        <td class="leise klein">${spielzeit(b.tick)}</td>
        <td class="baktion"><button class="mini ${gesp(b) ? 'gespeichert' : ''}" data-a="briefspeichern" data-w="${b.id}" title="${gesp(b) ? 'Gespeichert, Klick nimmt es aus dem Logbuch' : 'Speichern: bleibt dauerhaft im Logbuch'}">${gesp(b) ? '★' : '☆'}</button><button class="mini" data-a="briefloeschen" data-w="${b.id}" title="Löschen">✕</button></td></tr>`).join('');
      const neu = (f) => ein.filter((b) => !b.gelesen && f(b)).length;
      const REIT = [['alle', '📥 Alles', () => true], ['briefe', '✉ Briefe', (b) => kat(b) === 'briefe'], ['kampf', '⚔ Kampfberichte', (b) => kat(b) === 'kampf'], ['scan', '🔭 Scans', (b) => kat(b) === 'scan'], ['fertig', '🏗 Fertig gebaut', (b) => kat(b) === 'fertig'], ['gemeinschaft', '🌌 Galaxie & Allianz', (b) => kat(b) === 'gemeinschaft'], ['gespeichert', '★ Gespeichert', () => false], ['ausgang', '📤 Gesendet', () => false]];
      const anzahl = (k, f) => (k === 'ausgang' ? aus.length : k === 'gespeichert' ? ein.filter((b) => b.gespeichert).length + aus.filter((b) => b.ausgangGespeichert).length : ein.filter(f).length);
      const tab = ([k, t, f]) => { const n = neu(f); return `<button data-a="briefliste" data-w="${k}" class="breiter ${ansicht === k ? 'aktiv' : ''} ${n ? 'hatneu' : ''}">${t} <span class="bzahl">${n ? n + ' neu' : anzahl(k, f)}</span></button>`; };
      const gewaehlt = liste.filter((b) => briefWahl.has(b.id)).length;
      oben = `<div class="panel abschnitt"><h2>Postfach</h2><div class="breiterleiste">${REIT.map(tab).join('')}</div>
        <div class="zeile bleiste"><label class="klein"><input type="checkbox" data-briefalle="1" ${liste.length && gewaehlt === Math.min(200, liste.length) ? 'checked' : ''}> alle hier</label>
          <button class="mini" data-a="briefwahlspeichern" ${gewaehlt ? '' : 'disabled'}>☆ Ausgewählte speichern${gewaehlt ? ' (' + gewaehlt + ')' : ''}</button>
          <button class="mini" data-a="briefwahlloeschen" ${gewaehlt ? '' : 'disabled'}>✕ Ausgewählte löschen${gewaehlt ? ' (' + gewaehlt + ')' : ''}</button>
          ${ansicht !== 'gespeichert' ? `<button class="mini" data-a="briefgelesenloeschen" data-w="${ansicht}">${ansicht === 'ausgang' ? 'Alle gesendeten löschen' : 'Gelesene hier löschen'}</button>` : ''}
          ${neu(() => true) ? '<button data-a="allesgelesen" class="mini">alles als gelesen markieren</button>' : ''}</div>
        ${zeilen ? `<div class="overflow"><table class="btab"><tr><th></th><th>${ansicht === 'ausgang' ? 'Empfänger' : 'Absender'}</th><th>Betreff</th><th>Wann</th><th></th></tr>${zeilen}</table></div>` : '<p class="leise">Nichts da.</p>'}
        <p class="leise klein">☆ speichert eine Nachricht im Logbuch (Reiter „Gespeichert“): sie bleibt dauerhaft und wird beim Sammel-Löschen übersprungen. Einzeln mit ✕ lässt sie sich trotzdem löschen. Die Reiter sind vorsortiert. <span class="platz">Lesart</span></p></div>`;
    }
    const blockiert = (p.blockiert || []).map((id) => `<span class="chip">${name(id)} <button data-a="freigeben" data-w="${id}" class="klein">freigeben</button></span>`).join(' ');
    return `${oben}
      <div class="raster">
      <div class="panel abschnitt"><h2>Brief schreiben</h2>
        <p><label>An<br><select id="brAn">${spielerOptionen()}</select></label></p>
        <p><input type="text" id="brBetreff" placeholder="Betreff" class="breit"></p>
        <p><textarea id="brText" rows="5" placeholder="Text"></textarea></p>
        <button data-a="briefsenden" class="an">Senden</button></div>
      <div class="panel abschnitt"><h2>Blockierte Spieler</h2>
        <p>${blockiert || '<span class="leise">Niemand.</span>'}</p>
        <div class="zeile"><select id="blWen">${spielerOptionen()}</select><button data-a="blockieren">Blockieren</button></div>
        <p class="leise klein">Blockierte können dir keine Briefe und keine Privatchats schicken, ihre Chatnachrichten siehst du nicht. Angriffe und andere Spielhandlungen bleiben möglich. <span class="platz">Lesart</span></p></div>
      </div>`;
  }

  // Chatfenster: ein Fenster für alles, umschaltbar
  function zeichneChat() {
    const el = document.getElementById('chat');
    if (!chatOffen) { el.hidden = true; return; }
    el.hidden = false;
    const p = s.spieler[ich];
    if (!S.chatDarf(s, ich, chatKanal)) chatKanal = 'alle';
    const name = (id) => (s.spieler[id] ? esc(s.spieler[id].name) : '?');
    const privat = S.privatChats(s, ich);
    const reiterKnopf = (k, t) => `<button data-a="chatkanal" data-w="${k}" class="${k === chatKanal ? 'an' : ''}">${t}</button>`;
    const kanaele = [reiterKnopf('alle', 'Alle'), reiterKnopf('galaxie:' + p.galaxie, 'Galaxie'),
      (() => { const a = S.allianzVonSpieler(s, p); return a && S.chatDarf(s, ich, 'allianz:' + a.id) ? reiterKnopf('allianz:' + a.id, 'Allianz') : `<button disabled title="${a ? 'braucht das Komplexe Kommunikationsnetzwerk' : 'Deine Galaxie ist in keiner Allianz'}">Allianz</button>`; })(),
      ...privat.map((k) => reiterKnopf(k, '👤 ' + name(k.slice(7).split('|').find((x) => x !== ich))))].join('');
    const msgs = S.chatLesen(s, ich, chatKanal).slice(-60).map((m) => `<div class="chatzeile"><span class="leise klein">${spielzeit(m.tick).replace('Tag ', 'T')}</span>
      <b>${name(m.von)}</b>${m.von !== ich ? ` <button data-a="chatprivat" data-w="${m.von}" class="mini" title="Privatchat">👤</button>` : ''}: ${mitLinks(m.text)}</div>`).join('');
    el.innerHTML = `<div class="chatkopf"><b>Chat</b><button data-a="chatauf" class="mini" title="Schließen">✕</button></div>
      <div class="chatkanaele">${kanaele}</div>
      <div class="chatliste" id="chatListe">${msgs || '<p class="leise klein">Noch nichts geschrieben.</p>'}</div>
      <div class="zeile chateingabe"><input type="text" id="chatText" placeholder="Nachricht, Enter sendet"><button data-a="chatsenden">Senden</button></div>
      <div class="zeile klein"><span class="leise">Privatchat mit</span><select id="chatMit">${spielerOptionen()}</select><button data-a="chatneu" class="mini">Öffnen</button></div>`;
    const liste = document.getElementById('chatListe');
    liste.scrollTop = liste.scrollHeight;
  }

  // Startseite: die eigene Galaxie auf einen Blick
  // ---------------- Galaxiekarte (Startseite) ----------------
  const FARBEN = [['#A8E0C8', '#24564A'], ['#C9B8F5', '#3A2E6B'], ['#F2C9A0', '#6B4426'], ['#9FDDF5', '#1D4E6B'], ['#E8E3B0', '#5A5428'], ['#B7C6F0', '#2B3A66'],
    ['#F5B8B8', '#6B2E36'], ['#BFE8A8', '#35592A'], ['#D7C4E8', '#4A3860'], ['#A8D8E8', '#24505E'], ['#F0D0A8', '#664A2A'], ['#C8D0E0', '#3A4458']];
  let galWahl = null;
  const KX = 380, KY = 370, RX = 280, RY = 265;
  function planetPositionen(gid) {
    const liste = S.mitglieder(s, gid).sort((a, b) => a.platz - b.platz);
    const n = Math.max(liste.length, 1);
    const pos = {};
    liste.forEach((q, i) => { const w = (i * 360 / n - 90) * Math.PI / 180; pos[q.id] = { x: KX + RX * Math.cos(w), y: KY + RY * Math.sin(w), i }; });
    return { liste, pos };
  }
  // Ringdicke wächst mit der Roboterzahl (Wurzel, damit große Unterschiede lesbar bleiben)
  const ringDicke = (rob) => Math.max(1.5, Math.min(11, Math.sqrt(rob) / 3));

  // [N] Galaxieübersicht: kompakte Zeilen untereinander, alle Mitglieder ohne Scrollen.
  // Links die Angriffsbahn (Angreifer fliegen von links heran), rechts die Verteidigungsbahn
  // [Lesart: Verteidiger von rechts]. Je näher am Planeten, desto näher die Ankunft.
  // [N] Übersicht und Taktikschirm sind eins: Gebäude-Freischaltungen und Summe/Durchschnitt kompakt über der Karte. [Lesart]
  function taktikLeiste(g, liste) {
    const st = (k) => S.gebaeudeWirkt(s, g, k);
    const chip = (k, was) => `<span class="tk-stufe ${st(k) ? 'an' : ''}" title="${esc(C.GALAXIE_GEBAEUDE[k].name + ': ' + was + (st(k) ? '' : ' (fehlt noch)'))}">${tic(k)}${st(k) ? '✓' : '🔒'}</span>`;
    const fs = st('fuehrungssystem');
    const schiffe = (q) => C.SCHIFFE.reduce((a, t) => a + (q.einheiten[t] || 0), 0) + s.flotten.filter((f) => f.besitzer === q.id).reduce((a, f) => a + Object.values(f.einheiten).reduce((x, n) => x + n, 0), 0);
    const gesch = (q) => C.GESCHUETZE.reduce((a, t) => a + (q.einheiten[t] || 0), 0);
    const rob = (q) => q.roboter.metall + q.roboter.kristall;
    const n = liste.length || 1;
    const wert = (f) => { const sum = liste.reduce((a, q) => a + f(q), 0); return `<b>${zahl(sum)}</b> <span class="leise">Ø ${zahl(Math.round(sum / n))}</span>`; };
    const zu = `<span class="leise" title="Braucht das ${esc(C.GALAXIE_GEBAEUDE.fuehrungssystem.name)}">🔒</span>`;
    return `<div class="gtaktik">
      <span class="gt-stufen">${chip('taktikzentrum', 'wohin die Flotten der Mitglieder fliegen')}${chip('operationszentrale', 'wer eure Mitglieder angreift oder verteidigt')}${chip('fuehrungssystem', 'Schiffe, Geschütze, Roboter aller Mitglieder offen')}${chip('relaisstation', 'Nachricht an die ganze Galaxie')}</span>
      <span title="Punkte der Galaxie">${ic('punkte')} ${wert((q) => S.punkte(s, q.id))}</span>
      <span title="Schiffe (zu Hause und unterwegs)">${ic('flotte')} ${fs ? wert(schiffe) : zu}</span>
      <span title="Geschütze">${ic('vert')} ${fs ? wert(gesch) : zu}</span>
      <span title="Bergbauroboter">${ic('roboter', 'c-rob')} ${fs ? wert(rob) : zu}</span>
      <span class="leise klein">* aktiv · <span class="platz">Lesart</span></span></div>`;
  }
  function galaxieKarte(gid) {
    const liste = S.mitglieder(s, gid).sort((a, b) => a.platz - b.platz);
    const g = s.galaxien.find((x) => x.id === gid);
    const wellen = {};
    for (const f of sichtbareFlotten()) {
      if (f.status === 'rueckflug') continue;
      const z = s.spieler[f.ziel];
      if (!z || z.galaxie !== gid) continue;
      const k = f.ziel + '|' + f.auftrag + '|' + (f.status === 'im_ziel' ? 'orbit' : f.ankunft);
      (wellen[k] = wellen[k] || { ziel: f.ziel, auftrag: f.auftrag, orbit: f.status === 'im_ziel', ankunft: f.ankunft, flug: f.flugzeit, flotten: [] }).flotten.push(f);
    }
    const proZiel = {};
    for (const w of Object.values(wellen)) (proZiel[w.ziel + w.auftrag] = proZiel[w.ziel + w.auftrag] || []).push(w);
    const chips = (id, auftrag) => {
      const ws = (proZiel[id + auftrag] || []).sort((a, b) => (b.orbit - a.orbit) || (a.ankunft - b.ankunft)).slice(0, 3);
      const oben = ws.length === 1 ? [10] : ws.length === 2 ? [0, 20] : [-2, 10, 22];
      return ws.map((w, n) => {
        const angr = auftrag === 'angriff';
        const rest = w.orbit ? 0 : Math.max(0, Math.min(1, (w.ankunft - s.tick) / (w.flug || 1)));
        const spieler = [...new Set(w.flotten.map((f) => f.besitzer))];
        const typen = {};
        for (const f of w.flotten) for (const [ty, m] of Object.entries(f.einheiten)) if (m > 0) typen[ty] = (typen[ty] || 0) + m * S.kosten(ty);
        const leit = (Object.entries(typen).sort((a, b) => b[1] - a[1])[0] || ['jason'])[0];
        const eigen = w.flotten.some((f) => f.besitzer === ich);
        const herkunft = (x) => s.spieler[x].name + ' (' + s.spieler[x].galaxie + ':' + s.spieler[x].platz + ')';
        const titel = (angr ? 'Angriff' : 'Verteidigung') + ' · ' + (w.orbit ? 'im Orbit' : 'Ankunft in ' + (w.ankunft - s.tick) + ' T') + '\nvon: ' + spieler.map(herkunft).join(', ');
        // Wer kommt von wo: ein Spieler mit Name und Koordinate, mehrere mit ihren Galaxien
        const gals = [...new Set(spieler.map((x) => s.spieler[x].galaxie))];
        const von = spieler.length === 1 ? `<em>${esc(s.spieler[spieler[0]].name.slice(0, 14))} ${s.spieler[spieler[0]].galaxie}:${s.spieler[spieler[0]].platz}</em>` : `<em>aus G${gals.join(', G')}</em>`;
        const pos = `${angr ? 'left' : 'right'}:calc(${(1 - rest).toFixed(3)} * (100% - 170px));top:${oben[n]}px;z-index:${3 - n}`;
        return `<span class="wchip ${angr ? 'a' : 'v'}${w.orbit ? ' orbit' : ''}${eigen ? ' eigen' : ''}" style="${pos}" title="${esc(titel)}">${angr ? '' : `<b>${w.orbit ? 'Orbit' : (w.ankunft - s.tick) + ' T'}</b>`}<svg class="ic schiff"${angr ? '' : ' style="transform:scaleX(-1)"'}><use href="#u-${leit}"/></svg>${spieler.length > 1 ? `<i>${spieler.length}×</i>` : ''}${von}${angr ? `<b>${w.orbit ? 'Orbit' : (w.ankunft - s.tick) + ' T'}</b>` : ''}</span>`;
      }).join('');
    };
    const zeilen = liste.map((q, i) => {
      const ichSelbst = q.id === ich, gewaehlt = q.id === galWahl;
      const rs = roboterSicht(q);
      const [hell, dunkel] = FARBEN[(Number(String(q.id).replace(/\D/g, '')) || i) % FARBEN.length];
      const angriffe = proZiel[q.id + 'angriff'] || [];
      const kampf = angriffe.some((w) => w.orbit), bedroht = angriffe.length > 0;
      // [N] Taktik direkt am Planeten: wohin fliegt er, mit Restzeit. In der eigenen Galaxie zeigt das Taktikzentrum
      //     die Flotten der anderen Mitglieder (wie der GN-Taktikschirm). [Lesart]
      const eigeneGal = gid === s.spieler[ich].galaxie;
      const tzSicht = q.id === ich || !eigeneGal || S.gebaeudeWirkt(s, g, 'taktikzentrum');
      const raus = !tzSicht ? [] : (eigeneGal ? s.flotten : sichtbareFlotten()).filter((f) => f.besitzer === q.id && f.status !== 'rueckflug' && s.spieler[f.ziel] && (eigeneGal || s.spieler[f.ziel].galaxie !== gid));
      const status = [
        g.kommandant === q.id ? `<span title="Kommandant" style="color:#E8E3B0">${ic('wahl')}</span>` : '',
        S.istNeuling(s, q) ? `<span title="Neuling (geschützt)" style="color:#6FD6A8">${ic('vert')}</span>` : '',
        ...raus.map((f) => { const z = s.spieler[f.ziel], wann = f.status === 'im_ziel' ? 'Orbit' : (f.ankunft - s.tick) + ' T';
          return `<span class="raus ${f.auftrag === 'angriff' ? 'c-angr' : 'c-vert'}" title="${esc((f.auftrag === 'angriff' ? 'Greift an: ' : 'Verteidigt: ') + z.name + ' (' + z.galaxie + ':' + z.platz + ') · ' + (f.status === 'im_ziel' ? 'im Orbit' : 'Ankunft in ' + tickText(f.ankunft - s.tick)))}">${ic(f.auftrag === 'angriff' ? 'angriff' : 'vert')}${z.galaxie}:${z.platz} <b>${wann}</b></span>`; }),
        !tzSicht ? `<span class="leise" title="Wohin seine Flotten fliegen, zeigt das Taktikzentrum">🔒</span>` : '',
        bedroht && q.id !== ich ? `<button class="ikon vert" data-a="verteidigen" data-w="${q.id}" title="${esc(q.name)} verteidigen: Fenster mit Rechner öffnen">${ic('vert')} Verteidigen</button>` : '',
      ].join('');
      return `<div class="gzeile${gewaehlt ? ' gewaehlt' : ''}${ichSelbst ? ' ich' : ''}${bedroht ? ' bedroht' : ''}${kampf ? ' kampf' : ''}" data-a="galwahl" data-w="${q.id}" role="button" tabindex="0">
        <div class="bahn links">${chips(q.id, 'angriff')}</div>
        <div class="ginfo">
          <span class="gdot" style="background:radial-gradient(circle at 35% 30%, ${hell}, ${dunkel})"></span>
          <span class="gplatz">${q.platz}</span>
          <span class="gname"><span class="gnm">${esc(q.name)}${ichSelbst ? ' <small>(du)</small>' : ''}${istAktiv(q) ? ' <span class="tk-stern" title="gerade aktiv">*</span>' : ''}</span>${felderZeile(q)}</span>
          ${rs ? `<span class="grob${rs.scan ? ' gescannt' : ''}" title="${rs.scan ? 'Bergbauroboter laut Sektorscan von Tick ' + rs.scan.bericht.tick + ' (' + Math.round(rs.scan.bericht.genauigkeit * 100) + ' % genau)' : 'Bergbauroboter'}">${ic('roboter')}${rs.text}</span>`
            : `<span class="grob blurzahl" data-a="blurscan" data-w="${q.id}|sektor" title="Unbekannt. Klicken: Sektorscan (${zahl(C.SCAN_KOSTEN.sektor)} Kristall)">${ic('roboter')}<i>8.888</i></span>`}
          <span class="gpunkte" title="Punkte">${zahl(S.punkte(s, q.id) / 1000)}k</span>
          <span class="gstatus">${status}</span>
        </div>
        <div class="bahn rechts">${chips(q.id, 'verteidigung')}</div>
      </div>`;
    }).join('');
    return `<div class="gliste">${gid === s.spieler[ich].galaxie && !g.selten ? taktikLeiste(g, liste) : ''}
      <div class="gkopf"><span class="c-angr">${ic('angriff')} Angreifer von links</span><span title="Unter dem Namen: Schiffe, Flottenstärke, Geschütze, Scanblocker">Planet · ${ic('roboter', 'c-rob')} Roboter · Punkte</span><span class="c-vert">Verteidiger von rechts ${ic('vert')}</span></div>
      ${zeilen}</div>`;
  }



  // "Was jetzt?": Ziel und 3–4 nächste Schritte, jeder mit Ziel-Knopf
  function wasJetzt(p) {
    const t = [];
    const add = (was, warum, a, w, dringend) => t.push({ was, warum, a, w, dringend });
    const angriffe = s.flotten.filter((f) => f.ziel === ich && f.auftrag === 'angriff' && f.status !== 'rueckflug');
    if (angriffe.length) {
      const f = angriffe[0];
      add('Verteidigung holen', 'Angriff auf dich ' + (f.status === 'im_ziel' ? 'läuft gerade' : 'in ' + (f.ankunft - s.tick) + ' Ticks') + '. Bitte die Galaxie im Chat um Hilfe.', 'chatgal', '', true);
      add('Angreifer scannen', 'Wie stark ist ' + s.spieler[f.besitzer].name + '? Reichen deine Verstärker gegen seine Blocker?', 'scanziel', f.besitzer, true);
      add('Schutzschiffe bauen', 'Mehr Patroklos als Kaperschiffe: dann kann er keine Roboter holen.', 'reiter', 'bauen', true);
    }
    if (!S.erfuellt(p, 'extraktoren')) add('Roboter freischalten', 'Erforsche Bergbaulaser und baue das Observatorium. Dann kannst du Bergbauroboter kaufen.', 'reiter', 'forschung');
    else if (S.roboterPreis(s, ich) <= p.metall) add('Neue Roboter kaufen', 'Jeder Roboter bringt ' + C.ERTRAG_JE_ROBOTER + ' je Tick, wird aber teurer. Nächster: ' + zahl(S.roboterPreis(s, ich)) + ' Metall.', 'reiter', 'planet');
    if (!p.konstruktion && !schlangeVon(p, 'konstruktion').length) add('Konstruktion starten', 'Gerade wird nichts gebaut.', 'reiter', 'konstruktion');
    if (!p.forschung && !schlangeVon(p, 'forschung').length) add('Forschung starten', 'Gerade wird nichts erforscht.', 'reiter', 'forschung');
    if (!p.tech.sektorscan || !(p.verstaerker > 0)) add('Aufklärung aufbauen', 'Sektorscan erforschen und Scanverstärker bauen, um Ziele zu prüfen.', 'reiter', 'aufklaerung');
    if (!(S.blockerVon(s, ich) > 0)) add('Scanschutz bauen', 'Scanblocker verstecken deine Roboter und Flotte vor fremden Scans.', 'reiter', 'aufklaerung');
    if (!C.GESCHUETZE.some((x) => p.einheiten[x] > 0) && !p.einheiten.patroklos) add('Verteidigung bauen', 'Geschütze und Patroklos schützen deine Roboter.', 'reiter', 'bauen');
    if (p.tech.marineakademie && p.einheiten.autolykos > 0) add('Ziel suchen und angreifen', 'Blättere zu einer fremden Galaxie, scanne ein Ziel mit vielen Robotern und schicke Autolykos.', 'galblaettern', '1');
    else if (!p.tech.marineakademie) add('Marineakademie bauen', 'Ohne sie kannst du keine Flotte losschicken.', 'reiter', 'konstruktion');
    return `<div class="karte-box"><div><h2 style="margin:0;font-size:18px">Was jetzt?</h2>
        <div class="leise klein">Ziel: so viele Bergbauroboter wie möglich halten und erbeuten.</div></div>
      ${t.slice(0, 4).map((x, i) => `<button class="todo ${x.dringend ? 'dringend' : ''}" data-a="${x.a}" data-w="${esc(x.w)}"><span class="nr">${i + 1}</span><span class="tx"><b>${x.was}</b><small>${esc(x.warum)}</small></span></button>`).join('')
        || '<p class="leise">Alles läuft. Lass die Zeit laufen.</p>'}</div>`;
  }

  // ---------------- Schnellflug: Angreifen/Verteidigen direkt aus der Galaxiekarte ----------------
  let schnell = null; // { ziel, auftrag, vorschau }
  // Gemeinsame Angriffe: Angriffsflotten nach Ziel und Ankunftstick gruppiert
  function angriffsWellen(nurGalaxie) {
    const wellen = {};
    for (const f of sichtbareFlotten()) {
      if (f.auftrag !== 'angriff' || f.status === 'rueckflug') continue;
      const z = s.spieler[f.ziel];
      if (!z || (nurGalaxie && z.galaxie !== nurGalaxie)) continue;
      const k = f.ziel + '|' + f.ankunft;
      (wellen[k] = wellen[k] || { ziel: f.ziel, ankunft: f.ankunft, flotten: [], imOrbit: false }).flotten.push(f);
      if (f.status === 'im_ziel') wellen[k].imOrbit = true;
    }
    return Object.values(wellen).sort((a, b) => a.ankunft - b.ankunft);
  }
  function wellenBox(gid) {
    const p = s.spieler[ich];
    const w = angriffsWellen(gid);
    if (!w.length) return '';
    const zeilen = w.slice(0, 8).map((x) => {
      const z = s.spieler[x.ziel];
      const namen = [...new Set(x.flotten.map((f) => s.spieler[f.besitzer].name))];
      const vFl = sichtbareFlotten().filter((f) => f.ziel === x.ziel && f.auftrag === 'verteidigung' && f.status !== 'rueckflug');
      const vSpieler = new Set(vFl.map((f) => f.besitzer)).size;
      const vRecht = new Set(vFl.filter((f) => f.status === 'im_ziel' || f.ankunft <= x.ankunft).map((f) => f.besitzer)).size;
      const verteidiger = vSpieler ? `${vSpieler} verteidigen gemeinsam${vRecht < vSpieler ? ` (${vRecht} rechtzeitig)` : ''}` : '';
      const binDabei = x.flotten.some((f) => f.besitzer === ich);
      const eigeneGal = z.galaxie === p.galaxie;
      const rest = x.ankunft - s.tick;
      let knopf = '';
      if (x.ziel === ich) knopf = `<button data-a="schnell" data-w="verteidigung|${x.ziel}" class="vert mini">${ic('vert')} Abwehr holen</button>`;
      else if (eigeneGal) knopf = `<button data-a="schnell" data-w="verteidigung|${x.ziel}" class="vert mini">${ic('vert')} ${vSpieler ? 'Mitverteidigen' : 'Verteidigen'}</button>`;
      else if (!binDabei) knopf = `<button data-a="schnell" data-w="angriff|${x.ziel}" class="angr mini">${ic('angriff')} Mitfliegen</button>`;
      return `<div class="welle ${eigeneGal ? 'bedroht' : ''}">
        <div class="welle-kopf">${ic('angriff', 'c-angr')} <b>${namen.length === 1 ? '1 Angreifer' : namen.length + ' greifen gemeinsam an'}</b> → <button class="link" data-a="galwahl" data-w="${x.ziel}">${esc(z.name)}</button>
          <span class="eta2">${x.imOrbit ? 'im Orbit' : rest + ' T'}</span></div>
        <div class="leise klein">${namen.map(esc).join(', ')}${verteidiger ? ` · <span class="c-vert">${ic('vert')} ${verteidiger}</span>` : ''}${binDabei ? ' · <b>du bist dabei</b>' : ''}</div>
        ${knopf ? `<div>${knopf}</div>` : ''}</div>`;
    }).join('');
    return `<div class="karte-box wellen"><span class="etikett">${ic('kampf')} Angriffe und Verteidigung in dieser Galaxie</span>${zeilen}
      <span class="leise klein">Gleiches Ziel und gleiche Ankunft = eine Welle. Ein Angriffsflug dauert ${tickText(C.FLUG_ANGRIFF)}, wer jetzt mitfliegt, kommt in ${C.FLUG_ANGRIFF} T an.</span></div>`;
  }
  // [N] Verteidigungsrechner im Verteidigungsfenster: mit wie viel die Angreifer kommen (laut Scans), was nötig ist, Schnellknopf.
  function verteidigungsBox(z) {
    let r;
    try { r = S.verteidigungsRechnung(s, ich, z.id); } catch (e) { return ''; }
    if (!r.angriffe) return '<div class="vr-box"><b>Verteidigungsrechner</b><p class="leise klein">Gerade greift niemand an, den du siehst.</p></div>';
    const wann = r.ankunft <= s.tick ? 'kämpft schon im Orbit' : 'kommt in ' + tickText(r.ankunft - s.tick);
    const bek = r.bekannt.map((x) => `<li><b>${esc(x.name)}</b>: ${einheitenText(x.einheiten)} <span class="leise klein">(${esc(x.quelle)}${x.tick != null ? ', Tick ' + x.tick : ''})</span></li>`).join('');
    const unb = r.unbekannt.map((x) => `<li><b>${esc(x.name)}</b>: unbekannt <button class="mini" data-a="blurscan" data-w="${x.id}|militaer">${ic('scan')} Militärscan</button> <button class="mini" data-a="blurscan" data-w="${x.id}|einheiten">${ic('scan')} Einheitenscan</button></li>`).join('');
    let urteil = '';
    if (r.bekannt.length) {
      const rob = r.roboterUnbekannt ? ' <span class="leise">(Roboterzahl unbekannt, gerechnet mit einer Annahme)</span>' : '';
      if (r.vorschlag && !Object.keys(r.vorschlag).length) urteil = `<p class="gut">Ohne deine Hilfe geht nach Rechnung kein Roboter verloren.${rob}</p>`;
      else if (r.vorschlag) urteil = `<p>Ohne Hilfe: <b class="schlecht">${zahl(r.ohne)} Roboter verloren</b>.${rob}<br>Das reicht, damit keiner verloren geht: <b>${einheitenText(r.vorschlag)}</b> <span class="leise klein">(mit 10 % Reserve)</span></p>
        <div class="zeile"><button class="mini" data-a="vrvorschlag">Vorschlag eintragen</button><button class="vert" data-a="vrsenden">${ic('vert')} Vorschlag sofort losschicken</button></div>`;
      else urteil = `<p>Ohne Hilfe: <b class="schlecht">${zahl(r.ohne)} Roboter verloren</b>, mit allen deinen Schiffen noch <b class="schlecht">${zahl(r.mitAllen)}</b>.${rob} Allein reicht es nicht: plane die Verteidigung mit der Galaxie.</p>`;
    }
    return `<div class="vr-box"><b>${ic('kampf')} Verteidigungsrechner</b> <span class="leise klein">Angriff ${wann}${r.welle > 1 ? ', ' + r.welle + ' Flotten gemeinsam' : ''}</span>
      <p class="klein ${r.rechtzeitig ? 'gut' : 'schlecht'}">${r.rechtzeitig ? 'Du schaffst es rechtzeitig' : 'Du kommst zu spät'} (Flug ${tickText(r.flug)}).</p>
      <ul class="vr-liste">${bek}${unb}</ul>
      ${r.bekannt.length ? '' : '<p class="leise klein">Ohne Scan der Angreifer kann nichts berechnet werden.</p>'}${urteil}
      <div class="zeile"><button class="mini" data-a="vrplanen" data-w="${z.id}" title="Einsatzplan für die Galaxie: alle sehen, wer was schickt">${ic('uhr')} Verteidigung mit der Galaxie planen</button></div>
      <p class="leise klein">Angreifer laut Militärscan des Ziels oder der Angreifer (nach ihrem Start), sonst Einheitenscan. Vorschlag = kleinster Teil deiner Schiffe, mit dem kein Roboter verloren geht. <span class="platz">Lesart</span></p></div>`;
  }
  function schnellPanel() {
    if (!schnell) return '';
    const p = s.spieler[ich], z = s.spieler[schnell.ziel];
    if (!z) { schnell = null; return ''; }
    const angr = schnell.auftrag === 'angriff';
    const gleich = z.galaxie === p.galaxie;
    const flug = angr ? C.FLUG_ANGRIFF : gleich ? C.FLUG_VERT_GALAXIE : C.FLUG_VERT_SONST;
    const kopf = `<div class="sf-kopf ${angr ? 'angr' : 'vert'}">${ic(angr ? 'angriff' : 'vert')} <b>${angr ? 'Angriff auf' : 'Verteidigung bei'} ${esc(z.name)}</b>
      <button class="mini schliessen" data-a="schnellzu" aria-label="Schließen">✕</button></div>`;
    if (!p.tech.marineakademie) return `<div class="karte-box schnellflug">${kopf}<p class="klein">Um Schiffe loszuschicken, brauchst du die <b>Marineakademie</b>.</p><button data-a="reiter" data-w="konstruktion">${ic('bau')} Zur Konstruktion</button></div>`;
    const schiffe = C.SCHIFFE.filter((t) => p.einheiten[t] > 0);
    if (!schiffe.length) return `<div class="karte-box schnellflug">${kopf}<p class="klein">Du hast keine Schiffe im Orbit.</p><button data-a="reiter" data-w="bauen">${ic('bau')} Schiffe bauen</button></div>`;
    const unterwegs = s.flotten.filter((f) => f.besitzer === ich).length;
    const zweite = p.tech.offensive_flotte ? 'angriff' : p.tech.defensive_flotte ? 'verteidigung' : null;
    const maxFl = zweite ? 2 : 1;
    const gesperrt = unterwegs >= maxFl ? 'Alle deine Flotten sind unterwegs. Ruf eine zurück oder warte, bis sie heimkommt.'
      : unterwegs === 1 && zweite && schnell.auftrag !== zweite ? 'Deine zweite Flotte darf nur ' + (zweite === 'angriff' ? 'angreifen' : 'verteidigen') + ' (Anbau der Marineakademie).' : '';
    const slots = `<div class="sf-slots">${ic('flotte')} Flotten: <b>${unterwegs} von ${maxFl}</b> unterwegs</div>`;
    if (gesperrt) return `<div class="karte-box schnellflug ${angr ? 'angr' : 'vert'}">${kopf}${slots}<p class="klein schlecht">${gesperrt}</p><button data-a="reiter" data-w="flotte">${ic('flotte')} Zu meinen Flotten</button></div>`;
    const v = schnell.werte || {};
    const zeilen = schiffe.map((t) => `<label class="sf-zeile" data-einheit="${t}">${uic(t, angr ? 'c-angr' : 'c-vert')}<span>${E[t].name}<small>${E[t].art}</small></span>
      <input type="number" id="sf_${t}" data-schnell="1" min="0" max="${p.einheiten[t]}" value="${v[t] ?? p.einheiten[t]}"><small class="leise">/ ${zahl(p.einheiten[t])}</small>
      <span class="typwahl"><button type="button" class="ikon" data-a="sftyp" data-w="${t}|1" title="Alle ${esc(E[t].name)}">⇈</button><button type="button" class="ikon" data-a="sftyp" data-w="${t}|0" title="Keine ${esc(E[t].name)}">∅</button></span></label>`).join('');
    // Mitflieger: gleiche Ankunft?
    let mit = '';
    if (angr) {
      const meineAnkunft = s.tick + flug;
      const andere = angriffsWellen().filter((x) => x.ziel === z.id);
      if (andere.length) mit = `<div class="sf-hinweis">${andere.map((x) => {
        const d = meineAnkunft - x.ankunft;
        return `${ic('allianz')} ${x.flotten.length} Flotte(n) kommen in ${x.ankunft - s.tick} T an. ${d === 0 ? '<b class="gut">Du kämst gleichzeitig an.</b>' : d > 0 ? `Du kämst <b>${d} T später</b>.` : `Du kämst <b>${-d} T früher</b>.`}`;
      }).join('<br>')}</div>`;
    }
    if (!angr) {
      const meineAnkunft = s.tick + flug;
      const kommen = angriffsWellen().filter((x) => x.ziel === z.id);
      const andereV = new Set(sichtbareFlotten().filter((f) => f.ziel === z.id && f.auftrag === 'verteidigung' && f.status !== 'rueckflug').map((f) => f.besitzer)).size;
      if (kommen.length || andereV) mit = `<div class="sf-hinweis">${kommen.map((x) => {
        const d = meineAnkunft - x.ankunft;
        return `${ic('angriff', 'c-angr')} Angriff ${x.imOrbit ? 'kämpft schon im Orbit' : 'kommt in ' + (x.ankunft - s.tick) + ' T'}. ${d <= 0 ? '<b class="gut">Du bist rechtzeitig da' + (d < 0 ? ' (' + -d + ' T vorher)' : '') + '.</b>' : `<b class="schlecht">Du kämst ${d} T zu spät</b> für die ersten Kampfticks.`}`;
      }).join('<br>')}${andereV ? `${kommen.length ? '<br>' : ''}${ic('vert', 'c-vert')} ${andereV} Spieler verteidigen hier schon mit.` : ''}</div>`;
    }
    const dauerStd = (schnell.dauer ?? (gleich ? C.OP_VERT_GALAXIE : C.OP_VERT_SONST)) * C.TICK_MINUTEN / 60;
    return `<div class="karte-box schnellflug ${angr ? 'angr' : 'vert'}">${kopf}
      ${slots}<div class="sf-ankunft">${ic('uhr')} Ankunft in <b>${flug} T</b> <span class="leise">(${dauer(flug)}, Tick ${s.tick + flug})</span></div>
      ${mit}
      ${angr ? '' : verteidigungsBox(z)}
      <div class="sf-liste">${zeilen}</div>
      <div class="zeile"><button class="ikon" data-a="schnellmenge" data-w="1" title="Alle Schiffe">⇈ alle</button><button class="ikon" data-a="schnellmenge" data-w="0.5" title="Die Hälfte">½</button><button class="ikon" data-a="schnellmenge" data-w="0" title="Keine Schiffe">∅ keine</button></div>
      ${angr ? '' : `<label class="klein">Wie lange verteidigen? <input type="number" id="sfDauer" min="0.25" max="24" step="0.25" value="${dauerStd}" style="width:70px"> Std <span class="leise">(bis 24)</span></label>`}
      ${angr ? `${annahmeBox('sf', z.id)}<button data-a="schnellvorschau">${ic('kampf')} Kampfvorschau</button>` : ''}
      <div id="sfVorschau">${schnell.vorschau || ''}</div>
      <button class="gross ${angr ? 'angr' : 'vert'}" data-a="schnellsenden">${ic(angr ? 'angriff' : 'vert')} ${angr ? 'Angriff starten' : 'Verteidigung losschicken'}</button></div>`;
  }
  function schnellEinheiten() {
    const einh = {};
    for (const t of C.SCHIFFE) { const el = document.getElementById('sf_' + t); if (el) einh[t] = zahlWert('sf_' + t); }
    return einh;
  }
  // ---------------- Kampfvorschau: nur gescannte oder selbst eingetragene Werte [N] ----------------
  const annahmeVon = (ziel) => annahmen[ziel] || S.vorschauAnnahme(s, ich, ziel);
  function annahmeQuelle(q) {
    if (!q) return '<span class="schlecht">nicht bekannt</span>';
    if (q.offen) return '<span class="gut">offen (Galaxiegebäude)</span>';
    const alt = s.tick - q.tick;
    return `${esc(S.SCANS[q.scan].name)} ${alt ? 'vor ' + tickText(alt) : 'von jetzt'} · ${Math.round(q.genauigkeit * 100)} % genau${q.quelle !== 'eigen' ? ' · ' + QUELLE[q.quelle] : ''}${q.mitUnterwegs ? ' · <span class="leise">zählt auch Schiffe mit, die unterwegs sind</span>' : ''}`;
  }
  function annahmeBox(pre, ziel) {
    if (!ziel || !s.spieler[ziel]) return '';
    const an = annahmeVon(ziel), selbst = !!annahmen[ziel];
    const vor = S.vorschauAnnahme(s, ich, ziel), q = vor.quellen;
    const nichts = !q.schiffe && !q.geschuetze && !q.roboter;
    const feld = (id, wertN, titel, sym) => `<label class="an-feld" title="${esc(titel)}">${sym}<span>${esc(titel)}</span><input type="number" min="0" id="${pre}A_${id}" data-annahme="${ziel}" data-pre="${pre}" value="${wertN || 0}"></label>`;
    const einh = (liste) => liste.map((t) => feld(t, an.einheiten[t], E[t].name, uic(t, 'c-vert'))).join('');
    const kurz = Object.entries(an.einheiten).filter(([, n]) => n > 0);
    const rob = (an.roboter.metall || 0) + (an.roboter.kristall || 0);
    return `<details class="annahme ${nichts && !selbst ? 'leer' : ''}" ${nichts && !selbst ? 'open' : ''}>
      <summary>${ic('scan')} <b>Werte des Ziels</b> <span class="leise klein">${selbst ? 'selbst eingetragen' : nichts ? 'unbekannt, bitte scannen oder eintragen' : 'aus deinem Wissen'} · ${zahl(kurz.reduce((a, [, n]) => a + n, 0))} Einheiten · ${zahl(rob)} Roboter</span></summary>
      <p class="klein">Die Vorschau rechnet nur mit dem, was du weißt: gescannte oder selbst eingetragene Werte. Die echten Zahlen des Ziels kennt sie nicht.</p>
      <ul class="an-quellen klein"><li>Schiffe im Orbit: ${annahmeQuelle(q.schiffe)}</li><li>Geschütze: ${annahmeQuelle(q.geschuetze)}</li><li>Roboter: ${annahmeQuelle(q.roboter)}</li></ul>
      <div class="an-gitter">${feld('metall', an.roboter.metall, 'Roboter Metall', ic('roboter', 'c-rob'))}${feld('kristall', an.roboter.kristall, 'Roboter Kristall', ic('roboter', 'c-rob'))}</div>
      <div class="an-gitter">${einh(C.SCHIFFE)}</div><div class="an-gitter">${einh(C.GESCHUETZE.filter((t) => t !== 'troja'))}</div>
      <div class="zeile"><button class="mini" data-a="annahmereset" data-w="${ziel}" title="Eigene Eingaben verwerfen">Aus Scans übernehmen</button><button class="mini" data-a="scanziel" data-w="${ziel}">${ic('scan')} Ziel scannen</button></div>
      <p class="leise klein">Offen und darum dabei: Troja der Zielgalaxie und Kommandozentrale. Nicht dabei: Verteidiger anderer Spieler, Kommandeur-Fähigkeiten des Ziels, andere Angreifer. <span class="platz">Lesart</span></p>
    </details>`;
  }
  function annahmeLesen(pre, ziel) {
    const zahlVon = (id) => Math.max(0, Math.floor(Number((document.getElementById(pre + 'A_' + id) || {}).value) || 0));
    const einheiten = {};
    for (const t of [...C.SCHIFFE, ...C.GESCHUETZE]) { if (t === 'troja') continue; const n = zahlVon(t); if (n) einheiten[t] = n; }
    annahmen[ziel] = { einheiten, roboter: { metall: zahlVon('metall'), kristall: zahlVon('kristall') } };
  }
  function kurzVorschau(v, einh) {
    const rob = v.gekapert.metall + v.gekapert.kristall;
    const ubrig = Object.values(v.rest).reduce((a, n) => a + n, 0);
    const gesamt = Object.values(einh).reduce((a, n) => a + n, 0);
    return `<div class="sf-vorschau">
      <div><small>${ic('roboter', 'c-rob')} Roboter</small><b class="${rob ? 'roboter-text' : 'schlecht'}">${zahl(rob)}</b></div>
      <div><small>Du verlierst</small><b class="schlecht">${zahl(wertVon(v.verlusteAngreifer))}</b></div>
      <div><small>Ziel verliert</small><b>${zahl(wertVon(v.verlusteVerteidiger))}</b></div>
      <div><small>Schiffe übrig</small><b>${zahl(ubrig)}<span class="leise klein"> / ${zahl(gesamt)}</span></b></div></div>
      <p class="leise klein">Gerechnet mit den Werten des Ziels oben (Scan oder selbst eingetragen), nicht mit den echten.</p>`;
  }


  // ---------------- Spielerinfos: offen in der eigenen Galaxie, sonst per Scan [N] ----------------
  const SCAN_REIHE = ['sektor', 'einheiten', 'geschuetz', 'militaer', 'nachrichten'];
  const SCAN_WAS = { sektor: 'Roboter, Punkte, Rohstoffe, Zahl der Schiffe und Geschütze', einheiten: 'Alle Schiffe nach Typ', geschuetz: 'Alle Geschütze nach Typ', militaer: 'Wo die Flotten sind und was drin ist', nachrichten: 'Die letzten Nachrichten des Spielers' };
  const QUELLE = { eigen: 'dein Scan', eingefuegt: 'eingefügter Scan', datenbank: 'aus der Datenbank der Galaxie' };
  let scanHilfe = null; // { ziel, typ, text, knoepfe }
  // Echte Daten in derselben Form wie ein Scan (für die eigene Galaxie)
  function offeneDaten(q, typ) {
    const unterwegs = s.flotten.filter((f) => f.besitzer === q.id);
    const schiffe = {};
    for (const t of C.SCHIFFE) { const n = (q.einheiten[t] || 0) + unterwegs.reduce((a, f) => a + (f.einheiten[t] || 0), 0); if (n) schiffe[t] = n; }
    const nur = (liste, o) => { const r = {}; for (const t of liste) if (o[t]) r[t] = o[t]; return r; };
    if (typ === 'sektor') return { punkte: S.punkte(s, q.id), roboterMetall: q.roboter.metall, roboterKristall: q.roboter.kristall, schiffe: Object.values(schiffe).reduce((a, n) => a + n, 0), geschuetze: C.GESCHUETZE.reduce((a, t) => a + (q.einheiten[t] || 0), 0), metall: q.metall, kristall: q.kristall };
    if (typ === 'einheiten') return { einheiten: schiffe };
    if (typ === 'geschuetz') return { einheiten: nur(C.GESCHUETZE, q.einheiten) };
    if (typ === 'militaer') return { flotten: [{ ort: 'Orbit (zu Hause)', einheiten: nur(C.SCHIFFE, q.einheiten) }, ...unterwegs.map((f) => ({ ort: (f.auftrag === 'angriff' ? 'Angriff auf ' : 'Verteidigung bei ') + s.spieler[f.ziel].name + ' (' + (f.status === 'hinflug' ? 'Hinflug' : f.status === 'im_ziel' ? 'im Ziel' : 'Rückflug') + ')', einheiten: f.einheiten }))] };
    return { nachrichten: q.nachrichten.slice(0, 15) };
  }
  // Was weiß ich über q? { offen, scans: {typ: {bericht, quelle}} }
  const wissen = (q) => {
    const offen = {};
    for (const t of SCAN_REIHE) offen[t] = S.offenSichtbar(s, ich, q.id, t);
    const g = S.galaxieVon(s, s.spieler[ich]);
    return { selbst: q.id === ich, offen, eigeneGal: q.galaxie === s.spieler[ich].galaxie, fuehrung: !!S.gebaeudeStufe(g, 'fuehrungssystem'), scans: q.id === ich ? {} : S.bekannteScans(s, ich, q.id) };
  };
  // Roboterzahl, wie ich sie sehen darf
  function roboterSicht(q, w = wissen(q)) {
    if (w.offen.sektor || S.offenSichtbar(s, ich, q.id, 'roboter')) return { n: q.roboter.metall + q.roboter.kristall, text: zahl(q.roboter.metall + q.roboter.kristall) };
    const sk = w.scans.sektor;
    if (sk) return { n: sk.bericht.daten.roboterMetall + sk.bericht.daten.roboterKristall, text: '~' + zahl(sk.bericht.daten.roboterMetall + sk.bericht.daten.roboterKristall), scan: sk };
    return null;
  }
  // Warum kann ich (noch) nicht scannen? '' = kann
  function scanGrund(t) {
    const p = s.spieler[ich];
    if (!S.kannScan(p, t)) {
      const namen = [...new Set(S.SCANS[t].tech.map((k) => T[k].name))];
      return { text: `Für den ${S.SCANS[t].name} fehlt dir die Forschung ${namen.join(' oder ')}.`, tech: S.SCANS[t].tech[0] };
    }
    if (!((p.verstaerker || 0) + S.allianzSVFuer(s, ich, t) > 0)) return { text: 'Du hast noch keine Scanverstärker. Ohne Verstärker kein Scan. Baue sie unter Aufklärung (sie brauchen die Forschung Sektorscan).', aufkl: true };
    if (C.SCAN_KOSTEN[t] > p.kristall) return { text: `Ein ${S.SCANS[t].name} kostet ${zahl(C.SCAN_KOSTEN[t])} Kristall, du hast ${zahl(p.kristall)}.` };
    return null;
  }
  function verschwommen(ziel, t, inhalt) {
    return `<div class="blurfeld" data-a="blurscan" data-w="${ziel}|${t}" role="button" tabindex="0" title="Klicken: ${S.SCANS[t].name} starten (${zahl(C.SCAN_KOSTEN[t])} Kristall)">
      <div class="blurinhalt" aria-hidden="true">${inhalt}</div>
      <span class="blurknopf">${ic('scan')} ${S.SCANS[t].name} · ${zahl(C.SCAN_KOSTEN[t])} K</span></div>`;
  }
  // Platzhalter, die nichts verraten
  const ATTRAPPE = () => ({
    sektor: `<div class="sinfo-zahlen"><div><small>Roboter</small><b>88.888</b></div><div><small>Rohstoffe</small><b>888.888</b></div><div><small>Schiffe</small><b>8.888</b></div><div><small>Geschütze</small><b>888</b></div></div>`,
    einheiten: `<div class="fschiffe">${['jason', 'odysseus', 'autolykos'].map((t) => `<span class="fschiff">${uic(t)}<b>888</b><small>Schiff</small></span>`).join('')}</div>`,
    geschuetz: `<div class="fschiffe">${['hektor', 'achilles'].map((t) => `<span class="fschiff">${uic(t)}<b>888</b><small>Geschütz</small></span>`).join('')}</div>`,
    militaer: '<p>Orbit: 888 Schiffe<br>Flotte 1: unterwegs, 888 Schiffe</p>',
    nachrichten: '<p>Tick 88: Lorem ipsum dolor sit amet<br>Tick 88: consectetur adipiscing</p>',
  });
  function scanTeil(q, t, w) {
    let d, fuss = '';
    const offen = w.offen[t] && !(w.scans[t] && w.selbst);
    if (offen) {
      d = offeneDaten(q, t);
      if (t === 'militaer' && !w.fuehrung && !w.selbst) d = { flotten: d.flotten.map((f) => ({ ort: f.ort, einheiten: null })) };
      fuss = w.selbst ? '' : `<div class="sinfo-fuss">offen durch ${t === 'militaer' ? 'das Taktikzentrum' : 'das Führungssystem'} deiner Galaxie</div>`;
    } else if (w.scans[t]) {
      const { bericht: b, quelle } = w.scans[t];
      d = b.daten;
      const alter = s.tick - b.tick;
      fuss = `<div class="sinfo-fuss">${Math.round(b.genauigkeit * 100)} % genau · ${alter ? 'vor ' + tickText(alter) : 'gerade eben'} · ${QUELLE[quelle]} <button class="mini" data-a="blurscan" data-w="${q.id}|${t}" title="Neu scannen (${zahl(C.SCAN_KOSTEN[t])} Kristall)">${ic('scan')} neu</button></div>`;
    } else return verschwommen(q.id, t, ATTRAPPE()[t]);
    const un = offen ? '' : '~';
    let inhalt;
    if (t === 'sektor') inhalt = `<div class="sinfo-zahlen">
        <div><small>${ic('roboter', 'c-rob')} Roboter</small><b class="c-rob">${un}${zahl(d.roboterMetall + d.roboterKristall)}</b><em>${zahl(d.roboterMetall)} M · ${zahl(d.roboterKristall)} K</em></div>
        <div><small>Rohstoffe</small><b>${un}${zahl(d.metall + d.kristall)}</b><em>${zahl(d.metall)} M · ${zahl(d.kristall)} K</em></div>
        <div><small>Schiffe</small><b>${un}${zahl(d.schiffe)}</b></div><div><small>Geschütze</small><b>${un}${zahl(d.geschuetze)}</b></div></div>`;
    else if (t === 'einheiten' || t === 'geschuetz') inhalt = schiffKacheln(d.einheiten).replace('keine Schiffe', t === 'geschuetz' ? 'keine Geschütze' : 'keine Schiffe');
    else if (t === 'militaer') inhalt = d.flotten.map((f) => `<div class="sinfo-flotte"><small>${esc(f.ort)}</small>${f.einheiten ? schiffKacheln(f.einheiten) : '<p class="leise klein">Zusammensetzung zeigt erst das Führungssystem.</p>'}</div>`).join('');
    else inhalt = d.nachrichten.length ? `<ul class="sinfo-nachr">${d.nachrichten.slice(0, 5).map((n) => `<li><span class="leise">T${n.tick}</span> ${esc(n.text)}</li>`).join('')}</ul>` : '<p class="leise klein">Keine Nachrichten.</p>';
    return inhalt + fuss;
  }

  // [N] Alle Felder eines Spielers für die Galaxiezeile: offen, aus Scan (~) oder unbekannt (verschwommen).
  // [Lesart] Scanblocker zeigt kein Scan direkt; sie folgen aus der Genauigkeit deines letzten Scans:
  //          Blocker = Verstärker × (1 − Genauigkeit). Gescheitert heißt: mindestens so viele wie deine Verstärker.
  function felderSicht(q) {
    const w = wissen(q);
    const wertE = (o) => Object.entries(o || {}).reduce((a, [t, n]) => a + n * (E[t].kosten.metall + E[t].kosten.kristall), 0);
    const summe = (o) => Object.values(o || {}).reduce((a, n) => a + n, 0);
    const f = { offenFeld: {} };
    const setze = (k, v, offen) => { f[k] = v; if (offen) f.offenFeld[k] = true; };
    const sk = w.scans.sektor && w.scans.sektor.bericht, ei = w.scans.einheiten && w.scans.einheiten.bericht, ge = w.scans.geschuetz && w.scans.geschuetz.bericht;
    const neuer = (a, b2) => (!a ? b2 : !b2 ? a : a.tick >= b2.tick ? a : b2);
    if (w.offen.sektor) { const d = offeneDaten(q, 'sektor'); setze('roboter', d.roboterMetall + d.roboterKristall, true); }
    else if (sk) setze('roboter', sk.daten.roboterMetall + sk.daten.roboterKristall);
    if (w.offen.einheiten) { const e = offeneDaten(q, 'einheiten').einheiten; setze('schiffe', summe(e), true); setze('staerke', wertE(e), true); }
    else {
      const sch = neuer(sk, ei); if (sch) setze('schiffe', sch === sk ? sk.daten.schiffe : summe(ei.daten.einheiten));
      if (ei) setze('staerke', wertE(ei.daten.einheiten));
    }
    if (w.offen.geschuetz) setze('geschuetze', summe(offeneDaten(q, 'geschuetz').einheiten), true);
    else { const gs = neuer(sk, ge); if (gs) setze('geschuetze', gs === sk ? sk.daten.geschuetze : summe(ge.daten.einheiten)); }
    if (w.selbst) setze('blocker', S.blockerVon(s, q.id), true);
    else {
      // Blocker aus meinem neuesten eigenen Scan dieses Ziels (auch gescheiterte zählen)
      let letzter = null;
      for (const l of Object.values((((s.scans || {})[ich] || {})[q.id]) || {})) for (const b2 of l) if (b2.verstaerker !== undefined && (!letzter || b2.tick > letzter.tick)) letzter = b2;
      if (letzter) setze('blocker', letzter.erfolg ? Math.round(letzter.verstaerker * (1 - letzter.genauigkeit)) : '≥' + zahl(letzter.verstaerker));
    }
    return f;
  }
  function felderZeile(q) {
    if (q.selten) return '';
    const f = felderSicht(q);
    const feld = (key, sym, wort, scan, fmt) => {
      const v = f[key], un = f.offenFeld[key] ? '' : '~';
      if (v === undefined) return `<span class="gfeld blurzahl" data-a="blurscan" data-w="${q.id}|${scan}" title="${wort}: unbekannt. Klicken: ${S.SCANS[scan].name} (${zahl(C.SCAN_KOSTEN[scan])} Kristall)">${ic(sym)}<i>888</i></span>`;
      return `<span class="gfeld ${key}" title="${wort}${f.offenFeld[key] ? '' : ' (laut Scan)'}">${ic(sym)}${typeof v === 'string' ? v : un + (fmt ? fmt(v) : zahl(v))}</span>`;
    };
    const kurz = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' Mio' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : zahl(n));
    return `<span class="gfelder">${feld('schiffe', 'flotte', 'Schiffe', 'sektor')}${feld('staerke', 'angriff', 'Flottenstärke (Wert der Schiffe)', 'einheiten', kurz)}${feld('geschuetze', 'vert', 'Geschütze', 'sektor')}${feld('blocker', 'blocker', 'Scanblocker', 'sektor')}</span>`;
  }

  // [N] Komplette Übersicht über einen Spieler (Klick in der Übersicht): alle Scans und die Flugbewegungen.
  // [N] (Nuter, 04.12.2026) Stand zum Zeitpunkt des Scans, nicht live. Scanzeit und Alter stehen gut sichtbar dabei.
  //     Mitglieder der eigenen Galaxie zeigen eure Gebäude offen (wie überall). Deine eigenen Flotten kennst du immer.
  let dossierId = null;
  function dossier() {
    const q = s.spieler[dossierId];
    if (!q) { dossierId = null; return ''; }
    const w = wissen(q);
    const rs = roboterSicht(q, w);
    const mil = w.scans.militaer;
    const offenMil = w.offen.militaer;
    const quelle = offenMil ? { anflug: s.flotten.filter((f) => f.ziel === q.id && f.status !== 'rueckflug').map((f) => ({ von: s.spieler[f.besitzer].name, sektor: s.spieler[f.besitzer].galaxie + ':' + s.spieler[f.besitzer].platz, auftrag: f.auftrag, status: f.status, ankunft: f.ankunft, einheiten: f.einheiten })),
      raus: s.flotten.filter((f) => f.besitzer === q.id).map((f) => ({ ziel: s.spieler[f.ziel].name, sektor: s.spieler[f.ziel].galaxie + ':' + s.spieler[f.ziel].platz, auftrag: f.auftrag, status: f.status, ankunft: f.ankunft, einheiten: f.einheiten })) }
      : mil ? mil.bericht.daten : null;
    const stand = offenMil ? s.tick : mil ? mil.bericht.tick : null;
    const zeile = (f, rein) => {
      const angr = f.auftrag === 'angriff', wer = rein ? f.von : f.ziel;
      const rest = f.ankunft - stand;
      const wann = f.status === 'im_ziel' ? 'im Orbit' : f.status === 'rueckflug' ? 'auf dem Rückflug' : `Ankunft Tick ${f.ankunft} <span class="leise">(beim Scan noch ${tickText(rest)})</span>`;
      const titel = rein ? (angr ? 'Angriff von ' : 'Verteidigung von ') : f.auftrag ? (angr ? 'Greift an: ' : 'Verteidigt: ') : 'Unterwegs, Ziel unbekannt';
      return `<div class="ds-flug ${f.auftrag === 'verteidigung' ? 'vert' : 'angriff'}"><div><b>${titel}${wer ? esc(wer) : ''}</b> ${f.sektor ? `<span class="leise">${f.sektor}</span>` : ''}
        <div class="klein">${wann}</div><div class="klein leise">${einheitenText(f.einheiten || {})}</div></div></div>`;
    };
    const eigene = s.flotten.filter((f) => f.besitzer === ich && f.ziel === q.id && !offenMil);
    const eigenZeile = (f) => `<div class="ds-flug ${f.auftrag === 'angriff' ? 'angriff' : 'vert'} eigen"><div><b>Deine Flotte: ${f.auftrag === 'angriff' ? 'Angriff' : 'Verteidigung'}</b>
      <div class="klein">${f.status === 'im_ziel' ? 'im Orbit' : f.status === 'rueckflug' ? 'Rückflug' : 'Ankunft in ' + tickText(f.ankunft - s.tick)}</div><div class="klein leise">${einheitenText(f.einheiten)}</div></div></div>`;
    const alter = stand == null ? null : s.tick - stand;
    const standKopf = offenMil ? '<span class="ds-stand gut">offen durch eure Galaxiegebäude</span>'
      : mil ? `<span class="ds-stand ${alter > 8 ? 'alt' : ''}">${ic('scan')} Stand Tick ${stand} · vor ${alter ? tickText(alter) : '0 Ticks (gerade eben)'} · ${Math.round(mil.bericht.genauigkeit * 100)} % genau</span>`
      : '<span class="ds-stand alt">kein Militärscan</span>';
    const flugHtml = !quelle ? verschwommen(q.id, 'militaer', '<p>Angriff von 888 · Ankunft Tick 888<br>Verteidigung von 888</p>')
      : !quelle.anflug ? '<p class="leise klein">Dieser Scan ist älter und kennt die Anflüge noch nicht. Neu scannen.</p>'
      : `<h4>Fliegt ihn an (${quelle.anflug.length})</h4>${quelle.anflug.map((f) => zeile(f, true)).join('') || '<p class="leise klein">Niemand.</p>'}
         <h4>Seine Flotten unterwegs (${quelle.raus.length})</h4>${quelle.raus.map((f) => zeile(f, false)).join('') || '<p class="leise klein">Keine.</p>'}`;
    const teile = SCAN_REIHE.map((tt) => `<div class="sinfo-teil"><div class="sinfo-kopf"><b>${S.SCANS[tt].name}</b><small>${SCAN_WAS[tt]}</small></div>${scanTeil(q, tt, w)}</div>`).join('');
    const knoepfe = q.id === ich ? '' : `${q.galaxie === s.spieler[ich].galaxie ? '' : `<button data-a="schnell" data-w="angriff|${q.id}" class="angr">${ic('angriff')} Angreifen</button>`}<button data-a="schnell" data-w="verteidigung|${q.id}">${ic('vert')} Verteidigen</button>
      <button data-a="schreiben" data-w="${q.id}">${ic('brief')} Brief</button>${SCAN_REIHE.map((tt) => `<button class="mini" data-a="blurscan" data-w="${q.id}|${tt}" title="${S.SCANS[tt].name} (${zahl(C.SCAN_KOSTEN[tt])} Kristall)">${ic('scan')} ${S.SCANS[tt].kurz}</button>`).join('')}`;
    return `<div id="dossier" role="dialog" aria-label="Übersicht über ${esc(q.name)}"><div class="ds-karte">
      <div class="ds-kopf"><div><h2>${esc(q.name)} <span class="leise">${q.galaxie}:${q.platz}${q.npc ? ' · NPC' : ''}</span></h2>
        <div>${rs ? `<b class="ds-rob">${ic('roboter')} ${rs.text}</b> Bergbauroboter` : '<span class="leise">Roboter unbekannt</span>'} · ${zahl(S.punkte(s, q.id))} Punkte${S.istNeuling(s, q) ? ' · <span class="gut">Neuling</span>' : ''}</div></div>
        <button data-a="dossierzu" class="mini" aria-label="Schließen">✕ Schließen</button></div>
      <div class="zeile">${knoepfe}</div>
      <div class="ds-raster">
        <div class="ds-spalte"><h3>Flugbewegungen</h3>${standKopf}${flugHtml}
          ${eigene.length ? `<h4>Deine Flotten zu ihm</h4>${eigene.map(eigenZeile).join('')}` : ''}
          <p class="leise klein">Gezeigt wird der Stand zum Zeitpunkt des Militärscans, nicht live. Für den neuesten Stand neu scannen.</p></div>
        <div class="ds-spalte">${teile}</div></div></div></div>`;
  }
  function spielerInfo(q) {
    if (q.id === ich) return '';
    const w = wissen(q);
    const hilfe = scanHilfe && scanHilfe.ziel === q.id ? `<div class="scanhilfe">${ic('scan')}<div><b>So kannst du scannen</b><p>${esc(scanHilfe.text)}</p>
        <div class="zeile">${scanHilfe.tech ? `<button class="mini" data-a="techzeigen" data-w="${scanHilfe.tech}">${ic('t-labor')} Im Technologiebaum zeigen</button>` : ''}
        ${scanHilfe.aufkl ? `<button class="mini" data-a="reiter" data-w="aufklaerung">${ic('scan')} Zur Aufklärung</button>` : ''}
        <button class="mini" data-a="scanhilfezu">Schließen</button></div></div></div>` : '';
    const teile = SCAN_REIHE.map((t) => `<div class="sinfo-teil"><div class="sinfo-kopf"><b>${S.SCANS[t].name}</b><small>${SCAN_WAS[t]}</small></div>${scanTeil(q, t, w)}</div>`).join('');
    const g = S.galaxieVon(s, s.spieler[ich]);
    const geb = (k, was) => `<span class="${S.gebaeudeStufe(g, k) ? 'gut' : 'leise'}">${S.gebaeudeStufe(g, k) ? '✓' : '○'} ${C.GALAXIE_GEBAEUDE[k].name}: ${was}</span>`;
    const gebHinweis = w.eigeneGal ? `<div class="sinfo-geb klein">${geb('taktikzentrum', 'wo die Flotten sind')}${geb('fuehrungssystem', 'Schiffe, Geschütze und Roboter')}<span class="leise">Rohstoffe, Blocker und Nachrichten nur per Scan <span class="platz">Lesart</span></span>
      <button class="mini" data-a="reiter" data-w="gebaeude">${ic('t-station')} Galaxiegebäude</button></div>` : '';
    return `<div class="karte-box sinfo">
      <span class="etikett">${ic('scan')} ${w.eigeneGal ? 'Mitglied deiner Galaxie: offen, was eure Gebäude zeigen' : 'Fremder Spieler: sichtbar nach Scan'}</span>
      ${gebHinweis}${hilfe}${teile}
      <div class="zeile einfuegen"><input type="text" id="scanEin" placeholder="Scan-Link einfügen, z. B. [scan:sc12]"><button class="mini" data-a="scaneinfuegen">Einfügen</button></div></div>`;
  }
  function blurScan(w) {
    const [ziel, t] = w.split('|');
    const grund = scanGrund(t);
    galWahl = ziel;
    if (grund) { scanHilfe = { ziel, typ: t, ...grund }; zeichne(); return; }
    scanHilfe = null;
    try {
      const b = S.scanne(s, ich, ziel, t);
      speichern(); zeichne();
      melde(b.erfolg ? S.SCANS[t].name + ' fertig, Genauigkeit ' + Math.round(b.genauigkeit * 100) + ' %.' : 'Scan gescheitert: zu viele Blocker beim Ziel. Es weiß jetzt, dass du es warst.', b.erfolg);
    } catch (e) { if (e.spielFehler) melde(e.message); else { console.error(e); melde('Interner Fehler: ' + e.message); } }
  }

  function lagebildUndRelais(g) {
    const sab = S.sabotageAktiv(s, g, 'lagebild') ? `<div class="sab-alarm klein"><b>${ic('alarm')} Lagebild gestört:</b> Taktikzentrum und Operationszentrale sabotiert, noch ${tickText(g.sabotage.lagebild.bis - s.tick)}.</div>` : '';
    const rel = S.gebaeudeWirkt(s, g, 'relaisstation') ? `<details class="tk-relais karte-box"><summary>Nachricht an die ganze Galaxie »</summary>
      <p><input type="text" id="gRbBetreff" placeholder="Betreff" class="breit"></p><p><textarea id="gRbText" rows="3" placeholder="Text an die ganze Galaxie"></textarea></p><button data-a="galrundbrief">An alle schicken</button></details>` : '';
    return sab + rel;
  }
  function meineGalaxie() {
    const p = s.spieler[ich];
    if (!s.galaxien.some((g) => g.id === galAnsicht && !g.weg)) galAnsicht = p.galaxie;
    const g = s.galaxien.find((x) => x.id === galAnsicht);
    const mitglieder = S.mitglieder(s, g.id);
    if (!mitglieder.some((q) => q.id === galWahl)) galWahl = mitglieder.some((q) => q.id === ich) ? ich : (mitglieder[0] || {}).id;
    const such = suchText.trim().toLowerCase();
    const treffer = such ? Object.values(s.spieler).filter((q) => !q.weg && q.name.toLowerCase().includes(such)).slice(0, 8) : [];
    // Alarm für mich
    const angriffe = s.flotten.filter((f) => f.ziel === ich && f.auftrag === 'angriff' && f.status !== 'rueckflug');
    const alarm = angriffe.map((f) => `<div class="alarm2d"><span class="punkt"></span><div><b>Angriffsalarm: ${esc(p.name)}</b>
      <small>${esc(s.spieler[f.besitzer].name)} aus Galaxie ${s.spieler[f.besitzer].galaxie} · ${f.status === 'im_ziel' ? 'kämpft im Orbit' : 'Ankunft in ' + tickText(f.ankunft - s.tick)}</small></div>
      <span class="eta">${f.status === 'im_ziel' ? 'Orbit' : (f.ankunft - s.tick) + ' T'}</span></div>`).join('')
      + (angriffe.length ? `<div class="zeile alarm-knoepfe"><button class="mini vert" data-a="vrplanen" data-w="${ich}" title="Einsatzplan: deine Galaxie sieht, wer was schickt">${ic('uhr')} Verteidigung mit der Galaxie planen</button><button class="mini" data-a="reiter" data-w="bauen">${ic('bau')} Geschütze bauen</button></div>` : '');
    // Gewählter Planet
    const q = s.spieler[galWahl];
    let karteWahl = '';
    if (q) {
      const robSicht = roboterSicht(q);
      const rein = sichtbareFlotten().filter((f) => f.ziel === q.id && f.status !== 'rueckflug');
      const raus = sichtbareFlotten().filter((f) => f.besitzer === q.id);
      // Gebündelt: je Auftrag und Ankunft eine Zeile, eigene Flotten mit Rückruf-Knopf
      const buendel = (liste, raus) => {
        const g = {};
        for (const f of liste) { const k = f.auftrag + '|' + (raus ? f.ziel + '|' : '') + (f.status === 'im_ziel' ? 'o' : f.ankunft); (g[k] = g[k] || []).push(f); }
        return Object.values(g).map((fs) => {
          const f = fs[0], angr = f.auftrag === 'angriff';
          const wann = f.status === 'im_ziel' ? 'im Orbit' : f.status === 'rueckflug' ? 'Rückflug' : (f.ankunft - s.tick) + ' T';
          const namen = [...new Set(fs.map((x) => s.spieler[raus ? x.ziel : x.besitzer].name))];
          const wer = namen.length > 3 ? namen.length + (raus ? ' Ziele' : (angr ? ' Angreifer' : ' Verteidiger')) : namen.map(esc).join(', ');
          const eigene = fs.filter((x) => x.besitzer === ich).map(rueckrufKnopf).join('');
          return `<div class="flotte ${angr ? 'angriff' : 'vert'}" title="${esc(namen.join(', '))}">${ic(angr ? 'angriff' : 'vert')} ${raus ? (angr ? 'greift ' : 'verteidigt ') + wer : (angr ? 'Angriff: ' : 'Verteidigung: ') + wer} · <b>${wann}</b> ${eigene}</div>`;
        }).join('');
      };
      const lage = (buendel(rein, false) + buendel(raus, true)) || '<span class="leise">Keine Flotten unterwegs.</span>';
      const gleich = q.galaxie === p.galaxie;
      const knoepfe = q.id === ich ? `<button data-a="reiter" data-w="planet" class="vert">Mein Planet</button><button data-a="reiter" data-w="bauen">Verteidigung bauen</button>`
        : `${gleich ? '' : `<button data-a="schnell" data-w="angriff|${q.id}" class="angr">${ic('angriff')} Angreifen</button>`}<button data-a="schnell" data-w="verteidigung|${q.id}" class="${gleich ? 'vert' : ''}">${ic('vert')} Verteidigen</button>
           <button data-a="dossier" data-w="${q.id}" title="Alles über diesen Spieler, live wer anfliegt">${ic('scan')} Komplette Übersicht</button>
           <button data-a="schreiben" data-w="${q.id}" title="Brief">${ic('brief')}</button> <button data-a="chatprivat" data-w="${q.id}" title="Privatchat">${ic('chat')}</button>
           ${!q.npc ? `<button data-a="werden" data-w="${q.id}" title="Diesen Testspieler übernehmen">${ic('person')}</button>` : ''}`;
      karteWahl = `<div class="karte-box">
        <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><h2 style="margin:0;font-size:18px">${esc(q.name)}</h2>
          <span class="leise klein">${q.galaxie}:${q.platz}${q.npc ? ' · NPC' : ''}${S.galaxieVon(s, q).kommandant === q.id ? ' · <span style="color:#E8E3B0">Kommandant</span>' : ''}</span></div>
        <div>${robSicht ? `<b class="titelschrift" style="font-size:22px;color:#FFE08A">${robSicht.text}</b>` : `<b class="titelschrift blurzahl" data-a="blurscan" data-w="${q.id}|sektor" title="Klicken: Sektorscan">88.888</b>`} <span class="leise">Bergbauroboter</span> · <span class="leise">${zahl(S.punkte(s, q.id))} Punkte</span></div>
        <div class="klein">${lage}</div>
        <div class="zeile">${knoepfe}</div>
        <div class="leise" style="font-size:11px">${gleich ? 'Eigene Galaxie: nur verteidigen, nicht angreifen.' : 'Fremde Galaxie: angreifen oder verteidigen.'}</div></div>${spielerInfo(q)}`;
    }
    const nAngr = sichtbareFlotten().filter((f) => f.auftrag === 'angriff' && f.status !== 'rueckflug' && s.spieler[f.ziel].galaxie === g.id).length;
    return `<div class="galaxie2d">
      <div class="galnav">
        <button data-a="galblaettern" data-w="-1" class="pfeil" aria-label="Vorige Galaxie">‹</button>
        <span class="galname">${galBild(g)}${esc(g.name)}</span>
        <button data-a="galblaettern" data-w="1" class="pfeil" aria-label="Nächste Galaxie">›</button>
        <label class="leise klein">Nr. <input type="number" id="galNr" min="1" max="${s.galaxien.length}" value="${g.id}" style="width:60px"></label><button data-a="galspringen">Los</button>
        ${g.id !== p.galaxie ? '<button data-a="galeigene">Meine Galaxie</button>' : '<span class="chip klein" style="border-color:#2A5A70;color:#9FDDF5">deine Galaxie</span>'}
        <label class="leise klein">Spieler <input type="text" id="galSuche" value="${esc(suchText)}" placeholder="Name suchen" style="width:140px"></label>
        ${treffer.map((x) => `<button data-a="galspieler" data-w="${x.id}" class="mini">${esc(x.name)} (${x.galaxie}:${x.platz})</button>`).join('')}
        <span style="flex-grow:1"></span>
        ${g.selten ? `<span class="klein bonusstatus">${ic(BONUS_SYM[g.bonus])} <b>Bonusgalaxie</b> · ${esc(C.BONI[g.bonus].text)} · ${seltenStatus(g)} <button data-a="reiter" data-w="bonusgalaxien" class="mini">Alle Bonusgalaxien</button></span>`
          : `${Object.keys(C.GALAXIE_GEBAEUDE).filter((k) => S.gebaeudeStufe(g, k)).map((k) => `<span class="gebchip" title="${esc(C.GALAXIE_GEBAEUDE[k].name)}: ${esc(C.GALAXIE_GEBAEUDE[k].text)}">${tic(k)}${C.GALAXIE_GEBAEUDE[k].stufen > 1 ? S.gebaeudeStufe(g, k) : ''}</span>`).join('')}<span class="leise klein">Kommandant: <b style="color:#E8E3B0">${g.kommandant && s.spieler[g.kommandant] ? esc(s.spieler[g.kommandant].name) : 'unbesetzt'}</b> · Troja ${g.troja} · Steuer ${esc(S.steuerText(g))}${nAngr ? ` · <span style="color:#FF9F43">${nAngr} Angriff(e)</span>` : ''}</span>`}
      </div>
      <div class="karte2d">${galaxieKarte(g.id)}
        <div class="legende"><span><b style="color:#FF9F43">▸</b> Angreifer</span><span><b style="color:#4CC9F0">◂</b> Verteidiger</span><span>Zahl = Ticks bis Ankunft, 3× = drei Spieler gemeinsam</span><span>Roter Rand = wird angegriffen</span><span>Flotte G3 = fliegt in Galaxie 3</span></div></div>
      <aside class="seite2d">${alarm}${g.id === p.galaxie ? lagebildUndRelais(g) : ''}${schnellPanel()}${karteWahl}${wellenBox(g.id)}${wasJetzt(p)}</aside>
    </div>
    ${g.id === p.galaxie ? '' : `<div class="panel"><details><summary>Mitgliederliste von ${esc(g.name)} (Tabelle)</summary>${galaxieTabelle(g.id)}</details></div>`}${dossierId ? dossier() : ''}`;
  }

  // ---------------- Allianz [N] ----------------
  const kasseText = (k) => `<b>${zahl((k || {}).metall || 0)}</b> Metall · <b>${zahl((k || {}).kristall || 0)}</b> Kristall`;

  // Was ein fertiges Gebäude gerade konkret bewirkt (mit Weg dorthin)
  function gebaeudeWirkung(key, st) {
    const p = s.spieler[ich];
    const zu = (w, t) => ` <button class="mini" data-a="reiter" data-w="${w}">${t}</button>`;
    const rob = p.roboter.metall + p.roboter.kristall;
    switch (key) {
      case 'kommandozentrale': return `${st} % der Roboter jedes Mitglieds sind vor Kapern geschützt, zusätzlich zu den ersten ${zahl(C.GESCHUETZTE_ROBOTER)}. Bei dir: ${zahl(Math.floor(rob * st / 100))} Roboter mehr geschützt.` + zu('planet', 'Auf meinem Planeten ansehen');
      case 'taktikzentrum': return 'In der Übersicht (Taktik) siehst du bei jedem Mitglied, ob seine Schiffe zu Hause oder unterwegs sind, mit Flugzeit.' + zu('meinegalaxie', 'Zur Übersicht');
      case 'operationszentrale': return 'In der Übersicht siehst du jetzt auch, wer eure Mitglieder angreift oder verteidigt, mit Restflugzeit.' + zu('meinegalaxie', 'Zur Übersicht');
      case 'fuehrungssystem': return 'Schiffe, Flottenstärke und Geschütze aller Mitglieder sind in der Galaxieübersicht offen, nicht mehr verschwommen.' + zu('meinegalaxie', 'Zur Galaxieübersicht');
      case 'relaisstation': return 'In der Übersicht: „Nachricht an die gesamte Galaxie senden“.' + zu('meinegalaxie', 'Zur Übersicht');
      case 'datenbank': return 'Die Scans aller Mitglieder zählen für alle: in der Galaxieübersicht und unter Aufklärung.' + zu('aufklaerung', 'Zur Aufklärung');
      case 'kommunikation': return 'Die Allianzchefs können einen Rundbrief an alle Mitglieder schicken (Allianzseite).';
      case 'kommunikation_komplex': return 'Allianzforum und Allianzchat sind offen.' + zu('allianzforum', 'Zum Allianzforum');
      case 'propaganda': return 'Der Allianzname ist für alle anklickbar.';
      default: return '';
    }
  }

  function gebaeudeListe(ebene, liste, darf, aktion) {
    const bau = ebene.gebaeudeBau;
    return Object.entries(liste).map(([key, b]) => {
      const st = S.gebaeudeStufe(ebene, key);
      const fehlt = b.braucht && !S.gebaeudeStufe(ebene, b.braucht);
      const naechste = st + 1;
      const kosten = `${zahl(b.kosten.metall * naechste)} M / ${zahl(b.kosten.kristall * naechste)} K`;
      const imBau = bau && bau.key === key;
      const knopf = st >= b.stufen ? '<span class="gut klein">fertig</span>'
        : imBau ? `<span class="klein">baut Stufe ${bau.stufe}, noch ${tickText(bau.fertig - s.tick)}</span>`
        : darf ? `<button data-a="${aktion}" data-w="${key}" class="mini" ${bau || fehlt ? 'disabled' : ''} title="${fehlt ? 'Erst ' + esc(liste[b.braucht].name) : bau ? 'Es wird schon gebaut' : kosten}">${st ? 'Ausbauen' : 'Bauen'} (${kosten})</button>` : '';
      const wirkt = st ? gebaeudeWirkung(key, st) : '';
      const frisch = ebene.gebaeudeFertig && ebene.gebaeudeFertig.key === key && s.tick - ebene.gebaeudeFertig.tick <= 4;
      return `<div class="gebaeude ${st ? 'hat' : ''} ${fehlt ? 'gesperrt' : ''}${frisch ? ' frisch' : ''}">${pxb(key, 40)}<div><b>${esc(b.name)}</b>${b.stufen > 1 ? ` <span class="leise klein">Stufe ${st} von ${b.stufen}</span>` : st ? ' <span class="gut klein">gebaut</span>' : ''}${frisch ? ' <span class="nmarke n-gut">gerade fertig</span>' : ''}
        <br><span class="klein">${esc(b.text)}</span>${fehlt ? `<br><span class="leise klein">braucht ${esc(liste[b.braucht].name)}</span>` : ''}${wirkt ? `<div class="wirkt">${ic('vert')} <b>Wirkt jetzt:</b> ${wirkt}</div>` : ''}</div><span style="flex:1"></span>${knopf}</div>`;
    }).join('') + `<p class="leise klein">Kosten und Bauzeiten <span class="platz">PLATZHALTER</span>. Eines nach dem anderen <span class="platz">Lesart</span>.</p>`;
  }
  function antraegeHtml(ebene) {
    const offen = S.antraegeFuer(s, ich).filter((x) => x.ebene === ebene);
    if (!offen.length) return '<p class="leise klein">Keine offenen Anträge.</p>';
    return offen.map(({ antrag: an }) => {
      const t = an[ebene];
      return `<div class="antrag"><div><b>${personName(an.spieler)}</b> <span class="leise klein">Tick ${an.tick}</span><br>
        <span class="klein">Verluste: ${einheitenText(an.verluste)} · beantragt <b>${zahl(t.betrag.metall)}</b> M und <b>${zahl(t.betrag.kristall)}</b> K</span></div>
        <span style="flex:1"></span><button data-a="antrag" data-w="${an.id}|${ebene}|1" class="vert mini">Freigeben</button><button data-a="antrag" data-w="${an.id}|${ebene}|0" class="mini">Ablehnen</button></div>`;
    }).join('');
  }
  function allianzSeite() { return allianzInfoHtml() + allianzSeiteInnen(); }
  function allianzSeiteInnen() {
    const p = s.spieler[ich], g = S.galaxieVon(s, p);
    const a = S.allianzVon(s, g);
    const alle = (s.allianzen || []);
    const liste = allianzTabelle(S.ranglisten(s).allianzen) + (alle.some((x) => S.allianzMitglieder(s, x).length < C.RANGLISTE_ALLIANZ_MIN) ? `<p class="leise klein">Kleinere Allianzen: ${alle.filter((x) => S.allianzMitglieder(s, x).length < C.RANGLISTE_ALLIANZ_MIN).map((x) => esc(x.name) + ' [' + esc(x.tag) + ']').join(', ')}</p>` : '');
    if (!a) {
      const antrag = g.allianzAntrag;
      const aktiv = S.mitglieder(s, g.id).filter((q) => !q.npc && !q.inaktiv);
      const noetig = Math.floor(aktiv.length / 2) + 1;
      const stand = antrag ? `<div class="karte-box"><span class="etikett">Laufende Abstimmung</span>
          <p>${antrag.art === 'gruenden' ? `Gründen: <b>${esc(antrag.name)}</b> [${esc(antrag.tag)}]` : `Beitritt zu <b>${esc((alle.find((x) => x.id === antrag.allianz) || {}).name || '?')}</b>`}
          · <b>${antrag.stimmen.length} von ${noetig}</b> Ja nötig</p>
          <p class="klein">Ja: ${antrag.stimmen.map(personName).join(', ') || '–'}</p>
          <button data-a="allianzstimme" class="${antrag.stimmen.includes(ich) ? '' : 'vert'}">${antrag.stimmen.includes(ich) ? 'Ja zurückziehen' : 'Ja stimmen'}</button></div>` : '';
      const einladungen = alle.filter((x) => (x.einladungen || []).includes(g.id));
      return `<div class="panel abschnitt"><h2>${esc(g.name)} ist in keiner Allianz</h2>
          <p class="klein">Eine Galaxie schließt sich einer Allianz an, wenn die Mehrheit ihrer Mitglieder zustimmt. Eine Allianz hat bis zu ${C.ALLIANZ_MAX_GALAXIEN} Galaxien und eine eigene Kasse; die Galaxiekasse bleibt daneben bestehen.</p>
          ${stand}
          ${einladungen.length ? `<div class="karte-box"><span class="etikett">Einladungen</span>${einladungen.map((x) => `<div class="zeile"><b>${esc(x.name)}</b> [${esc(x.tag)}] <span class="leise klein">${x.galaxien.length} Galaxien</span>
            <button data-a="beitritt" data-w="${x.id}" class="vert mini">Für den Beitritt stimmen</button></div>`).join('')}</div>` : ''}
          <div class="karte-box"><span class="etikett">Neue Allianz gründen</span>
            <div class="zeile"><input type="text" id="alName" placeholder="Name" style="width:200px"><input type="text" id="alTag" placeholder="Kürzel" style="width:90px"><button data-a="allianzgruenden" class="an">Zur Abstimmung stellen</button></div>
            <p class="leise klein">Gegründet ist sie, sobald die Mehrheit deiner Galaxie Ja sagt <span class="platz">Lesart</span>.</p></div></div>
        <div class="panel abschnitt"><h2>Alle Allianzen</h2>${liste}</div>`;
    }
    const chef = S.istAllianzChef(s, ich);
    const ichKom = g.kommandant === ich;
    const w = S.allianzKommandantErmitteln(s, a);
    const menschen = S.allianzMitglieder(s, a).filter((q) => !q.npc);
    const rolle = (id) => (a.kommandant === id ? '<span class="platz">Allianzkommandant</span>' : (a.vertreter || []).includes(id) ? '<span class="gold klein">Vertreter</span>' : '');
    const galZeilen = a.galaxien.map((gid) => {
      const gg = s.galaxien.find((x) => x.id === gid);
      const k = gg.kommandant;
      return `<tr><td><a href="#" data-a="galzeige" data-w="${gid}"><b>${esc(gg.name)}</b></a></td><td>${S.mitglieder(s, gid).length}</td>
        <td>${k && s.spieler[k] ? esc(s.spieler[k].name) : '<span class="leise">ohne Kommandant (Stimme entfällt)</span>'}</td>
        <td>${k && a.stimmen[k] ? personName(a.stimmen[k]) : '<span class="leise">–</span>'}</td></tr>`;
    }).join('');
    const wahl = ichKom ? `<div class="zeile"><select id="alWahl">${menschen.map((q) => `<option value="${q.id}" ${a.stimmen[ich] === q.id ? 'selected' : ''}>${esc(q.name)} (G${q.galaxie})</option>`).join('')}</select>
        <button data-a="allianzwaehlen">Als Galaxiekommandant wählen</button></div>` : '<p class="leise klein">Für die Allianz stimmen nur die Galaxiekommandanten.</p>';
    const freieGal = s.galaxien.filter((x) => !x.selten && !x.allianz && !(a.einladungen || []).includes(x.id));
    return `<div class="panel abschnitt allianzkopf"><div><span class="etikett">Deine Allianz</span><h2 style="margin:0">${esc(a.name)} <span class="tag">[${esc(a.tag)}]</span></h2>
          <span class="klein">${a.galaxien.length} von ${C.ALLIANZ_MAX_GALAXIEN} Galaxien · ${menschen.length} Spieler · Steuer ${a.steuer} % der Galaxiesteuern</span></div>
          <div class="bilanz"><div><span class="etikett">Kommandant</span><b class="gross-wert">${a.kommandant ? personName(a.kommandant) : '<span class="warn">frei</span>'}</b></div>
          <div><span class="etikett">Vertreter</span><b>${(a.vertreter || []).map(personName).join(', ') || '–'}</b></div>
          <div><span class="etikett">Allianzkasse</span><span>${kasseText(a.kasse)}</span></div></div></div>
      <div class="raster">
        <div class="panel abschnitt"><h2>Galaxien und Wahl</h2>
          <table><tr><th>Galaxie</th><th>Mitglieder</th><th>Kommandant</th><th>wählt</th></tr>${galZeilen}</table>
          <p class="klein">Mehrheit: ${w.noetig} von ${w.waehler} Galaxiekommandanten. Gewechselt wird erst bei einer Mehrheit <span class="platz">Lesart</span>.</p>
          ${wahl}
          ${a.kommandant === ich && menschen.length < 2 ? '<p class="leise klein">Vertreter kannst du ernennen, sobald weitere Spieler in der Allianz sind.</p>' : ''}
          ${a.kommandant === ich && menschen.length > 1 ? `<div class="zeile"><select id="alVertr">${menschen.filter((q) => q.id !== ich).map((q) => `<option value="${q.id}">${esc(q.name)}${(a.vertreter || []).includes(q.id) ? ' (Vertreter)' : ''}</option>`).join('')}</select>
            <button data-a="allianzvertreter">Vertreter ernennen / abberufen</button></div><p class="leise klein">Höchstens ${C.ALLIANZ_MAX_VERTRETER} Vertreter, zusammen 3 Chefs.</p>` : ''}
          ${chef ? `<div class="zeile"><select id="alEinl">${freieGal.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select><button data-a="allianzeinladen">Galaxie einladen</button></div>
            ${(a.einladungen || []).length ? `<p class="klein">Eingeladen: ${a.einladungen.map((x) => 'G' + x).join(', ')}</p>` : ''}` : ''}</div>
        <div class="panel abschnitt"><h2>Steuer, Kasse, Kassenchef</h2>
          <p><span class="etikett">Allianzkasse</span>${kasseText(a.kasse)}</p>
          <p class="klein">Die Allianzsteuer geht von den Galaxiesteuern ab (0 bis ${C.STEUER_MAX_PROZENT} %). Die Galaxiekassen bleiben daneben bestehen.</p>
          ${chef ? `<div class="zeile"><input type="number" id="alSteuer" min="0" max="${C.STEUER_MAX_PROZENT}" value="${a.steuer}"> % <button data-a="allianzsteuer">Festlegen</button></div>` : ''}
          <p><span class="etikett">Kassenchef</span>${S.allianzKassenchef(a) ? personName(S.allianzKassenchef(a)) : '–'}${a.kassenchef ? '' : ' <span class="leise klein">(Kommandant, solange keiner ernannt ist)</span>'}</p>
          ${chef ? `<div class="zeile"><select id="alKasse"><option value="">niemand (Kommandant)</option>${menschen.map((q) => `<option value="${q.id}" ${a.kassenchef === q.id ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select><button data-a="kassenchef" data-w="allianz">Ernennen</button></div>` : ''}
          <h3>Eingereichte Kampfberichte (20 %)</h3>${antraegeHtml('allianz')}</div>
        <div class="panel abschnitt"><h2>Allianzgebäude</h2>${gebaeudeListe(a, C.ALLIANZ_GEBAEUDE, chef, 'algebaeude')}
          ${S.gebaeudeStufe(a, 'kommunikation') && chef ? `<h3>Nachricht an die ganze Allianz</h3><p><input type="text" id="alRbBetreff" placeholder="Betreff" class="breit"></p><p><textarea id="alRbText" rows="3" placeholder="Text"></textarea></p><button data-a="allianzrundbrief">An alle schicken</button>` : ''}</div>
        ${allianzPraesentationHtml(a, chef)}
        ${allianzScannerHtml(a, chef)}
      </div>
      <div class="panel abschnitt"><h2>Alle Allianzen</h2>${liste}</div>`;
  }
  // ---------------- Ranglisten und Allianz-Infoseite [GN] ----------------
  let rangAnsicht = 'top';
  let allianzInfoId = null;
  const RANG_NAMEN = { allianz: 'Allianz Rangliste', galaxie: 'Galaxie Rangliste', spieler: 'Spieler Rangliste' };
  function allianzNameLink(x) {
    return x.propaganda ? `<a href="#" data-a="allianzinfo" data-w="${x.id}"><b>${esc(x.name)}</b></a>` : `<b title="Infoseite erst mit Propagandazentrum">${esc(x.name)}</b>`;
  }
  const admiralLink = (id) => (id && s.spieler[id] ? (id === ich ? `<b>${esc(s.spieler[id].name)}</b>` : `<a href="#" data-a="schreiben" data-w="${id}" title="Nachricht schreiben">${esc(s.spieler[id].name)}</a>`) : '<span class="leise">–</span>');
  function allianzTabelle(liste, ab = 0) {
    return liste.length ? `<table class="rang"><tr><th class="z">Rang</th><th>Allianzname</th><th>Tag</th><th class="z">Mitglieder</th><th class="z">Ø Punkte</th><th>Rekrutierung</th><th>Admiral</th></tr>
      ${liste.map((x, i) => `<tr class="${S.allianzVonSpieler(s, s.spieler[ich]) && S.allianzVonSpieler(s, s.spieler[ich]).id === x.id ? 'rang-eigen' : ''}"><td class="z">${ab + i + 1}</td><td>${allianzNameLink(x)}</td><td class="tag">${esc(x.tag)}</td><td class="z">${x.mitglieder}</td><td class="z">${zahl(x.schnitt)}</td><td>${x.rekrutierung ? '<span class="gut">Ja</span>' : 'Nein'}</td><td>${admiralLink(x.admiral)}</td></tr>`).join('')}</table>`
      : `<p class="leise">Noch keine Allianz mit ${C.RANGLISTE_ALLIANZ_MIN} oder mehr Mitgliedern.</p>`;
  }
  function galaxieTabelleRang(liste, ab = 0) {
    const meine = s.spieler[ich].galaxie;
    return `<table class="rang"><tr><th class="z">Rang</th><th>Galaxie</th><th>Name</th><th>Allianz</th><th>Kommodore</th><th class="z">Mitglieder</th><th class="z">Gesamtpunkte</th><th class="z">Ø Punkte</th></tr>
      ${liste.map((x, i) => `<tr class="${x.id === meine ? 'rang-eigen' : ''}"><td class="z">${ab + i + 1}</td><td><a href="#" data-a="galzeige" data-w="${x.id}"><b>${x.id}</b></a></td><td>${galBild(s.galaxien.find((y) => y.id === x.id))}${esc(x.name)}</td><td class="tag">${esc(x.allianz)}</td><td>${admiralLink(x.kommodore)}</td><td class="z">${x.mitglieder}</td><td class="z">${zahl(x.gesamt)}</td><td class="z"><b>${zahl(x.schnitt)}</b></td></tr>`).join('')}</table>`;
  }
  function spielerTabelleRang(liste, ab = 0) {
    return `<table class="rang"><tr><th class="z">Rang</th><th>Sektor</th><th>Name</th><th>Allianz</th><th class="z">Punkte</th></tr>
      ${liste.map((x, i) => `<tr class="${x.id === ich ? 'rang-eigen' : ''}"><td class="z">${ab + i + 1}</td><td class="leise">${x.galaxie}:${x.platz}</td><td><a href="#" data-a="galspieler" data-w="${x.id}">${esc(x.name)}</a>${x.npc ? ' <span class="leise klein">NPC</span>' : ''}</td><td class="tag">${esc(x.allianz)}</td><td class="z">${zahl(x.punkte)}</td></tr>`).join('')}</table>`;
  }
  function allianzInfoHtml() {
    if (!allianzInfoId) return '';
    let i; try { i = S.allianzInfo(s, allianzInfoId); } catch (e) { allianzInfoId = null; return ''; }
    const zeile = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
    return `<div class="panel ainfo"><div class="zeile" style="justify-content:space-between"><h2 style="margin:0">Übersicht der ${esc(i.name)}-Allianz</h2><button class="mini" data-a="allianzinfozu">✕ Schließen</button></div>
      <table class="ainfo-tab">${zeile('Name', '<b>' + esc(i.name) + '</b>')}${zeile('Tag', '<span class="tag">' + esc(i.tag) + '</span>')}${zeile('Ø Punkte', zahl(i.schnitt))}
        ${zeile('Admiral', admiralLink(i.admiral))}${zeile('Stellvertreter', i.vertreter.map(admiralLink).join(', ') || '–')}
        ${zeile('Motto', i.motto ? '<i>„' + esc(i.motto) + '“</i>' : '<span class="leise">–</span>')}${zeile('Beschreibung', i.beschreibung ? mitLinks(i.beschreibung) : '<span class="leise">–</span>')}
        ${zeile('Rekrutierung', i.rekrutierung ? '<span class="gut">Ja, sucht Mitglieder</span>' : 'Nein')}${zeile('Bündnisse', '<span class="leise">keine</span>')}${zeile('Nichtangriffspakte', '<span class="leise">keine</span>')}
        ${zeile('Homepage', i.homepage ? esc(i.homepage) : '<span class="leise">–</span>')}</table>
      <h3>Kriege dieser Runde</h3><p class="leise">Keine. Diplomatie und Krieg kommen später.</p></div>`;
  }
  function ranglistenSeite() {
    const r = S.ranglisten(s);
    const wahl = `<div class="panel"><span class="etikett">Ranglistenauswahl</span><div class="zeile">
      <button data-a="rangwahl" data-w="top" class="${rangAnsicht === 'top' ? 'an' : ''}">Top 10</button>
      ${Object.entries(RANG_NAMEN).map(([k, v]) => `<button data-a="rangwahl" data-w="${k}" class="${rangAnsicht === k ? 'an' : ''}">${v}</button>`).join('')}</div></div>`;
    const eigen = (liste, id) => { const i = liste.findIndex((x) => x.id === id); return i < 0 ? '' : `<p class="klein">Dein Platz: <b>${i + 1}</b> von ${liste.length}</p>`; };
    const al = S.allianzVonSpieler(s, s.spieler[ich]);
    let inhalt;
    if (rangAnsicht === 'top') inhalt = `<div class="panel"><h2>Top 10 Allianzen</h2>${allianzTabelle(r.allianzen.slice(0, 10))}${al ? eigen(r.allianzen, al.id) : ''}</div>
      <div class="panel"><h2>Top 10 Galaxien</h2>${galaxieTabelleRang(r.galaxien.slice(0, 10))}${eigen(r.galaxien, s.spieler[ich].galaxie)}</div>
      <div class="panel"><h2>Top 10 Spieler</h2>${spielerTabelleRang(r.spieler.slice(0, 10))}${eigen(r.spieler, ich)}</div>`;
    else if (rangAnsicht === 'allianz') inhalt = `<div class="panel"><h2>${RANG_NAMEN.allianz}</h2><p class="leise klein">Alle Allianzen mit ${C.RANGLISTE_ALLIANZ_MIN} oder mehr Mitgliedern, sortiert nach Durchschnittspunkten. Klick auf den Admiral schreibt ihm, Klick auf den Namen zeigt die Infoseite (braucht Propagandazentrum).</p>${allianzTabelle(r.allianzen)}</div>`;
    else if (rangAnsicht === 'galaxie') inhalt = `<div class="panel"><h2>${RANG_NAMEN.galaxie}</h2>${eigen(r.galaxien, s.spieler[ich].galaxie)}${galaxieTabelleRang(r.galaxien)}</div>`;
    else inhalt = `<div class="panel"><h2>${RANG_NAMEN.spieler}</h2>${eigen(r.spieler, ich)}${spielerTabelleRang(r.spieler.slice(0, 200))}${r.spieler.length > 200 ? '<p class="leise klein">Die ersten 200.</p>' : ''}</div>`;
    return `${allianzInfoHtml()}${wahl}${inhalt}<p class="leise klein">Galaxien und Allianzen nach Durchschnittspunkten (wie GN). NPCs zählen mit, Bonusgalaxien nicht. <span class="platz">Lesart</span></p>`;
  }
  // Allianz: Präsentation und Scannerverwaltung [GN]
  function allianzPraesentationHtml(a, chef) {
    if (!chef) return `<div class="panel abschnitt"><h2>Präsentation</h2><p><i>${a.motto ? '„' + esc(a.motto) + '“' : ''}</i></p><p class="klein">${a.beschreibung ? mitLinks(a.beschreibung) : '<span class="leise">Keine Beschreibung.</span>'}</p><p class="klein">Rekrutierung: ${a.rekrutierung ? 'Ja' : 'Nein'}${a.homepage ? ' · Homepage: ' + esc(a.homepage) : ''}</p></div>`;
    return `<div class="panel abschnitt"><h2>Präsentation</h2>
      <p><label>Motto<br><input type="text" id="alMotto" class="breit" maxlength="120" value="${esc(a.motto || '')}"></label></p>
      <p><label>Beschreibung<br><textarea id="alBeschr" rows="4">${esc(a.beschreibung || '')}</textarea></label></p>
      <p><label>Homepage<br><input type="text" id="alHome" class="breit" value="${esc(a.homepage || '')}"></label></p>
      <p><label><input type="checkbox" id="alRekr" ${a.rekrutierung ? 'checked' : ''}> Rekrutierung: wir suchen Mitglieder</label></p>
      <button data-a="allianzpraes" class="an">Speichern</button>
      <p class="leise klein">${S.gebaeudeStufe(a, 'propaganda') ? 'Mit dem Propagandazentrum sehen alle das auf der Infoseite (Klick auf den Allianznamen in der Rangliste).' : 'Für alle sichtbar wird es erst mit dem Propagandazentrum.'}</p></div>`;
  }
  function allianzScannerHtml(a, chef) {
    const sc = a.scanner || [];
    const menschen = S.allianzMitglieder(s, a).filter((q) => !q.npc);
    const kann = Math.floor(Math.min(a.kasse.metall / C.ALLIANZ_SV_KOSTEN.metall, a.kasse.kristall / C.ALLIANZ_SV_KOSTEN.kristall));
    const verteilt = sc.reduce((x, y) => x + y.sv, 0);
    const zeilen = sc.map((x) => `<tr><td>${S.SCANRICHTUNG[x.richtung].name}</td><td>${s.spieler[x.id].galaxie}:${s.spieler[x.id].platz} ${esc(s.spieler[x.id].name)}</td><td class="z">${zahl(x.sv)}</td><td>${chef ? `<button class="mini" data-a="alscannerweg" data-w="${x.id}" title="Abberufen; seine SV gehen zurück in den Vorrat">✕</button>` : ''}</td></tr>`).join('');
    return `<div class="panel abschnitt"><h2>${ic('scan')} Allianzscannerverwaltung</h2>
      <p class="klein">Die Allianz kann bis zu ${C.ALLIANZ_MAX_SCANNER} Scanner ernennen und ihnen die Allianzscanverstärker zuteilen.</p>
      ${zeilen ? `<table><tr><th>Richtung</th><th>Scanner</th><th class="z">Allianz-SV</th><th></th></tr>${zeilen}</table>` : '<p class="leise">Noch keine Scanner.</p>'}
      ${chef ? `<div class="zeile"><select id="alScWer">${menschen.map((q) => `<option value="${q.id}">${q.galaxie}:${q.platz} ${esc(q.name)}</option>`).join('')}</select>
        <select id="alScRicht">${Object.entries(S.SCANRICHTUNG).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select><button data-a="alscanner">Scanner ernennen</button></div>` : ''}
      <div class="raster sv-raster"><div class="karte-box"><span class="etikett">Neubau</span>
          <p class="klein">Allianzreserven: ${kasseText(a.kasse)}<br>Kosten je SV: ${zahl(C.ALLIANZ_SV_KOSTEN.metall)} Metall, ${zahl(C.ALLIANZ_SV_KOSTEN.kristall)} Kristall<br>Höchstens möglich: <b>${zahl(kann)}</b></p>
          ${chef ? `<div class="zeile"><input type="number" id="alSvN" min="1" value="1"><button data-a="alsvbau">Bauen</button></div>` : ''}</div>
        <div class="karte-box"><span class="etikett">Verteilung</span>
          <p class="klein">Verfügbare SV: <b>${zahl(a.sv || 0)}</b> · zugeteilt: ${zahl(verteilt)}</p>
          ${chef && sc.length ? `<div class="zeile"><select id="alSvWer">${sc.map((x) => `<option value="${x.id}">${esc(s.spieler[x.id].name)}</option>`).join('')}</select><input type="number" id="alSvAnz" min="1" value="1">
            <button data-a="alsvtransfer" data-w="1">hinzufügen</button><button data-a="alsvtransfer" data-w="0">abziehen</button></div>` : ''}</div></div>
      <p class="leise klein">„Geschütz / News“ hilft beim Geschütz- und Nachrichtenscan, „Einheiten / Militär“ beim Einheiten- und Militärscan: die zugeteilten SV zählen dort zu den eigenen Verstärkern. Bauen und Zuteilen geht sofort. <span class="platz">Lesart</span></p></div>`;
  }

  // ---------------- Galaxiegebäude und Lagebild [N/GN] ----------------
  function gebaeudeSeite() {
    const p = s.spieler[ich], g = S.galaxieVon(s, p);
    const ichKom = g.kommandant === ich;
    const st = (k) => S.gebaeudeStufe(g, k);
    const mit = S.mitglieder(s, g.id);
    const zunahme = { metall: 0, kristall: 0 };
    { const al = S.allianzVon(s, g); for (const q of mit) { const e = S.einkommen(q, s); for (const r of ['metall', 'kristall']) zunahme[r] += e[r].steuer - (al ? Math.floor(e[r].steuer * (al.steuer || 0) / 100) : 0); } }
    return `<div class="raster">
        <div class="panel abschnitt"><h2>Galaxiegebäude</h2><p><span class="etikett">Galaxiereserven</span>${kasseText(g.kasse)}
          <span class="gut klein"> · Zunahme je Tick: +${zahl(zunahme.metall)} Metall, +${zahl(zunahme.kristall)} Kristall</span> <span class="leise klein">(Steuer ${esc(S.steuerText(g))})</span></p>
          ${gebaeudeListe(g, C.GALAXIE_GEBAEUDE, ichKom, 'galgebaeude')}${ichKom ? '' : '<p class="leise klein">Bauen kann der Kommandant.</p>'}</div>
        <div class="panel abschnitt"><h2>Kassenchef und Aufbauhilfe</h2>
          <p><span class="etikett">Kassenchef der Galaxie</span>${S.galaxieKassenchef(g) ? personName(S.galaxieKassenchef(g)) : '–'}${g.kassenchef ? '' : ' <span class="leise klein">(Kommandant, solange keiner ernannt ist)</span>'}</p>
          ${ichKom ? `<div class="zeile"><select id="gKasse"><option value="">niemand (Kommandant)</option>${mit.filter((q) => !q.npc).map((q) => `<option value="${q.id}" ${g.kassenchef === q.id ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select><button data-a="kassenchef" data-w="galaxie">Ernennen</button></div>` : ''}
          <p class="klein">Mitglieder reichen Kampfberichte ein (unter Kampfberichte). Die Galaxiekasse übernimmt bis zu 80 %, die Allianzkasse bis zu 20 % der Verluste vor der Reparatur. Der Kassenchef gibt frei, dann hebt der Spieler selbst ab.</p>
          <h3>Eingereichte Kampfberichte (80 %)</h3>${antraegeHtml('galaxie')}</div>
      </div>
      <div class="panel"><p>${ic('kampf')} Was die Gebäude freischalten, siehst du in der <b>Übersicht</b> unter der Karte. <button data-a="reiter" data-w="meinegalaxie">Zur Übersicht</button></p></div>`;
  }

  // ---------------- Taktikschirm nach GN-Ingame-Hilfe [GN] ----------------
  // Ohne Gebäude: ID, Name, Punkte. Taktikzentrum: wo die Schiffe sind (mit Flugzeit).
  // Operationszentrale: wer angreift oder verteidigt (mit Restflugzeit). Führungssystem: Zahl der
  // Schiffe und Geschütze, Klick zeigt die Auflistung. Relaisstation: Nachricht an alle. * = aktiv.
  let taktikOffen = null;
  const istAktiv = (q) => !q.npc && q.zuletztAktiv != null && s.tick - q.zuletztAktiv <= 1;
  function taktikSeite() {
    const p = s.spieler[ich], g = S.galaxieVon(s, p);
    const st = (k) => S.gebaeudeWirkt(s, g, k); // [N] Sabotage kann Gebäude blind machen
    const tz = st('taktikzentrum'), oz = st('operationszentrale'), fs = st('fuehrungssystem'), rs = st('relaisstation');
    const mit = S.mitglieder(s, g.id).sort((a, b) => a.platz - b.platz);
    const zu = (k) => `<span class="tk-zu" title="Braucht ${esc(C.GALAXIE_GEBAEUDE[k].name)}">🔒</span>`;
    const wer = (q) => `${q.galaxie}:${q.platz} ${esc(q.name)}`;
    const zeit = (f) => (f.status === 'im_ziel' ? 'im Orbit' : zahl((f.ankunft - s.tick) * C.TICK_MINUTEN) + ' Min');
    const kommandant = (q) => `<b class="${q.id === ich ? 'tk-eigen' : ''}">${esc(q.name)}</b>${istAktiv(q) ? ' <span class="tk-stern" title="gerade aktiv">*</span>' : ''}${q.npc ? ' <span class="leise klein">NPC</span>' : ''}`;
    // Flottenbewegungen: je Spalte untereinander, falls mehrere
    const zellen = (liste, sicht, gebaeude, cls) => {
      if (!sicht) return `<td>${zu(gebaeude)}</td><td></td>`;
      if (!liste.length) return '<td></td><td></td>';
      return `<td class="${cls}">${liste.map((x) => `<div>${x[0]}</div>`).join('')}</td><td class="z ${cls}">${liste.map((x) => `<div>${x[1]}</div>`).join('')}</td>`;
    };
    const unterwegs = (f) => f.status !== 'rueckflug';
    const bewegung = mit.map((q) => {
      const raus = s.flotten.filter((f) => f.besitzer === q.id && unterwegs(f));
      const rein = s.flotten.filter((f) => f.ziel === q.id && f.besitzer !== q.id && unterwegs(f));
      const z = (liste, feld) => liste.map((f) => [wer(s.spieler[f[feld]]), zeit(f)]);
      return `<tr><td class="leise">${q.galaxie}:${q.platz}</td><td>${kommandant(q)}</td>
        ${zellen(z(raus.filter((f) => f.auftrag === 'angriff'), 'ziel'), tz, 'taktikzentrum', 'tk-angr')}
        ${zellen(z(raus.filter((f) => f.auftrag === 'verteidigung'), 'ziel'), tz, 'taktikzentrum', 'tk-vert')}
        ${zellen(z(rein.filter((f) => f.auftrag === 'angriff'), 'besitzer'), oz, 'operationszentrale', 'tk-angr')}
        ${zellen(z(rein.filter((f) => f.auftrag === 'verteidigung'), 'besitzer'), oz, 'operationszentrale', 'tk-vert')}</tr>`;
    }).join('');
    // Galaxiemitglieder: Punkte, Flottenstärke, Orbitalgeschütze, Roboter (statt Extraktoren)
    const werte = mit.map((q) => {
      const schiffe = C.SCHIFFE.reduce((a, t) => a + (q.einheiten[t] || 0), 0) + s.flotten.filter((f) => f.besitzer === q.id).reduce((a, f) => a + Object.values(f.einheiten).reduce((x, n) => x + n, 0), 0);
      const gesch = C.GESCHUETZE.reduce((a, t) => a + (q.einheiten[t] || 0), 0);
      return { q, punkte: S.punkte(s, q.id), schiffe, gesch, rm: q.roboter.metall, rk: q.roboter.kristall };
    });
    const summe = (k) => werte.reduce((a, w) => a + w[k], 0);
    const schnitt = (k) => (werte.length ? Math.round(summe(k) / werte.length) : 0);
    const knopf = (w, n) => `<button class="tk-zahl" data-a="taktikliste" data-w="${w.q.id}" title="Klick zeigt die einzelnen Einheiten">${zahl(n)}</button>`;
    const mitglieder = werte.map((w) => {
      const offen = fs && taktikOffen === w.q.id ? `<tr class="tk-liste"><td colspan="6"><div class="raster"><div><span class="etikett">Schiffe (zu Hause und unterwegs)</span>${einheitenText(Object.fromEntries(C.SCHIFFE.map((t) => [t, (w.q.einheiten[t] || 0) + s.flotten.filter((f) => f.besitzer === w.q.id).reduce((a, f) => a + (f.einheiten[t] || 0), 0)])))}</div><div><span class="etikett">Orbitalgeschütze</span>${einheitenText(Object.fromEntries(C.GESCHUETZE.map((t) => [t, w.q.einheiten[t] || 0])))}</div></div></td></tr>` : '';
      return `<tr class="${w.q.id === ich ? 'tk-ich' : ''}"><td class="leise">${w.q.galaxie}:${w.q.platz}</td><td>${kommandant(w.q)}</td><td class="z">${zahl(w.punkte)}</td>
        <td class="z">${fs ? knopf(w, w.schiffe) : zu('fuehrungssystem')}</td><td class="z">${fs ? knopf(w, w.gesch) : zu('fuehrungssystem')}</td>
        <td class="z">${fs ? zahl(w.rm) + ' / ' + zahl(w.rk) : zu('fuehrungssystem')}</td></tr>${offen}`;
    }).join('');
    const fuss = (wort, f) => `<tr class="tk-fuss"><td colspan="2">${wort}</td><td class="z">${zahl(f('punkte'))}</td><td class="z">${fs ? zahl(f('schiffe')) : ''}</td><td class="z">${fs ? zahl(f('gesch')) : ''}</td><td class="z">${fs ? zahl(f('rm')) + ' / ' + zahl(f('rk')) : ''}</td></tr>`;
    const relais = rs ? `<details class="tk-relais"><summary>Nachricht an die gesamte Galaxie senden »</summary>
      <p><input type="text" id="gRbBetreff" placeholder="Betreff" class="breit"></p><p><textarea id="gRbText" rows="3" placeholder="Text an die ganze Galaxie"></textarea></p><button data-a="galrundbrief">An alle schicken</button></details>`
      : `<p class="leise klein">🔒 Nachricht an die gesamte Galaxie: braucht die ${esc(C.GALAXIE_GEBAEUDE.relaisstation.name)}.</p>`;
    const stufe = (k, frei, was) => `<span class="tk-stufe ${frei ? 'an' : ''}" title="${esc(was)}">${tic(k)} ${esc(C.GALAXIE_GEBAEUDE[k].name)}${frei ? ' ✓' : ' 🔒'}</span>`;
    return `${S.sabotageAktiv(s, g, 'lagebild') ? `<div class="panel sab-alarm"><b>${ic('alarm')} Lagebild gestört:</b> Taktikzentrum und Operationszentrale sind sabotiert, noch ${tickText(g.sabotage.lagebild.bis - s.tick)}.</div>` : ''}<div class="panel tk-kopf"><h2>${ic('kampf')} Taktik deiner Galaxie</h2><div class="tk-stufen">${stufe('taktikzentrum', tz, 'Greift an / Verteidigt mit Zeit')}${stufe('operationszentrale', oz, 'Wird angegriffen / Wird verteidigt mit Zeit')}${stufe('fuehrungssystem', fs, 'Flottenstärke, Orbitalgeschütze, Roboter; Klick auf die Zahl zeigt die Einheiten')}${stufe('relaisstation', rs, 'Nachricht an die gesamte Galaxie')}
        <button class="mini" data-a="reiter" data-w="gebaeude">Gebäude bauen</button></div>
        <p class="leise klein">Übersicht und Taktikschirm sind jetzt eins: oben die Karte, hier die Tabellen. Ohne Gebäude siehst du nur Sektor, Name und Punkte. Jedes Gebäude schaltet Spalten frei (🔒 = fehlt noch). * = gerade aktiv. <span class="platz">Lesart</span></p></div>
      <div class="panel"><h2>Flottenbewegungen</h2><div class="overflow"><table class="tk-tab">
        <tr><th>Sektor</th><th>Kommandant</th><th>Greift an</th><th class="z">Zeit</th><th>Verteidigt</th><th class="z">Zeit</th><th>Wird angegriffen von</th><th class="z">Zeit</th><th>Wird verteidigt von</th><th class="z">Zeit</th></tr>${bewegung}</table></div>${relais}</div>
      <div class="panel"><h2>Galaxiemitglieder</h2><div class="overflow"><table class="tk-tab">
        <tr><th>Sektor</th><th>Kommandant</th><th class="z">Punkte</th><th class="z">Flottenstärke</th><th class="z">Orbitalgeschütze</th><th class="z">Roboter [Metall/Kristall]</th></tr>${mitglieder}
        ${fuss('Gesamt:', summe)}${fuss('Durchschnitt:', schnitt)}</table></div></div>
      <p class="leise klein">Wie in GN: Flottenstärke = Zahl der Schiffe, Orbitalgeschütze = Zahl der Geschütze. Statt Extraktoren stehen hier die Bergbauroboter. Asteroiden gibt es bei uns nicht (Entscheidung: keine Obergrenze). Aktiv = hat in diesem oder dem letzten Tick etwas getan. <span class="platz">Lesart</span></p>`;
  }

  // ---------------- Artefakte und Flottenkommandant [N] ----------------
  function artefaktKachel(a) {
    const st = C.ARTEFAKT_STUFEN[a.stufe];
    return `<span class="artefakt" style="--rar:${st.farbe}" title="${esc(C.ARTEFAKT_NAMEN[a.typ])} (${st.name}): ${esc(C.BONI[a.typ].name)} +${Math.round(st.wert * 100)} % dauerhaft. Gefunden Tick ${a.tick}${a.wo ? ' nach ' + esc(a.wo) : ''}.">
      ${ic('t-artefakt', 'stein')}${ic(BONUS_SYM[a.typ], 'art-typ')}<small>${st.name}</small></span>`;
  }
  function artefaktBox(p) {
    const liste = (p.artefakte || []).slice().sort((a, b) => b.stufe - a.stufe);
    const summe = {};
    for (const a of liste) summe[a.typ] = (summe[a.typ] || 0) + C.ARTEFAKT_STUFEN[a.stufe].wert;
    return `<div class="karte-box"><span class="etikett">${ic('t-artefakt')} Artefakte <span class="leise">(${liste.length})</span></span>
      ${liste.length ? `<div class="artefakte">${liste.map(artefaktKachel).join('')}</div>
        <p class="klein leise">Wirkung zusammen: ${Object.entries(summe).map(([t, w]) => esc(C.BONI[t].name) + ' +' + Math.round(w * 100) + ' %').join(' · ')}</p>`
        : '<p class="leise klein">Noch keine. Nach jedem Kampf kannst du eins finden, als Angreifer und als Verteidiger. Fünf Stufen: ' + C.ARTEFAKT_STUFEN.map((x) => `<b style="color:${x.farbe}">${x.name}</b>`).join(', ') + '.</p>'}</div>`;
  }
  function kommandeurMini(p) {
    const k = S.kommandeurInfo(p);
    const anteil = k.naechstesXp === null ? 100 : (k.xp - k.abXp) / (k.naechstesXp - k.abXp) * 100;
    return `<a href="#" data-a="reiter" data-w="kommandeur" class="karte-box kmini">${ic('t-kommandeur', 'portrait')}
      <div><span class="etikett">Flottenkommandant</span><b>Level ${k.level}</b>${k.frei ? ` <span class="neu">${k.frei} Punkt${k.frei > 1 ? 'e' : ''} frei</span>` : ''}
      <div class="xpbalken"><span style="width:${anteil}%"></span></div><small class="leise">${zahl(k.xp)} Erfahrung${k.naechstesXp !== null ? ' · nächstes Level bei ' + zahl(k.naechstesXp) : ' · höchstes Level'}</small></div></a>`;
  }
  function kommandeurSeite() {
    const p = s.spieler[ich];
    const k = S.kommandeurInfo(p);
    const anteil = k.naechstesXp === null ? 100 : (k.xp - k.abXp) / (k.naechstesXp - k.abXp) * 100;
    const X = C.KOMMANDEUR_XP;
    const zweige = Object.entries(C.KOMMANDEUR_ZWEIGE).map(([zk, z]) => {
      const summe = Object.keys(z.faehigkeiten).reduce((a, fk) => a + (k.faehigkeiten[zk + '.' + fk] || 0), 0);
      return `<div class="zweig" style="--zf:${z.farbe}"><h2>${ic(zk === 'angriff' ? 'angriff' : zk === 'verteidigung' ? 'vert' : 'kasse')} ${z.name} <span class="leise klein">${summe} Punkte</span></h2>
        ${Object.entries(z.faehigkeiten).map(([fk, f]) => {
          const st = k.faehigkeiten[zk + '.' + fk] || 0;
          const voll = st >= f.max;
          return `<div class="faehigkeit ${st ? 'hat' : ''}"><div><b>${f.name}</b> <span class="leise klein">Stufe ${st} von ${f.max}</span><br><span class="klein">${esc(f.text)}</span>
              <div class="pips">${Array.from({ length: f.max }, (_, i) => `<span class="${i < st ? 'an' : ''}"></span>`).join('')}</div>
              ${st ? `<small class="gut">wirkt jetzt: +${Math.round(st * f.wert * 100)} %</small>` : ''}</div>
            <button data-a="lernen" data-w="${zk}.${fk}" ${!k.frei || voll ? 'disabled' : ''} title="${voll ? 'Höchste Stufe' : k.frei ? 'Einen Punkt ausgeben' : 'Kein freier Punkt'}">+1</button></div>`;
        }).join('')}</div>`;
    }).join('');
    return `<div class="panel abschnitt kkopf">${ic('t-kommandeur', 'portrait-gross')}
        <div style="flex:1"><h2 style="margin:0">Dein Flottenkommandant</h2>
          <div class="bilanz" style="margin-top:6px"><div><span class="etikett">Level</span><b class="gross-wert">${k.level}</b><span class="leise klein">von ${C.KOMMANDEUR_MAX_LEVEL}</span></div>
            <div><span class="etikett">Erfahrung</span><b class="gross-wert">${zahl(k.xp)}</b><span class="leise klein">${k.naechstesXp !== null ? 'nächstes Level bei ' + zahl(k.naechstesXp) : 'höchstes Level'}</span></div>
            <div><span class="etikett">Freie Punkte</span><b class="gross-wert ${k.frei ? 'gut' : ''}">${k.frei}</b><span class="leise klein">${k.verteilt} vergeben</span></div></div>
          <div class="xpbalken gross"><span style="width:${anteil}%"></span></div></div></div>
      <div class="zweige">${zweige}</div>
      <div class="panel"><p class="leise klein">Erfahrung gibt es am Ende jedes Angriffs, für Angreifer und Verteidiger: ${X.kampf} je Kampf, +${X.sieg} für den Sieg, ×${String(X.gemeinsam).replace('.', ',')} wenn mehrere Spieler zusammen auf einer Seite waren <span class="platz">PLATZHALTER</span>.
        Sieg <span class="platz">Lesart</span>: Der Angreifer gewinnt, wenn er Roboter kapert oder der Gegner mehr Rohstoffwert verliert, sonst der Verteidiger.
        Je Level ein Fähigkeitspunkt, höchstens Level ${C.KOMMANDEUR_MAX_LEVEL}. Alle Fähigkeiten zusammen haben mehr Stufen, du musst dich also entscheiden. Werte <span class="platz">PLATZHALTER</span></p></div>`;
  }

  // ---------------- Bonusgalaxien [N] ----------------
  const BONUS_SYM = { produktion: 't-mine_m', roboterpreis: 't-roboter', flugzeit: 't-antrieb', scan: 't-stoerfeld', reparatur: 't-reparatur', ehre: 't-akademie' };
  function seltenStatus(g) {
    const rest = S.seltenEnde(g) - s.tick;
    return g.besitzer.length ? `gehalten von <b>Galaxie ${g.besitzer.join(', ')}</b>, verschwindet in ${tickText(rest)}`
      : `<b>offen</b>, verschwindet in ${tickText(rest)}, wenn niemand sie erobert`;
  }
  function bonusPille() {
    const boni = S.aktiveBoni(s, s.spieler[ich].galaxie);
    const offen = S.seltenePosten(s).length;
    if (!boni.length && !offen) return '';
    return `<a href="#" data-a="reiter" data-w="bonusgalaxien" class="pille bonuspille ${offen ? 'blinkt' : ''}" title="${boni.length ? 'Boni deiner Galaxie: ' + esc(boni.map((b) => C.BONI[b.typ].name).join(', ')) + '. ' : ''}${offen} Bonusgalaxie(n) offen">
      ${ic('t-flagge')}<span class="pk"><small>Bonusgalaxien</small><b>${offen} offen</b></span>${boni.length ? `<span class="pk"><small>Deine Boni</small><b>${boni.map((b) => ic(BONUS_SYM[b.typ])).join('')}</b></span>` : ''}</a>`;
  }
  function bonusSeite() {
    const p = s.spieler[ich], gp = S.galaxieVon(s, p);
    const boni = S.aktiveBoni(s, p.galaxie);
    const meine = boni.length ? boni.map((b) => `<div class="bonuszeile">${ic(BONUS_SYM[b.typ], 'gross')}<div><b>${esc(C.BONI[b.typ].name)}</b> <span class="leise">${esc(C.BONI[b.typ].text)}</span><br>
        <span class="klein">aus ${esc(b.quelleName)} · ${b.bis === null ? '<b class="gold">dauerhaft bis Rundenende</b>' : 'noch ' + tickText(b.bis - s.tick)}</span></div></div>`).join('')
      : '<p class="leise">Deine Galaxie hat gerade keinen Bonus. Erobert eine Bonusgalaxie!</p>';
    const darf = S.darfPostenBauen(s, ich);
    const kasse = gp.kasse || { metall: 0, kristall: 0 };
    const karten = S.seltenePosten(s).map((q) => {
      const g = s.galaxien.find((x) => x.id === q.selten);
      const lage = S.postenLage(s, q.id);
      const halter = g.besitzer.includes(p.galaxie);
      const rest = S.seltenEnde(g) - s.tick;
      const gesamt = g.seit !== null ? C.SELTEN_BONUS_DAUER : C.SELTEN_OFFEN;
      const wache = C.REIHENFOLGE.filter((t) => q.einheiten[t] > 0).map((t) => `<span class="wacheteil" data-einheit="${t}">${uic(t)} ${zahl(q.einheiten[t])}</span>`).join('') || '<span class="leise">keine Wache</span>';
      const anflug = s.flotten.filter((f) => f.ziel === q.id && f.status === 'hinflug');
      const gruppen = {};
      for (const f of anflug) { const k = f.auftrag + '|' + s.spieler[f.besitzer].galaxie; gruppen[k] = (gruppen[k] || 0) + 1; }
      const unterwegs = Object.entries(gruppen).map(([k, n]) => { const [a, gal] = k.split('|'); return `<span class="${a === 'angriff' ? 'angr-text' : 'vert-text'}">${ic(a === 'angriff' ? 'angriff' : 'vert')} ${n}× aus G${gal}</span>`; }).join(' ') || '<span class="leise">niemand</span>';
      const h = g.halten;
      const halten = h ? `<div class="haltebalken ${lage.gegner ? 'steht' : ''}"><span style="width:${Math.min(100, h.ticks / C.SELTEN_HALTEN * 100)}%"></span></div>
          <span class="klein">${lage.gegner ? `Galaxie ${h.galaxien.join(', ')} kämpft am Posten: <b>${h.ticks} von ${C.SELTEN_HALTEN} Ticks</b> · <span class="angr-text">Zähler steht, solange gekämpft wird</span>` : `Galaxie ${h.galaxien.join(', ')} hält: <b>${h.ticks} von ${C.SELTEN_HALTEN} Ticks</b>`}</span>`
        : `<span class="leise klein">${g.besitzer.length ? 'Gerade greift niemand an. Wer sie übernehmen will, muss' : 'Niemand hält sie gerade. Erobern heißt:'} ${tickText(C.SELTEN_HALTEN)} ohne Gegner im Orbit bleiben.</span>`;
      const knoepfe = halter
        ? `<button data-a="schnell" data-w="verteidigung|${q.id}" class="vert">${ic('vert')} Verteidigen</button>`
        : `<button data-a="schnell" data-w="angriff|${q.id}" class="angr">${ic('angriff')} Angreifen</button>`;
      const bauen = halter ? (darf ? `<div class="zeile postenbau"><select id="pbTyp_${q.id}">${C.POSTEN_EINHEITEN.map((t) => `<option value="${t}">${E[t].name} (${zahl(E[t].kosten.metall)}/${zahl(E[t].kosten.kristall)})</option>`).join('')}</select>
            <input type="number" id="pbAnz_${q.id}" min="1" value="10" style="width:80px"><button data-a="postenbau" data-w="${q.id}">${ic('bau')} Posten bauen</button>
            <span class="leise klein">aus der Galaxiekasse: ${zahl(kasse.metall)} Metall, ${zahl(kasse.kristall)} Kristall</span></div>`
          : '<p class="leise klein">Posten bauen können euer Kommandant und seine Vertreter.</p>') : '';
      return `<div class="bonuskarte ${halter ? 'meine' : ''} ${h && !lage.gegner ? 'wird-gehalten' : ''}">
        <div class="bkopf2">${ic(BONUS_SYM[g.bonus], 'riesig')}<div><h2>${esc(g.name)}</h2><b class="gold">${esc(C.BONI[g.bonus].name)}</b> <span class="leise">${esc(C.BONI[g.bonus].text)}</span></div>
          <span style="flex-grow:1"></span><div class="restuhr" title="Bis die Galaxie verschwindet"><small>verschwindet in</small><b>${tickText(rest)}</b>
          <div class="haltebalken zeit"><span style="width:${Math.max(0, rest / gesamt * 100)}%"></span></div></div></div>
        <p class="klein">${g.besitzer.length ? `Gehalten von <b>Galaxie ${g.besitzer.join(', ')}</b>${halter ? ' <span class="gut">(deine Galaxie)</span>' : ''} seit ${tickText(s.tick - g.seit)}.` : 'Noch nicht erobert.'}</p>
        ${halten}
        <div class="klein"><span class="etikett">Wache am Posten</span> ${wache}</div>
        <div class="klein"><span class="etikett">Im Anflug</span> ${unterwegs}</div>
        <div class="zeile">${knoepfe}<button data-a="galzeige" data-w="${g.id}">${ic('galaxie')} Auf der Karte</button></div>
        ${bauen}</div>`;
    }).join('') || '<p class="leise">Gerade ist keine Bonusgalaxie offen. Sobald eine auftaucht, bekommst du eine Nachricht.</p>';
    return `<div class="panel abschnitt"><h2>Boni deiner Galaxie</h2>${meine}</div>
      <div class="bonusraster">${karten}</div>
      <div class="panel"><p class="leise klein">So geht es: Bonusgalaxien tauchen zufällig auf (etwa eine pro Tag je 10 Galaxien) und bleiben bis zu 24 Stunden offen.
        Besiege die Wache am Posten und halte ihn ${C.SELTEN_HALTEN} Ticks ohne Gegner. An Bonusgalaxien bleiben Angreifer bis zu ${tickText(C.OP_ANGRIFF_SELTEN)} im Orbit (sonst ${C.OP_ANGRIFF} Ticks), Dauer <span class="platz">PLATZHALTER</span>.
        Fliegen Spieler aus mehreren Galaxien mit, bekommen alle Galaxien den Bonus. Nach der Eroberung läuft der Bonus 24 Stunden, dann verschwindet die Galaxie.
        Erobern andere sie vorher, beginnt der Zähler für sie bei 0, und euer befristeter Bonus endet <span class="platz">Lesart</span>. Mit 1 % Chance ist ein Bonus dauerhaft bis Rundenende.
        Posten bauen Kommandant und Vertreter aus der Galaxiekasse <span class="platz">Lesart, bis es Allianzen gibt</span>. Bonusstärke 10 % <span class="platz">PLATZHALTER</span></p></div>`;
  }

  function bauen() {
    const p = s.spieler[ich];
    const frei = (t) => !E[t].nurGalaxie && S.erfuellt(p, S.einheitForschung(t));
    // [N] (Nuter, 04.12.2026) übersichtlich: eine Karte je Einheit statt breiter Tabelle
    const karten = (liste) => liste.filter(frei).map((t) => {
      const e = E[t];
      const maxN = Math.floor(Math.min(p.metall / e.kosten.metall, p.kristall / e.kosten.kristall));
      const ziele = e.ziele.length ? e.ziele.map(([ty, , a]) => `<span class="ek-ziel" title="${esc(E[ty].name)}: ${a} % des Feuers">${uic(ty)}${E[ty].name}</span>`).join('')
        : `<span class="leise">${e.kaper ? 'Kapert Bergbauroboter' : e.schutz ? 'Hält Kaperschiffe ab' : '–'}</span>`;
      const imBau = p.bau.filter((x) => x.typ === t).reduce((a, x) => a + x.anzahl, 0);
      return `<div class="ekarte ${e.geschuetz ? 'geschuetz' : 'schiff'}" data-einheit="${t}">
        <div class="ek-kopf">${pxb(t, 44)}<div class="ek-name"><b>${e.name}</b><small>${e.art}</small></div>
          <div class="ek-hat" title="Vorhanden${imBau ? ', dazu ' + imBau + ' im Bau' : ''}"><b>${zahl(p.einheiten[t])}</b><small>${imBau ? '+' + zahl(imBau) + ' im Bau' : 'vorhanden'}</small></div></div>
        <div class="ek-werte"><span title="Metall je Stück">${ic('metall')} ${zahl(e.kosten.metall)}</span><span title="Kristall je Stück">${ic('kristall')} ${zahl(e.kosten.kristall)}</span><span title="Bauzeit, egal wie viele">${ic('uhr')} ${dauer(e.bauzeit)}</span></div>
        <div class="ek-ziele" title="${esc(zielText(t))}"><small>${e.ziele.length ? 'Schießt auf' : 'Aufgabe'}</small>${ziele}</div>
        <div class="ek-bau"><input type="number" id="bau_${t}" min="0" value="0" data-kosten="${t}" aria-label="Anzahl ${e.name}">
          <button class="mini" data-a="baumax" data-w="${t}" title="So viele, wie du bezahlen kannst">max ${zahl(maxN)}</button>
          <button data-a="bau" data-w="${t}" class="an">Bauen</button></div>
        <div class="ek-preis leise klein" id="bk_${t}"></div>${questsFuer('einheit').filter((x) => x.art === 'einheit' && x.typ === t).map(questChip).join('')}</div>`;
    }).join('');
    const gesperrt = C.REIHENFOLGE.filter((t) => !frei(t)).map((t) => {
      const e = E[t];
      if (e.nurGalaxie) return `<tr><td>${uic(t)} <b>${e.name}</b></td><td class="leise">Baut nur Galaxie oder Allianz (im Prototyp: Testwerkzeuge).</td></tr>`;
      const fo = S.einheitForschung(t);
      return `<tr><td>${uic(t)} <b>${e.name}</b> <span class="leise">${e.art}</span></td><td>Braucht: ${T[fo].braucht.map((x) => `<span class="${S.erfuellt(p, x) ? 'gut' : 'schlecht'}">${S.erfuellt(p, x) ? '✓' : '✗'} ${T[x].name}</span>`).join(', ')}</td></tr>`;
    }).join('');
    const g = karten(C.GESCHUETZE), sch = karten(C.SCHIFFE);
    const auftraege = p.bau.map((x) => {
      const anteil = Math.max(0, Math.min(1, 1 - (x.fertig - s.tick) / Math.max(1, E[x.typ].bauzeit)));
      return `<div class="ek-auftrag">${pxb(x.typ, 32)}<b>${zahl(x.anzahl)} × ${E[x.typ].name}</b><div class="ek-balken"><i style="width:${Math.round(anteil * 100)}%"></i></div><span class="leise klein">fertig in ${tickText(x.fertig - s.tick)}</span></div>`;
    }).join('');
    return `${baustelle('einheiten')}${questLeiste('einheit')}
      ${auftraege ? `<div class="panel"><h2>${ic('bau')} Im Bau <span class="leise">(${p.bau.length} Aufträge, laufen gleichzeitig)</span></h2><div class="ek-auftraege">${auftraege}</div></div>` : ''}
      <div class="panel"><h2>${ic('u-hektor')} Geschütze <span class="leise">bleiben auf dem Planeten und verteidigen</span></h2>
        ${g ? `<div class="ek-raster">${g}</div>` : '<p class="leise">Noch keine Geschütze freigeschaltet. Siehe unten, was fehlt.</p>'}</div>
      <div class="panel"><h2>${ic('flotte')} Schiffe <span class="leise">verteidigen im Orbit, fliegen mit der Flotte</span></h2>
        ${sch ? `<div class="ek-raster">${sch}</div>` : '<p class="leise">Noch keine Schiffe freigeschaltet. Siehe unten, was fehlt.</p>'}</div>
      ${gesperrt ? `<div class="panel"><details><summary>Noch gesperrte Einheiten – was fehlt?</summary><table>${gesperrt}</table></details></div>` : ''}
      <p class="leise klein">Kosten und Bauzeiten sind Platzhalter. Die Bauzeit hängt nicht von der Anzahl ab (GN). Maus über „Schießt auf“ zeigt die genaue Feuerverteilung.</p>`;
  }

  // Flugbahn einer Flotte: Start → Ziel mit Tick-Marken, Vorfeuer-Zonen, Position jetzt
  function flugBahn(f) {
    const angr = f.auftrag === 'angriff';
    const farbe = angr ? '#FF9F43' : '#4CC9F0';
    const L = 40, R = 720, W = R - L, flug = f.flugzeit;
    const x = (tick) => L + Math.max(0, Math.min(1, (tick - f.start) / flug)) * W;
    let pos, wort;
    if (f.status === 'hinflug') { pos = x(s.tick); wort = 'Ankunft in ' + (f.ankunft - s.tick) + ' T'; }
    else if (f.status === 'im_ziel') { pos = R; wort = 'im Ziel, noch ' + (f.opEnde - s.tick + 1) + ' T'; }
    else { pos = L + Math.max(0, Math.min(1, (f.rueckkehr - s.tick) / flug)) * W; wort = 'Rückflug, zurück in ' + (f.rueckkehr - s.tick) + ' T'; }
    let marken = '';
    for (let i = 0; i <= flug; i++) { const xx = L + (i / flug) * W; marken += `<line x1="${xx.toFixed(1)}" y1="${i % 4 ? 44 : 40}" x2="${xx.toFixed(1)}" y2="${i % 4 ? 52 : 56}" stroke="#2C3B60"/>`; }
    const zone = (von, bis, text, deck) => `<rect x="${(L + (von / flug) * W).toFixed(1)}" y="30" width="${(((bis - von) / flug) * W).toFixed(1)}" height="36" fill="#FF9F43" opacity="${deck}"/><text x="${(L + (((von + bis) / 2) / flug) * W).toFixed(1)}" y="82" text-anchor="middle" font-size="10" fill="#FFC58A">${text}</text>`;
    const zonen = angr ? zone(flug - 3, flug - 1, '', 0.10) + zone(flug - 1, flug, '', 0.22)
      + `<text x="${(L + ((flug - 1.5) / flug) * W).toFixed(1)}" y="82" text-anchor="middle" font-size="10" fill="#FFC58A">Vorfeuer: 3 T Geschütze, 1 T auch Flotte</text>` : '';
    const zp = s.spieler[f.ziel];
    const rueck = f.status === 'rueckflug';
    return `<div class="flugbahn ${angr ? 'angr' : 'vert'}">
      <div class="fb-kopf">${ic(angr ? 'angriff' : 'vert')} <b>${angr ? 'Angriff auf' : 'Verteidigung bei'} ${esc(zp.name)}</b> <span class="leise klein">${zp.galaxie}:${zp.platz}</span>
        <span class="fb-wann">${wort}</span>${rueckrufKnopf(f)}</div>
      <svg viewBox="0 0 760 92" role="img" aria-label="${esc(wort)}">
        ${zonen}
        <line x1="${L}" y1="48" x2="${R}" y2="48" stroke="${farbe}" stroke-width="2" stroke-dasharray="6 5" opacity=".6" class="flug"/>
        ${marken}
        <circle cx="${L}" cy="48" r="9" fill="#9FDDF5"/><text x="${L}" y="20" text-anchor="middle" font-size="11" fill="#C9D3E8">Du</text>
        <circle cx="${R}" cy="48" r="11" fill="${angr ? '#B5532A' : '#2E5C8A'}" stroke="${farbe}"/><text x="${R}" y="20" text-anchor="middle" font-size="11" fill="#C9D3E8">${esc(zp.name)}</text>
        <g transform="translate(${pos.toFixed(1)},48)${rueck ? ' scale(-1,1)' : ''}"><polygon points="-10,-8 12,0 -10,8" fill="${farbe}"/></g>
      </svg>
      <div class="leise klein">${einheitenText(f.einheiten)}${f.beute.metall + f.beute.kristall ? ` · <b class="roboter-text">Beute ${f.beute.metall + f.beute.kristall} Roboter</b>` : ''}</div></div>`;
  }


  // ---------------- Flottenübersicht ----------------
  // Farbcode: Angriff orange, Verteidigung blau, Rückflug grau-blau, zu Hause grün.
  const rohwert = (einh) => Object.entries(einh || {}).reduce((a, [t, n]) => a + n * (E[t].kosten.metall + E[t].kosten.kristall), 0);
  const anzahl = (einh) => Object.values(einh || {}).reduce((a, n) => a + n, 0);
  function schiffKacheln(einh) {
    const e = Object.entries(einh || {}).filter(([, n]) => n > 0).sort((a, b) => C.REIHENFOLGE.indexOf(a[0]) - C.REIHENFOLGE.indexOf(b[0]));
    return e.length ? `<div class="fschiffe">${e.map(([t, n]) => `<span class="fschiff" title="${E[t].name} (${E[t].art})">${uic(t)}<b>${zahl(n)}</b><small>${E[t].name}</small></span>`).join('')}</div>` : '<p class="leise klein">keine Schiffe</p>';
  }
  function flottenKarte(f) {
    const angr = f.auftrag === 'angriff', zp = s.spieler[f.ziel];
    const phase = f.status === 'hinflug' ? 0 : f.status === 'im_ziel' ? 1 : 2;
    const klasse = phase === 2 ? 'rueck' : angr ? 'angr' : 'vert';
    // Rückkehr steht erst beim Rückflug fest; vorher geplant: Ende im Ziel + Flugzeit.
    const heim = f.rueckkehr != null ? f.rueckkehr : f.opEnde + 1 + f.flugzeit;
    const frueh = heim - f.start < 2 * f.flugzeit; // im Hinflug zurückgerufen: nie im Ziel
    const wende = frueh ? (f.start + heim) / 2 : f.ankunft;
    const abzug = frueh ? wende : heim - f.flugzeit;
    const gesamt = Math.max(1, heim - f.start);
    const anteil = (a, b) => (Math.max(0, b - a) / gesamt * 100).toFixed(1);
    const jetzt = Math.max(0, Math.min(100, (s.tick - f.start) / gesamt * 100));
    const rest = phase === 0 ? 'Ankunft in ' + tickText(f.ankunft - s.tick) : phase === 1 ? 'Im Ziel, noch ' + tickText(f.opEnde - s.tick + 1) : 'Zurück in ' + tickText(f.rueckkehr - s.tick);
    const ziel = zp.selten ? 'Bonusgalaxie ' + esc(s.galaxien.find((g) => g.id === zp.selten)?.name || '') : `${esc(zp.name)} <span class="leise">(${zp.galaxie}:${zp.platz})</span>`;
    const beute = f.beute.metall + f.beute.kristall;
    const schritt = (i, wort) => `<span class="fphase${i === phase ? ' jetzt' : i < phase ? ' vorbei' : ''}">${wort}</span>`;
    return `<div class="fkarte ${klasse}">
      <div class="fkopf">${ic(angr ? 'angriff' : 'vert')}<div><b>${angr ? 'Angriff' : 'Verteidigung'} auf ${ziel}</b>
        <small>${schritt(0, 'Hinflug')} › ${schritt(1, 'Im Ziel')} › ${schritt(2, 'Rückflug')}</small></div>
        <div class="fzeit"><b>${rest}</b><small>Tick ${phase === 0 ? f.ankunft : phase === 1 ? f.opEnde : f.rueckkehr} · zurück etwa Tick ${heim}</small></div></div>
      <div class="fleiste" title="Hinflug, im Ziel, Rückflug">
        <span class="hin" style="width:${anteil(f.start, wende)}%"></span><span class="ziel" style="width:${anteil(wende, abzug)}%"></span><span class="zurueck" style="width:${anteil(abzug, heim)}%"></span>
        <i style="left:${jetzt}%"></i></div>
      ${schiffKacheln(f.einheiten)}
      <div class="ffuss"><span>${zahl(anzahl(f.einheiten))} Schiffe · Wert ${zahl(rohwert(f.einheiten))}</span>
        ${beute ? `<span class="fbeute">${ic('roboter')} Beute ${zahl(f.beute.metall)} Metall- und ${zahl(f.beute.kristall)} Kristallroboter</span>` : ''}
        ${rueckrufKnopf(f)}</div></div>`;
  }
  function flottenUebersicht(p) {
    const meine = s.flotten.filter((f) => f.besitzer === ich).sort((a, b) => a.start - b.start);
    const zweite = p.tech.offensive_flotte ? 'angriff' : p.tech.defensive_flotte ? 'verteidigung' : null;
    const plaetze = p.tech.marineakademie ? (zweite ? 2 : 1) : 0;
    const daheim = {};
    for (const t of C.SCHIFFE) if (p.einheiten[t] > 0) daheim[t] = p.einheiten[t];
    const geschuetze = {};
    for (const t of C.GESCHUETZE) if (p.einheiten[t] > 0) geschuetze[t] = p.einheiten[t];
    const unterwegs = meine.reduce((a, f) => { for (const [t, n] of Object.entries(f.einheiten)) a[t] = (a[t] || 0) + n; return a; }, {});
    const rein = s.flotten.filter((f) => f.ziel === ich && f.status !== 'rueckflug').sort((a, b) => a.ankunft - b.ankunft);
    const angriffe = rein.filter((f) => f.auftrag === 'angriff').length;
    const kachel = (cls, symbol, wort, wert, unter) => `<div class="fstat ${cls}">${ic(symbol)}<div><small>${wort}</small><b>${wert}</b>${unter ? `<em>${unter}</em>` : ''}</div></div>`;
    const stats = `<div class="fstats">
      ${kachel('heim', 'planet', 'Im Orbit zu Hause', zahl(anzahl(daheim)) + ' Schiffe', 'Wert ' + zahl(rohwert(daheim)))}
      ${kachel('weg', 'flotte', 'Unterwegs', zahl(anzahl(unterwegs)) + ' Schiffe', 'Wert ' + zahl(rohwert(unterwegs)))}
      ${kachel('platz', 'flotte', 'Flotten frei', (plaetze - meine.length) + ' von ' + plaetze, zweite ? 'zweite nur ' + (zweite === 'angriff' ? 'Angriff' : 'Verteidigung') : plaetze ? 'zweite mit Offensiver/Defensiver Flotte' : 'braucht Marineakademie')}
      ${kachel(angriffe ? 'alarm' : 'ruhig', angriffe ? 'angriff' : 'vert', 'Anflüge auf dich', rein.length ? rein.length + ' Flotte' + (rein.length > 1 ? 'n' : '') : 'keine', angriffe ? angriffe + ' Angriff' + (angriffe > 1 ? 'e' : '') : rein.length ? 'nur Verteidiger' : '')}
    </div>`;
    const slots = [];
    for (let i = 0; i < plaetze; i++) {
      if (meine[i]) slots.push(flottenKarte(meine[i]));
      else slots.push(`<div class="fkarte frei"><div class="fkopf">${ic('flotte')}<div><b>Flotte ${i + 1}: bereit</b><small>${i === 1 ? 'Nur ' + (zweite === 'angriff' ? 'Angriff' : 'Verteidigung') : 'Angriff oder Verteidigung'}</small></div></div>
        <p class="leise klein">Stell sie unten unter „Flotte losschicken“ zusammen oder schick sie direkt von der Galaxiekarte.</p></div>`);
    }
    for (let i = plaetze; i < meine.length; i++) slots.push(flottenKarte(meine[i]));
    const reinHtml = rein.length ? rein.map((f) => {
      const angr = f.auftrag === 'angriff', b = s.spieler[f.besitzer];
      return `<div class="fanflug ${angr ? 'angr' : 'vert'}">${ic(angr ? 'angriff' : 'vert')}<div><b>${angr ? 'Angriff' : 'Verteidigung'} von ${esc(b.name)}</b> <small class="leise">Galaxie ${b.galaxie}${b.galaxie === p.galaxie ? ' (deine)' : ''}</small></div>
        <span class="fzeit"><b>${f.status === 'im_ziel' ? 'im Orbit' : tickText(f.ankunft - s.tick)}</b><small>${f.status === 'im_ziel' ? 'bis Tick ' + f.opEnde : 'Tick ' + f.ankunft}</small></span></div>`;
    }).join('') : '<p class="leise klein">Keine Flotten im Anflug.</p>';
    return `${stats}
      <div class="fraster">
        <div class="fspalte"><h2 class="fh">Deine Flotten</h2>${slots.join('') || '<p class="leise">Noch keine Flotte. Du brauchst die Marineakademie.</p>'}</div>
        <div class="fspalte">
          <div class="fkarte heim"><div class="fkopf">${ic('planet')}<div><b>Heimatflotte im Orbit</b><small>Verteidigt deinen Planeten automatisch</small></div></div>${schiffKacheln(daheim)}</div>
          <div class="fkarte geschuetz"><div class="fkopf">${ic('vert')}<div><b>Geschütze</b><small>Bleiben immer zu Hause</small></div></div>${schiffKacheln(geschuetze).replace('keine Schiffe', 'keine Geschütze')}</div>
          <div class="fkarte anfluege"><div class="fkopf">${ic('galaxie')}<div><b>Anflüge auf dich</b><small>Fremde Flotten mit Ziel deinem Planeten</small></div></div>${reinHtml}</div>
        </div>
      </div>`;
  }

  function flotte() {
    const p = s.spieler[ich];
    if (!p.tech.marineakademie) {
      return `<div class="panel hinweis"><h2>Noch keine Flotte</h2>
        <p>Um Schiffe loszuschicken, brauchst du die <b>Marineakademie</b> (Konstruktion, braucht Raumfahrt).
        Bis dahin verteidigen deine Schiffe automatisch im Orbit.</p>
        <button data-a="reiter" data-w="konstruktion">Zur Konstruktion</button></div>${flottenUebersicht(p)}`;
    }
    // fremde Galaxien zuerst, die eigene zuletzt
    const gruppen = [...s.galaxien].sort((x, y) => (x.id === p.galaxie) - (y.id === p.galaxie)).map((g) => {
      const opts = S.mitglieder(s, g.id).filter((q) => q.id !== ich).map((q) =>
        `<option value="${q.id}">${esc(q.name)}${q.npc ? ' (NPC)' : ''} – ${zahl(S.punkte(s, q.id))} Punkte – ${roboterSicht(q) ? roboterSicht(q).text : '?'} Roboter${g.id === p.galaxie ? ' – nur verteidigen' : ''}</option>`).join('');
      return opts ? `<optgroup label="${esc(g.name)}${g.id === p.galaxie ? ' (deine Galaxie)' : ''}">${opts}</optgroup>` : '';
    }).join('');
    const schiffe = C.SCHIFFE.filter((t) => p.einheiten[t] > 0).map((t) => `<tr><td>${E[t].name} <span class="leise">${E[t].art}</span></td><td class="z">${zahl(p.einheiten[t])}</td>
      <td><div class="zeile"><input type="number" id="fl_${t}" min="0" max="${p.einheiten[t]}" value="0" data-flotte="1"> <span class="typwahl"><button type="button" class="ikon" data-a="fuellen" data-w="#fl_${t}|1" title="Alle">⇈</button><button type="button" class="ikon" data-a="fuellen" data-w="#fl_${t}|0" title="Keine">∅</button></span></div></td></tr>`).join('');
    const meine = s.flotten.filter((f) => f.besitzer === ich).map((f) => {
      const st = f.status === 'hinflug' ? 'Hinflug, Ankunft in ' + tickText(f.ankunft - s.tick) : f.status === 'im_ziel' ? 'im Ziel bis Tick ' + f.opEnde + ' (noch ' + tickText(f.opEnde - s.tick + 1) + ')' : 'Rückflug, zurück in ' + tickText(f.rueckkehr - s.tick);
      const beute = f.beute.metall + f.beute.kristall ? ` · Beute ${f.beute.metall}/${f.beute.kristall} Roboter` : '';
      const knopf = rueckrufKnopf(f);
      return `<tr><td class="${f.auftrag === 'angriff' ? 'schlecht' : 'gut'}">${f.auftrag === 'angriff' ? 'Angriff' : 'Verteidigung'}</td><td>${esc(s.spieler[f.ziel].name)}</td><td>${einheitenText(f.einheiten)}</td><td>${st}${beute}</td><td>${knopf}</td></tr>`;
    }).join('');
    const bahnen = s.flotten.filter((f) => f.besitzer === ich).map(flugBahn).join('');
    const zweite = p.tech.offensive_flotte ? '2 (die zweite nur für Angriffe)' : p.tech.defensive_flotte ? '2 (die zweite nur für Verteidigung)' : '1 (eine zweite mit Offensiver oder Defensiver Flotte)';
    return `${flottenUebersicht(p)}${bahnen ? `<details class="karte-box"><summary class="etikett">${ic('flotte')} Flugbahnen im Detail (mit Vorfeuer)</summary>${bahnen}</details>` : ''}<div class="raster">
      <div class="panel"><h2>Flotte losschicken</h2>
        ${schiffe ? `<p><label>Ziel<br><select id="flZiel" data-flotte="1">${gruppen}</select></label></p>
        <p><label>Auftrag<br><select id="flAuftrag" data-flotte="1"><option value="angriff">Angriff – Roboter kapern</option><option value="verteidigung">Verteidigung – Ziel beschützen</option></select></label></p>
        <p id="flDauerZeile" hidden><label>Wie lange verteidigen? (Stunden, bis 24)<br><input type="number" id="flDauer" data-flotte="1" min="0.25" max="24" step="0.25" value=""></label></p>
        <table><tr><th>Schiff</th><th class="z">Im Orbit</th><th>Mitschicken <span class="typwahl"><button type="button" class="ikon" data-a="fuellen" data-w="[id^=fl_]|1" title="Alle Schiffe">⇈</button><button type="button" class="ikon" data-a="fuellen" data-w="[id^=fl_]|0" title="Keine Schiffe">∅</button></span></th></tr>${schiffe}</table>
        <p><button data-a="allesschiffe">Alle Schiffe auswählen</button></p>
        <p id="flInfo" class="hinweistext"></p>
        <div id="flAnnahme"></div>
        <div class="zeile"><button data-a="vorschau" title="Rechnet den Angriff mit den gescannten oder selbst eingetragenen Werten des Ziels durch">Kampfvorschau</button>
          <button data-a="senden" class="gross">Losschicken</button></div>
        <div id="flVorschau">${vorschauHtml}</div>`
        : '<p class="leise">Keine Schiffe im Orbit. Baue zuerst Schiffe unter „Einheiten“.</p>'}
        <p class="leise klein">Flotten gleichzeitig unterwegs: ${zweite}. Geschütze bleiben immer zu Hause.</p>
      </div>
    </div>`;
  }

  // Zurückrufen geht jederzeit: im Hinflug dauert der Rückflug so lange wie schon geflogen,
  // aus dem Orbit die volle Flugzeit.
  const rueckrufKnopf = (f) => (f.besitzer !== ich || f.status === 'rueckflug' ? ''
    : `<button data-a="rueckruf" data-w="${f.id}" class="klein" title="${f.status === 'hinflug' ? 'Rückflug dauert so lange wie schon geflogen (' + tickText(s.tick - f.start) + ')' : 'Sofort abziehen, Rückflug ' + tickText(f.flugzeit)}">Zurückrufen</button>`);

  // Verteidigungsdauer aus dem Feld (Stunden) in Ticks
  const dauerTicks = () => Math.round(Number(wert('flDauer')) * 60 / C.TICK_MINUTEN);

  // Live-Infos beim Zusammenstellen der Flotte
  function zeigeFlottenInfo() {
    const el = document.getElementById('flInfo');
    if (!el) return;
    const p = s.spieler[ich];
    const ziel = s.spieler[wert('flZiel')];
    if (!ziel) { el.textContent = ''; return; }
    const auftragEl = document.getElementById('flAuftrag');
    const gleich = ziel.galaxie === p.galaxie;
    if (gleich && auftragEl.value === 'angriff') auftragEl.value = 'verteidigung';
    const auftrag = auftragEl.value;
    const flug = auftrag === 'angriff' ? C.FLUG_ANGRIFF : gleich ? C.FLUG_VERT_GALAXIE : C.FLUG_VERT_SONST;
    let op = auftrag === 'angriff' ? C.OP_ANGRIFF : gleich ? C.OP_VERT_GALAXIE : C.OP_VERT_SONST;
    const dz = document.getElementById('flDauerZeile'), de = document.getElementById('flDauer');
    if (dz) {
      dz.hidden = auftrag !== 'verteidigung';
      if (auftrag === 'verteidigung') {
        // Vorauswahl: GN-Zeit, solange der Spieler nichts selbst eingetragen hat
        if (!de.dataset.selbst) de.value = op * C.TICK_MINUTEN / 60;
        op = dauerTicks();
      }
    }
    let jb = 0, tr = 0, n = 0;
    for (const t of C.SCHIFFE) { const x = zahlWert('fl_' + t); n += x; if (E[t].traegerpflichtig) jb += x; if (E[t].traeger) tr += x; }
    const platz = tr * C.TRAEGER_KAPAZITAET;
    const teile = [
      `Flugzeit ${tickText(flug)} → Ankunft Tick ${s.tick + flug}, im Ziel ${tickText(op)}, zurück etwa Tick ${s.tick + flug + op - 1 + flug}.`,
      `${zahl(n)} Schiffe ausgewählt.`,
    ];
    if (auftrag === 'verteidigung' && !(op >= 1 && op <= C.VERT_DAUER_MAX)) teile.push('<span class="schlecht">Dauer: 15 Minuten bis 24 Stunden.</span>');
    if (jb) teile.push(jb > platz ? `<span class="schlecht">Träger reichen nicht: ${zahl(jb)} Jäger/Bomber, Platz für ${zahl(platz)}.</span>` : `Träger-Platz: ${zahl(jb)} von ${zahl(platz)}.`);
    if (gleich) teile.push('Eigene Galaxie: nur Verteidigung möglich.');
    el.innerHTML = teile.join(' ');
    const ab = document.getElementById('flAnnahme');
    if (ab) { const neu = auftrag === 'angriff' ? ziel.id : ''; if (ab.dataset.ziel !== neu) { ab.dataset.ziel = neu; ab.innerHTML = neu ? annahmeBox('fl', neu) : ''; } }
  }

  function vorschauLeeren() {
    if (!vorschauHtml) return;
    vorschauHtml = '';
    const el = document.getElementById('flVorschau');
    if (el) el.innerHTML = '';
  }
  const wertVon = (einh) => Object.entries(einh).reduce((a, [t, n]) => a + n * S.kosten(t), 0);

  // Ergebnis der Kampfvorschau: oben das Wichtigste, darunter jeder Tick
  function vorschauText(v, ziel, einh) {
    const zp = s.spieler[ziel];
    const rob = v.gekapert.metall + v.gekapert.kristall;
    const ubrig = Object.values(v.rest).reduce((a, n) => a + n, 0);
    const wA = wertVon(v.verlusteAngreifer), wV = wertVon(v.verlusteVerteidiger);
    const zeilen = v.schritte.map((x) => `<tr><td>Tick ${x.tick}</td><td class="leise">${PHASEN[x.phase]}</td>
      <td class="schlecht">${einheitenText(x.verlusteAngreifer)}</td><td>${einheitenText(K.summe(x.verlusteVerteidiger.map((e) => ({ einheiten: e }))))}</td>
      <td class="z"><b>${x.gekapert.metall + x.gekapert.kristall}</b></td></tr>`).join('');
    return `<div class="vorschau"><h3>Kampfvorschau gegen ${esc(zp.name)} <span class="leise">(Stand Tick ${s.tick}, Ankunft Tick ${v.ankunft})</span></h3>
      <div class="bilanz">
        <div><span class="etikett">Roboter gekapert</span><b class="gross-wert ${rob ? 'gut' : 'schlecht'}">${zahl(rob)}</b><span class="leise klein">${v.gekapert.metall} Metall · ${v.gekapert.kristall} Kristall</span></div>
        <div><span class="etikett">Deine Verluste</span><b class="gross-wert schlecht">${zahl(wA)}</b><span class="leise klein">Rohstoffwert</span></div>
        <div><span class="etikett">Verluste des Ziels</span><b class="gross-wert">${zahl(wV)}</b><span class="leise klein">Rohstoffwert</span></div>
        <div><span class="etikett">Schiffe übrig</span><b class="gross-wert">${zahl(ubrig)}</b><span class="leise klein">von ${zahl(Object.values(einh).reduce((a, n) => a + n, 0))}</span></div>
      </div>
      <p class="klein">Du verlierst: <span class="schlecht">${einheitenText(v.verlusteAngreifer)}</span><br>Das Ziel verliert: ${einheitenText(v.verlusteVerteidiger)}</p>
      <details><summary>Jeder Tick einzeln</summary><div class="overflow"><table><tr><th>Wann</th><th>Phase</th><th>Du verlierst</th><th>Ziel verliert</th><th class="z">Gekapert</th></tr>${zeilen}</table></div></details>
      <p class="leise klein">Gerechnet nur mit den Werten des Ziels, die du gescannt oder selbst eingetragen hast, dazu die Troja der Zielgalaxie.
        Nicht dabei: echte verdeckte Zahlen, was das Ziel bis dahin noch baut, Verteidiger anderer Spieler, andere Angreifer.</p></div>`;
  }

  // Galaxienavigation: blättern, springen, Spieler suchen
  function galaxien() {
    // verschwundene Bonusgalaxien nicht mehr anzeigen
    const da = s.galaxien.filter((x) => !x.weg);
    if (!da.some((g) => g.id === galAnsicht)) galAnsicht = s.spieler[ich].galaxie;
    const ids = da.map((g) => g.id);
    const g = da.find((x) => x.id === galAnsicht);
    const such = suchText.trim().toLowerCase();
    const treffer = such ? Object.values(s.spieler).filter((q) => !q.weg && q.name.toLowerCase().includes(such)) : [];
    return `<div class="panel"><div class="zeile nav-gal">
        <button data-a="galblaettern" data-w="-1" title="Vorige Galaxie">◀</button>
        <b>Galaxie ${g.id}</b> <span class="leise">von ${ids.length}</span>
        <button data-a="galblaettern" data-w="1" title="Nächste Galaxie">▶</button>
        <span class="leise">Gehe zu</span><input type="number" id="galNr" min="1" value="${g.id}" style="width:70px"><button data-a="galspringen">Los</button>
        <button data-a="galeigene">Meine Galaxie</button>
        <span class="leise">Spieler suchen</span><input type="text" id="galSuche" value="${esc(suchText)}" placeholder="Name" style="width:140px">
      </div>
      ${treffer.length ? `<p class="klein">Treffer: ${treffer.slice(0, 12).map((q) => `<button data-a="galzeige" data-w="${q.galaxie}">${esc(q.name)} (${q.galaxie}:${q.platz})</button>`).join(' ')}</p>` : such ? '<p class="leise klein">Kein Spieler gefunden.</p>' : ''}
      </div>
      <div class="panel"><h2>${esc(g.name)} <span class="leise">(${S.mitglieder(s, g.id).length}/${C.GALAXIE_MAX_SPIELER} Mitglieder · Troja: ${g.troja})</span>${g.id === s.spieler[ich].galaxie ? ' <span class="gut">· deine Galaxie</span>' : ''}</h2>
        ${galaxieTabelle(g.id)}</div>
      <div class="panel"><h2>Alle Galaxien</h2><div class="zeile">${da.map((x) => {
        const angr = sichtbareFlotten().filter((f) => f.auftrag === 'angriff' && f.status !== 'rueckflug' && s.spieler[f.ziel].galaxie === x.id).length;
        return `<button data-a="galzeige" data-w="${x.id}" class="${x.id === g.id ? 'an' : ''}">${x.id}${angr ? ' ⚔' + angr : ''}</button>`;
      }).join('')}</div></div>`;
  }

  function einheitenText(obj) {
    return Object.entries(obj).filter(([, n]) => n).map(([t, n]) => n + ' ' + E[t].name).join(', ') || '–';
  }
  const PHASEN = { vor3: '3 Ticks vor Ankunft (Vorfeuer)', vor2: '2 Ticks vor Ankunft (Vorfeuer)', vor1: '1 Tick vor Ankunft (Vorfeuer)', voll: 'Kampftick' };

  function berichtTabelle(b) {
    const zeilen = (liste, seite) => liste.map((g) => `<tr><td>${seite}</td><td>${esc(g.name)}</td><td>${einheitenText(g.vorher)}</td><td class="schlecht">${einheitenText(g.verluste)}</td>
      <td>${g.beute && g.beute.metall + g.beute.kristall ? g.beute.metall + ' / ' + g.beute.kristall : ''}</td></tr>`).join('');
    const ki = b.kaperInfo ? `<p class="leise">Kaperschiffe nach Beschuss: ${b.kaperInfo.kaperschiffe} · Schutzschiffe: ${b.kaperInfo.schutzschiffe} ·
      gekapert: <b>${b.gekapert.metall}</b> Metall- und <b>${b.gekapert.kristall}</b> Kristall-Roboter</p>` : '';
    return `<div class="overflow"><table><tr><th>Seite</th><th>Wer</th><th>Vorher</th><th>Verluste</th><th>Beute M/K</th></tr>
      ${zeilen(b.angreifer, 'Angreifer')}${zeilen(b.verteidiger, 'Verteidiger')}</table></div>${ki}`;
  }


  // ---------------- Technologiebaum als Bild ----------------
  // Spalten = Stufe im Baum (längster Weg vom Koloniezentrum), Pfeile = "braucht".
  // Farben wie im GN-Bild: gelb Gebäude, grau Forschung, blau Einheit.
  let techWahl = null;
  let baumLage = null;
  const ART_FARBE = { gebaeude: '#F5C542', forschung: '#B8C2D6', einheit: '#4CC9F0' };
  const ART_WORT = { gebaeude: 'Gebäude', forschung: 'Forschung', einheit: 'Einheit' };
  function baumAnordnen() {
    if (baumLage) return baumLage;
    const keys = Object.keys(T);
    const spalten = [];
    for (const k of keys) (spalten[T[k].stufe] = spalten[T[k].stufe] || []).push(k);
    const zeile = {};
    spalten.forEach((sp) => sp.forEach((k, i) => { zeile[k] = i; }));
    const nach = {};
    for (const k of keys) for (const v of T[k].braucht) (nach[v] = nach[v] || []).push(k);
    const mitte = (ls) => (ls.length ? ls.reduce((a, x) => a + zeile[x], 0) / ls.length : null);
    const sortiere = (sp, nachbarn) => {
      const w = {};
      sp.forEach((k) => { const m = mitte(nachbarn(k)); w[k] = m === null ? zeile[k] : m; });
      sp.sort((a, b) => w[a] - w[b] || zeile[a] - zeile[b]);
      const hoch = Math.max(...spalten.map((x) => x.length));
      // Spalte mittig zur höchsten Spalte, Abstand gleichmäßig
      const versatz = (hoch - sp.length) / 2;
      sp.forEach((k, i) => { zeile[k] = i + versatz; });
    };
    for (let r = 0; r < 4; r++) {
      for (let c = 1; c < spalten.length; c++) sortiere(spalten[c], (k) => T[k].braucht);
      for (let c = spalten.length - 2; c >= 0; c--) sortiere(spalten[c], (k) => nach[k] || []);
    }
    for (let c = 1; c < spalten.length; c++) sortiere(spalten[c], (k) => T[k].braucht);
    baumLage = { spalten, zeile, nach, hoch: Math.max(...spalten.map((x) => x.length)) };
    return baumLage;
  }
  // Alles, was vor k fertig sein muss (ganzer Weg), in Bau-Reihenfolge
  function vorgaenger(k, mit = new Set()) {
    for (const v of T[k].braucht) if (!mit.has(v)) { vorgaenger(v, mit); mit.add(v); }
    return mit;
  }
  // ---------------- Entwicklung: Leistungssteigerung über die Zeit [N] (Nuter, 04.12.2026) ----------------
  // [Lesart] Kennzahlen: Punkte, Ertrag je Tick, Flottenwert, Geschützwert, Roboter, Ehre.
  let entwZeit = 'alles';
  const ENTW_ZEIT = { tag: ['Letzter Tag', 1440], woche: ['Letzte Woche', 10080], alles: ['Alles', 0] };
  const ENTW_GRUPPEN = [
    ['Wachstum', [
      { k: 'punkte', titel: 'Punkte', farbe: 'var(--eigen)', sym: 'punkte', text: 'Roboter, Einheiten und Rohstoffe zusammen' },
      { k: 'rang', titel: 'Rang', farbe: 'var(--eigen)', sym: 't-flagge', text: 'Platz in der Spieler-Rangliste (kleiner ist besser)', besserKleiner: true, vor: 'Platz ' },
      { k: 'ertrag', titel: 'Ertrag je Tick', farbe: 'var(--hell)', sym: 'planet', text: 'Metall und Kristall je Tick, nach Steuer', wert: (r) => r.ertragMetall + r.ertragKristall, extra: (r) => zahl(r.ertragMetall) + ' Metall · ' + zahl(r.ertragKristall) + ' Kristall' },
      { k: 'rohstoffe', titel: 'Rohstoffe gesammelt', farbe: 'var(--hell)', sym: 'kasse', text: 'Alles, was Minen und Roboter bisher gebracht haben' },
      { k: 'vorrat', titel: 'Rohstoffe auf Lager', farbe: 'var(--hell)', sym: 'metall', text: 'Metall und Kristall, die du gerade hast', wert: (r) => r.metall + r.kristall, extra: (r) => zahl(r.metall) + ' Metall · ' + zahl(r.kristall) + ' Kristall' },
    ]],
    ['Militär', [
      { k: 'flotte', titel: 'Flottenwert', farbe: 'var(--vert)', sym: 'flotte', text: 'Rohstoffwert aller Schiffe, auch unterwegs' },
      { k: 'geschuetze', titel: 'Geschützwert', farbe: '#8FB3FF', sym: 'u-hektor', text: 'Rohstoffwert aller Geschütze' },
      { k: 'siege', titel: 'Kämpfe gewonnen', farbe: 'var(--eigen)', sym: 'kampf', text: 'Angriffe und Verteidigungen, die du gewonnen hast' },
      { k: 'niederlagen', titel: 'Kämpfe verloren', farbe: 'var(--angriff)', sym: 'kampf', text: 'Angriffe und Verteidigungen, die du verloren hast', besserKleiner: true },
      { k: 'ehre', titel: 'Ehre', farbe: 'var(--warn)', sym: 'ehre', text: 'Ehre aus Verteidigung und Kämpfen' },
      { k: 'erfahrung', titel: 'Erfahrung Flottenkommandant', farbe: 'var(--warn)', sym: 't-kommandeur', text: 'Erfahrungspunkte deines Kommandanten' },
    ]],
    ['Roboter und Beute', [
      { k: 'roboter', titel: 'Roboter', farbe: 'var(--roboter)', sym: 'roboter', text: 'Metall- und Kristallroboter zusammen' },
      { k: 'gekapert', titel: 'Roboter gekapert', farbe: 'var(--roboter)', sym: 'roboter', text: 'Bei Angriffen erbeutet und heimgebracht' },
      { k: 'verloren', titel: 'Roboter verloren', farbe: 'var(--angriff)', sym: 'roboter', text: 'Von Angreifern gekapert', besserKleiner: true },
      { k: 'truemmer', titel: 'Trümmer geborgen', farbe: 'var(--hell)', sym: 't-bergung', text: 'Rohstoffe aus der Bergung nach Kämpfen' },
      { k: 'artefakte', titel: 'Artefakte gefunden', farbe: 'var(--roboter)', sym: 't-artefakt', text: 'Gefundene Artefakte (alle Stufen)' },
    ]],
  ];
  const ENTW_KARTEN = ENTW_GRUPPEN.flatMap((g) => g[1]);
  const kurzZahl = (n) => (Math.abs(n) >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' Mrd' : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' Mio' : Math.abs(n) >= 1e4 ? Math.round(n / 1e3) + ' Tsd' : zahl(Math.round(n)));
  function entwDiagramm(karte, reihe) {
    const W = 520, H = 170, L = 52, R = 10, O = 12, U = 24;
    const wert = karte.wert || ((r) => r[karte.k]);
    const werte = reihe.map(wert);
    const t0 = reihe[0].tick, t1 = reihe[reihe.length - 1].tick;
    let lo = Math.min(...werte), hi = Math.max(...werte);
    // Flache Reihen ab 0 zeigen, sonst wirkt jede Kleinigkeit riesig
    if (hi - lo < Math.max(1, Math.abs(hi) * 0.02)) { lo = Math.min(0, lo); hi = Math.max(hi * 1.25, lo + 4); }
    else if (lo > 0 && (hi - lo) < hi * 0.5) lo = Math.max(0, lo - (hi - lo) * 0.3); else lo = Math.min(0, lo);
    const x = (tk) => L + (t1 === t0 ? (W - L - R) / 2 : (tk - t0) / (t1 - t0) * (W - L - R));
    const y = (v) => O + (1 - (v - lo) / (hi - lo)) * (H - O - U);
    const pfad = reihe.map((r, i) => (i ? 'L' : 'M') + x(r.tick).toFixed(1) + ' ' + y(werte[i]).toFixed(1)).join('');
    const flaeche = pfad + `L${x(t1).toFixed(1)} ${y(lo).toFixed(1)}L${x(t0).toFixed(1)} ${y(lo).toFixed(1)}Z`;
    const gitter = [lo, (lo + hi) / 2, hi].filter((v, i, a) => a.findIndex((w) => kurzZahl(w) === kurzZahl(v)) === i).map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="vg"/><text x="${L - 6}" y="${y(v) + 4}" class="va" text-anchor="end">${kurzZahl(v)}</text>`).join('');
    const xl = [t0, Math.round((t0 + t1) / 2), t1].filter((v, i, a) => a.indexOf(v) === i).map((tk, i, a) => `<text x="${x(tk)}" y="${H - 6}" class="va" text-anchor="${a.length > 1 && i === 0 ? 'start' : i === a.length - 1 && a.length > 1 ? 'end' : 'middle'}">${spielzeit(tk)}</text>`).join('');
    const punkte = reihe.map((r, i) => [Math.round(x(r.tick) * 10) / 10, Math.round(y(werte[i]) * 10) / 10, r.tick, werte[i], karte.extra ? karte.extra(r) : '']);
    const letzt = punkte[punkte.length - 1];
    return `<svg viewBox="0 0 ${W} ${H}" class="vdiag" style="--vf:${karte.farbe}" data-punkte='${esc(JSON.stringify(punkte))}' role="img" aria-label="${esc(karte.titel)} über die Zeit">
      ${gitter}${xl}<path d="${flaeche}" class="vfl"/><path d="${pfad}" class="vli"/>
      <circle cx="${letzt[0]}" cy="${letzt[1]}" r="4" class="vpt"/>
      <g class="vhover" hidden><line class="vkreuz" y1="${O}" y2="${H - U}"/><circle r="4" class="vpt"/></g>
      <rect x="${L}" y="0" width="${W - L - R}" height="${H - U}" fill="transparent" class="vfang"/></svg>`;
  }
  // ---------------- Sabotage [N] ----------------
  let sabArt = 'mine';
  function sabotageSeite() {
    const p = s.spieler[ich];
    const meineAl = S.allianzVonSpieler(s, p);
    const d = C.SABOTAGE[sabArt];
    const gegen = S.sabotageGegen(s, ich);
    const EBENE = { spieler: 'Spieler', galaxie: 'Galaxie', allianz: 'Allianz' };
    let ziele = [];
    if (d.ebene === 'spieler') ziele = Object.values(s.spieler).filter((q) => !q.npc && q.galaxie !== p.galaxie && !(meineAl && S.allianzVonSpieler(s, q) === meineAl)).sort((a, b) => a.galaxie - b.galaxie || a.platz - b.platz).map((q) => [q.id, `${q.galaxie}:${q.platz} ${q.name}`]);
    else if (d.ebene === 'galaxie') ziele = s.galaxien.filter((g) => !g.selten && !g.weg && g.id !== p.galaxie && !(meineAl && S.allianzVon(s, g) === meineAl)).map((g) => [g.id, `${g.id} ${g.name}`]);
    else ziele = (s.allianzen || []).filter((a) => a !== meineAl).map((a) => [a.id, `[${a.tag}] ${a.name}`]);
    const pause = p.sabotageZuletzt != null ? p.sabotageZuletzt + C.SABOTAGE_PAUSE - s.tick : 0;
    const karten = Object.entries(C.SABOTAGE).map(([k, x]) => `<button class="sab-art ${k === sabArt ? 'an' : ''}" data-a="sabart" data-w="${k}"><span class="leise klein">${EBENE[x.ebene]}</span><b>${esc(x.name)}</b><span class="klein">${esc(x.text)}</span></button>`).join('');
    return `${gegen.length ? `<div class="panel sab-alarm"><h2>${ic('alarm')} Gegen dich läuft gerade</h2>${gegen.map((x) => `<p><b>${esc(C.SABOTAGE[x.art].name)}</b> <span class="leise">(${EBENE[x.ebene]}${x.sorte ? ', ' + (x.sorte === 'metall' ? 'Metallmine' : 'Kristallmine') : ''})</span> · noch ${tickText(x.bis - s.tick)}</p>`).join('')}</div>` : ''}
      <div class="panel abschnitt"><h2>Sabotage auswählen</h2><div class="sab-arten">${karten}</div></div>
      <div class="panel abschnitt"><h2>${esc(d.name)}</h2>
        ${ziele.length ? `<div class="pl-form">
          <label>Ziel (${EBENE[d.ebene]}) <select id="sabZiel">${ziele.map(([v, n]) => `<option value="${esc(String(v))}">${esc(n)}</option>`).join('')}</select></label>
          ${sabArt === 'mine' ? '<label>Mine <select id="sabSorte"><option value="metall">Metallmine</option><option value="kristall">Kristallmine</option></select></label>' : ''}
          <button data-a="sabotieren" ${pause > 0 ? 'disabled' : ''}>Agenten losschicken</button></div>
          <p class="klein">Kosten: <b>${zahl(d.kosten)}</b> Metall und <b>${zahl(d.kosten)}</b> Kristall, auch wenn es scheitert.${d.dauer ? ` Wirkt ${tickText(d.dauer)}.` : ''}${pause > 0 ? ` <span class="warn">Deine Agenten brauchen noch ${tickText(pause)} Pause.</span>` : ''}</p>` : `<p class="leise">Kein mögliches Ziel.</p>`}
        <p class="leise klein">Erfolgschance ${Math.round(C.SABOTAGE_CHANCE * 100)} %, weniger, wenn das Ziel die Optoelektrischen Störfelder erforscht hat (bei Galaxie und Allianz nach dem Anteil der Mitglieder), mindestens ${Math.round(C.SABOTAGE_MIN_CHANCE * 100)} %. Scheitert sie, sieht das Opfer, wer es war. Nicht gegen die eigene Galaxie oder Allianz. Alle Zahlen sind Platzhalter. <span class="platz">Lesart</span></p></div>`;
  }

  // ---------------- Expeditionen [N] ----------------
  // Fundchancen je Schiffstyp: teure seltener
  function chancenText(ziel) {
    const ch = Object.entries(S.expChancen(ziel)).sort((x, y) => y[1] - x[1]);
    const pz = (x) => (x >= 0.1 ? Math.round(x * 100) : x >= 0.01 ? (x * 100).toFixed(1).replace('.', ',') : '<1');
    return ch.map(([t, x]) => `${uic(t)} ${esc(E[t].name)} ${pz(x)} %`).join(' · ');
  }
  function expeditionSeite() {
    const p = s.spieler[ich];
    const fundorte = (s.fundorte || []).filter((f) => !f.weg);
    const besten = (s.expBestenliste || []).slice(0, 10);
    const bestenHtml = `<div class="panel"><h2>Beste Funde der Runde</h2>${besten.length ? `<table class="rang"><tr><th class="z">#</th><th>Spieler</th><th>Fund</th><th>Ziel</th><th class="z">Wert</th></tr>${besten.map((x, i) => `<tr class="${x.spieler === ich ? 'rang-eigen' : ''}"><td class="z">${i + 1}</td><td>${esc(x.name)}</td><td>${esc(x.wie)}</td><td>${esc(C.EXP_ZIELE[x.ziel].name)}</td><td class="z"><b>${zahl(x.wert)}</b></td></tr>`).join('')}</table>` : '<p class="leise">Noch keine Funde.</p>'}</div>`;
    if (!p.sternentor) {
      return `<div class="panel abschnitt ex-gesperrt"><h2>Kein Sternentor</h2>
        <p>${p.tech.metallmine ? 'Deine Arbeiter graben noch für die Metallmine. Vielleicht stoßen sie dabei auf etwas …' : 'Bau zuerst deine erste Metallmine. Beim Graben findet man manchmal Erstaunliches.'}</p>
        <p class="leise klein">Expeditionen öffnet das Sternentor, ein Artefakt. Es wird scheinbar zufällig gefunden, kurz nachdem die erste Metallmine steht.</p></div>
        ${fundorte.length ? `<div class="panel"><h2>Fundorte (${fundorte.length})</h2><p class="leise">Andere haben Fundorte entdeckt. Erreichen kannst du sie nur durch ein Sternentor.</p></div>` : ''}${bestenHtml}`;
    }
    const meine = S.expeditionenVon(s, ich);
    const teams = S.expTeams(p);
    const teamZeilen = C.EXP_TEAMS.slice(0, teams).map((name, i) => {
      const x = meine.find((y) => y.art === 'expedition' && y.team === i);
      return `<div class="ex-team ${x ? 'unterwegs' : 'frei'}"><b>Team ${esc(name)}</b><span class="klein">${x ? `${esc(C.EXP_ZIELE[x.ziel].name)} · zurück in ${tickText(x.ende - s.tick)}<br><span class="leise">${einheitenText(x.begleitung)}</span>` : '<span class="gut">bereit</span>'}</span></div>`;
    }).join('');
    const naechstes = teams < C.EXP_TEAMS.length ? `<div class="ex-team neu"><b>Team ${esc(C.EXP_TEAMS[teams])}</b><span class="klein">${(() => { const k = S.teamKosten(s, ich); return `${zahl(k.metall)} Metall, ${zahl(k.kristall)} Kristall<br><span class="leise">eine Tagesproduktion</span>`; })()}</span><button data-a="exteam" class="mini">Einstellen</button></div>` : '';
    const freiT = C.EXP_TEAMS.slice(0, teams).some((n, i) => !meine.some((y) => y.art === 'expedition' && y.team === i));
    const schiffe = C.SCHIFFE.filter((t) => (p.einheiten[t] || 0) > 0);
    const f = S.expFaktor(s, ich);
    const zielKarte = ([k, z]) => `<div class="ex-ziel">
      <h3>${esc(z.name)}</h3>
      <p class="klein">${ic('uhr')} ${tickText(z.dauer)} hin und zurück</p>
      <p class="klein">Fund: Schiffe im Wert von etwa <b>${zahl(Math.floor(z.wert * f))}</b><br><span class="leise">${chancenText(k)}</span></p>
      <p class="klein">Fundort-Chance ${Math.round(z.fundChance * 100)} %</p>
      <button data-a="exstart" data-w="${k}" ${freiT && schiffe.length ? '' : 'disabled'}>${esc(z.name)} starten</button></div>`;
    const begleit = schiffe.length ? `<div class="pl-schiffe">${schiffe.map((t) => `<label>${uic(t)} ${esc(E[t].name)} <input type="number" min="0" max="${p.einheiten[t]}" value="0" data-exbegleit="${t}"> <span class="leise klein">/ ${zahl(p.einheiten[t])}</span> <span class="typwahl"><button type="button" class="ikon" data-a="fuellen" data-w="[data-exbegleit=${t}]|1" title="Alle">⇈</button><button type="button" class="ikon" data-a="fuellen" data-w="[data-exbegleit=${t}]|0" title="Keine">∅</button></span></label>`).join('')}<span class="typwahl gesamt">alle Schiffe <span class="typwahl"><button type="button" class="ikon" data-a="fuellen" data-w="[data-exbegleit]|1" title="Alle">⇈</button><button type="button" class="ikon" data-a="fuellen" data-w="[data-exbegleit]|0" title="Keine">∅</button></span></span></div>`
      : '<p class="schlecht klein">Keine Schiffe im Orbit. Jede Expedition braucht eine Begleitflotte.</p>';
    const bergungen = meine.filter((x) => x.art === 'bergung');
    const fundHtml = fundorte.map((fo) => {
      const z = C.EXP_ZIELE[fo.ziel];
      const unterwegs = (s.expeditionen || []).filter((x) => x.art === 'bergung' && x.fundort === fo.id && x.ankunft > s.tick).length;
      return `<div class="ex-fund"><div><b>${esc(fo.name)}</b> <span class="leise klein">${esc(z.name)} · entdeckt von ${personName(fo.finder)} · noch ${tickText(fo.bis - s.tick)} sichtbar</span><br>
        ${Object.entries(fo.schiffe).map(([t, n]) => `${uic(t)} <b>${zahl(n)}</b> ${esc(E[t].name)}`).join(' ')} <span class="leise klein">(Wert ${zahl(Object.entries(fo.schiffe).reduce((a, [t, n]) => a + n * S.kosten(t), 0))})</span>
        <br><span class="klein">${unterwegs ? `<span class="warn">${unterwegs} Flotte(n) unterwegs dorthin</span>` : '<span class="leise">noch niemand unterwegs</span>'} · Flugzeit ${tickText(C.FUNDORT_FLUG)}</span></div>
        <button data-a="exfund" data-w="${fo.id}" ${schiffe.length ? '' : 'disabled'}>Hinfliegen</button></div>`;
    }).join('');
    return `<div class="panel abschnitt"><h2>${ic('galaxie')} Sternentor <span class="leise klein">gefunden ${spielzeit(p.sternentor.gefunden)}</span></h2>
        <div class="ex-teams">${teamZeilen}${naechstes}</div>
        <p class="leise klein">Je Team eine Expedition zur gleichen Zeit, bis zu ${C.EXP_TEAMS.length} Teams. Der Ertrag steigt mit deinen Punkten bis zu einer Grenze (gerade ${Math.round(f * 100)} %, Grenze ${Math.round(C.EXP_GRENZE * 100)} %). Ein Team kostet eine Tagesproduktion. Die Grenze und die Zahlen sind Platzhalter. <span class="platz">Platzhalter</span></p></div>
      <div class="panel abschnitt"><h2>Begleitflotte</h2>${begleit}
        <p class="leise klein">Gilt für die Expedition und für Fundorte. Die Schiffe sind unterwegs, bis sie zurück sind. Das Risiko hängt von der Belohnung ab: je wertvoller der Fund im Vergleich zur Begleitflotte, desto mehr Begleitschiffe können verloren gehen, höchstens ${Math.round(C.EXP_RISIKO_MAX * 100)} %. Eine größere Begleitflotte senkt das Risiko. <span class="platz">Lesart</span></p>
        <div class="ex-ziele">${Object.entries(C.EXP_ZIELE).map(zielKarte).join('')}</div></div>
      <div class="panel abschnitt"><h2>Fundorte <span class="leise">(${fundorte.length}, für alle sichtbar)</span></h2>
        ${fundHtml || '<p class="leise">Gerade kein Fundort. Manche Expeditionen entdecken ein Wrackfeld oder eine verlassene Flotte.</p>'}
        ${bergungen.length ? `<p class="klein">Deine Bergungsflotten: ${bergungen.map((x) => `${einheitenText(x.begleitung)} → ${x.ankunft > s.tick ? 'Ankunft in ' + tickText(x.ankunft - s.tick) : 'zurück in ' + tickText(x.ende - s.tick)}`).join(' · ')}</p>` : ''}
        <p class="leise klein">Wer zuerst ankommt, holt den Fund. Kommen mehrere im selben Tick an, kämpfen sie einen Kampftick nach dem normalen Kampfsystem; wer danach die stärkste Flotte hat, holt ihn. <span class="platz">Lesart</span></p></div>
      ${bestenHtml}`;
  }

  // ---------------- Einsatzplaner [N] ----------------
  function planerSeite() {
    const p = s.spieler[ich];
    const al = S.allianzVonSpieler(s, p);
    const plaene = S.planeFuer(s, ich).sort((a, b) => a.ankunft - b.ankunft);
    const wert = (e) => Object.entries(e).reduce((a, [t, n]) => a + n * S.kosten(t), 0);
    const ziele = Object.values(s.spieler).filter((q) => q.id !== ich && !q.weg).sort((a, b) => (a.galaxie - b.galaxie) || (a.platz - b.platz));
    const schiffe = C.SCHIFFE.filter((t) => (p.einheiten[t] || 0) > 0);
    const STATUS = { zugesagt: 'zugesagt', gestartet: 'gestartet', verpasst: 'verpasst' };
    const karte = (pl) => {
      const zp = s.spieler[pl.ziel];
      const angr = pl.art === 'angriff';
      const rest = pl.ankunft - s.tick;
      const zeilen = Object.entries(pl.zusagen).map(([pid, z]) => {
        const ab = S.planAbflug(s, pl, pid), bis = ab - s.tick;
        const abText = z.status === 'gestartet' ? `gestartet Tick ${z.start}${z.ankunft !== pl.ankunft ? ` <span class="schlecht">(Ankunft ${z.ankunft - pl.ankunft > 0 ? (z.ankunft - pl.ankunft) + ' T zu spät' : ''})</span>` : ''}`
          : z.status === 'verpasst' ? '<span class="schlecht">verpasst</span>'
          : bis > 0 ? `in ${tickText(bis)} <span class="leise klein">(Tick ${ab})</span>` : bis === 0 ? '<b class="gut">jetzt!</b>' : `<span class="schlecht">${-bis} T überfällig</span>`;
        return `<tr class="${pid === ich ? 'ich' : ''}"><td>${personName(pid)} <span class="leise klein">${s.spieler[pid].galaxie}:${s.spieler[pid].platz}</span></td>
          <td class="klein">${einheitenText(z.einheiten)}</td><td class="z">${zahl(wert(z.einheiten))}</td><td>${abText}</td>
          <td class="klein">${STATUS[z.status]}${z.auto && z.status === 'zugesagt' ? ' · automatisch' : ''}${z.fehler ? ` <span class="schlecht" title="${esc(z.fehler)}">⚠</span>` : ''}</td></tr>`;
      }).join('');
      const summe = Object.values(pl.zusagen).reduce((a, z) => a + wert(z.einheiten), 0);
      const meine = pl.zusagen[ich];
      const meinAb = S.planAbflug(s, pl, ich);
      const darfLoeschen = pl.ersteller === ich || (pl.bereich.startsWith('galaxie') ? S.galaxieVon(s, p).kommandant === ich : S.istAllianzChef(s, ich));
      let eigen = '';
      if (pl.ziel === ich) eigen = '<p class="leise klein">Du bist das Ziel dieses Plans.</p>';
      else if (!meine || meine.status === 'zugesagt') {
        const vor = meine ? meine.einheiten : {};
        eigen = schiffe.length ? `<div class="pl-zusage"><span class="etikett">${meine ? 'Deine Zusage ändern' : 'Mitmachen'} · dein Abflug ${meinAb >= s.tick ? (meinAb === s.tick ? 'jetzt' : 'in ' + tickText(meinAb - s.tick)) : '<span class="schlecht">zu spät</span>'}</span>
          <div class="pl-schiffe">${schiffe.map((t) => `<label>${uic(t)} ${esc(E[t].name)} <input type="number" min="0" max="${p.einheiten[t]}" value="${vor[t] || 0}" data-plan="${pl.id}" data-typ="${t}"> <span class="leise klein">/ ${zahl(p.einheiten[t])}</span> <span class="typwahl"><button type="button" class="ikon" data-a="fuellen" data-w="[data-plan=${pl.id}][data-typ=${t}]|1" title="Alle">⇈</button><button type="button" class="ikon" data-a="fuellen" data-w="[data-plan=${pl.id}][data-typ=${t}]|0" title="Keine">∅</button></span></label>`).join('')}<span class="typwahl gesamt">alle Schiffe <span class="typwahl"><button type="button" class="ikon" data-a="fuellen" data-w="[data-plan=${pl.id}]|1" title="Alle">⇈</button><button type="button" class="ikon" data-a="fuellen" data-w="[data-plan=${pl.id}]|0" title="Keine">∅</button></span></span></div>
          <div class="zeile"><label class="klein"><input type="checkbox" id="plAuto_${pl.id}" ${!meine || meine.auto ? 'checked' : ''}> automatisch starten</label>
            <button data-a="planzusagen" data-w="${pl.id}">${meine ? 'Ändern' : 'Zusagen'}</button>
            ${meine ? `<button data-a="planabsagen" data-w="${pl.id}">Absagen</button>` : ''}
            ${meine && s.tick >= meinAb ? `<button data-a="planstarten" data-w="${pl.id}" class="${angr ? 'angr' : 'vert'}">Jetzt starten</button>` : ''}</div></div>`
          : '<p class="leise klein">Du hast keine Schiffe im Orbit.</p>';
      }
      return `<div class="panel pl-karte ${angr ? 'pl-angr' : 'pl-vert'}">
        <div class="pl-kopf">${ic(angr ? 'angriff' : 'vert')} <b>${angr ? 'Angriff auf' : 'Verteidigung von'} ${esc(zp.name)}</b> <span class="leise klein">${zp.galaxie}:${zp.platz}</span>
          <span class="pl-ankunft">${rest > 0 ? 'Ankunft in ' + tickText(rest) : rest === 0 ? 'Ankunft jetzt' : 'angekommen'} <span class="leise klein">· ${spielzeit(pl.ankunft)} · Tick ${pl.ankunft}</span></span></div>
        <p class="klein leise">${pl.bereich.startsWith('galaxie') ? 'Galaxie' : 'Allianz'} · angelegt von ${personName(pl.ersteller)}${pl.notiz ? ' · „' + esc(pl.notiz) + '“' : ''}</p>
        ${zeilen ? `<div class="overflow"><table><tr><th>Teilnehmer</th><th>Schiffe</th><th class="z">Wert</th><th>Abflug</th><th>Status</th></tr>${zeilen}
          <tr><th colspan="2">${Object.keys(pl.zusagen).length} Teilnehmer</th><th class="z">${zahl(summe)}</th><th colspan="2"></th></tr></table></div>` : '<p class="leise">Noch keine Zusagen.</p>'}
        ${eigen}
        ${darfLoeschen ? `<div class="zeile"><button data-a="planloeschen" data-w="${pl.id}" class="mini">Plan löschen</button></div>` : ''}</div>`;
    };
    const minAngr = S.flugzeit(s, ich, 'angriff', false);
    return `<div class="panel abschnitt"><h2>Neuer Einsatzplan</h2>
      <div class="pl-form">
        <label>Art <select id="plArt"><option value="angriff">Angriff</option><option value="verteidigung">Verteidigung</option></select></label>
        <label>Ziel <select id="plZiel">${ziele.map((q) => `<option value="${q.id}">${q.galaxie}:${q.platz} ${esc(q.name)}${q.npc ? ' (NPC)' : ''}${q.galaxie === p.galaxie ? ' · eigene Galaxie' : ''}</option>`).join('')}</select></label>
        <label>Ankunft in Stunden <input type="number" id="plStunden" min="0.25" step="0.25" value="${Math.ceil(minAngr * C.TICK_MINUTEN / 60) + 1}"></label>
        <label>Für <select id="plBereich"><option value="galaxie:${p.galaxie}">meine Galaxie</option>${al ? `<option value="allianz:${al.id}">Allianz ${esc(al.name)}</option>` : ''}</select></label>
        <label class="pl-notiz">Notiz <input type="text" id="plNotiz" maxlength="300" placeholder="z. B. alle mit Kaperschiffen"></label>
        <button data-a="planneu">Plan anlegen</button></div>
      <p class="leise klein">Jeder Teilnehmer sieht seinen eigenen Abflug: Ankunft minus seine Flugzeit (Angriff heute ${tickText(minAngr)}). Die Schiffe bleiben bis zum Abflug zu Hause. Mit „automatisch starten“ fliegen sie im Abflugtick von selbst los, sonst kommt eine Erinnerung ins Postfach. Alle in der Galaxie oder Allianz bekommen eine Nachricht, wenn ein Plan angelegt wird. <span class="platz">Lesart</span></p></div>
      ${plaene.length ? plaene.map(karte).join('') : '<div class="panel"><p class="leise">Keine Pläne. Leg oben einen an.</p></div>'}`;
  }

  // ---------------- Bauquests [N] ----------------
  // [N] Abholen direkt dort, wo die Quest entsteht: Gebäude in der Konstruktion, Einheiten beim Bauen.
  const lohnText = (b) => `+${zahl(b.metall)} ${ic('metall')} +${zahl(b.kristall)} ${ic('kristall')}${b.ehre ? ` +${zahl(b.ehre)} ${ic('ehre')}` : ''}`;
  function questsFuer(nurArt) { return S.bauquests(s, ich).filter((q) => nurArt === 'tech' ? q.art === 'tech' : q.art !== 'tech'); }
  // Chip auf einer Karte (Gebäude oder Einheit): offene Quest mit Belohnung, bei Einheiten mit Fortschritt
  function questChip(q) {
    if (!q || q.status !== 'offen') return '';
    return `<div class="bq-chip" title="Bauquest: ${esc(q.name)}. Belohnung: ${Math.round(C.BAUQUEST_ANTEIL * 100)} % der Bausumme">${q.gross ? '★' : '◆'} Bauquest${q.art === 'tech' ? '' : ` ${zahl(q.erreicht)}/${zahl(q.ziel)}`} · ${lohnText(q.belohnung)}</div>`;
  }
  // Leiste oben auf der Seite: erfüllte Quests zum Abholen, bei Einheiten auch die großen Meilensteine
  function questLeiste(nurArt) {
    const qs = questsFuer(nurArt);
    const ab = qs.filter((q) => q.status === 'abholbar');
    const meilen = nurArt === 'tech' ? [] : qs.filter((q) => q.art === 'alle' && q.status === 'offen');
    if (!ab.length && !meilen.length) return '';
    return `<div class="panel bq-leiste">
      ${ab.map((q) => `<div class="bq-zeile bq-abholbar"><span>${q.gross ? '★' : '◆'} <b>Bauquest erfüllt: ${esc(q.name)}</b></span><span class="bq-lohn">${lohnText(q.belohnung)}</span><button data-a="bqabholen" data-w="${q.id}">Abholen</button></div>`).join('')}
      ${ab.length > 1 ? '<div class="zeile"><button data-a="bqabholen" data-w="">Alle abholen</button></div>' : ''}
      ${meilen.map((q) => `<div class="bq-zeile"><span>★ <b>${esc(q.name)}</b></span><div class="bq-balken"><i style="width:${Math.round(q.erreicht / q.ziel * 100)}%"></i></div><span class="klein">${q.erreicht} / ${q.ziel}</span><span class="bq-lohn">${lohnText(q.belohnung)}</span></div>`).join('')}
      <p class="leise klein">Bauquests belohnen mit ${Math.round(C.BAUQUEST_ANTEIL * 100)} % der Bausumme, große Meilensteine (★) zusätzlich mit ${C.BAUQUEST_EHRE_GROSS} Ehre <span class="platz">Platzhalter</span>. Die Liste der Quests ist ein Vorschlag. <span class="platz">Lesart</span></p></div>`;
  }
  function entwicklungSeite() {
    const p = s.spieler[ich];
    const alle = S.verlauf(s, ich);
    const ab = ENTW_ZEIT[entwZeit][1] ? s.tick - ENTW_ZEIT[entwZeit][1] / C.TICK_MINUTEN : -Infinity;
    const reihe = alle.filter((r) => r.tick >= ab);
    const knopf = Object.entries(ENTW_ZEIT).map(([k, [t]]) => `<button data-a="entwzeit" data-w="${k}" class="${entwZeit === k ? 'an' : ''}">${t}</button>`).join('');
    const kopf = `<div class="panel"><div class="zeile"><b>Zeitraum</b>${knopf}<span class="leise klein">Jeder Tick wird gemerkt. Ältere Ticks werden ausgedünnt.</span></div></div>`;
    if (reihe.length < 2) return `${kopf}<div class="panel"><p>Noch zu wenig Verlauf. Er wächst mit jedem Tick: drück oben auf <b>+1 Std</b> oder lass die Zeit laufen.</p></div>`;
    const karte = (k) => {
      const w = k.wert || ((r) => r[k.k]);
      const a = w(reihe[0]), b = w(reihe[reihe.length - 1]);
      const d = b - a, pz = a > 0 ? Math.round(d / a * 100) : null;
      const gut = k.besserKleiner ? d < 0 : d > 0, schlecht = k.besserKleiner ? d > 0 : d < 0;
      return `<div class="vkarte"><div class="vkopf">${ic(k.sym)}<div><small>${k.titel}</small><b>${k.vor || ''}${zahl(Math.round(b))}</b>
          <em class="${gut ? 'gut' : schlecht ? 'schlecht' : 'leise'}">${d > 0 ? '▲ +' : d < 0 ? '▼ ' : '± '}${zahl(Math.round(d))}${pz !== null && d && !k.vor ? ' (' + (d > 0 ? '+' : '') + pz + ' %)' : ''}</em></div></div>
        ${entwDiagramm(k, reihe)}<p class="leise klein">${k.text}</p><div class="vtipp" hidden></div></div>`;
    };
    const karten = ENTW_GRUPPEN.map(([titel, liste]) => `<h2 class="vgruppe">${titel}</h2><div class="vraster">${liste.map(karte).join('')}</div>`).join('');
    const fertig = (s.briefe || []).filter((b) => b.an === ich && b.art === 'fertig' && b.tick >= ab).slice(0, 12);
    const stufen = (s.briefe || []).filter((b) => b.an === ich && b.art === 'fertig' && b.tick >= ab);
    const stueck = Math.max(1, Math.ceil(reihe.length / 40));
    const tabelle = reihe.filter((_, i) => i % stueck === 0 || i === reihe.length - 1).reverse().map((r) => `<tr><td>${spielzeit(r.tick)}</td>${ENTW_KARTEN.map((k) => `<td class="z">${zahl(Math.round((k.wert || ((x) => x[k.k]))(r)))}</td>`).join('')}</tr>`).join('');
    return `${kopf}${karten}
      <div class="raster"><div class="panel"><h2>${ic('bau')} Was in diesem Zeitraum fertig wurde <span class="leise">(${stufen.length})</span></h2>
        ${fertig.length ? `<ul class="vmeilen">${fertig.map((b) => `<li><span class="leise klein">${spielzeit(b.tick)}</span> ${b.gebaeude ? tic(b.gebaeude) : b.tech ? tic(b.tech) : b.einheit ? uic(b.einheit) : ''} ${esc(b.betreff)}</li>`).join('')}</ul>` : '<p class="leise">Noch nichts.</p>'}</div>
      <div class="panel"><details><summary><b>Als Tabelle</b> <span class="leise klein">(${reihe.length > 40 ? 'jeder ' + stueck + '. Tick' : 'alle Ticks'})</span></summary><div class="overflow"><table><tr><th>Wann</th>${ENTW_KARTEN.map((k) => `<th class="z">${k.titel}</th>`).join('')}</tr>${tabelle}</table></div></details>
      <p class="leise klein">Was genau gezeigt wird (Kennzahlen) ist eine Lesart. <span class="platz">Lesart</span></p></div></div>`;
  }

  function techbaumSeite() {
    const p = s.spieler[ich];
    const L = baumAnordnen();
    const BW = 178, BH = 38, DX = 236, DY = 50, RAND = 16;
    const breite = RAND * 2 + (L.spalten.length - 1) * DX + BW;
    const hoehe = RAND * 2 + (L.hoch - 1) * DY + BH;
    const pos = (k) => ({ x: RAND + T[k].stufe * DX, y: RAND + L.zeile[k] * DY });
    const weg = techWahl ? vorgaenger(techWahl) : new Set();
    const danach = techWahl ? new Set(L.nach[techWahl] || []) : new Set();
    const imWeg = (k) => k === techWahl || weg.has(k);
    let linien = '';
    for (const k of Object.keys(T)) {
      const b = pos(k);
      for (const v of T[k].braucht) {
        const a = pos(v);
        const x1 = a.x + BW, y1 = a.y + BH / 2, x2 = b.x, y2 = b.y + BH / 2, m = (x2 - x1) / 2;
        const hell = (imWeg(k) && weg.has(v)) || (v === techWahl && danach.has(k));
        const fertig = S.erfuellt(p, v);
        linien += `<path d="M${x1},${y1} C${x1 + m},${y1} ${x2 - m},${y2} ${x2},${y2}" class="tkante${hell ? ' hell' : ''}${fertig ? ' fertig' : ''}${v === techWahl ? ' raus' : ''}"/>`;
      }
    }
    let knoten = '';
    for (const k of Object.keys(T)) {
      const b = T[k], { x, y } = pos(k), st = S.techStatus(p, k);
      const dunkel = techWahl && !imWeg(k) && !danach.has(k);
      knoten += `<g class="tknoten st-${st}${k === techWahl ? ' gewaehlt' : ''}${dunkel ? ' blass' : ''}${b.oder ? ' oder' : ''}" data-a="techwahl" data-w="${k}" transform="translate(${x},${y})">
        <title>${esc(b.name)}: ${STATUS[st][0]}</title>
        <rect class="tbox" width="${BW}" height="${BH}" rx="6"/>
        <rect width="5" height="${BH}" rx="2" fill="${ART_FARBE[b.art]}"/>
        <svg x="11" y="${(BH - 20) / 2}" width="20" height="20" class="tsym"><use href="#${techSymbol(k)}"/></svg>
        <text x="38" y="${b.oder ? 16 : 23}" class="tname">${esc(b.name.length > 22 ? b.name.slice(0, 21) + '…' : b.name)}</text>
        ${b.oder ? `<text x="38" y="30" class="tklein">oder · ${STATUS[st][0]}</text>` : ''}
        ${st === 'fertig' || st === 'frei' ? `<text x="${BW - 8}" y="23" text-anchor="end" class="thaken">✓</text>` : ''}
        ${st === 'laeuft' ? `<text x="${BW - 8}" y="23" text-anchor="end" class="tlauf">●</text>` : ''}
      </g>`;
    }
    const kopf = L.spalten.map((_, c) => `<text x="${RAND + c * DX + BW / 2}" y="10" text-anchor="middle" class="tstufe">Stufe ${c}</text>`).join('');
    const svg = `<svg class="tbaum" width="${breite}" height="${hoehe + 8}" viewBox="0 -6 ${breite} ${hoehe + 8}">${kopf}${linien}${knoten}</svg>`;
    // Zählung
    const alle = Object.keys(T).filter((k) => !T[k].aus);
    const fertigN = alle.filter((k) => ['fertig', 'frei'].includes(S.techStatus(p, k))).length;
    const legende = `<div class="tlegende">
      <span><i style="background:${ART_FARBE.gebaeude}"></i>Gebäude</span><span><i style="background:${ART_FARBE.forschung}"></i>Forschung</span><span><i style="background:${ART_FARBE.einheit}"></i>Einheit (wird automatisch frei)</span>
      <span class="leise">|</span><span><b class="tl st-fertig">fertig</b></span><span><b class="tl st-laeuft">läuft</b></span><span><b class="tl st-geplant">vorgemerkt</b></span><span><b class="tl st-moeglich">möglich</b></span><span><b class="tl st-gesperrt">gesperrt</b></span><span><b class="tl st-ausgeschlossen">ausgeschlossen</b></span>
      <span><b class="tl oder">gestrichelt = „oder“: nur eines aus der Gruppe</b></span></div>`;
    return `<div class="panel abschnitt"><p>Du hast <b>${fertigN}</b> von <b>${alle.length}</b> Einträgen. Klick auf ein Kästchen: der ganze Weg dorthin leuchtet auf, rechts daneben siehst du, was es danach freischaltet.</p>
      ${legende}
      <div class="tbaumrahmen" id="tbaum">${svg}</div>
      <p class="leise klein">Pfeile und „oder“ nach dem GN-Technologiebaum. Kosten und Bauzeiten steigen mit der Stufe <span class="platz">PLATZHALTER</span></p></div>
      ${techWahl ? techDetail(techWahl, weg) : '<p class="leise">Noch nichts ausgewählt.</p>'}`;
  }
  function techDetail(k, weg) {
    const p = s.spieler[ich];
    const b = T[k], st = S.techStatus(p, k);
    const L = baumAnordnen();
    const chip = (x) => `<button class="chip tchip st-${S.techStatus(p, x)}" data-a="techwahl" data-w="${x}">${tic(x)} ${T[x].name}</button>`;
    const fehlt = [...weg].filter((x) => !S.erfuellt(p, x));
    const planbar = fehlt.filter((x) => T[x].art !== 'einheit' && !['laeuft', 'geplant'].includes(S.techStatus(p, x)));
    const sum = planbar.concat(T[k].art !== 'einheit' && ['moeglich', 'gesperrt'].includes(st) ? [k] : [])
      .reduce((a, x) => ({ m: a.m + T[x].kosten.metall, k: a.k + T[x].kosten.kristall, t: a.t + T[x].dauer }), { m: 0, k: 0, t: 0 });
    const laufend = p[b.art === 'forschung' ? 'forschung' : 'konstruktion'];
    const q = schlangeVon(p, b.art === 'forschung' ? 'forschung' : 'konstruktion');
    const jetzt = b.art !== 'einheit' && st === 'moeglich' && !laufend && !q.length && !fehltText(p, b.kosten.metall, b.kosten.kristall);
    let knopf = '';
    if (b.art === 'einheit') knopf = st === 'frei' ? '<p class="gut">Frei. Du kannst sie unter „Einheiten bauen“ bauen.</p>' : '<p class="leise">Wird automatisch frei, sobald alles davor fertig ist.</p>';
    else if (st === 'fertig') knopf = '<p class="gut">Fertig.</p>';
    else if (st === 'laeuft') knopf = '<p class="warn">Läuft gerade.</p>';
    else if (st === 'geplant') knopf = '<p class="warn">Ist vorgemerkt.</p>';
    else if (st === 'aus') knopf = '<p class="leise">Nicht im Spiel.</p>';
    else if (st === 'ausgeschlossen') knopf = '<p class="schlecht">Ausgeschlossen: du hast schon etwas anderes aus dieser „oder“-Gruppe gewählt.</p>';
    else knopf = `${jetzt ? `<button data-a="tech" data-w="${k}" class="an">${b.art === 'forschung' ? 'Jetzt erforschen' : 'Jetzt bauen'}</button> ` : ''}
      ${st === 'moeglich' && !jetzt ? `<button data-a="vormerken" data-w="${k}">Vormerken</button> ` : ''}
      ${st === 'gesperrt' ? `<button data-a="wegvormerken" data-w="${k}" class="an">Ganzen Weg vormerken (${planbar.length + 1})</button>` : ''}`;
    const oderGruppe = b.oder ? Object.keys(T).filter((o) => o !== k && T[o].oder === b.oder) : [];
    return `<div class="panel abschnitt tdetail" style="--art:${ART_FARBE[b.art]}">
      <h2 class="mit-px"><span class="pxrahmen">${pxb(k, 56)}</span> ${b.name} <span class="tag">${ART_WORT[b.art]}</span> <span class="tag st-${st}">${STATUS[st][0]}</span></h2>
      <p>${esc(b.wirkung || 'Noch ohne Wirkung im Prototyp.')}</p>
      ${b.art !== 'einheit' ? `<p class="werte"><b>${zahl(b.kosten.metall)}</b> Metall · <b>${zahl(b.kosten.kristall)}</b> Kristall · Dauer ${tickText(b.dauer)} <span class="platz">PLATZHALTER</span></p>` : ''}
      ${oderGruppe.length ? `<p class="warn">„oder“: Wer das nimmt, kann ${oderGruppe.map((o) => T[o].name).join(', ')} nicht mehr nehmen.</p>` : ''}
      <div class="tspalten">
        <div><h3>Braucht direkt</h3>${b.braucht.map(chip).join(' ') || '<span class="leise">nichts</span>'}</div>
        <div><h3>Schaltet frei</h3>${(L.nach[k] || []).map(chip).join(' ') || '<span class="leise">nichts</span>'}</div>
      </div>
      ${fehlt.length ? `<h3>Noch zu tun auf dem Weg (${fehlt.length})</h3><p>${fehlt.map(chip).join(' ')}</p>
        <p class="leise">Zusammen noch etwa <b>${zahl(sum.m)}</b> Metall, <b>${zahl(sum.k)}</b> Kristall und ${tickText(sum.t)} Bauzeit, wenn nacheinander gebaut.</p>` : ''}
      ${knopf}</div>`;
  }

  // ---------------- Symbole und Bereichsköpfe ----------------
  // Kleines Symbol aus dem Sprite in index.html (i-… Aktionen/Rohstoffe, u-… Einheiten)
  const ic = (name, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#${name.includes('-') ? name : 'i-' + name}"/></svg>`;
  const uic = (typ, cls = '') => ic('u-' + typ, cls);
  // Pixel-Symbol für Gebäude und Forschungen (nach Thema)
  function techSymbol(k) {
    if (E[k]) return 'u-' + k;
    const regeln = [[/kommandozentrale/, 'station'], [/taktikzentrum/, 'observatorium'], [/operationszentrale/, 'scan'], [/fuehrungssystem/, 'ki'], [/relaisstation|^kommunikation$/, 'hafen'], [/datenbank|kommunikation_komplex/, 'handel'], [/propaganda/, 'flagge'],
      [/kristallmine/, 'mine_k'], [/metallmine/, 'mine_m'], [/bergbau$/, 'mine_m'], [/robotik|extraktoren/, 'roboter'], [/bergungs/, 'bergung'],
      [/bergbaulaser|laserphalanx/, 'laser'], [/raumfahrt/, 'rakete'], [/marineakademie|offensive|defensive/, 'akademie'], [/werft/, 'werft'],
      [/observatorium/, 'observatorium'], [/scan|ortung/, 'scan'], [/stoerfeld|longsteen/, 'stoerfeld'], [/raumstation/, 'station'], [/raumhafen/, 'hafen'],
      [/handel/, 'handel'], [/schild/, 'schild'], [/casino/, 'casino'], [/hangar|traeger/, 'hangar'], [/reparatur/, 'reparatur'], [/fabrik/, 'fabrik'],
      [/antrieb/, 'antrieb'], [/traktor/, 'traktor'], [/artillerie/, 'artillerie'], [/raketen|torpedo|plasma|kanone/, 'waffe'], [/_ki$/, 'ki'], [/kolonie/, 'kolonie']];
    for (const [re, sym] of regeln) if (re.test(k)) return 't-' + sym;
    return T[k] && T[k].art === 'forschung' ? 't-labor' : 't-kolonie';
  }
  const tic = (k, cls = '') => ic(techSymbol(k), 'pixel ' + cls);
  // [N] animiertes Pixelbild je Item (spiel/pixelbilder.js); ohne die Datei das alte Symbol
  const pxb = (k, px = 40) => (window.PIXEL ? window.PIXEL.bild(k, px) : E[k] ? uic(k) : tic(k));

  // Kopf einer Seite: farbiges Symbol, Titel, Unterzeile, rechts optional Bedienelemente
  function bereichKopf(symbol, titel, unter, rechts = '') {
    return `<div class="bkopf"><span class="bsymbol">${ic(symbol)}</span><div><h1>${titel}</h1>${unter ? `<p>${unter}</p>` : ''}</div>${rechts ? `<div class="brechts">${rechts}</div>` : ''}</div>`;
  }

  // ---------------- Kampf-Animation (aus echten Kampfberichten) ----------------
  // Zusammengehörige Ticks am selben Ziel bilden einen Kampf (neueste zuerst).
  function kaempfeVon(id) {
    const kaempfe = [];
    for (const b of s.berichte.filter((x) => x.beteiligte.includes(id))) {
      const k = kaempfe[kaempfe.length - 1];
      if (k && k.ziel === b.ziel && b.tick >= k.von - 1) { k.teile.push(b); k.von = b.tick; } else kaempfe.push({ ziel: b.ziel, von: b.tick, bis: b.tick, teile: [b] });
    }
    for (const k of kaempfe) k.teile.reverse(); // zeitlich vorwärts
    return kaempfe;
  }
  const kampfAnsicht = { id: null, schritt: 0, spielt: true };
  setInterval(() => {
    if (reiter !== 'kampf' || !kampfAnsicht.spielt || document.body.classList.contains('ohne-anim')) return;
    const k = gewaehlterKampf();
    if (!k) return;
    kampfAnsicht.schritt = (kampfAnsicht.schritt + 1) % k.teile.length;
    const el = document.getElementById('kampfBuehne');
    if (el) el.outerHTML = kampfBuehne(k);
  }, 2600);
  function gewaehlterKampf() {
    const liste = kaempfeVon(ich);
    return liste.find((k) => k.teile[0].id === kampfAnsicht.id) || liste[0] || null;
  }
  const PHASE_KURZ = { vor3: '3 Ticks vorher', vor2: '2 Ticks vorher', vor1: '1 Tick vorher' };

  // ---------------- Kampfkarte: jede Partei als eigene Flotte mit Position [N] ----------------
  // Angreifer links im Bogen, Helfer rechts, der Planet mit seiner Heimatverteidigung in der Mitte.
  // Die Schusslinien sind ein Bild: jede Gruppe, die schießt, zielt auf die Gegnergruppe mit dem größten Verlust in diesem Tick;
  // dicker = stärkere Gruppe. [Lesart] Wer genau wen getroffen hat, erfasst der Kampfbericht nicht.
  function kampfKarte(k, i) {
    const b = k.teile[i];
    const W = 1000, gruppenN = Math.max(b.angreifer.length, b.verteidiger.length);
    const H = Math.max(440, 120 + gruppenN * 86), MX = 500, MY = H / 2 + 6;
    const wertE = (o) => Object.entries(o || {}).reduce((a, [t, n]) => a + n * (E[t].kosten.metall + E[t].kosten.kristall), 0);
    const summe = (o) => Object.values(o || {}).reduce((a, n) => a + n, 0);
    const leit = (o) => (Object.entries(o || {}).filter(([, n]) => n > 0).sort((a, b2) => b2[1] * (E[b2[0]].kosten.metall + E[b2[0]].kosten.kristall) - a[1] * (E[a[0]].kosten.metall + E[a[0]].kosten.kristall))[0] || ['jason'])[0];
    // Spalten links und rechts, leicht gebogen zum Planeten hin
    const kreis = (j, n, links) => {
      const y = MY + (j - (n - 1) / 2) * 86;
      const bogen = Math.min(60, Math.abs(y - MY) * 0.25);
      return { x: links ? 140 + bogen : W - 140 - bogen, y };
    };
    const heim = b.verteidiger.findIndex((g) => g.besitzer === k.ziel);
    const helfer = b.verteidiger.map((g, j) => ({ g, j })).filter((x) => x.j !== heim);
    const pos = { a: b.angreifer.map((g, j) => kreis(j, b.angreifer.length, true)), v: {} };
    helfer.forEach((x, n) => { pos.v[x.j] = kreis(n, helfer.length, false); });
    if (heim >= 0) pos.v[heim] = { x: MX, y: MY + 128 };
    // Schusslinien
    const feuert = (g, vert) => b.phase === 'voll' || (vert && (b.phase === 'vor1' || Object.keys(g.vorher || {}).some((t) => E[t].geschuetz)));
    const strahlen = [];
    const zieh = (von, vonPos, ziele, zielPos, farbe, klasse) => von.forEach((g, j) => {
      if (!summe(g.vorher) || !feuert(g, klasse === 'v')) return;
      // Ein Strahl je Gruppe: zur Gegnergruppe mit dem größten Verlust in diesem Tick
      let m = -1, wv = 0;
      ziele.forEach((z, n) => { const w2 = wertE(z.verluste); if (w2 > wv && zielPos[n]) { wv = w2; m = n; } });
      if (m < 0) return;
      const a = vonPos[j], c = zielPos[m];
      const dick = Math.min(6, 1.5 + Math.log10(1 + wertE(g.vorher) / 1e5));
      const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2 + (klasse === 'a' ? -45 : 45);
      strahlen.push(`<path class="kstrahl ${klasse}" d="M${a.x.toFixed(0)},${a.y.toFixed(0)} Q${mx.toFixed(0)},${my.toFixed(0)} ${c.x.toFixed(0)},${c.y.toFixed(0)}" stroke="${farbe}" stroke-width="${dick.toFixed(1)}" style="animation-delay:-${((j * 0.37) % 1).toFixed(2)}s"><title>${esc(g.name || '')} schießt (Hauptziel: ${esc(ziele[m].name || '')})</title></path>`);
    });
    zieh(b.angreifer, pos.a, b.verteidiger, pos.v, '#FF9F43', 'a');
    zieh(b.verteidiger, pos.v, b.angreifer, pos.a, '#4CC9F0', 'v');
    // Kaperung: Roboter fliegen vom Planeten zu den Angreifern mit Beute
    const robFlug = b.angreifer.map((g, j) => {
      const r = (g.beute ? g.beute.metall + g.beute.kristall : 0);
      if (!r) return '';
      const c = pos.a[j];
      return `<g class="robflug" style="--rx:${(c.x - MX).toFixed(0)}px;--ry:${(c.y - MY).toFixed(0)}px">${[0, 1, 2].map((n) => `<use href="#i-roboter" x="${MX - 8}" y="${MY - 8}" width="16" height="16" style="color:#F5C542;animation-delay:${(n * 0.35).toFixed(2)}s"/>`).join('')}</g>`;
    }).join('');
    const karte = (g, c, seite, heimat) => {
      const nach = {};
      for (const [t, n] of Object.entries(g.vorher || {})) { const r = n - ((g.verluste || {})[t] || 0); if (r > 0) nach[t] = r; }
      const n0 = summe(g.vorher), n1 = summe(nach), verl = n0 - n1;
      const weg = n0 > 0 && n1 === 0;
      const farbe = seite === 'a' ? '#FF9F43' : heimat ? '#6FD6A8' : '#4CC9F0';
      const q = g.besitzer && s.spieler[g.besitzer];
      const ichDabei = g.besitzer === ich;
      const beute = g.beute ? g.beute.metall + g.beute.kristall : 0;
      const ty = leit(g.vorher);
      const breite = 200, hoehe = 70;
      return `<g transform="translate(${(c.x - breite / 2).toFixed(0)},${(c.y - hoehe / 2).toFixed(0)})" class="kgruppe${verl ? ' getroffen' : ''}${weg ? ' vernichtet' : ''}">
        <rect width="${breite}" height="${hoehe}" rx="${heimat ? 4 : 12}" fill="#0E1528" stroke="${farbe}" stroke-width="${ichDabei ? 3 : 1.5}"/>
        ${verl ? `<rect width="${breite}" height="${hoehe}" rx="${heimat ? 4 : 12}" fill="#FF6B6B" class="kblitz"/>` : ''}
        <g transform="translate(${seite === 'a' ? 10 : breite - 46},14)"><g ${seite === 'a' ? '' : 'transform="translate(36,0) scale(-1,1)"'}><use href="#u-${ty}" width="36" height="36" style="color:${farbe}"/></g></g>
        <text x="${seite === 'a' ? 54 : breite - 54}" y="22" text-anchor="${seite === 'a' ? 'start' : 'end'}" class="kname">${esc((g.name || '?').slice(0, 16))}${ichDabei ? ' (du)' : ''}</text>
        <text x="${seite === 'a' ? 54 : breite - 54}" y="38" text-anchor="${seite === 'a' ? 'start' : 'end'}" class="kunter">${heimat ? 'Heimatverteidigung' : g.besitzer === null ? 'Galaxie-Verteidigung' : q ? 'aus ' + q.galaxie + ':' + q.platz : ''}</text>
        <text x="${seite === 'a' ? 54 : breite - 54}" y="58" text-anchor="${seite === 'a' ? 'start' : 'end'}" class="kzahl"><tspan fill="${farbe}">${zahl(n1)}</tspan>${verl ? `<tspan fill="#FF6B6B"> −${zahl(verl)}</tspan>` : '<tspan class="kleise"> Einheiten</tspan>'}</text>
        ${beute ? `<g transform="translate(${breite - 70},${hoehe - 4})"><rect width="66" height="18" rx="9" fill="#2A2210" stroke="#8A6E22"/><use href="#i-roboter" x="5" y="2" width="14" height="14" style="color:#F5C542"/><text x="22" y="13" class="kbeute">+${zahl(beute)}</text></g>` : ''}
        ${weg ? `<text x="${breite / 2}" y="${hoehe / 2 + 6}" text-anchor="middle" class="kweg">vernichtet</text>` : ''}
      </g>`;
    };
    let rob = 0;
    for (let j = 0; j <= i; j++) rob += k.teile[j].gekapert.metall + k.teile[j].gekapert.kristall;
    const zp = s.spieler[k.ziel];
    const sterneK = sterne(40, 23);
    return `<svg class="kampfkarte" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kampfkarte Tick ${b.tick}">
      <rect x="-400" y="-50" width="${W + 800}" height="${H + 100}" fill="#070B18"/>${sterneK}
      <circle cx="${MX}" cy="${MY}" r="150" fill="none" stroke="#22304F" stroke-dasharray="2 8"/>
      <text x="${MX}" y="${MY - 160}" text-anchor="middle" class="kleise">Orbit</text>
      ${strahlen.join('')}
      <circle cx="${MX}" cy="${MY}" r="62" fill="url(#kkpz)" stroke="#2C3B60"/>
      <defs><radialGradient id="kkpz" cx="35%" cy="30%"><stop offset="0" stop-color="#9FDDF5"/><stop offset="1" stop-color="#1C2A4A"/></radialGradient></defs>
      <circle cx="${MX}" cy="${MY}" r="76" fill="none" stroke="#F5C542" stroke-width="5" stroke-dasharray="1 7" stroke-linecap="round" opacity=".8" class="robring"/>
      <text x="${MX}" y="${MY - 2}" text-anchor="middle" class="kplanet">${esc(zp ? zp.name : b.zielName)}</text>
      <text x="${MX}" y="${MY + 16}" text-anchor="middle" class="kleise">${zp ? zp.galaxie + ':' + zp.platz : ''}</text>
      ${robFlug}
      ${b.angreifer.map((g, j) => karte(g, pos.a[j], 'a', false)).join('')}
      ${b.verteidiger.map((g, j) => karte(g, pos.v[j], 'v', j === heim)).join('')}
      <text x="30" y="30" class="kseite a">ANGREIFER (${b.angreifer.length})</text>
      <text x="${W - 30}" y="30" text-anchor="end" class="kseite v">VERTEIDIGER (${b.verteidiger.length})</text>
      <g transform="translate(${MX - 90},${H - 40})"><rect width="180" height="30" rx="15" fill="#2A2210" stroke="#8A6E22"/><use href="#i-roboter" x="12" y="7" width="16" height="16" style="color:#F5C542"/><text x="36" y="20" class="kbeute">${zahl(rob)} Roboter gekapert</text></g>
    </svg>`;
  }

  function kampfBuehne(k) {
    const i = Math.min(kampfAnsicht.schritt, k.teile.length - 1);
    const b = k.teile[i];
    let kampfNr = 0;
    const pillen = k.teile.map((x, j) => {
      const wort = x.phase === 'voll' ? 'Kampftick ' + ++kampfNr : PHASE_KURZ[x.phase];
      return `<button data-a="kampfschritt" data-w="${j}" class="phase ${j === i ? 'an' : j < i ? 'vorbei' : ''}">${wort}<span class="leise klein"> · T${x.tick}</span></button>`;
    }).join('');
    // Einheiten je Seite zusammenzählen
    const seite = (gruppen) => {
      const v = {}, l = {};
      for (const g of gruppen) { for (const [t, n] of Object.entries(g.vorher || {})) if (n) v[t] = (v[t] || 0) + n; for (const [t, n] of Object.entries(g.verluste || {})) if (n) l[t] = (l[t] || 0) + n; }
      return C.REIHENFOLGE.filter((t) => v[t]).map((t) => ({ t, vorher: v[t], verlust: l[t] || 0 }));
    };
    const A = seite(b.angreifer), V = seite(b.verteidiger);
    const reihen = Math.max(A.length, V.length, 3);
    const H = 40 + reihen * 66, LX = 250, RX = 750;
    const yA = (j) => 30 + j * 66 + (reihen - A.length) * 33, yV = (j) => 30 + j * 66 + (reihen - V.length) * 33;
    const idxA = Object.fromEntries(A.map((u, j) => [u.t, j])), idxV = Object.fromEntries(V.map((u, j) => [u.t, j]));
    // Wer schießt in dieser Phase? (wie kampf.js)
    const pidx = { vor3: 0, vor2: 1, vor1: 2 }[b.phase];
    const schiesst = (t, istVert) => {
      if (b.phase === 'voll') return 1;
      if (!istVert) return 0;
      const e = E[t];
      if (e.geschuetz) return e.vorfeuer ? e.vorfeuer[pidx] : 0;
      return b.phase === 'vor1' ? C.VORFEUER_FLOTTE : 0;
    };
    const linien = [];
    const schuetzen = [];
    const zieh = (liste, istVert, yVon, zielIdx, yZu) => liste.forEach((u, j) => {
      const f = schiesst(u.t, istVert);
      if (!f) return;
      let traf = false;
      for (const [ziel, , anteil] of E[u.t].ziele || []) {
        if (zielIdx[ziel] === undefined) continue;
        if (b.phase !== 'voll' && E[ziel].traegerpflichtig) continue; // im Träger, nicht treffbar
        traf = true;
        const x1 = istVert ? RX : LX, x2 = istVert ? LX : RX, y1 = yVon(j) + 26, y2 = yZu(zielIdx[ziel]) + 26;
        linien.push(`<path class="flug beam" d="M${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}" fill="none" stroke="${istVert ? '#4CC9F0' : '#FF9F43'}" stroke-width="${(1 + anteil / 20).toFixed(1)}" opacity="${f < 1 ? 0.45 : 0.8}"><title>${E[u.t].name} → ${E[ziel].name}: ${anteil} % des Feuers${f < 1 ? ', Wirkung ' + Math.round(f * 100) + ' %' : ''}</title></path>`);
      }
      if (traf) schuetzen.push(E[u.t].name + (f < 1 ? ' (' + Math.round(f * 100) + ' %)' : ''));
    });
    zieh(A, false, yA, idxV, yV);
    zieh(V, true, yV, idxA, yA);
    const karte = (u, x, y, farbe, links) => {
      const nach = u.vorher - u.verlust;
      const geschuetz = E[u.t].geschuetz;
      return `<g transform="translate(${x},${y})" data-einheit="${u.t}">
        <rect width="210" height="52" rx="${geschuetz ? 3 : 10}" fill="#121A2E" stroke="${farbe}" stroke-width="${u.verlust ? 2 : 1}" ${u.verlust ? 'class="getroffen"' : ''}/>
        ${u.verlust ? `<rect width="210" height="52" rx="${geschuetz ? 3 : 10}" fill="#FFFFFF" class="blitz"/>` : ''}
        ${links || geschuetz ? `<use href="#u-${u.t}" x="${links ? 8 : 166}" y="12" width="28" height="28" style="color:${farbe}"/>`
          : `<g transform="translate(194,12) scale(-1,1)"><use href="#u-${u.t}" width="28" height="28" style="color:${farbe}"/></g>`}
        <text x="${links ? 42 : 158}" y="20" text-anchor="${links ? 'start' : 'end'}" fill="#E6ECF8" font-size="14" font-weight="600">${E[u.t].name}<tspan fill="#9AA8C4" font-size="11" font-weight="400"> ${E[u.t].art.replace(/^(Leichtes|Mittleres|Schweres) /, '')}</tspan></text>
        <text x="${links ? 42 : 158}" y="42" text-anchor="${links ? 'start' : 'end'}" font-size="13" font-family="Space Grotesk, sans-serif"><tspan fill="${farbe}" font-weight="700" font-size="16">${zahl(nach)}</tspan><tspan fill="${u.verlust ? '#FF6B6B' : '#9AA8C4'}"> ${u.verlust ? '−' + zahl(u.verlust) + ' in diesem Tick' : 'keine Verluste'}</tspan></text></g>`;
    };
    let rob = { metall: 0, kristall: 0 };
    for (let j = 0; j <= i; j++) { rob.metall += k.teile[j].gekapert.metall; rob.kristall += k.teile[j].gekapert.kristall; }
    const robJetzt = b.gekapert.metall + b.gekapert.kristall;
    const namenA = [...new Set(b.angreifer.map((g) => g.name))], namenV = [...new Set(b.verteidiger.map((g) => g.name))];
    const ki = b.kaperInfo;
    const text = b.phase === 'voll'
      ? (i > 0 && k.teile[i - 1].phase === 'voll' ? 'Weiterer Kampftick. Beide Seiten schießen gleichzeitig.' : 'Ankunft im Orbit. Beide Seiten schießen gleichzeitig, danach kapern die Kaperschiffe.')
      : b.phase === 'vor1' ? 'Vorfeuer: Geschütze und verteidigende Flotte schießen, der Angreifer noch nicht.' : 'Vorfeuer: die Geschütze des Ziels schießen schon, mit geringerer Wirkung.';
    return `<div id="kampfBuehne">
      <div class="phasen">${pillen}</div>
      <div class="kampf-namen"><span class="angr-text">Angreifer: ${namenA.map(esc).join(', ')}</span><span class="vert-text">Verteidiger: ${namenV.map(esc).join(', ')}</span></div>
      ${kampfKarte(k, i)}
      <details class="kdetail"><summary>Feuerverteilung nach Einheitentyp (wer schießt auf was)</summary>
      <svg class="kampf2d" viewBox="0 0 1000 ${H}" role="img" aria-label="Kampf Tick ${b.tick}">
        <defs><radialGradient id="kpz" cx="35%" cy="30%"><stop offset="0" stop-color="#9FDDF5"/><stop offset="1" stop-color="#1C2A4A"/></radialGradient></defs>
        ${linien.join('')}
        <circle cx="500" cy="${H / 2}" r="58" fill="url(#kpz)" stroke="#2C3B60"/>
        <circle class="robring" cx="500" cy="${H / 2}" r="72" fill="none" stroke="#F5C542" stroke-width="${ringDicke(rob.metall + rob.kristall + 50).toFixed(1)}" stroke-dasharray="1 7" stroke-linecap="round" opacity=".8"/>
        <text x="500" y="${H / 2 - 4}" text-anchor="middle" fill="#E6ECF8" font-size="14" font-weight="600">${esc(s.spieler[k.ziel] ? s.spieler[k.ziel].name : b.zielName)}</text>
        <text x="500" y="${H / 2 + 16}" text-anchor="middle" fill="#F5C542" font-size="12">Roboter gekapert</text>
        <text x="500" y="${H / 2 + 112}" text-anchor="middle" fill="#F5C542" font-size="26" font-weight="700" font-family="Space Grotesk, sans-serif">${zahl(rob.metall + rob.kristall)}${robJetzt ? `<tspan font-size="14" fill="#E6ECF8"> (+${zahl(robJetzt)})</tspan>` : ''}</text>
        ${A.map((u, j) => karte(u, 40, yA(j), '#FF9F43', true)).join('')}
        ${V.map((u, j) => karte(u, 750, yV(j), '#4CC9F0', false)).join('')}
        ${!A.length ? '<text x="140" y="60" text-anchor="middle" fill="#9AA8C4">keine Angreifer</text>' : ''}
        ${!V.length ? '<text x="860" y="60" text-anchor="middle" fill="#9AA8C4">keine Verteidiger</text>' : ''}
      </svg></details>
      <div class="kampf-info">
        <div class="karte-box"><span class="etikett">Was passiert</span><p>${text}</p></div>
        <div class="karte-box"><span class="etikett">Wer schießt jetzt</span><p>${schuetzen.length ? schuetzen.map(esc).join(', ') : 'niemand'}</p></div>
        <div class="karte-box"><span class="etikett">Kaperschiffe gegen Schutzschiffe</span><p>${ki ? `${zahl(ki.kaperschiffe)} Kaperschiffe gegen ${zahl(ki.schutzschiffe)} Schutzschiffe: ${robJetzt ? '<b class="roboter-text">' + zahl(robJetzt) + ' Roboter gekapert</b> (' + b.gekapert.metall + ' Metall, ' + b.gekapert.kristall + ' Kristall)' : 'keine Roboter gekapert'}` : 'Im Vorfeuer wird nicht gekapert.'}</p></div>
      </div></div>`;
  }
  function kampfSeite() {
    const liste = kaempfeVon(ich);
    if (!liste.length) return `<div class="bereich" style="--farbe:#FF6B6B">${bereichKopf('kampf', 'Kampf ansehen', 'Tick für Tick aus dem echten Kampfbericht')}<div class="karte-box"><p class="leise">Noch kein Kampf für ${esc(s.spieler[ich].name)}. Sobald eine Flotte von dir oder gegen dich kämpft, kannst du ihn hier Tick für Tick ansehen.</p></div></div>`;
    const k = gewaehlterKampf();
    if (kampfAnsicht.schritt >= k.teile.length) kampfAnsicht.schritt = 0;
    const opt = liste.slice(0, 30).map((x) => {
      const angr = [...new Set(x.teile.flatMap((b) => b.angreifer.map((g) => g.name)))].join(', ');
      return `<option value="${x.teile[0].id}" ${x === k ? 'selected' : ''}>Tick ${x.von}${x.bis !== x.von ? '–' + x.bis : ''}: ${esc(angr)} → ${esc(s.spieler[x.ziel] ? s.spieler[x.ziel].name : x.teile[0].zielName)}</option>`;
    }).join('');
    return `<div class="bereich" style="--farbe:#FF6B6B">
      ${bereichKopf('kampf', 'Kampf ansehen', 'Tick für Tick aus dem echten Kampfbericht', `<select id="kampfWahl" aria-label="Kampf auswählen">${opt}</select>`)}
      ${kampfBuehne(k)}
      <div class="knopfreihe">
        <button data-a="kampfschritt" data-w="-1">‹ Zurück</button>
        <button data-a="kampfspiel">${kampfAnsicht.spielt ? '❚❚ Pause' : '▶ Abspielen'}</button>
        <button data-a="kampfschritt" data-w="+1">Nächster Tick ›</button>
        <button data-a="reiter" data-w="berichte" class="leise-knopf">Bericht als Text</button>
      </div>
      <p class="leise klein">Die Linien zeigen, auf welche Typen jede Einheit schießt; dicker heißt größerer Anteil ihres Feuers. Blasse Linien: Vorfeuer mit geringerer Wirkung. Zahlen aus dem echten Kampfbericht.</p></div>`;
  }

  // Kampfberichte: zusammengehörige Ticks am selben Ziel als ein Kampf, oben die Bilanz
  // Einheiten als Pixel-Kacheln (für lesbare Kampfberichte)
  function einheitenKacheln(obj, klasse = '') {
    const e = Object.entries(obj || {}).filter(([, n]) => n > 0).sort((a, b) => C.REIHENFOLGE.indexOf(a[0]) - C.REIHENFOLGE.indexOf(b[0]));
    return e.length ? `<div class="kbkacheln ${klasse}">${e.map(([t, n]) => `<span class="kbk" data-einheit="${t}">${uic(t)}<b>${zahl(n)}</b><small>${E[t].name}</small></span>`).join('')}</div>` : '<p class="leise klein">keine</p>';
  }
  function berichte() {
    const liste = s.berichte.filter((b) => b.beteiligte.includes(ich));
    if (!liste.length) return '<div class="panel"><p class="leise">Noch keine Kampfberichte für diesen Spieler.</p></div>';
    const kaempfe = [];
    for (const b of liste) { // neueste zuerst
      const k = kaempfe[kaempfe.length - 1];
      if (k && k.ziel === b.ziel && b.tick >= k.von - 1) { k.teile.push(b); k.von = b.tick; } else kaempfe.push({ ziel: b.ziel, von: b.tick, bis: b.tick, teile: [b] });
    }
    const addiere = (o, e) => { for (const [t, n] of Object.entries(e || {})) if (n) o[t] = (o[t] || 0) + n; return o; };
    return kaempfe.slice(0, 25).map((k) => {
      const vA = {}, vV = {}, rob = { metall: 0, kristall: 0 }, meineBeute = { metall: 0, kristall: 0 };
      const angreiferNamen = new Set(), verteidigerNamen = new Set();
      const tr = { metall: 0, kristall: 0 };
      let ehre = 0, verfallen = false, xp = 0, ende = null;
      const artefakte = [];
      const sieger = {};
      for (const b of k.teile) {
        b.angreifer.forEach((g) => { addiere(vA, g.verluste); angreiferNamen.add(g.name); if (g.besitzer === ich && g.beute) { meineBeute.metall += g.beute.metall; meineBeute.kristall += g.beute.kristall; } });
        b.verteidiger.forEach((g) => { addiere(vV, g.verluste); verteidigerNamen.add(g.name); });
        rob.metall += b.gekapert.metall; rob.kristall += b.gekapert.kristall;
        const gw = (b.gewinn || {})[ich];
        if (gw) { tr.metall += gw.truemmer.metall; tr.kristall += gw.truemmer.kristall; ehre += gw.ehre; verfallen = verfallen || gw.truemmerVerfallen; }
        if (b.ende && b.ende[ich]) { xp += b.ende[ich].xp; artefakte.push(...b.ende[ich].artefakte); ende = true; }
        Object.assign(sieger, b.sieger || {});
      }
      const ichAngreifer = k.ziel !== ich && k.teile.some((b) => (b.seiteA || []).includes(ich));
      const rolle = k.ziel === ich ? 'Du wurdest angegriffen' : ichAngreifer ? 'Dein Angriff' : 'Deine Verteidigung';
      const eigene = ichAngreifer ? vA : vV, fremde = ichAngreifer ? vV : vA;
      // Eigene Verluste genau (nur deine Einheiten)
      const ids = k.teile.map((b) => b.id);
      const r = S.aufbauhilfeRechnung(s, ich, ids);
      const wE = wertVon(eigene), wF = wertVon(fremde);
      const robGes = rob.metall + rob.kristall;
      // Ergebnis [Lesart wie beim Kommandanten]: Angreifer gewinnt, wenn er Roboter kapert oder der Gegner mehr verliert
      const sw = Object.values(sieger);
      const angrSieg = sw.length ? sw.includes('angreifer') : (robGes > 0 || wertVon(vV) > wertVon(vA));
      const gewonnen = ichAngreifer ? angrSieg : !angrSieg;
      const laufend = !ende && s.flotten.some((f) => k.teile.some((b) => (b.flottenIds || []).includes(f.id)) && f.status !== 'rueckflug');
      const urteil = laufend ? ['laeuft', 'Kampf läuft noch'] : gewonnen ? ['sieg', ichAngreifer ? 'Sieg' : 'Abgewehrt'] : ['niederlage', ichAngreifer ? 'Niederlage' : robGes ? 'Roboter verloren' : 'Niederlage'];
      // Dein Ertrag als Kacheln
      const ertrag = [];
      if (ichAngreifer) ertrag.push(`<div class="ertrag ${meineBeute.metall + meineBeute.kristall ? 'gold' : 'leer'}">${ic('roboter')}<b>${zahl(meineBeute.metall + meineBeute.kristall)}</b><small>Roboter erbeutet</small></div>`);
      else ertrag.push(`<div class="ertrag ${robGes ? 'schlecht' : 'gut'}">${ic('roboter')}<b>${robGes ? '−' + zahl(robGes) : '0'}</b><small>${k.ziel === ich ? 'Roboter verloren' : 'Roboter des Ziels verloren'}</small></div>`);
      if (!ichAngreifer || tr.metall + tr.kristall) ertrag.push(`<div class="ertrag ${tr.metall + tr.kristall ? 'gut' : 'leer'}">${tic('bergungstechnologie')}<b>${zahl(tr.metall + tr.kristall)}</b><small>Trümmer geborgen${tr.metall + tr.kristall ? ` (${zahl(tr.metall)} M · ${zahl(tr.kristall)} K)` : verfallen ? ' · verfallen, Bergungstechnologie fehlt' : ''}</small></div>`);
      ertrag.push(`<div class="ertrag ${ehre ? 'ehre' : 'leer'}">${ic('ehre')}<b>+${zahl(ehre)}</b><small>Ehre</small></div>`);
      ertrag.push(`<div class="ertrag ${xp ? 'xp' : 'leer'}">${ic('t-kommandeur')}<b>+${zahl(xp)}</b><small>Erfahrung${ende ? '' : ' (am Ende)'}</small></div>`);
      const artHtml = artefakte.length ? artefakte.map(artefaktKachel).join('') : '';
      // Letzte Zeile: Aufbauhilfe [N Punkt 11]
      const antrag = (s.antraege || []).find((x) => x.spieler === ich && x.berichte.some((b) => ids.includes(b)));
      const st = { offen: 'wartet auf Freigabe', freigegeben: 'freigegeben', abgelehnt: 'abgelehnt', abgehoben: 'abgehoben', verzichtet: 'verzichtet' };
      const teilHtml = (e, name) => {
        const t = antrag && antrag[e];
        if (!t) return '';
        return `<span class="antragteil ${t.status}">${name}: <b>${zahl(t.betrag.metall)} M · ${zahl(t.betrag.kristall)} K</b> · ${st[t.status]}
          ${t.status === 'freigegeben' ? `<button data-a="abheben" data-w="${antrag.id}|${e}|1" class="vert mini">Abheben</button><button data-a="abheben" data-w="${antrag.id}|${e}|0" class="mini">Verzichten</button>` : ''}</span>`;
      };
      const letzte = r.wert.metall + r.wert.kristall > 0 && (r.galaxie || r.allianz) ? `<div class="letztezeile">${ic('kasse')}
          <div><b>Aufbauhilfe:</b> Deine Verluste ${zahl(r.wert.metall)} M · ${zahl(r.wert.kristall)} K (vor der Reparatur).
          Höchstens ${r.galaxie ? `<b>${zahl(r.galaxie.metall)} M · ${zahl(r.galaxie.kristall)} K</b> aus der Galaxiekasse (80 %)` : '<span class="leise">nichts aus der Galaxiekasse (die zahlt nur dem Angegriffenen)</span>'}${r.allianz ? ` und <b>${zahl(r.allianz.metall)} M · ${zahl(r.allianz.kristall)} K</b> aus der Allianzkasse ${esc(r.allianzName)} (20 %)` : ' · keine Allianz, also keine 20 % Allianzkasse'}.
          ${antrag ? `<div class="zeile">${teilHtml('galaxie', 'Galaxiekasse')} ${teilHtml('allianz', 'Allianzkasse')}</div>` : ''}</div>
          ${antrag ? '' : `<button data-a="kbeinreichen" data-w="${ids.join(',')}" class="an" ${laufend ? 'disabled title="Erst nach dem Kampf"' : ''}>Kampfbericht einreichen</button>`}</div>` : '';
      const teile = k.teile.slice().reverse().map((b) => `<h3>Tick ${b.tick} · ${PHASEN[b.phase]}</h3>${berichtTabelle(b)}`).join('');
      return `<div class="panel bericht kb-${urteil[0]}">
        <div class="kbkopf"><div class="urteil">${urteil[1]}</div><div><span class="etikett">${rolle} · Tick ${k.von}${k.bis !== k.von ? '–' + k.bis : ''} · ${k.teile.length} Kampfticks</span>
          <h2><span class="angr-text">${[...angreiferNamen].map(esc).join(', ')}</span> → <span class="vert-text">${esc(s.spieler[k.ziel] ? s.spieler[k.ziel].name : k.teile[0].zielName)}</span></h2></div></div>
        <div class="ertraege">${ertrag.join('')}${artHtml ? `<div class="ertrag art">${artHtml}<small>Artefakt gefunden!</small></div>` : ''}</div>
        <div class="kbseiten">
          <div><span class="etikett">Deine Seite verlor <b class="schlecht">${zahl(wE)}</b> Rohstoffwert</span>${einheitenKacheln(eigene, 'verlust')}</div>
          <div><span class="etikett">Gegner verlor <b>${zahl(wF)}</b> Rohstoffwert</span>${einheitenKacheln(fremde)}</div>
        </div>
        ${letzte}
        <div class="knopfreihe"><button data-a="kampfzeigen" data-w="${k.teile[k.teile.length - 1].id}">${ic('kampf')} Als Animation ansehen</button></div>
        <details><summary>Einzelne Ticks (${k.teile.length})</summary>${teile}</details></div>`;
    }).join('');
  }

  function rechnerSeite() {
    const eingaben = (seite) => C.REIHENFOLGE.map((t) => {
      if (seite === 'a' && E[t].geschuetz) return '';
      return `<tr><td>${E[t].name} <span class="leise">${E[t].art} (GN ${E[t].gn})</span></td>
        <td><input type="number" id="kr_${seite}_${t}" min="0" value="${rechner[seite][t] || 0}"></td></tr>`;
    }).join('');
    const erg = rechner.ergebnis;
    let ergHtml = '';
    if (erg) {
      ergHtml = `<div class="panel"><h2>Ergebnis (${PHASEN[erg.phase]})</h2>
        <p>Verluste Angreifer: <b class="schlecht">${einheitenText(erg.verlusteAngreifer[0])}</b></p>
        <p>Verluste Verteidiger: <b class="schlecht">${einheitenText(erg.verlusteVerteidiger[0])}</b></p>
        ${erg.kaperInfo ? `<p>Gekapert: <b>${erg.gekapert.metall}</b> Metall- und <b>${erg.gekapert.kristall}</b> Kristall-Roboter
          <span class="leise">(Kaperschiffe nach Beschuss ${erg.kaperInfo.kaperschiffe}, Schutzschiffe ${erg.kaperInfo.schutzschiffe})</span></p>` : ''}</div>`;
    }
    return `<div class="panel"><h2>Kampfrechner: ein Kampftick</h2>
      <p class="leise">Zum Nachrechnen ohne laufendes Spiel. Beispiel aus GN: <button data-a="gnbeispiel">GN-Beispiel laden</button>
      (200 Odysseus + 1500 Autolykos gegen 2500 Achilles → 11 Odysseus und 491 Autolykos)</p>
      <div class="zeile">Phase <select id="krPhase">
        ${Object.entries(PHASEN).map(([k, v]) => `<option value="${k}" ${rechner.phase === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        Roboter des Verteidigers je Sorte <input type="number" id="krRob" value="${rechner.roboter}">
        <button data-a="rechnen">Rechnen</button> <button data-a="rechnerleer">Leeren</button></div></div>
      ${ergHtml}
      <div class="raster"><div class="panel"><h2>Angreifer</h2><table>${eingaben('a')}</table></div>
      <div class="panel"><h2>Verteidiger</h2><table>${eingaben('v')}</table></div></div>`;
  }

  function hilfeSeite() {
    return `<div class="panel"><h2>So spielst du den Prototyp</h2>
      <ol class="schritte">
        <li><b>Zeit laufen lassen.</b> Oben ▶ startet die Zeit, ⏸ hält sie an. „+1 Std“ und „+1 Tag“ spulen vor. Ein Tick sind 15 Minuten Spielzeit.</li>
        <li><b>Aufbauen.</b> Unter „Konstruktion“ baust du Gebäude (Minen bringen Rohstoffe), unter „Forschung“ schaltest du Neues frei. Je eines läuft gleichzeitig. Die Übersicht zeigt dir unter „Was als Nächstes?“ passende Vorschläge.</li>
        <li><b>Bergbauroboter kaufen.</b> Sobald „Extraktoren“ frei sind, kaufst du in der Übersicht Metall- oder Kristallroboter. Jeder bringt ${C.ERTRAG_JE_ROBOTER} je Tick. Sie sind die Beute im Spiel.</li>
        <li><b>Einheiten bauen.</b> Geschütze verteidigen deinen Planeten, Schiffe verteidigen im Orbit und fliegen mit der Flotte.</li>
        <li><b>Angreifen und Verteidigen.</b> Mit der Marineakademie klickst du auf der Galaxiekarte einen Planeten an und dann auf „Angreifen“ oder „Verteidigen“: Schiffe wählen, Ankunft und Kampfvorschau sehen, losschicken. Laufende Angriffe stehen rechts gebündelt als Wellen, ein Klick auf „Mitfliegen“ oder „Mitverteidigen“ reicht. Autolykos (Kaperschiffe) kapern Roboter, Patroklos (Schutzschiffe) halten je eines davon ab.</li>
        <li><b>Alle Seiten spielen.</b> Oben bei 👤 wechselst du den Spieler. So greifst du mit einem an und verteidigst mit dem anderen.</li>
        <li><b>Schnell testen.</b> Unter „Testwerkzeuge“ schaltest du alles frei und schenkst dir Rohstoffe oder Einheiten.</li>
      </ol></div>
      <div class="panel"><h2>Begriffe</h2><dl class="begriffe">
        <dt>Tick</dt><dd>Spielzeit-Schritt von 15 Minuten. Jeden Tick kommen Rohstoffe, Bauten werden fertig, Flotten fliegen.</dd>
        <dt>Bergbauroboter</dt><dd>Bringen Rohstoffe und sind die Beute. Die ersten ${C.GESCHUETZTE_ROBOTER} sind vor Kapern geschützt.</dd>
        <dt>Ehre</dt><dd>Kampfwährung. Gibt es für Abschüsse und abgewehrte Angriffe. Ab ${zahl(C.EHRE_AB_ROBOTER)} Robotern kostet jeder weitere Roboter auch Ehre.</dd>
        <dt>Feuerverteilung</dt><dd>Jede Einheit schießt auf bestimmte Ziele. Sind mehrere Zieltypen da, teilt sie ihr Feuer auf. Fahre unter „Einheiten“ mit der Maus über eine Einheit.</dd>
        <dt>Vorfeuer</dt><dd>Die Verteidiger schießen zuerst: manche Geschütze bis 3 Ticks vor Ankunft, die Flotte 1 Tick vorher mit 10 %.</dd>
        <dt>Kapern</dt><dd>Kaperschiffe, die den Kampf überleben, nehmen je einen Roboter mit, solange sie die Schutzschiffe überzählen.</dd>
        <dt>Platzhalter</dt><dd>Zahl, die noch nicht entschieden ist. Siehe „Werte“.</dd>
      </dl></div>`;
  }

  function testSeite() {
    const p = s.spieler[ich];
    const galOpt = s.galaxien.filter((g) => !g.weg).map((g) => `<option value="${g.id}">${esc(g.name)} (Troja: ${g.troja})</option>`).join('');
    const SZ = window.SZENARIEN;
    const gruppen = SZ ? [...new Set(SZ.SZENARIEN.map((x) => x.gruppe))] : [];
    const situationen = SZ ? `<div class="panel abschnitt"><h2>Situationen auf Klick</h2>
      <p class="leise">Ein Klick erzeugt die Lage im laufenden Spiel. Danach mit „Zeit vorspulen“ ansehen, was passiert. <span class="platz">Lesart</span></p>
      ${gruppen.map((g) => `<h3>${esc(g)}</h3><div class="sz-raster">${SZ.SZENARIEN.filter((x) => x.gruppe === g).map((x) => `<button data-a="szenario" data-w="${x.key}" class="sz-knopf"><b>${esc(x.name)}</b><small>${esc(x.text)}</small></button>`).join('')}</div>`).join('')}
      <h3>Zeit vorspulen</h3>
      <div class="zeile"><button data-a="ticks" data-w="1">+1 Tick</button><button data-a="ticks" data-w="10">+10 Ticks</button><button data-a="ticks" data-w="100">+100 Ticks</button></div></div>` : '';
    return `${situationen}<div class="panel"><h2>Testwerkzeuge</h2><p class="leise">Nur zum Ausprobieren. Im echten Spiel gibt es das nicht.</p>
      <h3>Technik für ${esc(p.name)}</h3>
      <div class="zeile"><button data-a="freischalten">Alle Gebäude und Forschungen sofort fertig</button>
        <span class="leise">(zweite Flotte dann offensiv)</span></div>
      <h3>Rohstoffe für ${esc(p.name)}</h3>
      <div class="zeile"><button data-a="ehregeben">+1.000 Ehre</button></div>
      <div class="zeile"><button data-a="kassetest" title="Nur zum Testen der Galaxiegebäude">Galaxie- und Allianzkasse +1 Mio Metall und Kristall</button></div>
      <div class="zeile"><button data-a="geben" data-w="100000">+100.000 Metall und Kristall</button>
        <button data-a="geben" data-w="1000000">+1 Mio.</button><button data-a="geben" data-w="10000000">+10 Mio.</button></div>
      <h3>Einheiten sofort fertig (ohne Kosten)</h3>
      <div class="zeile"><select id="tEinheit">${C.REIHENFOLGE.filter((t) => !E[t].nurGalaxie).map((t) => `<option value="${t}">${E[t].name}</option>`).join('')}</select>
        <input type="number" id="tAnz" value="100"><button data-a="geschenk">Hinzufügen</button></div>
      <h3>Bergbauroboter setzen</h3>
      <div class="zeile">Metall <input type="number" id="tRobM" value="${p.roboter.metall}"> Kristall <input type="number" id="tRobK" value="${p.roboter.kristall}">
        <button data-a="robsetzen">Setzen</button></div>
      <h3>Troja (Raumbasis) einer Galaxie</h3>
      <p class="leise">Troja wird von Galaxie oder Allianz aus der Kasse gebaut. Kassen und Steuern sind noch nicht im Prototyp, darum hier von Hand.</p>
      <div class="zeile"><select id="tGal">${galOpt}</select> Anzahl <input type="number" id="tTroja" value="1"><button data-a="troja">Setzen</button></div>
      <h3>Weitere Testspieler</h3>
      <div class="zeile"><button data-a="neuerspieler" data-w="0">+1 Testspieler</button><button data-a="neuerspieler" data-w="1">+1 NPC</button>
        <button data-a="testangriffe" title="Nur zum Testen: NPC-Gruppen greifen gemeinsam an (im echten Spiel nie)">${s.testAngriffe ? 'Bot-Angriffe: AN (aus)' : 'Bot-Angriffe einschalten'}</button>
        <button data-a="testwelle" title="Sofort eine gemeinsame Angriffswelle von Bots starten">Bot-Angriffswelle jetzt</button>
        <button data-a="testkom" title="Nur zum Testen: dieser Spieler ist immer Kommandant seiner Galaxie">${s.testKommandant === ich ? 'Testschalter Kommandant: AN (aus)' : 'Diesen Spieler immer zum Kommandanten machen'}</button>
        <button data-a="allescans" title="Nur zum Testen: alle Scanarten auf einmal, ohne die oder-Wahl">Alle Scanarten freischalten</button>
        <button data-a="auffuellen" title="Jede Galaxie bekommt NPCs, bis sie ${C.GALAXIE_MAX_SPIELER} Mitglieder hat">Alle Galaxien mit NPCs auffüllen</button>
        <button data-a="neuegalaxie" title="Eine neue Galaxie voller NPCs anlegen">+1 Galaxie voller NPCs</button></div>
    </div>`;
  }

  function werteSeite() {
    const z = (k, quelle, text) => `<tr><td>${text}</td><td class="z">${typeof C[k] === 'number' ? C[k].toLocaleString('de-DE', { maximumFractionDigits: 4 }) : esc(JSON.stringify(C[k]))}</td>
      <td>${quelle === 'P' ? '<span class="platz">Platzhalter</span>' : quelle}</td></tr>`;
    return `<div class="panel"><h2>Werte im Prototyp</h2>
      <p class="leise">Alle Zahlen stehen in <code>spiel/config.js</code>. „Platzhalter“ heißt: noch nicht entschieden, nur damit es läuft.</p>
      <table><tr><th>Wert</th><th class="z">Zahl</th><th>Quelle</th></tr>
      ${z('START_METALL', 'P', 'Start-Metall')}${z('START_KRISTALL', 'P', 'Start-Kristall')}
      ${z('START_ROBOTER_METALL', 'P', 'Start-Roboter Metall')}${z('START_ROBOTER_KRISTALL', 'P', 'Start-Roboter Kristall')}
      ${z('ERTRAG_JE_ROBOTER', 'GN', 'Ertrag je Roboter je Tick')}
      ${z('ROBOTER_GRUNDPREIS', 'P', 'Roboter-Grundpreis (Metall)')}${z('ROBOTER_GLOBAL_FAKTOR', 'P', 'Aufschlag je Roboter im globalen Durchschnitt')}
      ${z('ROBOTER_EIGEN_PROZENT', 'P', 'Jeder eigene Roboter teurer um (%)')}${z('NEULING_RABATT_PROZENT', 'P', 'Neulingsrabatt (%)')}
      ${z('NEULING_DAUER_TICKS', 'P', 'Neuling für (Ticks)')}
      ${z('KAPER_PROZENT_JE_TICK', 'P', 'Gekaperte Roboter je Kampftick (%) – Nuter: etwa 2 bis 5')}
      ${z('GESCHUETZTE_ROBOTER', 'Nuter', 'Geschützte Roboter insgesamt (nie kaperbar)')}
      ${z('GALAXIE_MAX_SPIELER', 'Nuter', 'Spieler je Galaxie')}
      ${z('FLUG_ANGRIFF', 'GN', 'Flugzeit Angriff (Ticks)')}${z('OP_ANGRIFF', 'N', 'Kampfticks im Ziel (höchstens)')}
      ${z('FLUG_VERT_GALAXIE', 'GN', 'Flugzeit Verteidigung Galaxie (Ticks)')}${z('FLUG_VERT_SONST', 'GN', 'Flugzeit Verteidigung sonst (Ticks)')}
      ${z('NPC_BAU_INTERVALL', 'P', 'NPCs bauen alle (Ticks)')}
      ${z('BERGUNG_OPFER', 'GN', 'Bergung für das Opfer (Anteil)')}
      ${z('EHRE_AB_ROBOTER', 'Nuter', 'Ehre nötig ab so vielen eigenen Robotern')}
      ${z('EHRE_JE_ROBOTER', 'P', 'Ehre je Roboter über der Grenze')}
      ${z('EHRE_JE_ZERSTOERT', 'P', 'Ehre je Rohstoff Wert zerstörter Gegner')}
      ${z('EHRE_ERFOLGREICHE_VERTEIDIGUNG', 'P', 'Ehre je abgewehrtem Angriff')}
      </table>
      <h3>Minen</h3><p class="leise">Koloniezentrum 500, Mine 1.000, Zweite Mine 2.000, Tiefe Mine 4.000, Automatische Mine 10.000 je Tick und Sorte.
        Quelle: GN-Gebäudebeschreibungen (nicht aus deinem Material, noch nicht bestätigt).</p>
      <h3>Gebäude und Forschungen</h3><p class="leise">Kosten und Dauer: Platzhalter nach Stufe im Baum
        (${zahl(window.TECH.KOSTEN_STUFE.metall)} × ${window.TECH.KOSTEN_STUFE.faktor} je Stufe, ${window.TECH.KOSTEN_STUFE.ticksJeStufe} Ticks je Stufe).</p>
      <h3>Einheiten</h3><p class="leise">Kampfwerte und Feuerverteilung: GN. Kosten und Bauzeiten: Platzhalter
        (außer Hektor = 8.000 und Autolykos = 2.500 Punkte laut GN; die Aufteilung auf Metall und Kristall ist Platzhalter).</p></div>`;
  }

  function neuSeite() {
    return `<div class="panel"><h2>Neues Spiel</h2><p class="warn">Der aktuelle Spielstand wird gelöscht.</p>
      <table><tr><td>Testspieler (von dir steuerbar)</td><td><input type="number" id="nTest" value="4" min="1"></td></tr>
      <tr><td>Galaxien</td><td><input type="number" id="nGal" value="5" min="1"></td></tr>
      <tr><td>Jede Galaxie mit NPCs auffüllen auf <span class="leise">(0 = aus, höchstens ${C.GALAXIE_MAX_SPIELER})</span></td><td><input type="number" id="nFuell" value="${C.GALAXIE_MAX_SPIELER}" min="0" max="${C.GALAXIE_MAX_SPIELER}"> Mitglieder</td></tr>
      <tr><td>Zusätzliche NPCs, zufällig verteilt</td><td><input type="number" id="nNpc" value="0" min="0"></td></tr>
      <tr><td>Testspieler 1 ist immer Kommandant seiner Galaxie <span class="leise">(nur zum Testen, die Wahl läuft trotzdem mit)</span></td><td><input type="checkbox" id="nKom" checked></td></tr>
      <tr><td>Bots greifen in Gruppen gemeinsam an <span class="leise">(nur zum Testen; im echten Spiel greifen NPCs nie an)</span></td><td><input type="checkbox" id="nAngr" checked></td></tr>
      <tr><td>NPCs dürfen sofort alle Einheiten bauen <span class="leise">(nur zum Testen; GN: erst, wenn ein Spieler sie gebaut hat)</span></td><td><input type="checkbox" id="nAlle" checked></td></tr></table>
      <p class="leise klein">Aufgefüllte NPCs starten mit einem zufälligen Vorsprung von ${C.NPC_VORSPRUNG_TAGE[0]} bis ${C.NPC_VORSPRUNG_TAGE[1]} Tagen Einkommen, damit es große und kleine Ziele gibt. <span class="platz">Platzhalter</span></p>
      <p><button data-a="neustart">Neues Spiel starten</button></p></div>`;
  }

  // ---------------- Zeichnen ----------------
  function zeichne(behalten = true) {
    // Eingaben merken, damit der laufende Tick sie nicht löscht
    const merk = {};
    document.querySelectorAll('main input, main select, main textarea, #chat input, #chat select').forEach((el) => { if (el.id && behalten) merk[el.id] = el.value; });
    const fokus = document.activeElement && document.activeElement.id;
    if (!s.spieler[ich]) ich = Object.keys(s.spieler)[0];
    gesehenSetzen(reiter);
    if (reiter === 'taktik') reiter = 'meinegalaxie'; // [N] Taktikschirm ist jetzt Teil der Übersicht
    document.getElementById('kopf').innerHTML = kopf();
    document.getElementById('reiter').innerHTML = menue();
    const seiten = { allianz: allianzSeite, allianzforum: () => { forumBereich = 'allianz'; return forumSeite(); }, gebaeude: gebaeudeSeite, taktik: meineGalaxie, ranglisten: ranglistenSeite, kommandeur: kommandeurSeite, bonusgalaxien: bonusSeite, hilfe: hilfeSeite, planet, konstruktion: () => techSeite('gebaeude'), forschung: () => techSeite('forschung'), techbaum: techbaumSeite, einsatzplaner: planerSeite, sabotage: sabotageSeite, expeditionen: expeditionSeite, entwicklung: entwicklungSeite, meinegalaxie: meineGalaxie, aufklaerung: aufklaerungSeite, briefe: briefeSeite, verwaltung: verwaltungSeite, forum: () => { forumBereich = 'galaxie'; return forumSeite(); }, bauen, flotte, galaxien, berichte, kampf: kampfSeite, rechner: rechnerSeite, test: testSeite, werte: werteSeite, neu: neuSeite };
    // Jeder Bereich bekommt seinen eigenen Kopf mit Symbol und Farbe
    const KOEPFE = {
      allianz: ['allianz', '#C9B8F5', 'Allianz', 'Bis zu 6 Galaxien, eigene Chefs, Kasse und Gebäude'],
      allianzforum: ['forum', '#C9B8F5', 'Allianzforum', 'Nur für Mitglieder der Allianz (braucht das Komplexe Kommunikationsnetzwerk)'],
      gebaeude: ['t-station', '#A8E0C8', 'Galaxiegebäude & Kasse', 'Gebaut aus der Galaxiekasse, schalten Spalten in der Übersicht frei'],
      ranglisten: ['punkte', '#9FDDF5', 'Ranglisten', 'Allianzen, Galaxien und Spieler im Vergleich'],
      kommandeur: ['t-kommandeur', '#4CC9F0', 'Flottenkommandant', 'Sammelt Erfahrung in Kämpfen. Je Level ein Fähigkeitspunkt, für alles reicht es nicht'],
      bonusgalaxien: ['t-flagge', '#F5C542', 'Bonusgalaxien', 'Tauchen zufällig auf. Wer sie hält, bekommt mit seiner ganzen Galaxie einen Bonus'],
      verwaltung: ['wahl', '#E8E3B0', 'Galaxie verwalten', 'Kommandant wählen, Steuer, Name und Bild, Umzug, Kasse und Galaxiegebäude'],
      forum: ['forum', '#4CC9F0', 'Galaxieforum', 'Absprachen in deiner Galaxie: schreiben, antworten, lesen'],
      briefe: ['brief', '#E8E3B0', 'Nachrichtenfach', 'Briefe, Kampfberichte Tick für Tick und Abschlussberichte'],
      konstruktion: ['bau', '#A8E0C8', 'Konstruktion', 'Gebäude bauen, eins nach dem anderen'],
      forschung: ['forschung', '#A8E0C8', 'Forschung', 'Neue Technik freischalten'],
      techbaum: ['t-labor', '#A8E0C8', 'Technologiebaum', 'Alle Gebäude, Forschungen und Einheiten mit ihren Abhängigkeiten'],
      expeditionen: ['galaxie', '#4CC9F0', 'Expeditionen', 'Durch das Sternentor: Teams holen Schiffe, Fundorte für alle sichtbar'],
      sabotage: ['alarm', '#9FDDF5', 'Sabotage', 'Agenten gegen Spieler, Galaxien und Allianzen, und was gerade gegen dich läuft'],
      einsatzplaner: ['uhr', '#4CC9F0', 'Einsatzplaner', 'Gemeinsame Angriffe und Verteidigungen: ein Ziel, eine Ankunft, jeder sieht, wann er losfliegen muss'],
      entwicklung: ['punkte', '#A8E0C8', 'Entwicklung', 'Alles, was du über die Zeit sammelst: Punkte, Rang, Rohstoffe, Kämpfe, Beute'],
      bauen: ['u-hektor', '#A8E0C8', 'Einheiten bauen', 'Geschütze schützen deinen Planeten, Schiffe fliegen los'],
      flotte: ['flotte', '#FF9F43', 'Flottenübersicht', 'Alle deine Schiffe auf einen Blick: zu Hause, unterwegs und was auf dich zufliegt'],
      berichte: ['kampf', '#FF6B6B', 'Kampfberichte', 'Jeder Kampf mit Bilanz, Einzelheiten aufklappbar'],
      rechner: ['kampf', '#FF6B6B', 'Kampfrechner', 'Einen Kampftick durchrechnen'],
      galaxien: ['galaxie', '#9AA8C4', 'Alle Galaxien', 'Liste zum Nachschlagen'],
      test: ['werkzeug', '#9AA8C4', 'Testwerkzeuge', 'Nur zum Ausprobieren, nicht im echten Spiel'],
      werte: ['werkzeug', '#9AA8C4', 'Werte', 'Alle Zahlen des Prototyps mit Herkunft'],
      neu: ['werkzeug', '#9AA8C4', 'Neues Spiel', 'Neuen Spielstand anlegen'],
      hilfe: ['werkzeug', '#9AA8C4', 'Hilfe', 'So funktioniert das Spiel'],
    };
    const tb = document.getElementById('tbaum'); const tbScroll = tb ? [tb.scrollLeft, tb.scrollTop] : null;
    const kk = KOEPFE[reiter];
    document.getElementById('inhalt').innerHTML = kk ? `<div class="bereich" style="--farbe:${kk[1]}">${bereichKopf(kk[0], kk[2], kk[3])}<div class="bereich-inhalt">${seiten[reiter]()}</div></div>` : seiten[reiter]();
    const tb2 = document.getElementById('tbaum'); if (tb2 && tbScroll) { tb2.scrollLeft = tbScroll[0]; tb2.scrollTop = tbScroll[1]; }
    zeichneChat();
    for (const [id, v] of Object.entries(merk)) { const el = document.getElementById(id); if (el) el.value = v; }
    if (fokus) { const el = document.getElementById(fokus); if (el) { el.focus(); if (el.tagName === 'TEXTAREA' || el.type === 'text') { const n = el.value.length; el.setSelectionRange(n, n); } } }
    zeigeRoboterPreis();
    zeigeFlottenInfo();
    document.querySelectorAll('[data-kosten]').forEach(zeigeBauKosten);
  }

  function zeigeBauKosten(el) {
    const t = el.dataset.kosten;
    const out = document.getElementById('bk_' + t);
    if (!out) return;
    const n = Math.max(0, Math.floor(Number(el.value) || 0));
    if (!n) { out.textContent = ''; return; }
    const p = s.spieler[ich];
    const m = n * E[t].kosten.metall, k = n * E[t].kosten.kristall;
    const fehlt = fehltText(p, m, k);
    out.innerHTML = '= ' + zahl(m) + ' Metall, ' + zahl(k) + ' Kristall' + (fehlt ? ' <span class="schlecht">' + fehlt + '</span>' : '');
  }

  function zeigeRoboterPreis() {
    const el = document.getElementById('robPreis');
    if (!el) return;
    const n = zahlWert('robAnz');
    const ehre = n > 0 ? S.roboterEhre(s, ich, n) : 0;
    el.textContent = n > 0 ? '= ' + zahl(S.roboterGesamtpreis(s, ich, Math.min(n, 5000))) + ' Metall' + (ehre ? ' + ' + zahl(ehre) + ' Ehre' : '') : '';
  }

  function leseRechner() {
    for (const seite of ['a', 'v']) {
      rechner[seite] = {};
      for (const t of C.REIHENFOLGE) { const n = zahlWert('kr_' + seite + '_' + t); if (n) rechner[seite][t] = n; }
    }
    rechner.phase = wert('krPhase') || 'voll';
    rechner.roboter = zahlWert('krRob');
  }

  // ---------------- Knöpfe ----------------
  const exBegleitung = () => { const e = {}; document.querySelectorAll('[data-exbegleit]').forEach((el) => { e[el.dataset.exbegleit] = Number(el.value) || 0; }); return e; };
  const AKTIONEN = {
    reiter: (w) => { reiter = w; zeichne(false); window.scrollTo(0, 0); },
    baumax: (t) => {
      const p = s.spieler[ich], e = E[t];
      const el = document.getElementById('bau_' + t);
      el.value = Math.floor(Math.min(p.metall / e.kosten.metall, p.kristall / e.kosten.kristall));
      zeigeBauKosten(el);
    },
    galblaettern: (w) => { const ids = s.galaxien.filter((g) => !g.weg).map((g) => g.id); const i = ids.indexOf(galAnsicht); galAnsicht = ids[(i + Number(w) + ids.length) % ids.length]; zeichne(false); },
    galspringen: () => { const n = zahlWert('galNr'); if (s.galaxien.some((g) => g.id === n && !g.weg)) { galAnsicht = n; zeichne(false); } else melde('Diese Galaxie gibt es nicht.'); },
    galeigene: () => { galAnsicht = s.spieler[ich].galaxie; galWahl = ich; zeichne(false); },
    galzeige: (w) => { galAnsicht = Number(w); reiter = 'meinegalaxie'; zeichne(false); },
    galwahl: (id) => { galWahl = id; zeichne(); },
    blurscan: (w) => blurScan(w),
    kassetest: () => versuche(() => { const g = S.galaxieVon(s, s.spieler[ich]); g.kasse = g.kasse || { metall: 0, kristall: 0 }; g.kasse.metall += 1e6; g.kasse.kristall += 1e6; const a = S.allianzVon(s, g); if (a) { a.kasse.metall += 1e6; a.kasse.kristall += 1e6; } }, 'Galaxie- und Allianzkasse +1 Mio (nur Test).'),
    scanhilfezu: () => { scanHilfe = null; zeichne(); },
    entwzeit: (w) => { entwZeit = w; zeichne(false); },
    techzeigen: (k) => { techWahl = k; reiter = 'techbaum'; zeichne(false); },
    scaneinfuegen: () => versuche(() => { const b = S.scanEinfuegen(s, ich, wert('scanEin')); galAnsicht = s.spieler[b.ziel].galaxie; galWahl = b.ziel; reiter = 'meinegalaxie'; }, 'Scan eingefügt.'),
    scanuebernehmen: (id) => versuche(() => { const b = S.scanEinfuegen(s, ich, id); galAnsicht = s.spieler[b.ziel].galaxie; galWahl = b.ziel; reiter = 'meinegalaxie'; }, 'Scan in deine Galaxieübersicht übernommen.'),
    kampfschritt: (w) => {
      const k = gewaehlterKampf(); if (!k) return;
      const n = k.teile.length;
      kampfAnsicht.schritt = w[0] === '+' || w[0] === '-' ? (kampfAnsicht.schritt + Number(w) + n) % n : Number(w);
      kampfAnsicht.spielt = false; zeichne();
    },
    schnell: (w) => { const [auftrag, ziel] = w.split('|'); schnell = { auftrag, ziel }; galWahl = ziel; galAnsicht = s.spieler[ziel].galaxie; if (reiter !== 'meinegalaxie') reiter = 'meinegalaxie'; zeichne(false); },
    schnellzu: () => { schnell = null; zeichne(false); },
    annahmereset: (ziel) => {
      delete annahmen[ziel]; vorschauHtml = ''; if (schnell) schnell.vorschau = '';
      const ab = document.getElementById('flAnnahme'); if (ab) ab.dataset.ziel = '';
      zeichne(false);
    },
    sftyp: (w) => { const [typ, x] = w.split('|'); const p = s.spieler[ich]; schnell.werte = schnell.werte || {}; for (const t of C.SCHIFFE) { const el = document.getElementById('sf_' + t); if (el) schnell.werte[t] = Number(el.value) || 0; } schnell.werte[typ] = x === '1' ? p.einheiten[typ] : 0; schnell.vorschau = ''; zeichne(false); },
    vrvorschlag: () => { const r = S.verteidigungsRechnung(s, ich, schnell.ziel); if (!r.vorschlag) return melde('Kein Vorschlag möglich.'); schnell.werte = {}; for (const t of C.SCHIFFE) if (s.spieler[ich].einheiten[t] > 0) schnell.werte[t] = Math.min(s.spieler[ich].einheiten[t], r.vorschlag[t] || 0); zeichne(false); },
    vrsenden: () => versuche(() => {
      const r = S.verteidigungsRechnung(s, ich, schnell.ziel);
      if (!r.vorschlag || !Object.keys(r.vorschlag).length) throw Object.assign(new Error('Kein Vorschlag zum Losschicken.'), { spielFehler: true });
      const einh = {}; for (const [t, n] of Object.entries(r.vorschlag)) einh[t] = Math.min(n, s.spieler[ich].einheiten[t] || 0);
      const f = S.sendeFlotte(s, ich, schnell.ziel, 'verteidigung', einh);
      schnell = null;
      melde('Verteidigung unterwegs: ' + einheitenText(einh) + '. Ankunft in ' + tickText(f.ankunft - s.tick) + '.', true);
    }),
    vrplanen: (id) => versuche(() => {
      const r = S.verteidigungsRechnung(s, ich, id);
      const ankunft = Math.max(s.tick + 1, (r.ankunft || s.tick + 2) - 1);
      S.planAnlegen(s, ich, { art: 'verteidigung', ziel: id, ankunft, bereich: 'galaxie:' + s.spieler[ich].galaxie, notiz: 'Angriff kommt Tick ' + r.ankunft + '. Bitte Verteidigung zusagen!' });
      schnell = null; reiter = 'einsatzplaner';
      melde('Verteidigungsplan angelegt: Ankunft 1 Tick vor dem Angriff. Alle in deiner Galaxie wurden benachrichtigt.', true);
    }),
    schnellmenge: (w) => { const p = s.spieler[ich]; schnell.werte = {}; for (const t of C.SCHIFFE) if (p.einheiten[t] > 0) schnell.werte[t] = Math.floor(p.einheiten[t] * Number(w)); schnell.vorschau = ''; zeichne(false); },
    schnellvorschau: () => {
      const einh = schnellEinheiten();
      if (!Object.values(einh).some((n) => n)) { melde('Wähle zuerst Schiffe aus.'); return; }
      try { schnell.vorschau = kurzVorschau(S.kampfVorschau(s, ich, schnell.ziel, einh, annahmeVon(schnell.ziel)), einh); } catch (e) { melde(e.message); return; }
      document.getElementById('sfVorschau').innerHTML = schnell.vorschau;
    },
    schnellsenden: () => versuche(() => {
      const einh = schnellEinheiten();
      const dauerT = schnell.auftrag === 'verteidigung' ? Math.round(Number(wert('sfDauer')) * 60 / C.TICK_MINUTEN) : undefined;
      const f = S.sendeFlotte(s, ich, schnell.ziel, schnell.auftrag, einh, false, dauerT);
      schnell = null;
      melde('Flotte unterwegs, Ankunft in ' + tickText(f.ankunft - s.tick) + ' (Tick ' + f.ankunft + ').', true);
    }),
    kampfspiel: () => { kampfAnsicht.spielt = !kampfAnsicht.spielt; zeichne(); },
    kampfzeigen: (bid) => { const k = kaempfeVon(ich).find((x) => x.teile.some((b) => b.id === bid)); kampfAnsicht.id = k ? k.teile[0].id : null; kampfAnsicht.schritt = k ? Math.max(0, k.teile.findIndex((b) => b.id === bid)) : 0; kampfAnsicht.spielt = true; reiter = 'kampf'; zeichne(false); window.scrollTo(0, 0); },
    galspieler: (id) => { galAnsicht = s.spieler[id].galaxie; galWahl = id; suchText = ''; reiter = 'meinegalaxie'; zeichne(false); },
    scanziel: (id) => { reiter = 'aufklaerung'; zeichne(false); const z = document.getElementById('scZiel'); if (z) z.value = id; },
    chatgal: () => { chatOffen = true; chatKanal = 'galaxie:' + s.spieler[ich].galaxie; zeichne(); const t = document.getElementById('chatText'); if (t) t.focus(); },
    allesschiffe: () => { for (const t of C.SCHIFFE) { const el = document.getElementById('fl_' + t); if (el) el.value = s.spieler[ich].einheiten[t]; } zeigeFlottenInfo(); },
    tempo: (w) => setzeTempo(Number(w)),
    ticks: (w) => ticks(Number(w)),
    roboter: () => versuche(() => { const p = S.kaufeRoboter(s, ich, wert('robSorte'), zahlWert('robAnz')); melde('Gekauft für ' + zahl(p) + ' Metall.', true); }),
    bau: (t) => {
      const n = zahlWert('bau_' + t);
      versuche(() => { S.baue(s, ich, t, n); document.getElementById('bau_' + t).value = 0; }, n + ' ' + E[t].name + ' in Auftrag, fertig in ' + tickText(E[t].bauzeit) + '.');
    },
    // [N] Alle / keine, auch je Schiffstyp (kleine Icons). Setzt Eingabefelder auf ihr Maximum oder 0.
    fuellen: (w) => { const i = w.lastIndexOf('|'); const sel = w.slice(0, i), an = w.slice(i + 1) === '1'; document.querySelectorAll(sel).forEach((el) => { if (el.tagName === 'INPUT') el.value = an ? (el.max || 0) : 0; }); if (sel.includes('fl_')) zeigeFlottenInfo(); },
    alle: (t) => { document.getElementById('fl_' + t).value = s.spieler[ich].einheiten[t]; zeigeFlottenInfo(); },
    vorschau: () => {
      const ziel = wert('flZiel');
      const einh = {};
      for (const t of C.SCHIFFE) einh[t] = zahlWert('fl_' + t);
      if (!Object.values(einh).some((n) => n)) { melde('Wähle zuerst Schiffe aus.'); return; }
      if (wert('flAuftrag') !== 'angriff') { melde('Die Vorschau gibt es für Angriffe.'); return; }
      try { vorschauHtml = vorschauText(S.kampfVorschau(s, ich, ziel, einh, annahmeVon(ziel)), ziel, einh); }
      catch (e) { melde(e.message); return; }
      document.getElementById('flVorschau').innerHTML = vorschauHtml;
    },
    senden: () => versuche(() => {
      const einh = {};
      for (const t of C.SCHIFFE) einh[t] = zahlWert('fl_' + t);
      const auftrag = wert('flAuftrag');
      const f = S.sendeFlotte(s, ich, wert('flZiel'), auftrag, einh, false, auftrag === 'verteidigung' ? dauerTicks() : undefined);
      document.querySelectorAll('input[id^="fl_"]').forEach((el) => { el.value = 0; });
      vorschauHtml = '';
      melde('Flotte unterwegs, Ankunft in ' + tickText(f.ankunft - s.tick) + ' (Tick ' + f.ankunft + ').', true);
    }),
    daumen: (w) => { const [id, nr, d] = w.split('|'); versuche(() => S.forumBewerten(s, ich, forumKey(), id, Number(nr), Number(d))); },
    waehlen: (id) => versuche(() => S.waehle(s, ich, id || null), id ? 'Stimme abgegeben für ' + s.spieler[id].name + '.' : 'Stimme zurückgezogen.'),
    sabart: (w) => { sabArt = w; zeichne(false); },
    sabotieren: () => { try { const r = S.sabotieren(s, ich, sabArt, wert('sabZiel'), wert('sabSorte')); speichern(); zeichne(); melde(r.erfolg ? 'Sabotage gelungen.' : 'Sabotage gescheitert, deine Agenten wurden entdeckt.', r.erfolg); } catch (e) { if (e.spielFehler) melde(e.message); else throw e; } },
    exteam: () => versuche(() => S.teamEinstellen(s, ich), 'Neues Team eingestellt.'),
    exstart: (w) => versuche(() => S.expeditionStarten(s, ich, w, exBegleitung()), 'Expedition gestartet.'),
    exfund: (w) => versuche(() => S.fundortAnfliegen(s, ich, w, exBegleitung()), 'Bergungsflotte gestartet.'),
    planneu: () => versuche(() => S.planAnlegen(s, ich, { art: wert('plArt'), ziel: wert('plZiel'), ankunft: s.tick + Math.max(1, Math.round(Number(wert('plStunden')) * 60 / C.TICK_MINUTEN)), bereich: wert('plBereich'), notiz: wert('plNotiz') }), 'Plan angelegt. Alle Mitglieder wurden benachrichtigt.'),
    planzusagen: (w) => versuche(() => { const e = {}; document.querySelectorAll(`[data-plan="${w}"]`).forEach((el) => { e[el.dataset.typ] = Number(el.value) || 0; }); S.planZusagen(s, ich, w, e, document.getElementById('plAuto_' + w).checked); }, 'Zugesagt.'),
    planabsagen: (w) => versuche(() => S.planAbsagen(s, ich, w), 'Abgesagt.'),
    planstarten: (w) => versuche(() => S.planStarten(s, ich, w), 'Flotte gestartet.'),
    planloeschen: (w) => versuche(() => S.planLoeschen(s, ich, w), 'Plan gelöscht.'),
    bqabholen: (w) => { try { const r = S.bauquestAbholen(s, ich, w || null); speichern(); zeichne(); melde('Abgeholt: ' + zahl(r.metall) + ' Metall und ' + zahl(r.kristall) + ' Kristall' + (r.ehre ? ' und ' + zahl(r.ehre) + ' Ehre' : '') + '.', true); } catch (e) { if (e.spielFehler) melde(e.message); else throw e; } },
    umzug: (w) => versuche(() => { const r = S.umziehen(s, ich, w); galAnsicht = r.galaxie; }, 'Umgezogen.'),
    galgestalten: () => versuche(() => S.galaxieGestalten(s, ich, wert('gName'), (document.querySelector('input[name=gBild]:checked') || {}).value || null), 'Galaxie gespeichert.'),
    steuer: () => versuche(() => { S.setzeSteuer(s, ich, zahlWert('gSteuerM'), 'metall'); S.setzeSteuer(s, ich, zahlWert('gSteuerK'), 'kristall'); }, 'Steuersätze gesetzt.'),
    galblocker: () => versuche(() => S.galaxieBaut(s, ich, 'blocker', zahlWert('gBlocker')), 'Scanblocker für alle gebaut.'),
    galtroja: () => versuche(() => S.galaxieBaut(s, ich, 'troja', zahlWert('gTroja')), 'Troja in Auftrag.'),
    ausschluss: (w) => { const [id, ja] = w.split('|'); versuche(() => { const r = S.stimmeAusschluss(s, ich, id, ja === '1'); if (r.ausgeschlossen) melde('Ausgeschlossen.', true); }); },
    inaktiv: (id) => versuche(() => S.setzeInaktiv(s, id, !s.spieler[id].inaktiv)),
    aufbau: (w) => versuche(() => S.baueAufklaerung(s, ich, w, zahlWert(w === 'verstaerker' ? 'aufV' : 'aufB')), (w === 'verstaerker' ? 'Scanverstärker' : 'Scanblocker') + ' gebaut.'),
    scanform: (t) => scanMachen(wert('scZiel'), t),
    scan: (w) => { const [ziel, t] = w.split('|'); scanMachen(ziel, t); },
    scanzeigen: (id) => { scanAnsicht = id; reiter = 'aufklaerung'; zeichne(false); const el = document.getElementById('scanBericht'); if (el) el.scrollIntoView(); },
    scanteilen: (id) => versuche(() => { S.chatSchreiben(s, ich, 'galaxie:' + s.spieler[ich].galaxie, 'Scan: [scan:' + id + ']'); chatOffen = true; chatKanal = 'galaxie:' + s.spieler[ich].galaxie; }, 'Im Galaxie-Chat geteilt.'),
    scankopieren: (id) => {
      const t = '[scan:' + id + ']';
      try { navigator.clipboard.writeText(t).then(() => melde('Link kopiert: ' + t + '. Füge ihn in Chat, Brief oder Forum ein.', true), () => melde('Bitte von Hand kopieren: ' + t)); }
      catch (e) { melde('Bitte von Hand kopieren: ' + t); }
    },
    briefliste: (w) => { briefAnsicht = w; if (w !== 'ausgang') briefFilter = w; briefWahl.clear(); zeichne(false); },
    allesgelesen: () => { for (const b of S.posteingang(s, ich)) b.gelesen = true; speichern(); zeichne(false); },
    briefoeffnen: (id) => { briefAnsicht = id; S.briefLesen(s, ich, id); speichern(); zeichne(false); },
    briefsenden: () => versuche(() => {
      S.sendeBrief(s, ich, wert('brAn'), wert('brBetreff'), wert('brText'));
      document.getElementById('brBetreff').value = ''; document.getElementById('brText').value = '';
    }, 'Brief gesendet.'),
    briefantwort: (id) => {
      const b = S.briefLesen(s, ich, id);
      document.getElementById('brAn').value = b.von;
      document.getElementById('brBetreff').value = b.betreff.startsWith('Re: ') ? b.betreff : 'Re: ' + b.betreff;
      const t = document.getElementById('brText'); t.focus();
    },
    briefloeschen: (id) => versuche(() => { S.briefLoeschen(s, ich, id); briefWahl.delete(id); if (briefAnsicht === id) briefAnsicht = briefFilter; }, 'Gelöscht.'),
    briefspeichern: (id) => versuche(() => { const b = (s.briefe || []).find((x) => x.id === id); const jetzt = b && (b.an === ich ? b.gespeichert : b.ausgangGespeichert); S.briefSpeichern(s, ich, id, !jetzt); melde(jetzt ? 'Aus dem Logbuch genommen.' : 'Gespeichert. Steht jetzt unter „Gespeichert“.', true); }),
    briefwahlspeichern: () => versuche(() => { for (const id of briefWahl) S.briefSpeichern(s, ich, id, true); melde(briefWahl.size + ' gespeichert.', true); briefWahl.clear(); }),
    briefwahlloeschen: () => versuche(() => { const n = S.briefeLoeschen(s, ich, [...briefWahl]); const ueber = briefWahl.size - n; briefWahl.clear(); melde(n + ' gelöscht.' + (ueber ? ' ' + ueber + ' gespeicherte übersprungen.' : ''), true); }),
    briefgelesenloeschen: (k) => versuche(() => {
      const ein = S.posteingang(s, ich);
      const ids = (k === 'ausgang' ? S.postausgang(s, ich) : ein.filter((b) => b.gelesen && (k === 'alle' || S.briefKategorie(b) === k))).map((b) => b.id);
      const n = S.briefeLoeschen(s, ich, ids); melde(n + ' gelöscht. Gespeicherte bleiben.', true);
    }),
    schreiben: (id) => { reiter = 'briefe'; briefAnsicht = briefFilter; zeichne(false); document.getElementById('brAn').value = id; document.getElementById('brBetreff').focus(); },
    blockieren: () => versuche(() => S.blockieren(s, ich, wert('blWen'), true), 'Blockiert.'),
    freigeben: (id) => versuche(() => S.blockieren(s, ich, id, false), 'Freigegeben.'),
    chatauf: () => { chatOffen = !chatOffen; zeichne(); if (chatOffen) document.getElementById('chatText').focus(); },
    chatkanal: (k) => { chatKanal = k; zeichne(); },
    chatprivat: (id) => { chatOffen = true; chatKanal = S.privatKanal(ich, id); zeichne(); document.getElementById('chatText').focus(); },
    chatneu: () => { chatKanal = S.privatKanal(ich, wert('chatMit')); zeichne(); document.getElementById('chatText').focus(); },
    chatsenden: () => versuche(() => { S.chatSchreiben(s, ich, chatKanal, wert('chatText')); document.getElementById('chatText').value = ''; }),
    menueklapp: () => { menueZustand.offen = !menueZustand.offen; menueMerken(); zeichne(); },
    menuegruppe: (b) => { menueZustand.offen = true; menueZustand.auf[b] = !menueZustand.auf[b]; menueMerken(); zeichne(); },
    forumoeffnen: (id) => { forumThema = id; zeichne(false); window.scrollTo(0, 0); },
    forumliste: () => { forumThema = null; zeichne(false); },
    forumneu: () => versuche(() => {
      const t = S.forumThema(s, ich, forumKey(), wert('foTitel'), wert('foText'));
      document.getElementById('foTitel').value = ''; document.getElementById('foText').value = '';
      forumThema = t.id;
    }, 'Thema eröffnet.'),
    forumantwort: (id) => versuche(() => {
      S.forumAntwort(s, ich, forumKey(), id, wert('foAntwort'));
      document.getElementById('foAntwort').value = '';
    }, 'Antwort gesendet.'),
    vormerken: (k) => versuche(() => S.vormerken(s, ich, k), 'Vorgemerkt: ' + T[k].name + '.'),
    techwahl: (k) => { techWahl = techWahl === k ? null : k; zeichne(); },
    wegvormerken: (k) => versuche(() => {
      const p = s.spieler[ich];
      const liste = [...vorgaenger(k), k].filter((x) => T[x].art !== 'einheit' && !['fertig', 'laeuft', 'geplant'].includes(S.techStatus(p, x)));
      for (const x of liste) S.vormerken(s, ich, x);
    }, 'Vorgemerkt: der ganze Weg zu ' + T[k].name + '.'),
    ausschlange: (k) => versuche(() => S.ausSchlange(s, ich, k), 'Aus der Warteschlange entfernt.'),
    tech: (k) => versuche(() => S.starteTech(s, ich, k), 'Gestartet: ' + T[k].name + ', fertig in ' + tickText(T[k].dauer) + '.'),
    abbruch: (slot) => versuche(() => { const q = S.brichAb(s, ich, slot); melde('Abgebrochen, ' + Math.round(q * 100) + ' % der Kosten zurück.', true); }),
    verteidigen: (id) => AKTIONEN.schnell('verteidigung|' + id),
    postenbau: (pid) => versuche(() => { const n = S.postenBauen(s, ich, pid, wert('pbTyp_' + pid), zahlWert('pbAnz_' + pid)); melde(n + ' ' + E[wert('pbTyp_' + pid)].name + ' am Posten gebaut.', true); }),
    vertreter: (id) => versuche(() => { const ja = S.ernenneVertreter(s, ich, id); melde(s.spieler[id].name + (ja ? ' ist jetzt Vertreter.' : ' ist kein Vertreter mehr.'), true); }),
    allianzgruenden: () => versuche(() => { const r = S.allianzGruendenStimme(s, ich, wert('alName'), wert('alTag')); melde(r.ergebnis === 'gegruendet' ? 'Allianz gegründet.' : 'Abgestimmt: ' + r.ja + ' von ' + r.noetig + ' Ja.', true); }),
    allianzstimme: () => versuche(() => { const v = S.galaxieVon(s, s.spieler[ich]).allianzAntrag; const r = v.art === 'gruenden' ? S.allianzGruendenStimme(s, ich, v.name, v.tag) : S.beitrittStimme(s, ich, v.allianz); melde(r.ergebnis === 'offen' ? 'Stimme gezählt.' : r.ergebnis === 'gegruendet' ? 'Allianz gegründet.' : 'Beigetreten.', true); }),
    beitritt: (aid) => versuche(() => { const r = S.beitrittStimme(s, ich, aid); melde(r.ergebnis === 'beigetreten' ? 'Deine Galaxie ist beigetreten.' : 'Abgestimmt: ' + r.ja + ' von ' + r.noetig + ' Ja.', true); }),
    allianzeinladen: () => versuche(() => S.allianzEinladen(s, ich, wert('alEinl')), 'Einladung geschickt.'),
    allianzwaehlen: () => versuche(() => S.allianzWaehlen(s, ich, wert('alWahl')), 'Stimme abgegeben.'),
    allianzvertreter: () => versuche(() => { const ja = S.allianzVertreter(s, ich, wert('alVertr')); melde(ja ? 'Vertreter ernannt.' : 'Vertreter abberufen.', true); }),
    allianzsteuer: () => versuche(() => S.allianzSteuer(s, ich, zahlWert('alSteuer')), 'Allianzsteuer gesetzt.'),
    algebaeude: (k) => versuche(() => S.allianzGebaeudeBauen(s, ich, k), 'Bau gestartet: ' + C.ALLIANZ_GEBAEUDE[k].name + '.'),
    galgebaeude: (k) => versuche(() => S.galaxieGebaeudeBauen(s, ich, k), 'Bau gestartet: ' + C.GALAXIE_GEBAEUDE[k].name + '.'),
    allianzrundbrief: () => versuche(() => { const n = S.allianzRundbrief(s, ich, wert('alRbBetreff'), wert('alRbText')); melde('An ' + n + ' Mitglieder geschickt.', true); }),
    rangwahl: (w) => { rangAnsicht = w; zeichne(false); },
    allianzinfo: (id) => { allianzInfoId = id; zeichne(false); window.scrollTo(0, 0); },
    allianzinfozu: () => { allianzInfoId = null; zeichne(false); },
    allianzpraes: () => versuche(() => S.allianzPraesentation(s, ich, { motto: wert('alMotto'), beschreibung: wert('alBeschr'), homepage: wert('alHome'), rekrutierung: document.getElementById('alRekr').checked }), 'Präsentation gespeichert.'),
    alscanner: () => versuche(() => S.allianzScannerErnennen(s, ich, wert('alScWer'), wert('alScRicht')), 'Scanner ernannt.'),
    alscannerweg: (id) => versuche(() => S.allianzScannerEntfernen(s, ich, id), 'Scanner abberufen, seine SV sind wieder verfügbar.'),
    alsvbau: () => versuche(() => { const n = S.allianzSVBauen(s, ich, zahlWert('alSvN')); melde('Gebaut. Verfügbar: ' + n + ' SV.', true); }),
    alsvtransfer: (w) => versuche(() => { const n = S.allianzSVVerteilen(s, ich, wert('alSvWer'), zahlWert('alSvAnz'), w === '1'); melde('Erledigt. Der Scanner hat jetzt ' + n + ' Allianz-SV.', true); }),
    foaendern: (w) => { forumEdit = w || ''; zeichne(false); const el = document.getElementById('foEdit'); if (el) el.focus(); },
    foaendernok: (w) => versuche(() => { const [tid, nr] = w.split('|'); S.forumAendern(s, ich, forumKey(), tid, Number(nr), wert('foEdit')); forumEdit = ''; }, 'Geändert.'),
    foloeschen: (w) => versuche(() => { const [tid, nr] = w.split('|'); S.forumLoeschen(s, ich, forumKey(), tid, Number(nr)); if (!S.forum(s, ich, forumKey()).some((x) => x.id === tid)) forumThema = null; }, 'Gelöscht.'),
    fothemaweg: (tid) => versuche(() => { S.forumThemaLoeschen(s, ich, forumKey(), tid); forumThema = null; }, 'Thema gelöscht.'),
    fologbuch: (w) => versuche(() => { const [tid, nr] = w.split('|'); S.forumLogbuch(s, ich, forumKey(), tid, Number(nr)); }, 'Ins Logbuch übernommen (Postfach, Gespeichert).'),
    taktikliste: (id) => { taktikOffen = taktikOffen === id ? null : id; zeichne(false); },
    galrundbrief: (w) => versuche(() => { const n = S.galaxieRundbrief(s, ich, wert('gRbBetreff' + (w || '')), wert('gRbText' + (w || ''))); melde('An ' + n + ' Mitglieder geschickt.', true); }),
    kassenchef: (e) => versuche(() => S.kassenchefErnennen(s, ich, e, wert(e === 'galaxie' ? 'gKasse' : 'alKasse') || null), 'Kassenchef gesetzt.'),
    antrag: (w) => { const [id, e, ja] = w.split('|'); versuche(() => S.antragEntscheiden(s, ich, id, e, ja === '1'), ja === '1' ? 'Freigegeben.' : 'Abgelehnt.'); },
    kbeinreichen: (w) => versuche(() => S.kbEinreichen(s, ich, w.split(',')), 'Eingereicht. Die Kassenchefs entscheiden.'),
    abheben: (w) => { const [id, e, ja] = w.split('|'); versuche(() => { const n = S.antragAbheben(s, ich, id, e, ja === '1'); melde(ja === '1' ? zahl(n) + ' Rohstoffe abgehoben.' : 'Verzichtet.', true); }); },
    lernen: (w) => versuche(() => { const [z, k] = w.split('.'); const n = S.faehigkeitLernen(s, ich, z, k); melde(C.KOMMANDEUR_ZWEIGE[z].faehigkeiten[k].name + ' jetzt Stufe ' + n + '.', true); }),
    bonusneu: () => versuche(() => { const id = S.seltenErscheinen(s); melde(s.spieler[id].name.replace('Posten ', '') + ' ist aufgetaucht.', true); }),
    freischalten: () => versuche(() => S.allesFreischalten(s, ich), 'Alles freigeschaltet.'),
    rueckruf: (id) => versuche(() => S.rueckruf(s, ich, id), 'Flotte kehrt um.'),
    zielwahl: (id) => AKTIONEN.schnell('angriff|' + id),
    werden: (id) => { ich = id; forumThema = null; zeichne(false); },
    dossier: (id) => { dossierId = id; zeichne(false); },
    dossierzu: () => { dossierId = null; zeichne(false); },
    gnbeispiel: () => { rechner = { a: { odysseus: 200, autolykos: 1500 }, v: { achilles: 2500 }, phase: 'voll', roboter: 0, ergebnis: null }; zeichneRechner(); },
    rechnerleer: () => { rechner = { a: {}, v: {}, phase: 'voll', roboter: 1000, ergebnis: null }; zeichneRechner(); },
    rechnen: () => {
      leseRechner();
      rechner.ergebnis = K.kampftick(C, { phase: rechner.phase, angreifer: [{ id: 'a', einheiten: rechner.a }], verteidiger: [{ id: 'v', einheiten: rechner.v }], roboter: { metall: rechner.roboter, kristall: rechner.roboter } });
      zeichneRechner();
    },
    ehregeben: () => versuche(() => { s.spieler[ich].ehre = (s.spieler[ich].ehre || 0) + 1000; }),
    geben: (w) => versuche(() => { s.spieler[ich].metall += Number(w); s.spieler[ich].kristall += Number(w); }),
    geschenk: () => versuche(() => { s.spieler[ich].einheiten[wert('tEinheit')] += zahlWert('tAnz'); }, 'Hinzugefügt.'),
    robsetzen: () => versuche(() => { s.spieler[ich].roboter = { metall: zahlWert('tRobM'), kristall: zahlWert('tRobK') }; }, 'Gesetzt.'),
    troja: () => versuche(() => { s.galaxien.find((g) => g.id === Number(wert('tGal'))).troja = zahlWert('tTroja'); }, 'Troja gesetzt.'),
    allescans: () => versuche(() => { const p = s.spieler[ich]; for (const k of ['sektorscan', 'einheitenscan', 'geschuetzscan', 'militaerscan', 'erw_militaerscan', 'nachrichtenscan', 'erw_nachrichtenscan', 'stoerfelder']) p.tech[k] = true; }, 'Alle Scanarten frei (nur Test).'),
    testangriffe: () => versuche(() => { s.testAngriffe = !s.testAngriffe; }, 'Testschalter geändert.'),
    testwelle: () => versuche(() => { const w = S.testAngriffsWelle(s); if (!w) { const e = new Error('Keine passende Gruppe oder kein Ziel gefunden.'); e.spielFehler = true; throw e; } melde(w.flotten.length + ' Bots greifen gemeinsam ' + s.spieler[w.ziel].name + ' an.', true); }),
    testkom: () => versuche(() => S.setzeTestKommandant(s, s.testKommandant === ich ? null : ich), 'Testschalter geändert.'),
    auffuellen: () => versuche(() => { const n = S.auffuellen(s, C.GALAXIE_MAX_SPIELER); melde(n ? n + ' NPCs angelegt.' : 'Alle Galaxien sind schon voll.', true); }),
    neuegalaxie: () => versuche(() => {
      const nr = Math.max(...s.galaxien.filter((g) => !g.selten).map((g) => g.id)) + 1;
      s.galaxien.push({ id: nr, name: 'Galaxie ' + nr, troja: 0 });
      const n = S.auffuellen(s, C.GALAXIE_MAX_SPIELER);
      melde('Galaxie ' + nr + ' mit ' + n + ' NPCs angelegt.', true);
    }),
    neuerspieler: (w) => versuche(() => {
      const anzahl = Object.values(s.spieler).filter((p) => p.npc === (w === '1')).length + 1;
      S.neuerSpieler(s, (w === '1' ? 'NPC ' : 'Testspieler ') + anzahl, w === '1');
    }, 'Spieler angelegt.'),
    neustart: () => {
      s = S.neuesSpiel({ testspieler: Math.max(1, zahlWert('nTest')), npcs: zahlWert('nNpc'), galaxien: Math.max(1, zahlWert('nGal')), seed: Date.now(),
        auffuellen: zahlWert('nFuell'), npcAlleEinheiten: document.getElementById('nAlle').checked, testKommandant: document.getElementById('nKom').checked, testAngriffe: document.getElementById('nAngr').checked });
      ich = Object.values(s.spieler).find((p) => !p.npc).id;
      reiter = 'meinegalaxie';
      speichern();
      zeichne(false);
      melde('Neues Spiel gestartet.', true);
    },
  };

  function scanMachen(ziel, t) {
    try {
      const b = S.scanne(s, ich, ziel, t);
      scanAnsicht = b.id;
      reiter = 'aufklaerung';
      speichern();
      zeichne(false);
      melde(b.erfolg ? S.SCANS[t].name + ' fertig, Genauigkeit ' + Math.round(b.genauigkeit * 100) + ' %.' : 'Scan gescheitert: zu viele Blocker.', b.erfolg);
      const el = document.getElementById('scanBericht'); if (el) el.scrollIntoView();
    } catch (e) { if (e.spielFehler) melde(e.message); else { console.error(e); melde('Interner Fehler: ' + e.message); } }
  }

  // Der Rechner soll seine Eingaben aus "rechner" zeigen, nicht die gemerkten.
  function zeichneRechner() {
    (document.querySelector('#inhalt .bereich-inhalt') || document.getElementById('inhalt')).innerHTML = rechnerSeite();
  }

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (b && AKTIONEN[b.dataset.a]) { ev.preventDefault(); if (s.spieler[ich]) s.spieler[ich].zuletztAktiv = s.tick; AKTIONEN[b.dataset.a](b.dataset.w); }
  });
  // Tooltip mit Pixelbild, Stärken und Zielen für Einheiten (data-einheit)
  function tippHtml(ty) {
    const e = E[ty];
    const ziele = (e.ziele || []).map(([z, w, a]) => `<li>${E[z].name}: ${a} % des Feuers, ${String(w).replace('.', ',')} Abschüsse je Einheit</li>`).join('');
    const feinde = C.REIHENFOLGE.filter((t2) => (E[t2].ziele || []).some(([z]) => z === ty)).map((t2) => E[t2].name);
    return `<div class="tk"><svg><use href="#u-${ty}"/></svg><div><b>${e.name}</b><br><span class="leise">${e.art}${e.geschuetz ? ' · Geschütz' : ' · Schiff'}</span><br>${zahl(e.kosten.metall)} M · ${zahl(e.kosten.kristall)} K</div></div>
      ${ziele ? `<div style="margin-top:6px"><b style="font-size:12px">Schießt auf</b><ul>${ziele}</ul></div>` : '<p class="leise">Schießt nicht.</p>'}
      ${feinde.length ? `<div class="leise">Wird beschossen von: ${feinde.join(', ')}</div>` : ''}
      ${e.vorfeuer ? `<div class="leise">Vorfeuer: ${e.vorfeuer.map((v) => Math.round(v * 100) + ' %').join(' / ')} (3/2/1 Tick vorher)</div>` : ''}`;
  }
  // Entwicklung: Fadenkreuz und Tooltip am nächsten Tick
  document.addEventListener('mousemove', (ev) => {
    const svg = ev.target.closest && ev.target.closest('svg.vdiag');
    document.querySelectorAll('svg.vdiag .vhover:not([hidden])').forEach((g) => { if (g.ownerSVGElement !== svg) { g.setAttribute('hidden', ''); const tp = g.closest('.vkarte').querySelector('.vtipp'); tp.hidden = true; } });
    if (!svg) return;
    const pts = JSON.parse(svg.dataset.punkte);
    const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const mx = (ev.clientX - r.left) / r.width * vb.width;
    let best = pts[0]; for (const q of pts) if (Math.abs(q[0] - mx) < Math.abs(best[0] - mx)) best = q;
    const g = svg.querySelector('.vhover'); g.removeAttribute('hidden');
    g.querySelector('line').setAttribute('x1', best[0]); g.querySelector('line').setAttribute('x2', best[0]);
    g.querySelector('circle').setAttribute('cx', best[0]); g.querySelector('circle').setAttribute('cy', best[1]);
    const tp = svg.closest('.vkarte').querySelector('.vtipp');
    tp.innerHTML = `<b>${zahl(Math.round(best[3]))}</b><span>${spielzeit(best[2])}</span>${best[4] ? `<span>${esc(best[4])}</span>` : ''}`;
    tp.hidden = false;
    const kr = svg.closest('.vkarte').getBoundingClientRect();
    const px = r.left - kr.left + best[0] / vb.width * r.width, py = r.top - kr.top + best[1] / vb.height * r.height;
    tp.style.left = Math.min(kr.width - 170, Math.max(4, px + 10)) + 'px'; tp.style.top = Math.max(4, py - 54) + 'px';
  });
  document.addEventListener('mouseover', (ev) => {
    const el = ev.target.closest && ev.target.closest('[data-einheit]');
    let tipp = document.getElementById('tipp');
    if (!el) { if (tipp) tipp.hidden = true; return; }
    if (!tipp) { tipp = document.createElement('div'); tipp.id = 'tipp'; document.body.appendChild(tipp); }
    tipp.innerHTML = tippHtml(el.dataset.einheit);
    tipp.hidden = false;
    const r = el.getBoundingClientRect();
    tipp.style.left = Math.min(window.innerWidth - 300, r.right + 8) + 'px';
    tipp.style.top = Math.max(8, Math.min(window.innerHeight - tipp.offsetHeight - 8, r.top)) + 'px';
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.id === 'kampfWahl') { kampfAnsicht.id = ev.target.value; kampfAnsicht.schritt = 0; kampfAnsicht.spielt = true; zeichne(false); }
    if (ev.target.id === 'ichwahl') { ich = ev.target.value; forumThema = null; briefWahl.clear(); zeichne(false); }
    if (ev.target.dataset.briefwahl) { if (ev.target.checked) briefWahl.add(ev.target.dataset.briefwahl); else briefWahl.delete(ev.target.dataset.briefwahl); zeichne(false); }
    if (ev.target.dataset.briefalle) { const ids = [...document.querySelectorAll('[data-briefwahl]')].map((x) => x.dataset.briefwahl); for (const id of ids) { if (ev.target.checked) briefWahl.add(id); else briefWahl.delete(id); } zeichne(false); }
    if (ev.target.dataset.flotte) { zeigeFlottenInfo(); vorschauLeeren(); }
  });
  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'robAnz') zeigeRoboterPreis();
    if (ev.target.dataset.annahme) {
      annahmeLesen(ev.target.dataset.pre, ev.target.dataset.annahme);
      if (schnell) { schnell.vorschau = ''; const vb = document.getElementById('sfVorschau'); if (vb) vb.innerHTML = ''; }
      vorschauLeeren();
      const sm = ev.target.closest('details.annahme')?.querySelector('summary .leise'); if (sm) sm.textContent = 'selbst eingetragen';
    }
    if (ev.target.id === 'aufSchaetz') {
      aufSchaetzung = Number(ev.target.value) || 0;
      const V = s.spieler[ich].verstaerker || 0, gen = V > 0 ? Math.max(0, (V - aufSchaetzung) / V) : 0;
      document.getElementById('aufSchaetzWert').textContent = zahl(aufSchaetzung);
      const z = document.querySelector('.genau-zahl'); z.textContent = V ? Math.round(gen * 100) + ' %' : '–'; z.classList.toggle('schlecht', !(V && gen > 0));
      document.querySelector('.genau-balken i').style.width = Math.round(gen * 100) + '%';
    }
    if (ev.target.id === 'galSuche') { suchText = ev.target.value; zeichne(false); const el = document.getElementById('galSuche'); el.focus(); el.setSelectionRange(suchText.length, suchText.length); }
    if (ev.target.dataset.kosten) zeigeBauKosten(ev.target);
    if (ev.target.id === 'flDauer') ev.target.dataset.selbst = '1';
    if (ev.target.dataset.schnell && schnell) { schnell.werte = schnell.werte || {}; schnell.werte[ev.target.id.slice(3)] = zahlWert(ev.target.id); schnell.vorschau = ''; const vb = document.getElementById('sfVorschau'); if (vb) vb.innerHTML = ''; }
    if (ev.target.id === 'sfDauer' && schnell) schnell.dauer = Math.round(Number(ev.target.value) * 60 / C.TICK_MINUTEN);
    if (ev.target.dataset.flotte) { zeigeFlottenInfo(); vorschauLeeren(); }
  });
  // Enter im Zahlenfeld löst den Knopf daneben aus
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || ev.target.tagName !== 'INPUT') return;
    if (ev.target.id === 'chatText') { AKTIONEN.chatsenden(); document.getElementById('chatText').focus(); return; }
    const knopf = ev.target.closest('.zeile, td')?.querySelector('button[data-a="bau"], button[data-a="roboter"], button[data-a="galspringen"]');
    if (knopf) knopf.click();
  });

  // ---------------- Startwahl [N] ----------------
  function startwahl(beimLaden) {
    let el = document.getElementById('startwahl');
    if (!el) { el = document.createElement('div'); el.id = 'startwahl'; document.body.appendChild(el); }
    const weiter = beimLaden ? gespeichert : { tick: s.tick };
    el.hidden = false;
    el.innerHTML = `<div class="startkarte"><h1>[SPIELNAME]</h1><p class="leise">Wie möchtest du spielen?</p>
      ${weiter ? `<button data-a="startweiter" class="startknopf weiter">${ic('zurueck')}<span><b>Weiter</b><small>Dein Spielstand: Tick ${weiter.tick}, ${spielzeit(weiter.tick)}</small></span></button>` : ''}
      <button data-a="startneu" data-w="vorne" class="startknopf">${ic('planet')}<span><b>Neues Spiel von vorne</b><small>Du startest bei null. NPCs füllen die Galaxien, keine Testangriffe, keine Allianz.</small></span></button>
      <button data-a="startneu" data-w="laufend" class="startknopf">${ic('kampf')}<span><b>Voll laufendes Spiel</b><small>Die Runde läuft schon ${window.SIMULATION.SIM.VORLAUF_TAGE} Tage: alle haben gebaut, geforscht, gekämpft und geschrieben. Die anderen Testspieler spielen weiter, NPCs greifen in Wellen an, du bist Kommandant.</small></span></button>
      <p class="leise klein">„Neu starten“ oben in der Testleiste bringt dich jederzeit hierher. Der alte Stand wird dabei überschrieben.</p></div>`;
  }
  AKTIONEN.szenario = (key) => { let text = ''; versuche(() => { text = window.SZENARIEN.ausloesen(s, ich, key); }); if (text) melde(text, true); };
  AKTIONEN.startwahl = () => startwahl(false);
  AKTIONEN.startweiter = () => { document.getElementById('startwahl').hidden = true; };
  AKTIONEN.startneu = (art) => {
    // Der Vorlauf dauert etwa eine Sekunde: erst Hinweis zeigen, dann rechnen.
    const karte = document.querySelector('#startwahl .startkarte');
    if (art === 'laufend' && karte && !karte.dataset.rechnet) {
      karte.dataset.rechnet = '1';
      karte.insertAdjacentHTML('beforeend', '<p class="start-rechnet">Die Runde wird simuliert …</p>');
      setTimeout(() => { try { AKTIONEN.startneu(art); } finally { if (karte) delete karte.dataset.rechnet; } }, 30);
      return;
    }
    s = START[art]();
    ich = Object.values(s.spieler).find((p) => !p.npc).id;
    reiter = art === 'vorne' ? 'planet' : 'meinegalaxie';
    galAnsicht = null; forumThema = null; scanAnsicht = null; briefAnsicht = 'alle'; schnell = null; chatOffen = false;
    // Erst schließen und speichern, dann zeichnen: so startet das Spiel auch, wenn beim Zeichnen etwas schiefgeht.
    document.getElementById('startwahl').hidden = true;
    speichern();
    zeichne(false);
    melde(art === 'vorne' ? 'Neues Spiel von vorne gestartet.' : 'Die Runde läuft schon ' + Math.round(s.tick / 96) + ' Tage. Viel Spaß!', true);
  };

  // Beim Laden: ein alter Spielstand, der nicht mehr passt, darf den Start nicht blockieren.
  try { zeichne(); speichern(); } catch (e) {
    console.error(e);
    s = START.laufend(); ich = Object.values(s.spieler).find((p) => !p.npc).id; reiter = 'meinegalaxie';
    try { zeichne(false); } catch (e2) { console.error(e2); }
  }
  startwahl(true);
})();
