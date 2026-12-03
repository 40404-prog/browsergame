/* Spieloberfläche im Browser. Keine Spielregeln hier, nur Anzeige und Knöpfe. */
(function () {
  const C = window.CONFIG, S = window.SPIEL, K = window.KAMPF, E = C.EINHEITEN, T = window.TECH.BAUM;
  const SPEICHER = 'browsergame-prototyp-stand';

  let s = laden();
  if (!s || s.version !== 2) s = S.neuesSpiel({ seed: Date.now() });
  let ich = Object.values(s.spieler).find((p) => !p.npc).id;
  let reiter = 'planet';
  let tempo = 0;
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
    for (let i = 0; i < n; i++) S.tick(s);
    speichern();
    zeichne();
  }
  function setzeTempo(sek) {
    tempo = sek;
    clearInterval(uhr);
    if (sek > 0) uhr = setInterval(() => ticks(1), sek * 1000);
    zeichne();
  }

  // ---------------- Kopf und Reiter ----------------
  function kopf() {
    const p = s.spieler[ich];
    const optionen = Object.values(s.spieler).map((q) =>
      `<option value="${q.id}" ${q.id === ich ? 'selected' : ''}>${esc(q.name)}${q.npc ? ' (NPC)' : ''} – G${q.galaxie}</option>`).join('');
    const tempoKnoepfe = C.TICK_SEKUNDEN_ECHT.map((t) =>
      `<button data-a="tempo" data-w="${t}" class="${t === tempo ? 'an' : ''}">${t === 0 ? 'Pause' : '1 Tick / ' + t + ' s'}</button>`).join('');
    return `<span class="titel">Prototyp</span>
      <span>Tick <b>${s.tick}</b> <span class="leise">(${spielzeit(s.tick)})</span></span>
      <span class="zeile">${tempoKnoepfe}
        <button data-a="ticks" data-w="1">+1 Tick</button>
        <button data-a="ticks" data-w="10">+10</button>
        <button data-a="ticks" data-w="96">+1 Tag</button></span>
      <span class="zeile">Du spielst als <select id="ichwahl">${optionen}</select></span>
      <span>Metall <b>${zahl(p.metall)}</b> · Kristall <b>${zahl(p.kristall)}</b> · Ehre <b>${zahl(p.ehre || 0)}</b> · Roboter <b>${p.roboter.metall}</b>/<b>${p.roboter.kristall}</b> · Punkte <b>${zahl(S.punkte(s, ich))}</b></span>`;
  }
  const REITER = [
    ['planet', 'Planet'], ['konstruktion', 'Konstruktion'], ['forschung', 'Forschung'], ['bauen', 'Einheiten'], ['flotte', 'Flotte'],
    ['meinegalaxie', 'Meine Galaxie'], ['galaxien', 'Alle Galaxien'],
    ['berichte', 'Kampfberichte'], ['rechner', 'Kampfrechner'], ['test', 'Testwerkzeuge'], ['werte', 'Werte'], ['neu', 'Neues Spiel'],
  ];

  // ---------------- Seiten ----------------
  function planet() {
    const p = s.spieler[ich];
    const ek = S.einkommen(p);
    const preis1 = S.roboterPreis(s, ich);
    const gebaeude = Object.keys(T).filter((k) => T[k].art === 'gebaeude' && p.tech[k]).map((k) => T[k].name);
    const forschungen = Object.keys(T).filter((k) => T[k].art === 'forschung' && p.tech[k]).length;
    const forschungenAlle = Object.keys(T).filter((k) => T[k].art === 'forschung' && !T[k].aus).length;
    const lauf = (slot, wort) => {
      const a = p[slot];
      return a ? `${wort}: <b>${T[a.key].name}</b>, fertig Tick ${a.fertig} (noch ${a.fertig - s.tick})` : `${wort}: <span class="leise">keine</span>`;
    };
    const einh = (liste) => liste.filter((t) => p.einheiten[t]).map((t) => `<tr><td>${E[t].name} <span class="leise">${E[t].art}</span></td><td class="z">${zahl(p.einheiten[t])}</td></tr>`).join('')
      || '<tr><td class="leise">keine</td></tr>';
    const imBau = p.bau.map((b) => `${b.anzahl} ${E[b.typ].name} (Tick ${b.fertig})`).join(', ') || 'nichts';
    const fl = s.flotten.filter((f) => f.besitzer === ich).map((f) => {
      const st = f.status === 'hinflug' ? 'Hinflug, Ankunft Tick ' + f.ankunft : f.status === 'im_ziel' ? 'im Ziel bis Tick ' + f.opEnde : 'Rückflug, zurück Tick ' + f.rueckkehr;
      return `<tr><td class="${f.auftrag === 'angriff' ? 'schlecht' : 'gut'}">${f.auftrag === 'angriff' ? 'Angriff' : 'Verteidigung'}</td><td>${esc(s.spieler[f.ziel].name)}</td><td>${einheitenText(f.einheiten)}</td><td>${st}</td></tr>`;
    }).join('');
    const eingehend = s.flotten.filter((f) => f.ziel === ich && f.status !== 'rueckflug').map((f) =>
      `<tr><td class="${f.auftrag === 'angriff' ? 'schlecht' : 'gut'}">${f.auftrag === 'angriff' ? 'Angriff' : 'Verteidigung'}</td><td>${esc(s.spieler[f.besitzer].name)}</td><td>${f.status === 'im_ziel' ? 'im Orbit bis Tick ' + f.opEnde : 'Ankunft Tick ' + f.ankunft + ' (noch ' + (f.ankunft - s.tick) + ')'}</td></tr>`).join('');
    const nachr = p.nachrichten.slice(0, 15).map((n) => `<tr><td class="leise">${n.tick}</td><td>${esc(n.text)}</td></tr>`).join('')
      || '<tr><td class="leise">Noch keine Nachrichten.</td></tr>';
    const g = S.galaxieVon(s, p);
    return `<div class="raster">
      <div class="panel"><h2>${esc(p.name)} <span class="leise">· Koordinate ${p.galaxie}:${p.platz} · ${esc(g.name)}</span></h2>
        <table>
          <tr><td>Metall</td><td class="z"><b>${zahl(p.metall)}</b></td></tr>
          <tr><td>Kristall</td><td class="z"><b>${zahl(p.kristall)}</b></td></tr>
          <tr><td>Ehre <span class="leise">(Kampfwährung)</span></td><td class="z"><b>${zahl(p.ehre || 0)}</b></td></tr>
          <tr><td>Punkte</td><td class="z">${zahl(S.punkte(s, ich))}</td></tr>
          <tr><td>Macht (Wert der Flotte)</td><td class="z">${zahl(S.macht(s, ich))}</td></tr>
        </table></div>
      <div class="panel"><h2>Produktion je Tick</h2>
        <table><tr><th></th><th class="z">Metall</th><th class="z">Kristall</th></tr>
          <tr><td>Minen <span class="leise">(${esc(ek.metall.mineName)} / ${esc(ek.kristall.mineName)})</span></td><td class="z">${zahl(ek.metall.mine)}</td><td class="z">${zahl(ek.kristall.mine)}</td></tr>
          <tr><td>Bergbauroboter <span class="leise">(${p.roboter.metall} / ${p.roboter.kristall} × ${C.ERTRAG_JE_ROBOTER})</span></td><td class="z">${zahl(ek.metall.roboter)}</td><td class="z">${zahl(ek.kristall.roboter)}</td></tr>
          <tr><td>Galaxiesteuer <span class="leise">(noch nicht im Prototyp)</span></td><td class="z">− ${zahl(ek.metall.steuer)}</td><td class="z">− ${zahl(ek.kristall.steuer)}</td></tr>
          <tr><th>Summe</th><th class="z">${zahl(ek.metall.summe)}</th><th class="z">${zahl(ek.kristall.summe)}</th></tr>
          <tr><td class="leise">Pro Tag (96 Ticks)</td><td class="z leise">${zahl(ek.metall.summe * 96)}</td><td class="z leise">${zahl(ek.kristall.summe * 96)}</td></tr>
        </table></div>
      <div class="panel"><h2>Bergbauroboter</h2>
        <p>Metall-Roboter: <b>${p.roboter.metall}</b> · Kristall-Roboter: <b>${p.roboter.kristall}</b></p>
        ${S.erfuellt(p, 'extraktoren') ? `<p>Nächster Roboter kostet <b>${zahl(preis1)}</b> Metall <span class="platz">Platzhalter-Formel</span>
          ${S.istNeuling(s, p) ? '<span class="gut"> · Neulingsrabatt aktiv</span>' : ''}</p>
        <div class="zeile">
          <input type="number" id="robAnz" min="1" value="1">
          <select id="robSorte"><option value="metall">Metall</option><option value="kristall">Kristall</option></select>
          <button data-a="roboter">Kaufen</button> <span class="leise" id="robPreis"></span></div>
        <p class="leise">Ab ${zahl(C.EHRE_AB_ROBOTER)} Robotern kostet jeder weitere zusätzlich ${C.EHRE_JE_ROBOTER} Ehre <span class="platz">Platzhalter</span>.
          Globaler Durchschnitt: ${S.globalerDurchschnitt(s).toFixed(1)} Roboter je Spieler.</p>`
        : '<p class="leise">Kaufen erst, wenn Extraktoren frei sind (Bergbaulaser und Observatorium).</p>'}</div>
      <div class="panel"><h2>Konstruktion und Forschung</h2>
        <p>${lauf('konstruktion', 'Konstruktion')}</p><p>${lauf('forschung', 'Forschung')}</p>
        <p>Gebäude (${gebaeude.length}): ${gebaeude.join(', ')}</p>
        <p class="leise">Forschungen: ${forschungen} von ${forschungenAlle}</p></div>
      <div class="panel"><h2>Geschütze</h2><table>${einh(C.GESCHUETZE)}</table></div>
      <div class="panel"><h2>Schiffe im Orbit</h2><table>${einh(C.SCHIFFE)}</table>
        <p class="leise">Im Bau: ${imBau}</p></div>
      <div class="panel"><h2>Flotten unterwegs</h2>${fl ? `<div class="overflow"><table>${fl}</table></div>` : '<p class="leise">Keine.</p>'}</div>
      <div class="panel"><h2>Anflüge auf dich</h2>${eingehend ? `<table>${eingehend}</table>` : '<p class="leise">Keine.</p>'}</div>
      <div class="panel"><h2>Nachrichten</h2><table>${nachr}</table></div>
    </div>`;
  }

  const STATUS = { fertig: ['fertig', 'gut'], laeuft: ['läuft', 'warn'], moeglich: ['möglich', ''], gesperrt: ['gesperrt', 'leise'], ausgeschlossen: ['ausgeschlossen (oder)', 'leise'], aus: ['nicht im Spiel', 'leise'], frei: ['frei', 'gut'] };

  function techSeite(art) {
    const p = s.spieler[ich];
    const slot = art === 'forschung' ? 'forschung' : 'konstruktion';
    const keys = Object.keys(T).filter((k) => T[k].art === art);
    const reihen = (filter) => keys.filter((k) => filter(S.techStatus(p, k))).map((k) => {
      const b = T[k];
      const st = S.techStatus(p, k);
      const [txt, cls] = STATUS[st];
      const braucht = b.braucht.map((x) => `<span class="${S.erfuellt(p, x) ? 'gut' : 'schlecht'}">${T[x].name}</span>`).join(', ') || '–';
      const knopf = st === 'moeglich' ? `<button data-a="tech" data-w="${k}">${art === 'forschung' ? 'Erforschen' : 'Bauen'}</button>`
        : st === 'laeuft' ? `<button data-a="abbruch" data-w="${slot}">Abbrechen</button>` : '';
      return `<tr><td><b>${b.name}</b>${b.oder ? ' <span class="warn">oder</span>' : ''}<br><span class="leise">${esc(b.wirkung || 'noch ohne Wirkung im Prototyp')}</span></td>
        <td class="${cls}">${txt}${st === 'laeuft' ? '<br>Tick ' + p[slot].fertig : ''}</td>
        <td class="z">${zahl(b.kosten.metall)} / ${zahl(b.kosten.kristall)}</td><td class="z">${b.dauer}</td><td>${braucht}</td><td>${knopf}</td></tr>`;
    }).join('');
    const kopfz = '<tr><th>Name</th><th>Status</th><th class="z">Metall / Kristall <span class="platz">Platzhalter</span></th><th class="z">Ticks <span class="platz">Platzhalter</span></th><th>Braucht <span class="leise">(GN-Baum)</span></th><th></th></tr>';
    const offen = reihen((st) => st === 'moeglich' || st === 'laeuft');
    const fertig = reihen((st) => st === 'fertig');
    const zu = reihen((st) => st === 'gesperrt' || st === 'ausgeschlossen' || st === 'aus');
    return `<div class="panel"><h2>${art === 'forschung' ? 'Forschung' : 'Konstruktion'}</h2>
      <p class="leise">Gleichzeitig läuft eine Konstruktion und eine Forschung. Abbruch: nicht Verbautes zurück plus 20 % des Verbauten (GN).
      Die Verbindungen stammen aus dem GN-Technologiebaum, Kosten und Zeiten sind Platzhalter.</p>
      <h3>Jetzt möglich</h3><div class="overflow"><table>${kopfz}${offen || '<tr><td class="leise">nichts</td></tr>'}</table></div>
      <h3>Noch gesperrt</h3><div class="overflow"><table>${kopfz}${zu || '<tr><td class="leise">nichts</td></tr>'}</table></div>
      <h3>Fertig</h3><div class="overflow"><table>${kopfz}${fertig || '<tr><td class="leise">nichts</td></tr>'}</table></div></div>`;
  }

  function meineGalaxie() {
    const p = s.spieler[ich];
    const g = S.galaxieVon(s, p);
    const liste = S.mitglieder(s, g.id).sort((a, b) => S.punkte(s, b.id) - S.punkte(s, a.id));
    const zeilen = liste.map((q, i) => {
      const angr = s.flotten.filter((f) => f.ziel === q.id && f.auftrag === 'angriff' && f.status !== 'rueckflug').length;
      return `<tr class="${q.id === ich ? 'ich' : ''}"><td>${g.id}:${q.platz}</td><td class="z">${i + 1}</td><td>${esc(q.name)}${q.npc ? ' <span class="leise">(NPC)</span>' : ''}</td>
        <td class="z">${zahl(S.punkte(s, q.id))}</td><td class="z">${q.roboter.metall + q.roboter.kristall}</td><td class="z">${zahl(S.macht(s, q.id))}</td>
        <td>${angr ? `<span class="schlecht">${angr} Angriff(e)</span>` : ''}</td>
        <td>${q.id !== ich ? `<button data-a="verteidigen" data-w="${q.id}">Verteidigen</button>` : ''}</td></tr>`;
    }).join('');
    return `<div class="panel"><h2>${esc(g.name)} <span class="leise">(${liste.length}/${C.GALAXIE_MAX_SPIELER} Mitglieder)</span></h2>
      <p class="leise">Kommandant: – (Wahlen noch nicht im Prototyp) · Allianz: – · Troja: ${g.troja}</p>
      <div class="overflow"><table><tr><th>Koordinate</th><th class="z">Rang</th><th>Name</th><th class="z">Punkte</th><th class="z">Roboter</th><th class="z">Macht</th><th></th><th></th></tr>${zeilen}</table></div>
      <p class="leise">Rang = Platz in der Galaxie nach Punkten. Macht = Wert der Flotte (GN).</p></div>`;
  }

  function bauen() {
    const p = s.spieler[ich];
    const zeilen = (liste) => liste.map((t) => {
      const e = E[t];
      const fo = S.einheitForschung(t);
      if (!e.nurGalaxie && fo && !S.erfuellt(p, fo)) return `<tr><td><b>${e.name}</b><br><span class="leise">${e.art}</span></td><td colspan="4" class="leise">Noch gesperrt. Braucht: ${T[fo].braucht.map((x) => `<span class="${S.erfuellt(p, x) ? 'gut' : 'schlecht'}">${T[x].name}</span>`).join(', ')}</td></tr>`;
      if (e.nurGalaxie) return `<tr><td><b>${e.name}</b><br><span class="leise">${e.art}</span></td><td colspan="4" class="leise">Nur von Galaxie, Allianz oder Meta baubar. Im Prototyp unter „Testwerkzeuge“.</td></tr>`;
      return `<tr><td><b>${e.name}</b><br><span class="leise">${e.art}</span></td>
        <td class="z">${zahl(e.kosten.metall)} / ${zahl(e.kosten.kristall)}</td>
        <td class="z">${e.bauzeit}</td><td class="z">${p.einheiten[t]}</td>
        <td><input type="number" id="bau_${t}" min="0" value="0"> <button data-a="bau" data-w="${t}">Bauen</button></td></tr>`;
    }).join('');
    const kopfzeile = '<tr><th>Einheit</th><th class="z">Kosten Metall / Kristall <span class="platz">Platzhalter</span></th><th class="z">Bauzeit (Ticks) <span class="platz">Platzhalter</span></th><th class="z">Vorhanden</th><th></th></tr>';
    const auftraege = p.bau.map((b) => `<tr><td>${b.anzahl} ${E[b.typ].name}</td><td>fertig in Tick ${b.fertig} (noch ${b.fertig - s.tick})</td></tr>`).join('');
    return `<div class="panel"><h2>Geschütze</h2><div class="overflow"><table>${kopfzeile}${zeilen(C.GESCHUETZE)}</table></div></div>
      <div class="panel"><h2>Schiffe</h2><div class="overflow"><table>${kopfzeile}${zeilen(C.SCHIFFE)}</table></div></div>
      <div class="panel"><h2>Im Bau</h2>${auftraege ? `<table>${auftraege}</table>` : '<p class="leise">Nichts im Bau.</p>'}</div>`;
  }

  function flotte() {
    const p = s.spieler[ich];
    const ziele = Object.values(s.spieler).filter((q) => q.id !== ich).map((q) =>
      `<option value="${q.id}">${esc(q.name)}${q.npc ? ' (NPC)' : ''} – Galaxie ${q.galaxie} – ${zahl(S.punkte(s, q.id))} P.</option>`).join('');
    const schiffe = C.SCHIFFE.map((t) => `<tr><td>${E[t].name} <span class="leise">${E[t].art}</span></td><td class="z">${p.einheiten[t]}</td>
      <td><input type="number" id="fl_${t}" min="0" max="${p.einheiten[t]}" value="0"> <button data-a="alle" data-w="${t}">alle</button></td></tr>`).join('');
    const geschuetze = C.GESCHUETZE.filter((t) => p.einheiten[t]).map((t) => `${p.einheiten[t]} ${E[t].name}`).join(', ') || 'keine';
    const meine = s.flotten.filter((f) => f.besitzer === ich).map((f) => {
      const inh = Object.entries(f.einheiten).filter(([, n]) => n).map(([t, n]) => n + ' ' + E[t].name).join(', ');
      let st = f.status === 'hinflug' ? 'Hinflug, Ankunft Tick ' + f.ankunft : f.status === 'im_ziel' ? 'im Ziel bis Tick ' + f.opEnde : 'Rückflug, zurück Tick ' + f.rueckkehr;
      const beute = f.beute.metall + f.beute.kristall ? ` · Beute ${f.beute.metall}/${f.beute.kristall} Roboter` : '';
      const knopf = f.status === 'hinflug' && f.ankunft > s.tick ? `<button data-a="rueckruf" data-w="${f.id}">Zurückrufen</button>` : '';
      return `<tr><td class="${f.auftrag === 'angriff' ? 'schlecht' : 'gut'}">${f.auftrag === 'angriff' ? 'Angriff' : 'Verteidigung'}</td><td>${esc(s.spieler[f.ziel].name)}</td><td>${inh}</td><td>${st}${beute}</td><td>${knopf}</td></tr>`;
    }).join('');
    return `<div class="raster">
      <div class="panel"><h2>Flotte losschicken</h2>
        <div class="zeile"><select id="flZiel">${ziele}</select>
          <select id="flAuftrag"><option value="angriff">Angriff (30 Ticks)</option><option value="verteidigung">Verteidigung (18 Ticks in der Galaxie, sonst 27)</option></select></div>
        <table>${schiffe}</table>
        <p class="leise">Ikarus und Ajax brauchen Träger (Atlas): ${C.TRAEGER_KAPAZITAET} je Träger. Höchstens ein Agamemnon je Flotte.
          Geschütze bleiben zu Hause: ${geschuetze}.</p>
        <button data-a="senden">Losschicken</button>
      </div>
      <div class="panel"><h2>Deine Flotten unterwegs</h2>
        ${meine ? `<div class="overflow"><table>${meine}</table></div>` : '<p class="leise">Keine.</p>'}</div>
    </div>`;
  }

  function galaxien() {
    return s.galaxien.map((g) => {
      const zeilen = S.mitglieder(s, g.id).sort((a, b) => S.punkte(s, b.id) - S.punkte(s, a.id)).map((q) => {
        const angr = s.flotten.filter((f) => f.ziel === q.id && f.auftrag === 'angriff' && f.status !== 'rueckflug').length;
        return `<tr class="${q.id === ich ? 'ich' : ''}"><td>${esc(q.name)}${q.npc ? ' <span class="leise">(NPC)</span>' : ''}</td>
          <td class="z">${zahl(S.punkte(s, q.id))}</td><td class="z">${q.roboter.metall}</td><td class="z">${q.roboter.kristall}</td>
          <td>${angr ? `<span class="schlecht">${angr} Angriff(e)</span>` : ''}</td>
          <td>${q.id !== ich ? `<button data-a="zielwahl" data-w="${q.id}">Anfliegen</button> <button data-a="werden" data-w="${q.id}">Spielen als</button>` : ''}</td></tr>`;
      }).join('');
      return `<div class="panel"><h2>${esc(g.name)} <span class="leise">(${S.mitglieder(s, g.id).length}/${C.GALAXIE_MAX_SPIELER} Spieler, Troja: ${g.troja})</span></h2>
        <div class="overflow"><table><tr><th>Spieler</th><th class="z">Punkte</th><th class="z">Roboter Metall</th><th class="z">Roboter Kristall</th><th></th><th></th></tr>${zeilen}</table></div></div>`;
    }).join('');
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

  function berichte() {
    const liste = s.berichte.filter((b) => b.beteiligte.includes(ich)).slice(0, 40);
    if (!liste.length) return '<div class="panel"><p class="leise">Noch keine Kampfberichte für diesen Spieler.</p></div>';
    return liste.map((b) => `<div class="panel"><h2>Tick ${b.tick}: ${esc(b.zielName)} · ${PHASEN[b.phase]}</h2>${berichtTabelle(b)}</div>`).join('');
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

  function testSeite() {
    const p = s.spieler[ich];
    const galOpt = s.galaxien.map((g) => `<option value="${g.id}">${esc(g.name)} (Troja: ${g.troja})</option>`).join('');
    return `<div class="panel"><h2>Testwerkzeuge</h2><p class="leise">Nur zum Ausprobieren. Im echten Spiel gibt es das nicht.</p>
      <h3>Technik für ${esc(p.name)}</h3>
      <div class="zeile"><button data-a="freischalten">Alle Gebäude und Forschungen sofort fertig</button>
        <span class="leise">(zweite Flotte dann offensiv)</span></div>
      <h3>Rohstoffe für ${esc(p.name)}</h3>
      <div class="zeile"><button data-a="ehregeben">+1.000 Ehre</button></div>
      <div class="zeile"><button data-a="geben" data-w="100000">+100.000 Metall und Kristall</button>
        <button data-a="geben" data-w="1000000">+1 Mio.</button><button data-a="geben" data-w="10000000">+10 Mio.</button></div>
      <h3>Einheiten sofort fertig (ohne Kosten)</h3>
      <div class="zeile"><select id="tEinheit">${C.REIHENFOLGE.filter((t) => !E[t].nurGalaxie).map((t) => `<option value="${t}">${E[t].name}</option>`).join('')}</select>
        <input type="number" id="tAnz" value="100"><button data-a="geschenk">Hinzufügen</button></div>
      <h3>Bergbauroboter setzen</h3>
      <div class="zeile">Metall <input type="number" id="tRobM" value="${p.roboter.metall}"> Kristall <input type="number" id="tRobK" value="${p.roboter.kristall}">
        <button data-a="robsetzen">Setzen</button></div>
      <h3>Troja (Raumbasis) einer Galaxie</h3>
      <p class="leise">Troja wird von Galaxie, Allianz oder Meta aus der Kasse gebaut. Kassen und Steuern sind noch nicht im Prototyp, darum hier von Hand.</p>
      <div class="zeile"><select id="tGal">${galOpt}</select> Anzahl <input type="number" id="tTroja" value="1"><button data-a="troja">Setzen</button></div>
      <h3>Weitere Testspieler</h3>
      <div class="zeile"><button data-a="neuerspieler" data-w="0">+1 Testspieler</button><button data-a="neuerspieler" data-w="1">+1 NPC</button></div>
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
      ${z('FLUG_ANGRIFF', 'GN', 'Flugzeit Angriff (Ticks)')}${z('OP_ANGRIFF', 'GN', 'Kampfticks im Ziel')}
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
      <tr><td>NPCs</td><td><input type="number" id="nNpc" value="6" min="0"></td></tr>
      <tr><td>Galaxien</td><td><input type="number" id="nGal" value="3" min="1"></td></tr></table>
      <p><button data-a="neustart">Neues Spiel starten</button></p></div>`;
  }

  // ---------------- Zeichnen ----------------
  function zeichne(behalten = true) {
    // Eingaben merken, damit der laufende Tick sie nicht löscht
    const merk = {};
    document.querySelectorAll('main input, main select').forEach((el) => { if (el.id && behalten) merk[el.id] = el.value; });
    const fokus = document.activeElement && document.activeElement.id;
    if (!s.spieler[ich]) ich = Object.keys(s.spieler)[0];
    document.getElementById('kopf').innerHTML = kopf();
    document.getElementById('reiter').innerHTML = REITER.map(([k, v]) => `<button data-a="reiter" data-w="${k}" class="${k === reiter ? 'aktiv' : ''}">${v}</button>`).join('');
    const seiten = { planet, konstruktion: () => techSeite('gebaeude'), forschung: () => techSeite('forschung'), meinegalaxie: meineGalaxie, bauen, flotte, galaxien, berichte, rechner: rechnerSeite, test: testSeite, werte: werteSeite, neu: neuSeite };
    document.getElementById('inhalt').innerHTML = seiten[reiter]();
    for (const [id, v] of Object.entries(merk)) { const el = document.getElementById(id); if (el) el.value = v; }
    if (fokus) { const el = document.getElementById(fokus); if (el) el.focus(); }
    zeigeRoboterPreis();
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
  const AKTIONEN = {
    reiter: (w) => { reiter = w; zeichne(false); },
    tempo: (w) => setzeTempo(Number(w)),
    ticks: (w) => ticks(Number(w)),
    roboter: () => versuche(() => { const p = S.kaufeRoboter(s, ich, wert('robSorte'), zahlWert('robAnz')); melde('Gekauft für ' + zahl(p) + ' Metall.', true); }),
    bau: (t) => versuche(() => S.baue(s, ich, t, zahlWert('bau_' + t)), 'Bauauftrag erteilt.'),
    alle: (t) => { document.getElementById('fl_' + t).value = s.spieler[ich].einheiten[t]; },
    senden: () => versuche(() => {
      const einh = {};
      for (const t of C.SCHIFFE) einh[t] = zahlWert('fl_' + t);
      const f = S.sendeFlotte(s, ich, wert('flZiel'), wert('flAuftrag'), einh);
      for (const t of C.SCHIFFE) document.getElementById('fl_' + t).value = 0;
      melde('Flotte unterwegs, Ankunft Tick ' + f.ankunft + '.', true);
    }),
    tech: (k) => versuche(() => S.starteTech(s, ich, k), 'Gestartet: ' + T[k].name + '.'),
    abbruch: (slot) => versuche(() => { const q = S.brichAb(s, ich, slot); melde('Abgebrochen, ' + Math.round(q * 100) + ' % der Kosten zurück.', true); }),
    verteidigen: (id) => { reiter = 'flotte'; zeichne(false); document.getElementById('flZiel').value = id; document.getElementById('flAuftrag').value = 'verteidigung'; },
    freischalten: () => versuche(() => S.allesFreischalten(s, ich), 'Alles freigeschaltet.'),
    rueckruf: (id) => versuche(() => S.rueckruf(s, ich, id), 'Flotte kehrt um.'),
    zielwahl: (id) => { reiter = 'flotte'; zeichne(false); document.getElementById('flZiel').value = id; },
    werden: (id) => { ich = id; zeichne(false); },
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
    neuerspieler: (w) => versuche(() => {
      const anzahl = Object.values(s.spieler).filter((p) => p.npc === (w === '1')).length + 1;
      S.neuerSpieler(s, (w === '1' ? 'NPC ' : 'Testspieler ') + anzahl, w === '1');
    }, 'Spieler angelegt.'),
    neustart: () => {
      s = S.neuesSpiel({ testspieler: Math.max(1, zahlWert('nTest')), npcs: zahlWert('nNpc'), galaxien: Math.max(1, zahlWert('nGal')), seed: Date.now() });
      ich = Object.values(s.spieler).find((p) => !p.npc).id;
      reiter = 'planet';
      speichern();
      zeichne(false);
      melde('Neues Spiel gestartet.', true);
    },
  };

  // Der Rechner soll seine Eingaben aus "rechner" zeigen, nicht die gemerkten.
  function zeichneRechner() {
    document.getElementById('inhalt').innerHTML = rechnerSeite();
  }

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (b && AKTIONEN[b.dataset.a]) AKTIONEN[b.dataset.a](b.dataset.w);
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.id === 'ichwahl') { ich = ev.target.value; zeichne(false); }
  });
  document.addEventListener('input', (ev) => { if (ev.target.id === 'robAnz') zeigeRoboterPreis(); });

  speichern();
  zeichne();
})();
