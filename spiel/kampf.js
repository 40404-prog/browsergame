/*
 * KAMPFSYSTEM mit Feuerverteilung (nach GN, Abschnitt 4 im Spielkonzept).
 *
 * Wo der GN-Text eine Lücke lässt, steht [Lesart] am Code. Diese Stellen
 * sind Deutungen und müssen von Nuter bestätigt werden.
 */
(function (root) {
  const EPS = 1e-9;

  /**
   * Feuer EINES Einheitentyps (n Schützen) auf einen Zielvorrat.
   * ziele: [[typ, wert, anteilProzent], ...]
   * vorrat: { typ: noch verfügbare Anzahl }  (wird nicht verändert)
   * Rückgabe: { typ: Abschüsse }
   *
   * Ablauf nach GN-Beispiel (2500 Abfangjäger gegen 200 Zerstörer + 1500 Kaperschiffe):
   *  1. Abschüsse je Typ = Schützen × Wert × Anteil, abgerundet auf ganze Einheiten.
   *  2. Verbrauchte Schützen = Abschüsse / Wert. Der Rest schießt erneut (Schritt 1).
   *  3. Schafft der Rest bei einem Typ keinen ganzen Abschuss, fällt dieser Typ
   *     weg und der Rest schießt mit voller Kraft auf die übrigen Typen.
   *
   * [Lesart] Sind nicht alle Zieltypen da, werden die Anteile der anwesenden
   *          Typen hochgerechnet (z. B. 35/30/35 ohne den ersten Typ → 46/54).
   *          GN nennt nur die Fälle "alle da" (Prozentwerte) und "nur einer da" (100 %).
   */
  function feuer(ziele, n, vorrat) {
    const kills = {};
    const uebrig = (t) => (vorrat[t] || 0) - (kills[t] || 0);
    let rest = n;
    for (let runde = 0; runde < 100 && rest > EPS; runde++) {
      let aktiv = ziele.filter(([t, wert]) => wert > 0 && uebrig(t) > 0);
      if (!aktiv.length) break;
      let ergebnis;
      for (;;) {
        const summe = aktiv.reduce((s, z) => s + z[2], 0);
        ergebnis = aktiv.map(([t, wert, anteil]) => ({
          t, wert,
          k: Math.min(uebrig(t), Math.floor(rest * wert * (anteil / summe) + EPS)),
        }));
        const nullen = ergebnis.filter((e) => e.k === 0);
        if (!nullen.length || nullen.length === ergebnis.length) break;
        aktiv = aktiv.filter(([t]) => !nullen.some((e) => e.t === t));
      }
      let verbraucht = 0;
      for (const e of ergebnis) {
        if (!e.k) continue;
        kills[e.t] = (kills[e.t] || 0) + e.k;
        verbraucht += e.k / e.wert;
      }
      if (verbraucht === 0) break;
      rest -= verbraucht;
    }
    return kills;
  }

  // Summe der Einheiten mehrerer Gruppen.
  function summe(gruppen) {
    const s = {};
    for (const g of gruppen) for (const [t, n] of Object.entries(g.einheiten)) if (n > 0) s[t] = (s[t] || 0) + n;
    return s;
  }

  // Feuerkraft einer Seite: wie summe, aber je Gruppe mit Stärke-Faktor [N Flottenkommandant].
  //   g.staerke: alle Einheiten der Gruppe, g.staerkeGeschuetz: nur Geschütze.
  function summeFeuer(C, gruppen) {
    const s = {};
    for (const g of gruppen) for (const [t, n] of Object.entries(g.einheiten)) if (n > 0) {
      const f = (g.staerke || 1) * (C.EINHEITEN[t].geschuetz ? g.staerkeGeschuetz || 1 : 1);
      s[t] = (s[t] || 0) + n * f;
    }
    return s;
  }

  // Verteilt "anzahl" ganzzahlig nach Gewichten (Methode des größten Rests).
  function verteile(anzahl, gewichte) {
    const total = gewichte.reduce((a, b) => a + b, 0);
    if (total <= 0 || anzahl <= 0) return gewichte.map(() => 0);
    const roh = gewichte.map((g) => (anzahl * g) / total);
    const ganz = roh.map(Math.floor);
    let rest = anzahl - ganz.reduce((a, b) => a + b, 0);
    const idx = roh.map((r, i) => [r - ganz[i], i]).sort((a, b) => b[0] - a[0]);
    for (let j = 0; rest > 0 && j < idx.length; j++, rest--) ganz[idx[j][1]]++;
    return ganz;
  }

  /**
   * Alle Schützen einer Seite feuern auf die andere Seite.
   * [N] (Nuter, 04.12.2026): „normal kämpft alles zeitgleich“. Alle Einheiten feuern gleichzeitig
   *     mit dem Bestand vom Tickbeginn, auch innerhalb einer Seite gibt es keine Reihenfolge.
   * [N bestätigt 04.12.2026] Jeder Schützentyp zielt auf den vollen Bestand vom Tickbeginn. Wollen mehrere Typen
   *          zusammen mehr Einheiten eines Zieltyps zerstören, als da sind, sterben alle und der
   *          Rest der Schüsse verpufft (wie bei echtem gleichzeitigem Feuer).
   */
  function seiteFeuert(C, schuetzen, ziele, faktorFn, erlaubt) {
    const vorrat = {};
    for (const [t, n] of Object.entries(ziele)) if (!erlaubt || erlaubt(t)) vorrat[t] = n;
    const gesamt = {};
    for (const typ of C.REIHENFOLGE) {
      const n = schuetzen[typ] || 0;
      const f = faktorFn(typ);
      if (!n || !f) continue;
      const k = feuer(C.EINHEITEN[typ].ziele, n * f, vorrat);
      for (const [t, x] of Object.entries(k)) gesamt[t] = (gesamt[t] || 0) + x;
    }
    for (const t of Object.keys(gesamt)) gesamt[t] = Math.min(gesamt[t], vorrat[t] || 0);
    return gesamt;
  }

  // Verluste je Typ auf die Gruppen einer Seite verteilen (anteilig nach Bestand).
  function verlusteVerteilen(gruppen, verluste) {
    const out = gruppen.map(() => ({}));
    for (const [t, x] of Object.entries(verluste)) {
      const anteile = verteile(x, gruppen.map((g) => g.einheiten[t] || 0));
      anteile.forEach((a, i) => { if (a) out[i][t] = a; });
    }
    return out;
  }

  /**
   * Ein Kampftick.
   * eingabe = {
   *   phase: 'vor3' | 'vor2' | 'vor1' | 'voll',
   *   angreifer:   [{ id, einheiten: {typ: n} }],
   *   verteidiger: [{ id, einheiten: {typ: n} }],
   *   roboter: { metall, kristall }   // des Angegriffenen
   * }
   * Ändert nichts an der Eingabe. Gibt Verluste, Kaperbeute und Bericht zurück.
   */
  function kampftick(C, eingabe) {
    const { phase, angreifer, verteidiger } = eingabe;
    const A = summe(angreifer);
    const V = summe(verteidiger);
    const AF = summeFeuer(C, angreifer), VF = summeFeuer(C, verteidiger);

    let verlusteA, verlusteV;
    if (phase === 'voll') {
      // Bei Ankunft: volle Wirkung aller Geschütze und Flotten, beide Seiten.
      verlusteA = seiteFeuert(C, VF, A, () => 1);
      verlusteV = seiteFeuert(C, AF, V, () => 1);
    } else {
      // Vorfeuer (erste Salve der Verteidiger, Angreifer schießen nicht zurück):
      // - Geschütze mit vorfeuer-Wert [GN-Zuordnung; N: bis 3 Ticks vorher möglich]
      // - [N] die verteidigende Flotte 1 Tick vorher
      // [GN] Jäger und Bomber des Angreifers sind in den Trägern und werden nicht getroffen.
      const idx = { vor3: 0, vor2: 1, vor1: 2 }[phase];
      verlusteA = seiteFeuert(C, VF, A,
        (t) => {
          const e = C.EINHEITEN[t];
          if (e.geschuetz) return e.vorfeuer ? e.vorfeuer[idx] : 0;
          return phase === 'vor1' ? C.VORFEUER_FLOTTE : 0;
        },
        (t) => !C.EINHEITEN[t].traegerpflichtig);
      verlusteV = {};
    }

    const vA = verlusteVerteilen(angreifer, verlusteA);
    const vV = verlusteVerteilen(verteidiger, verlusteV);

    // [N] Jäger und Bomber sterben NICHT mit ihrem Träger. Fehlen Träger, zählt das
    //     erst beim Rückzug des Angreifers (siehe startRueckflug in spiel.js).

    // ---------------- Kapern (nur bei Ankunft) ----------------
    const beute = angreifer.map(() => ({ metall: 0, kristall: 0 }));
    let gekapert = { metall: 0, kristall: 0 };
    let kaperInfo = null;
    if (phase === 'voll') {
      const kaperUeberlebt = angreifer.map((g, i) => (g.einheiten.autolykos || 0) - (vA[i].autolykos || 0));
      const kaperGesamt = kaperUeberlebt.reduce((a, b) => a + b, 0);
      const schutzUeberlebt = verteidiger.reduce((s, g, i) => s + (g.einheiten.patroklos || 0) - (vV[i].patroklos || 0), 0);
      // [N] Roboter gehen nur verloren, wenn insgesamt weniger Schutzschiffe als Kaperschiffe da sind.
      // [GN] Ein Schutzschiff hält je Tick ein Kaperschiff ab.
      // [Lesart] Es können höchstens so viele Roboter gekapert werden, wie Kaperschiffe
      //          nicht abgehalten wurden (Kaperschiffe minus Schutzschiffe).
      const frei = Math.max(0, kaperGesamt - schutzUeberlebt);
      // [N Flottenkommandant] Bessere Kaperung: mehr Roboter je Tick.
      // [Lesart] Bei gemeinsamen Angreifern gewichtet nach überlebenden Kaperschiffen.
      const kaperFaktor = kaperGesamt > 0 ? angreifer.reduce((a, g, i) => a + (g.kaperBonus || 0) * kaperUeberlebt[i], 0) / kaperGesamt + 1 : 1;
      const r = eingabe.roboter || { metall: 0, kristall: 0 };
      const wunsch = {};
      for (const s of ['metall', 'kristall']) {
        const bestand = r[s] || 0;
        wunsch[s] = Math.floor((bestand * C.KAPER_PROZENT_JE_TICK * kaperFaktor) / 100 + EPS);
      }
      // [N] Die ersten GESCHUETZTE_ROBOTER (insgesamt, beide Sorten zusammen) sind geschützt.
      // [Lesart] Wird die Beute dadurch gekürzt, wird sie anteilig auf beide Sorten verteilt.
      // [N Konzept 2.5] Kommandozentrale: zusätzlich 1 % der Roboter je Stufe geschützt (schutzProzent).
      // [Lesart] Gilt zusätzlich zu den ersten GESCHUETZTE_ROBOTER, gerechnet auf den ganzen Bestand.
      const gesamtRob = (r.metall || 0) + (r.kristall || 0);
      const kaperbar = Math.max(0, gesamtRob - C.GESCHUETZTE_ROBOTER - Math.floor(gesamtRob * (eingabe.schutzProzent || 0) / 100));
      if (wunsch.metall + wunsch.kristall > kaperbar) {
        [wunsch.metall, wunsch.kristall] = verteile(kaperbar, [wunsch.metall, wunsch.kristall]);
      }
      const wunschSumme = wunsch.metall + wunsch.kristall;
      if (frei > 0 && wunschSumme > 0) {
        const menge = Math.min(frei, wunschSumme);
        const [m, k] = menge === wunschSumme ? [wunsch.metall, wunsch.kristall] : verteile(menge, [wunsch.metall, wunsch.kristall]);
        gekapert = { metall: m, kristall: k };
        // [N] Gemeinsame Angreifer teilen die Roboter danach, wer wie viele Kaperschiffe
        //     über den Schutzschiffen hat. [Lesart] Die Schutzschiffe halten die Kaperschiffe
        //     aller Angreifer anteilig ab; damit ist der Anteil gleich dem Anteil an den
        //     überlebenden Kaperschiffen, und keiner bekommt mehr als seine freien Kaperschiffe.
        // [GN] Jedes Kaperschiff kapert nur einen Roboter und zählt danach als Verlust.
        const bm = verteile(m, kaperUeberlebt), bk = verteile(k, kaperUeberlebt);
        angreifer.forEach((g, i) => {
          beute[i] = { metall: bm[i], kristall: bk[i] };
          const verbraucht = bm[i] + bk[i];
          if (verbraucht) vA[i].autolykos = (vA[i].autolykos || 0) + verbraucht;
        });
      }
      kaperInfo = { kaperschiffe: kaperGesamt, schutzschiffe: schutzUeberlebt, frei, wunsch };
    }

    return {
      phase,
      vorher: { angreifer: A, verteidiger: V },
      verlusteAngreifer: vA,
      verlusteVerteidiger: vV,
      gekapert,
      beute,
      kaperInfo,
    };
  }

  const KAMPF = { feuer, kampftick, verteile, summe };
  if (typeof module !== 'undefined' && module.exports) module.exports = KAMPF;
  else root.KAMPF = KAMPF;
})(typeof globalThis !== 'undefined' ? globalThis : this);
