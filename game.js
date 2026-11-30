/* Volley Scout Pro - schermata di gioco
   Punteggio, rotazioni, libero automatico, cambi (max 8), "senza palleggiatore", undo, cambio lato, grafico.
   Il campo mostra le posizioni dei BLOCCHI di schemi (6 rotazioni): ricezione -> difesa, anche per l'avversario.
   Ogni set ha la sua formazione e i suoi blocchi (set.cfg), modificabili a ogni set. */
(function () {
  'use strict';
  var P = null;
  var MAX_SUBS = 8;
  var FIELDS = [['schId', 'us', 'Il nostro blocco'], ['oSchId', 'them', 'Blocco avversario']];

  function S() { return P.state(); }
  function U() { return P.ui(); }
  function esc(x) { return P.esc(x); }
  function has(a, id) { return a.indexOf(id) > -1; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function player(t, id) { return t.players.filter(function (p) { return p.id === id; })[0]; }
  function curMatch() { return S().matches.filter(function (m) { return m.id === U().matchId; })[0]; }
  function schemeById(id) { return id ? S().schemes.filter(function (x) { return x.id === id; })[0] : null; }

  /* ---------- Numeri di maglia avversarie (salvati a parte, per nome squadra) ---------- */
  var SIGLE_GROUPS = [['Palleggiatrici', ['P1', 'P2']], ['Schiacciatrici', ['S1', 'S2', 'S3', 'S4']], ['Centrali', ['C1', 'C2', 'C3', 'C4']],
                      ['Opposte', ['O1', 'O2']], ['Libero', ['L1', 'L2']]];
  function oppKey(name) { return String(name || '').trim().toLowerCase().replace(/\s+/g, ' '); }
  function oppNum(m, sg) {
    var r = S().opponents && S().opponents[oppKey(m.opponent.name)];
    return r && r.nums && r.nums[sg] != null ? r.nums[sg] : null;
  }
  function openNums(name) {
    var key = oppKey(name), nums = (S().opponents[key] || {}).nums || {};
    P.modal('<div class="dlg"><h3>Numeri di maglia &middot; ' + esc(name.trim()) + '</h3>' +
      '<p class="muted">Salvati a parte per questa squadra: li ritrovi nelle prossime partite contro di lei.</p>' +
      SIGLE_GROUPS.map(function (g) {
        return '<div class="muted" style="margin-top:8px">' + g[0] + '</div><div class="nums">' + g[1].map(function (sg) {
          return '<label>' + sg + '<input type="number" min="0" max="99" inputmode="numeric" data-onum="' + sg + '" data-okey="' + esc(key) + '" data-oname="' + esc(name.trim()) +
            '" value="' + (nums[sg] != null ? nums[sg] : '') + '"></label>';
        }).join('') + '</div>';
      }).join('') + '<div class="row"><button class="primary" data-close>Fatto</button></div></div>');
  }

  /* ---------- Modello del set ---------- */
  function cfgFrom(d) {
    return { lineup: clone(d.lineup), setters: d.setters.slice(), libero: d.libero, liberoFor: (d.liberoFor || []).slice(),
      serve: d.firstServe, schId: d.schemeId || d.receptionSchemeId || d.defenseSchemeId || null,
      oSchId: d.oppSchemeId || d.oppRecSchemeId || d.oppDefSchemeId || null };
  }
  function zoneOfSetter(base, setters) {
    var zs = [];
    for (var z = 1; z <= 6; z++) if (has(setters, base[z])) zs.push(z);
    if (zs.length > 1) { var f = zs.filter(function (z) { return z >= 2 && z <= 4; }); if (f.length === 1) return f[0]; }
    return zs.length ? zs[0] : null;
  }
  function newSet(m, n, cfg) {
    var base = {};
    for (var z = 1; z <= 6; z++) base[z] = cfg.lineup[z];
    var z0 = zoneOfSetter(base, cfg.setters);
    return {
      n: n, base: base, setters: cfg.setters.slice(), score: { us: 0, them: 0 }, serving: cfg.serve === 'us' ? 'us' : 'them',
      subs: [], noSetter: false, libero: cfg.libero, lfor: cfg.liberoFor.slice(), rallies: [], hist: [], flip: false, done: false,
      rot: z0 ? VSC.ROT_LABELS.indexOf('P' + z0) : 0, orot: 0, phase: cfg.serve === 'us' ? 'difesa' : 'ricezione',
      schId: cfg.schId, oSchId: cfg.oSchId, layerOv: null, cfg: cfg
    };
  }
  function curSet(m) {            // adegua anche i set creati con versioni precedenti
    var s = m.sets[m.sets.length - 1];
    if (!s.cfg) {
      s.cfg = cfgFrom(m); s.setters = s.setters || m.setters.slice(); s.rot = s.rot || 0; s.orot = s.orot || 0;
      s.phase = s.phase || (s.serving === 'them' ? 'ricezione' : 'difesa');
      s.recId = m.receptionSchemeId || null; s.defId = m.defenseSchemeId || null; s.oRecId = null; s.oDefId = null;
    }
    if (s.schId === undefined) { s.schId = s.recId || s.defId || null; s.oSchId = s.oRecId || s.oDefId || null; }
    if (s.cfg.schId === undefined) { s.cfg.schId = s.cfg.recId || s.cfg.defId || null; s.cfg.oSchId = s.cfg.oRecId || s.cfg.oDefId || null; }
    s.actions = s.actions || [];
    s.rally = s.rally || newRally(s);
    if (s.optSet === undefined) s.optSet = false;
    return s;
  }
  function newRally(s) {
    return { start: s.serving === 'us' ? 'breakpoint' : 'cambiopalla', cyc: 0, next: s.serving === 'us' ? 'battuta' : 'ricezione' };
  }
  function snap(s) {
    return JSON.stringify({ base: s.base, score: s.score, serving: s.serving, subs: s.subs, noSetter: s.noSetter,
      libero: s.libero, lfor: s.lfor, rallies: s.rallies, rot: s.rot, orot: s.orot, phase: s.phase, layerOv: s.layerOv, rally: s.rally, na: s.actions.length });
  }
  function push(s) { s.hist.push(snap(s)); if (s.hist.length > 300) s.hist.shift(); }
  function libAt(s, z) {
    if (!s.libero || !has(s.lfor, s.base[z])) return false;
    return z === 5 || z === 6 || (z === 1 && s.serving !== 'us');
  }
  function rotLabel(s) {
    if (s.noSetter) return 'senza P';
    var z = zoneOfSetter(s.base, s.setters);
    return z ? 'P' + z : VSC.ROT_LABELS[s.rot];
  }
  function setsWon(m) {
    var w = { us: 0, them: 0 };
    m.sets.forEach(function (s) { if (s.done) w[s.score.us > s.score.them ? 'us' : 'them']++; });
    return w;
  }
  function over(s) {
    var a = s.score.us, b = s.score.them;
    return Math.max(a, b) >= (s.n === 5 ? 15 : 25) && Math.abs(a - b) >= 2;
  }
  function rotate(s) {
    var b = s.base, old = {};
    for (var z = 1; z <= 6; z++) old[z] = b[z];
    for (z = 2; z <= 6; z++) b[z - 1] = old[z];
    b[6] = old[1];
    s.rot = (s.rot + 1) % 6;
  }

  /* ---------- Posizioni dai blocchi ---------- */
  /* schieramento in uso: ric (riceviamo), difRic (difesa da ricezione: cambiopalla), difBat (difesa da battuta: breakpoint) */
  function layerOf(s) {
    if (s.layerOv) return s.layerOv;
    if (s.phase === 'ricezione') return 'ric';
    return s.rally && s.rally.start === 'cambiopalla' ? 'difRic' : 'difBat';
  }
  /* l'avversaria e' schierata in modo speculare: se riceviamo battono loro (difesa da battuta), se battiamo ricevono loro */
  function oppLayer(lay) { return lay === 'difBat' ? 'ric' : 'difBat'; }
  /* posizione (x: 0 fondo -> 100 rete, y: 0 alto -> 100 basso) del cerchio in zona z, secondo i blocchi in uso */
  function tokenPos(s, side, z) {
    var lay = layerOf(s);
    if (side === 'us') return VSC.pos(schemeById(s.schId), s.rot, lay, z);
    return VSC.pos(schemeById(s.oSchId), s.orot, oppLayer(lay), z);
  }
  function spot(sc, layer, rot, z, mirror) {
    var p = VSC.pos(sc, rot, layer, z);
    return 'left:' + (mirror ? 100 - p.x : p.x) + '%;top:' + (mirror ? 100 - p.y : p.y) + '%';
  }

  /* ---------- Vista ---------- */
  function view() {
    var m = curMatch();
    if (!m || !m.sets || !m.sets.length) return null;
    var t = P.getTeam(m.teamId), s = curSet(m), w = setsWon(m);
    var finished = w.us >= 3 || w.them >= 3;
    var lay = layerOf(s), olay = oppLayer(lay);
    var ourSc = schemeById(s.schId), oppSc = schemeById(s.oSchId);
    var f = s.flip;
    var sel = window.VSS ? VSS.sel() : {};

    function tok(z) {
      var lib = libAt(s, z), p = player(t, lib ? s.libero : s.base[z]);
      var st = spot(ourSc, lay, s.rot, z, f);
      if (!p) return '<button class="pt" style="' + st + '" data-act="g-tok" data-z="' + z + '"><span class="zadd">+</span></button>';
      return '<button class="pt' + (lib ? ' lib' : '') + (sel.z === z ? ' sel' : '') + '" style="' + st + '" data-act="g-tok" data-z="' + z + '">' +
        '<span class="jersey">' + p.number + '</span><span class="zname">' + esc(p.name) + '</span>' +
        '<span class="tags">' + (lib ? '<i>L</i>' : '') + (!lib && has(s.setters, p.id) && !s.noSetter ? '<i>P</i>' : '') +
        (z === 1 && s.serving === 'us' ? '<i class="sv">Battuta</i>' : '') + '</span></button>';
    }
    function otok(z) {
      var fake = oppSc || { side: 'them' }, sg = VSC.lab(fake, z, s.orot);
      return '<button class="pt opp' + (sel.opp === sg ? ' sel' : '') + '" style="' + spot(oppSc, olay, s.orot, z, !f) + '" data-act="g-otok" data-sg="' + sg + '">' +
        '<span class="jersey">' + sg + '</span>' + (oppNum(m, sg) != null ? '<span class="zname">n. ' + oppNum(m, sg) + '</span>' : '') +
        (z === 1 && s.serving === 'them' ? '<span class="tags"><i class="sv">Battuta</i></span>' : '') + '</button>';
    }
    var Z = [1, 2, 3, 4, 5, 6];
    var ours = '<div class="half us">' + Z.map(tok).join('') + (window.VSS ? VSS.marker('us') : '') + '</div>';
    var opp = '<div class="half opp"><span class="oname">' + esc(m.opponent.name) + '</span>' +
      '<button class="netz' + (sel.blk ? ' on' : '') + '" data-act="g-blk" aria-label="Tocco a muro"></button>' + Z.map(otok).join('') + (window.VSS ? VSS.marker('them') : '') + '</div>';

    function side(k) {
      var name = k === 'us' ? t.name : m.opponent.name;
      return '<div class="gside' + (k === 'us' ? '' : ' opp') + '"><div class="nm">' + esc(name) + '</div>' +
        '<div class="pts">' + s.score[k] + '</div><div class="adj">' +
        '<button class="small ghost" data-act="g-adj" data-s="' + k + '" data-d="-1">&minus;1</button>' +
        '<button class="small ghost" data-act="g-adj" data-s="' + k + '" data-d="1">+1</button></div></div>';
    }
    var mid = '<div class="gmid"><div>Set ' + s.n + ' &middot; set vinti ' + w.us + '-' + w.them + '</div>' +
      '<div class="rot">' + rotLabel(s) + '</div><div class="muted">Battuta: ' + (s.serving === 'us' ? 'noi' : 'avversaria') + '</div></div>';
    var board = '<div class="gscore">' + (f ? side('them') + mid + side('us') : side('us') + mid + side('them')) + '</div>';

    var banner = '';
    if (s.done) {
      banner = '<div class="state-box ok" style="margin-bottom:10px">Set ' + s.n + ' chiuso: ' + s.score.us + '-' + s.score.them + '. ' +
        (finished ? 'Partita conclusa ' + w.us + '-' + w.them + '.' :
          '<button class="small primary" data-act="g-next">Formazione set ' + (s.n + 1) + '</button>') + '</div>';
    }
    var lock = s.done ? ' disabled' : '';
    var phaseSeg = '<div class="seg segw">' + [['ric', 'Ricezione'], ['difRic', 'Dif. da rice'], ['difBat', 'Dif. da battuta']].map(function (o) {
      return '<button class="' + (lay === o[0] ? 'on' : '') + '" data-act="g-phase" data-v="' + o[0] + '"' + lock + '>' + o[1] + '</button>';
    }).join('') + '</div>';
    var panel = '<div class="gpanel"><h3>Fase</h3>' + phaseSeg +
      '<div class="muted">' + (ourSc ? esc(ourSc.name) : 'posizioni base') + ' &middot; avv.: ' + (oppSc ? esc(oppSc.name) : 'posizioni base') + ' &middot; cambia da solo dopo ogni azione' + '</div>' +
      '<h3 style="margin-top:6px">Azioni generiche</h3><div class="g4">' +
      '<button class="primary" data-act="g-point" data-w="us" data-k="punto"' + lock + '>Punto nostro</button>' +
      '<button data-act="g-point" data-w="them" data-k="errore"' + lock + '>Errore nostro</button>' +
      '<button data-act="g-point" data-w="them" data-k="punto"' + lock + '>Punto avversario</button>' +
      '<button data-act="g-point" data-w="us" data-k="errore"' + lock + '>Errore avversario</button></div>' +
      '<h3 style="margin-top:6px">Gestione</h3><div class="g4">' +
      '<button class="' + (s.noSetter ? 'primary' : '') + '" data-act="g-nosetter"' + lock + '>Senza palleggiatore</button>' +
      '<button data-act="g-lib-open"' + lock + '>Libero' + (s.libero && player(t, s.libero) ? ' ' + player(t, s.libero).number : '') + '</button>' +
      '<button data-act="g-schemi-open">Blocchi schemi</button>' +
      '<button data-act="g-nums">Numeri avversarie</button>' +
      '<div class="orot">Rot. avv. <b>' + VSC.ROT_LABELS[s.orot] + '</b> <button class="small ghost" data-act="g-orot" data-d="-1">&lsaquo;</button><button class="small ghost" data-act="g-orot" data-d="1">&rsaquo;</button></div></div>' +
      '<div class="muted">Cambi: <strong>' + s.subs.length + ' / ' + MAX_SUBS + '</strong> &middot; usa &quot;Cambio&quot; per sostituire</div></div>';

    return '<div class="bar"><button data-act="g-exit">&larr; Home</button>' +
      '<button data-act="g-undo">Annulla (' + s.hist.length + ')</button>' +
      '<button data-act="g-flip">Cambia lato</button>' +
      '<button class="' + (U().cambio ? 'primary' : '') + '" data-act="g-cambio">Cambio' + (U().cambio ? ': tocca un\'atleta' : '') + '</button>' +
      '<button class="ghost" data-act="g-close"' + lock + '>Chiudi set</button>' +
      '<button class="ghost" data-act="st-open" data-from="game" data-m="' + m.id + '">Statistiche</button></div>' + banner + board +
      '<div class="gmain"><div class="gleft"><div class="gout"><div class="gcourt' + (f ? ' flip' : '') + '">' + (f ? opp + ours : ours + opp) + '</div></div>' +
      (window.VSS ? VSS.composer(m, s, t) : '') + '</div>' + panel + '</div>' +
      '<div class="panel" style="margin-top:12px;padding:10px"><div class="muted">Andamento del set (differenza punti)</div>' + graph(s) + '</div>';
  }

  function graph(s) {
    var W = 640, H = 110, mid = H / 2, n = Math.max(s.rallies.length, 20), dx = (W - 20) / n, mx = 6;
    s.rallies.forEach(function (r) { mx = Math.max(mx, Math.abs(r.us - r.them)); });
    function y(d) { return mid - d / mx * (mid - 10); }
    var pts = ['10,' + mid], sq = '<rect class="gr-0" x="6" y="' + (mid - 4) + '" width="8" height="8"/>';
    s.rallies.forEach(function (r, i) {
      var x = 10 + dx * (i + 1), yy = y(r.us - r.them);
      pts.push(x.toFixed(1) + ',' + yy.toFixed(1));
      sq += '<rect class="' + (r.w === 'us' ? 'gr-us' : r.w === 'them' ? 'gr-them' : 'gr-0') + '" x="' + (x - 4).toFixed(1) +
        '" y="' + (yy - 4).toFixed(1) + '" width="8" height="8"/>';
    });
    return '<svg class="graph" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><line x1="0" x2="' + W + '" y1="' + mid +
      '" y2="' + mid + '" class="gr-axis"/><polyline points="' + pts.join(' ') + '" class="gr-line"/>' + sq + '</svg>';
  }

  /* ---------- Logica ---------- */
  function addPoint(s, w, kind, nopush, extra) {
    if (!nopush) push(s);
    var rl = rotLabel(s), srv = s.serving;
    s.score[w]++;
    if (w === 'us' && srv === 'them') { s.serving = 'us'; rotate(s); }               // cambiopalla vinto: ruotiamo
    if (w === 'them') { if (srv === 'us') s.orot = (s.orot + 1) % 6; s.serving = 'them'; } // l'avversaria guadagna la battuta: ruota
    s.phase = s.serving === 'them' ? 'ricezione' : 'difesa';
    s.layerOv = null;
    s.rallies.push({ w: w, kind: kind, srv: srv, rot: rl, us: s.score.us, them: s.score.them,
      fund: extra && extra.fund, act: extra && extra.act, who: extra && extra.who });
    s.rally = newRally(s);
  }
  function afterChange(s) {
    if (window.VSS) VSS.reset();
    P.save(); P.render();
    if (!s.done && over(s)) {
      P.ask('Set concluso', 'Punteggio ' + s.score.us + '-' + s.score.them + '. Vuoi chiudere il set?', 'Chiudi set', false)
        .then(function (yes) { if (yes) { s.done = true; P.save(); P.render(); } });
    }
  }
  /* Chiamata da match.js quando si conferma la formazione di un nuovo set */
  function startSet(d, matchId) {
    var m = S().matches.filter(function (x) { return x.id === matchId; })[0];
    m.sets.push(newSet(m, m.sets.length + 1, cfgFrom(d)));
    P.save(); P.go('game', { matchId: matchId });
  }

  function chipsFor(f, s) {
    var t = P.getTeam(curMatch().teamId);
    var opts = S().schemes.filter(function (x) { return x.teamId === t.id && (x.side || 'us') === f[1]; });
    return '<h3 style="margin:12px 0 4px">' + f[2] + '</h3><div class="chips"><button class="chip' + (!s[f[0]] ? ' on' : '') +
      '" data-act="g-schema" data-f="' + f[0] + '" data-id="">Posizioni base</button>' + opts.map(function (x) {
        return '<button class="chip' + (s[f[0]] === x.id ? ' on' : '') + '" data-act="g-schema" data-f="' + f[0] + '" data-id="' + x.id + '">' + esc(x.name) + '</button>';
      }).join('') + '</div>';
  }

  function init(vsp) {
    P = vsp;
    var A = P.actions;
    P.views['game'] = view;
    window.VSG.api = { curMatch: curMatch, curSet: curSet, push: push, addPoint: addPoint, afterChange: afterChange,
      rotLabel: rotLabel, libAt: libAt, zoneOfSetter: zoneOfSetter, player: player, tokenPos: tokenPos, oppNum: oppNum };
    function M() { return curMatch(); }
    function SET() { return curSet(M()); }

    A['g-play'] = function (el) {
      var m = S().matches.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (!m.sets) m.sets = [];
      if (!m.sets.length) { m.sets.push(newSet(m, 1, cfgFrom(m))); P.save(); }
      P.go('game', { matchId: m.id });
    };
    A['g-exit'] = function () { P.go('home'); };
    A['g-point'] = function (el) { var s = SET(); if (s.done) return; addPoint(s, el.dataset.w, el.dataset.k); afterChange(s); };
    A['g-adj'] = function (el) {
      var s = SET(), k = el.dataset.s, v = s.score[k] + (+el.dataset.d);
      if (v < 0) return;
      push(s); s.score[k] = v; s.done = false;
      s.rallies.push({ w: null, kind: 'manuale', srv: s.serving, rot: rotLabel(s), us: s.score.us, them: s.score.them });
      afterChange(s);
    };
    A['g-undo'] = function () {
      var s = SET();
      if (!s.hist.length) { P.toast('Niente da annullare'); return; }
      var o = JSON.parse(s.hist.pop());
      if (o.na != null) s.actions.length = o.na;
      delete o.na; Object.assign(s, o); s.done = false;
      if (window.VSS) VSS.reset();
      P.save(); P.render();
    };
    A['g-flip'] = function () { var s = SET(); s.flip = !s.flip; P.save(); P.render(); };
    A['g-nosetter'] = function () { var s = SET(); push(s); s.noSetter = !s.noSetter; P.save(); P.render(); };
    A['g-phase'] = function (el) { var s = SET(); push(s); s.layerOv = el.dataset.v; s.phase = el.dataset.v === 'ric' ? 'ricezione' : 'difesa'; P.save(); P.render(); };
    A['g-orot'] = function (el) { var s = SET(); push(s); s.orot = (s.orot + 6 + (+el.dataset.d)) % 6; P.save(); P.render(); };

    A['g-nums'] = function () {
      var u = U(), name = u.draft ? u.draft.opponent.name : (curMatch() ? curMatch().opponent.name : '');
      if (!name || !name.trim()) { P.toast('Inserisci prima il nome dell\'avversaria'); return; }
      openNums(name);
    };
    document.addEventListener('input', function (e) {
      var d = e.target.dataset;
      if (!d || !d.onum) return;
      var o = S().opponents[d.okey] = S().opponents[d.okey] || { name: d.oname, nums: {} };
      var v = parseInt(e.target.value, 10);
      if (isNaN(v) || v < 0 || v > 99) delete o.nums[d.onum]; else o.nums[d.onum] = v;
      P.save(); P.render();
    });
    A['g-cambio'] = function () { var u = U(); u.cambio = !u.cambio; P.render(); };
    A['g-tok'] = function (el) { if (U().cambio) A['g-sub-open'](el); else if (window.VSS) VSS.pick(+el.dataset.z); };
    /* Cambi: nella finestra compaiono solo le scelte valide (regola del rientro); "Eccezione" le mostra tutte */
    function legalIds(m, s, z, exc) {
      var cur = s.base[z], starters = Object.keys(s.cfg.lineup).map(function (k) { return s.cfg.lineup[k]; });
      var onCourt = Object.keys(s.base).map(function (k) { return s.base[k]; });
      var bench = m.roster.filter(function (id) { return !has(onCourt, id) && id !== s.libero; });
      if (exc) return { ids: bench, why: '' };
      var entered = s.subs.map(function (x) { return x['in']; });
      if (!has(starters, cur)) {           // in campo c'e' una riserva: puo' uscire solo per la titolare che ha sostituito
        var rec = null;
        s.subs.forEach(function (x) { if (x['in'] === cur) rec = x; });
        var st = rec && has(starters, rec.out) ? rec.out : null;
        return { ids: st && has(bench, st) ? [st] : [], why: st ? '' : 'La riserva in campo \u00e8 entrata con un\'eccezione.' };
      }
      if (has(entered, cur)) return { ids: [], why: 'Questa titolare \u00e8 gi\u00e0 rientrata: non pu\u00f2 uscire di nuovo.' };
      return { ids: bench.filter(function (id) { return !has(starters, id) && !has(entered, id); }), why: '' };
    }
    function openSub(z, exc) {
      var m = M(), s = curSet(m), t = P.getTeam(m.teamId);
      if (s.done) return;
      var out = player(t, s.base[z]), lg = legalIds(m, s, z, exc);
      var list = t.players.filter(function (p) { return has(lg.ids, p.id); })
        .sort(function (a, b) { return a.number - b.number; }).map(function (p) {
          return '<button class="chip" data-act="g-sub" data-z="' + z + '" data-id="' + p.id + '"' + (exc ? ' data-exc="1"' : '') + '><b>' + p.number + '</b> ' + esc(p.name) + '<small>' + p.role + '</small></button>';
        }).join('');
      P.modal('<div class="dlg"><h3>Cambio in zona ' + z + (out ? ' &middot; esce ' + out.number + ' ' + esc(out.name) : '') + '</h3>' +
        '<p class="muted">Cambi usati: ' + s.subs.length + ' / ' + MAX_SUBS + '. Il libero non conta come cambio.' + (exc ? ' <strong>Modalit\u00e0 eccezione.</strong>' : '') + '</p>' +
        '<div class="chips">' + (list || '<span class="muted">' + (lg.why || 'Nessun cambio valido per questa zona.') + '</span>') + '</div>' +
        '<div class="row">' + (exc ? '' : '<button class="ghost" data-act="g-sub-exc" data-z="' + z + '">Eccezione: mostra tutte</button>') +
        '<button class="ghost" data-close>Chiudi</button></div></div>');
    }
    A['g-sub-open'] = function (el) { openSub(el.dataset.z, false); };
    A['g-sub-exc'] = function (el) { openSub(el.dataset.z, true); };
    A['g-sub'] = function (el) {
      var s = SET(), z = el.dataset.z, id = el.dataset.id;
      if (s.subs.length >= MAX_SUBS) { P.closeModal(); P.toast('Limite di ' + MAX_SUBS + ' cambi raggiunto'); return; }
      push(s);
      var out = s.base[z];
      s.subs.push({ z: +z, out: out, 'in': id, at: s.score.us + '-' + s.score.them, exc: el.dataset.exc === '1' });
      if (has(s.lfor, out) && !has(s.lfor, id)) s.lfor.push(id);
      s.base[z] = id;
      U().cambio = false;
      P.closeModal(); P.save(); P.render();
    };
    A['g-lib-open'] = function () {
      var m = M(), s = curSet(m), t = P.getTeam(m.teamId);
      var onCourt = Object.keys(s.base).map(function (k) { return s.base[k]; });
      var list = t.players.filter(function (p) { return has(m.roster, p.id) && !has(onCourt, p.id); })
        .sort(function (a, b) { return a.number - b.number; }).map(function (p) {
          return '<button class="chip' + (p.id === s.libero ? ' on' : '') + '" data-act="g-lib" data-id="' + p.id + '"><b>' + p.number + '</b> ' + esc(p.name) + '<small>' + p.role + '</small></button>';
        }).join('');
      P.modal('<div class="dlg"><h3>Cambio libero</h3><p class="muted">Non conta tra gli 8 cambi.</p><div class="chips">' +
        '<button class="chip' + (!s.libero ? ' on' : '') + '" data-act="g-lib" data-id="">Nessun libero</button>' + list + '</div>' +
        '<div class="row"><button class="ghost" data-close>Chiudi</button></div></div>');
    };
    A['g-lib'] = function (el) { var s = SET(); push(s); s.libero = el.dataset.id || null; P.closeModal(); P.save(); P.render(); };

    /* Richiamo dei blocchi di 6 rotazioni */
    function schemiDialog() {
      var s = SET();
      P.modal('<div class="dlg"><h3>Blocchi di schemi</h3><p class="muted">Si richiama l\'intero blocco (6 rotazioni). Vale da subito, anche a set in corso.</p>' +
        FIELDS.map(function (f) { return chipsFor(f, s); }).join('') + '<div class="row"><button class="primary" data-close>Fatto</button></div></div>');
      P.render();
    }
    A['g-schemi-open'] = schemiDialog;
    A['g-schema'] = function (el) { var s = SET(); s[el.dataset.f] = el.dataset.id || null; P.save(); schemiDialog(); };

    A['g-close'] = function () {
      var s = SET();
      P.ask('Chiudere il set?', 'Il set ' + s.n + ' finisce ' + s.score.us + '-' + s.score.them + '.', 'Chiudi set', false)
        .then(function (yes) { if (yes) { s.done = true; P.save(); P.render(); } });
    };
    /* Formazione del set successivo: riusa i passi "Ruoli" e "Sestetto" dell'impostazione partita */
    A['g-next'] = function () {
      var m = M(), last = SET(), c = last.cfg, n = m.sets.length + 1;
      var d = clone(m);
      d.lineup = clone(c.lineup); d.setters = c.setters.slice(); d.setterCount = Math.max(1, c.setters.length);
      d.libero = c.libero; d.liberoFor = c.liberoFor.slice(); d.rolesInit = true;
      d.schemeId = last.schId; d.oppSchemeId = last.oSchId;
      d.firstServe = n === 5 ? c.serve : (c.serve === 'us' ? 'them' : 'us');
      P.go('match-setup', { draft: d, step: 3, teamId: m.teamId, setMode: { matchId: m.id, n: n } });
    };
  }

  window.VSG = { init: init, startSet: startSet };
})();
