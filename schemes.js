/* Volley Scout Pro - Fase 3a: schemi di ricezione e difesa
   Uno schema ha 6 rotazioni; in ognuna le 6 zone (la zona = dove parte l'atleta) hanno una posizione
   x/y sul campo (x: 0 fondo -> 100 rete, y: 0 alto -> 100 basso) e, a scelta, il libero al posto di una zona.
   Rotazione 1 = sestetto di partenza; ogni rotazione ruota di una zona. */
(function () {
  'use strict';
  var P = null, drag = null;
  var ZONES = [4, 3, 2, 5, 6, 1];
  var DEFAULTS = {
    ricezione: { 4: [70, 12], 3: [74, 50], 2: [70, 88], 5: [30, 22], 6: [30, 50], 1: [30, 78] },
    difesa:    { 4: [88, 14], 3: [88, 50], 2: [88, 86], 5: [26, 14], 6: [14, 50], 1: [26, 86] }
  };
  var TYPES = [['ricezione', 'Ricezione'], ['difesa', 'Difesa']];
  var BASE = { 1: 'P', 2: 'S1', 3: 'C1', 4: 'O', 5: 'S2', 6: 'C2' }; // ruoli nel sestetto P1
  var ROT_LABELS = ['P1', 'P6', 'P5', 'P4', 'P3', 'P2'];
  /* ruolo dell'atleta che si trova in zona z nella rotazione i (0 = P1) */
  var DEFSIG = { 1: 'P1', 2: 'S1', 3: 'C2', 4: 'O1', 5: 'S2', 6: 'C1' }; // sestetto avversario di partenza
  var SIGLE = ['P1', 'P2', 'S1', 'S2', 'S3', 'S4', 'C1', 'C2', 'C3', 'C4', 'O1', 'O2'];
  function lab(sc, z, i) { var t = sc.side === 'them' ? (sc.sigle || DEFSIG) : BASE; return t[((z - 1 + i) % 6) + 1]; }

  function esc(x) { return P.esc(x); }
  function S() { return P.state(); }
  function U() { return P.ui(); }
  function $(s) { return document.querySelector(s); }
  function find(id) { return S().schemes.filter(function (s) { return s.id === id; })[0]; }
  function teamOf() { return P.getTeam(S().settings.activeTeamId) || S().teams[0] || null; }
  function defPos(type) {
    var o = {};
    ZONES.forEach(function (z) { o[z] = { x: DEFAULTS[type][z][0], y: DEFAULTS[type][z][1] }; });
    return o;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function seg(act, attr, cur, opts) {
    return '<div class="seg">' + opts.map(function (o) {
      return '<button class="' + (String(cur) === String(o[0]) ? 'on' : '') + '" data-act="' + act + '" data-' + attr + '="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }

  /* Regole di sovrapposizione al momento della battuta (solo schemi di ricezione) */
  function check(sc, r) {
    var out = { zones: {}, msgs: [] };
    if (sc.type !== 'ricezione') return out;
    var p = sc.rot[r];
    function bad(a, b, msg) { out.zones[a] = out.zones[b] = true; out.msgs.push(msg); }
    [[4, 3], [3, 2]].forEach(function (c) {
      if (!(p[c[0]].y < p[c[1]].y)) bad(c[0], c[1], 'Prima linea: ' + lab(sc, c[0], r) + ' e ' + lab(sc, c[1], r) + ' invertiti');
    });
    [[5, 6], [6, 1]].forEach(function (c) {
      if (!(p[c[0]].y < p[c[1]].y)) bad(c[0], c[1], 'Seconda linea: ' + lab(sc, c[0], r) + ' e ' + lab(sc, c[1], r) + ' invertiti');
    });
    [[4, 5], [3, 6], [2, 1]].forEach(function (c) {
      if (!(p[c[0]].x > p[c[1]].x)) bad(c[0], c[1], lab(sc, c[0], r) + ' deve stare davanti a ' + lab(sc, c[1], r));
    });
    return out;
  }
  function badRotations(sc) {
    var n = 0;
    for (var r = 0; r < 6; r++) if (check(sc, r).msgs.length) n++;
    return n;
  }

  /* ---------- Elenco ---------- */
  function listView() {
    var t = teamOf();
    if (!t) return null;
    var tab = U().tab || 'us';
    var items = S().schemes.filter(function (s) { return s.teamId === t.id && (s.side || 'us') === tab; });
    var rows = items.map(function (s) {
      var nb = badRotations(s), libs = s.libero.filter(function (z) { return z; }).length;
      return '<div class="team-card"><div class="info"><div class="name">' + esc(s.name) + '</div><div class="muted">' +
        '<span class="role-tag' + (s.type === 'difesa' ? ' l' : '') + '">' + (s.type === 'ricezione' ? 'Ricezione' : 'Difesa') + '</span> ' +
        (libs ? 'libero in ' + libs + ' rotazioni' : 'senza libero') +
        (nb ? ' &middot; <strong style="color:#b3261e">sovrapposizioni in ' + nb + ' rotazioni</strong>' : '') + '</div></div>' +
        '<button class="small primary" data-act="s-edit" data-id="' + s.id + '">Modifica</button>' +
        '<button class="small" data-act="s-dup" data-id="' + s.id + '">Duplica</button>' +
        '<button class="small danger" data-act="s-del" data-id="' + s.id + '">Elimina</button></div>';
    }).join('');
    return '<div class="bar"><button data-act="home">&larr; Home</button><h2>Schemi ricezione e difesa &middot; ' + esc(t.name) + '</h2></div>' +
      '<div class="panel"><div style="margin-bottom:12px">' + seg('s-tab', 'v', tab, [['us', 'Nostri blocchi'], ['them', 'Blocchi avversari']]) + '</div>' +
      '<div class="panel-h"><h2>Blocchi di 6 rotazioni (' + items.length + ')</h2><div style="display:flex;gap:8px">' +
      '<button class="primary" data-act="s-new" data-type="ricezione" data-side="' + tab + '">+ Ricezione</button>' +
      '<button class="primary" data-act="s-new" data-type="difesa" data-side="' + tab + '">+ Difesa</button></div></div>' +
      (rows ? '<div class="team-list">' + rows + '</div>'
            : '<div class="empty">Nessuno schema. Creane uno e trascina le zone sul campo.</div>') + '</div>';
  }

  function sigHtml(sc) {
    sc.sigle = sc.sigle || clone(DEFSIG);
    return '<label>Sestetto avversario di partenza (zona &rarr; sigla)</label><div class="sigs">' + [1, 2, 3, 4, 5, 6].map(function (z) {
      return '<label>Z' + z + '<select data-sg="' + z + '">' + SIGLE.map(function (x) {
        return '<option' + (sc.sigle[z] === x ? ' selected' : '') + '>' + x + '</option>';
      }).join('') + '</select></label>';
    }).join('') + '</div><label>Libero</label>' + seg('s-libsig', 'v', sc.lib || 'L1', [['L1', 'L1'], ['L2', 'L2']]);
  }

  /* ---------- Editor ---------- */
  function editView() {
    var u = U(), sc = find(u.schemeId);
    if (!sc) return null;
    var r = u.rot || 0, v = check(sc, r), lib = sc.libero[r];
    var toks = ZONES.map(function (z) {
      var p = sc.rot[r][z];
      return '<div class="tok' + (lib === z ? ' lib' : '') + (v.zones[z] ? ' bad' : '') + '" data-z="' + z +
        '" style="left:' + p.x + '%;top:' + p.y + '%" title="' + lab(sc, z, r) + ' (zona ' + z + ')">' + (lib === z ? (sc.side === 'them' ? (sc.lib || 'L1') : 'L') : lab(sc, z, r)) + '</div>';
    }).join('');
    var tabs = ROT_LABELS.map(function (l, i) { return [i, l]; });
    return '<div class="bar"><button data-act="s-list">&larr; Schemi</button><h2>' + esc(sc.name) + '</h2></div>' +
      '<div class="court-wrap"><div class="scourt" id="scourt"><i class="line3"></i>' + toks + '</div>' +
      '<div class="court-side panel"><label>Nome schema<input type="text" data-s="name" maxlength="40" value="' + esc(sc.name) + '"></label>' +
      '<label>Tipo</label>' + seg('s-type', 'v', sc.type, TYPES) +
      '<label>Squadra</label>' + seg('s-side', 'v', sc.side || 'us', [['us', 'Nostra'], ['them', 'Avversaria']]) +
      (sc.side === 'them' ? sigHtml(sc) : '') +
      '<label style="margin-top:6px">Rotazione</label>' + seg('s-rot', 'n', r, tabs) +
      '<p class="muted" style="margin-top:0">' + (sc.side === 'them' ? 'La rotazione \u00e8 indicata dalla zona del palleggiatore avversario (P1 = in zona 1).' :
        'P1 = palleggiatore in zona 1; poi P6, P5... ogni rotazione ruota di una zona. Ordine di partenza: P, S1, C1, O, S2, C2. L = libero.') + '</p>' +
      '<label>Libero al posto di</label>' + seg('s-lib', 'z', lib || '', [['', 'Nessuno'], [5, lab(sc, 5, r) + ' (zona 5)'], [6, lab(sc, 6, r) + ' (zona 6)'], [1, lab(sc, 1, r) + ' (zona 1)']]) +
      (sc.type === 'ricezione'
        ? (v.msgs.length ? '<div class="state-box warn">' + v.msgs.join('<br>') + '</div>'
                         : '<div class="state-box ok">Posizioni regolari (nessuna sovrapposizione)</div>') : '') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<button class="small" data-act="s-copyall">Copia su tutte le rotazioni</button>' +
      '<button class="small ghost" data-act="s-reset">Ripristina posizioni</button></div></div></div>';
  }

  /* ---------- Azioni ---------- */
  function init(vsp) {
    P = vsp;
    var A = P.actions;
    P.views['schemes'] = listView;
    P.views['scheme-edit'] = editView;
    function cur() { return find(U().schemeId); }

    A['s-list'] = function () {
      if (!teamOf()) { P.toast('Crea prima una squadra'); return; }
      P.go('schemes');
    };
    A['s-tab'] = function (el) { U().tab = el.dataset.v; P.render(); };
    A['s-side'] = function (el) {
      var sc = cur(); sc.side = el.dataset.v;
      if (sc.side === 'them' && !sc.sigle) sc.sigle = clone(DEFSIG);
      P.save(); P.render();
    };
    A['s-libsig'] = function (el) { cur().lib = el.dataset.v; P.save(); P.render(); };
    A['s-new'] = function (el) {
      var t = teamOf(), type = el.dataset.type, side = el.dataset.side === 'them' ? 'them' : 'us';
      var n = S().schemes.filter(function (s) { return s.teamId === t.id && s.type === type && (s.side || 'us') === side; }).length + 1;
      var sc = { id: P.uid(), teamId: t.id, type: type, side: side, sigle: side === 'them' ? clone(DEFSIG) : null, lib: 'L1',
        name: (side === 'them' ? 'Avv. ' : '') + (type === 'ricezione' ? 'Ricezione ' : 'Difesa ') + n, rot: [], libero: [null, null, null, null, null, null] };
      for (var i = 0; i < 6; i++) sc.rot.push(defPos(type));
      S().schemes.push(sc); P.save();
      P.go('scheme-edit', { schemeId: sc.id, rot: 0 });
    };
    A['s-edit'] = function (el) { P.go('scheme-edit', { schemeId: el.dataset.id, rot: 0 }); };
    A['s-dup'] = function (el) {
      var o = find(el.dataset.id), c = clone(o);
      c.id = P.uid(); c.name = o.name + ' (copia)';
      S().schemes.push(c); P.save(); P.render();
    };
    A['s-del'] = function (el) {
      var s = find(el.dataset.id);
      P.ask('Eliminare lo schema?', '<strong>' + esc(s.name) + '</strong> verr\u00e0 rimosso.', 'Elimina', true).then(function (yes) {
        if (!yes) return;
        S().schemes = S().schemes.filter(function (x) { return x.id !== s.id; });
        P.save(); P.render();
      });
    };
    A['s-rot'] = function (el) { U().rot = +el.dataset.n; P.render(); };
    A['s-type'] = function (el) { cur().type = el.dataset.v; P.save(); P.render(); };
    A['s-lib'] = function (el) { cur().libero[U().rot || 0] = el.dataset.z ? +el.dataset.z : null; P.save(); P.render(); };
    A['s-reset'] = function () { var sc = cur(); sc.rot[U().rot || 0] = defPos(sc.type); P.save(); P.render(); };
    A['s-copyall'] = function () {
      var sc = cur(), r = U().rot || 0;
      P.ask('Copiare su tutte le rotazioni?', 'Le posizioni e il libero di ' + ROT_LABELS[r] + ' sostituiranno quelli delle altre 5 rotazioni.', 'Copia', false).then(function (yes) {
        if (!yes) return;
        for (var i = 0; i < 6; i++) { sc.rot[i] = clone(sc.rot[r]); sc.libero[i] = sc.libero[r]; }
        P.save(); P.render(); P.toast('Copiato su tutte le rotazioni');
      });
    };

    document.addEventListener('change', function (e) {   // cambio di sigla in una zona: scambio se gia' usata
      var z = e.target.dataset && e.target.dataset.sg;
      if (!z || U().view !== 'scheme-edit') return;
      var sc = cur(), v = e.target.value;
      var other = Object.keys(sc.sigle).filter(function (k) { return sc.sigle[k] === v; })[0];
      if (other) sc.sigle[other] = sc.sigle[z];
      sc.sigle[z] = v; P.save(); P.render();
    });
    document.addEventListener('input', function (e) {
      if (e.target.dataset && e.target.dataset.s === 'name' && U().view === 'scheme-edit') {
        var sc = cur(); sc.name = e.target.value.trim() || 'Schema senza nome'; P.save();
        $('.bar h2').textContent = sc.name;
      }
    });

    /* Trascinamento dei cerchi (mouse e touch) */
    document.addEventListener('pointerdown', function (e) {
      var tk = e.target.closest && e.target.closest('.tok');
      if (!tk || U().view !== 'scheme-edit') return;
      e.preventDefault();
      tk.setPointerCapture(e.pointerId);
      drag = { tk: tk, z: tk.dataset.z, court: $('#scourt') };
    });
    document.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var b = drag.court.getBoundingClientRect();
      var x = Math.round(Math.min(97, Math.max(3, (e.clientX - b.left) / b.width * 100)));
      var y = Math.round(Math.min(97, Math.max(3, (e.clientY - b.top) / b.height * 100)));
      drag.tk.style.left = x + '%'; drag.tk.style.top = y + '%';
      cur().rot[U().rot || 0][drag.z] = { x: x, y: y };
    });
    function end() { if (!drag) return; drag = null; P.save(); P.render(); }
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
  }

  window.VSC = { init: init, lab: lab, defPos: defPos, ROT_LABELS: ROT_LABELS };
})();
