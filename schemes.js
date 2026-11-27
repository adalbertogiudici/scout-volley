/* Volley Scout Pro - blocchi di schemi
   Un blocco (es. "Squadra A") contiene le 6 rotazioni (P1, P6, P5, P4, P3, P2) e, per ogni rotazione, tre schieramenti:
     ric    = ricezione (noi riceviamo la battuta)
     difRic = difesa da ricezione (difendiamo dopo aver ricevuto e attaccato: cambiopalla)
     difBat = difesa da battuta (difendiamo dopo aver battuto: breakpoint)
   Ogni schieramento ha le 6 zone (la zona = dove si trova l'atleta in quella rotazione) con posizione x/y sul campo
   (x: 0 fondo -> 100 rete, y: 0 alto -> 100 basso) e, a scelta per rotazione, il libero al posto di una zona. */
(function () {
  'use strict';
  var P = null, drag = null;
  var ZONES = [4, 3, 2, 5, 6, 1];
  var DEFAULTS = {
    ricezione: { 4: [70, 12], 3: [74, 50], 2: [70, 88], 5: [30, 22], 6: [30, 50], 1: [30, 78] },
    difesa:    { 4: [88, 14], 3: [88, 50], 2: [88, 86], 5: [26, 14], 6: [14, 50], 1: [26, 86] }
  };
  var BASE = { 1: 'P', 2: 'S1', 3: 'C1', 4: 'O', 5: 'S2', 6: 'C2' }; // ruoli nel sestetto P1
  var ROT_LABELS = ['P1', 'P6', 'P5', 'P4', 'P3', 'P2'];
  var LAYERS = [['ric', 'Ricezione'], ['difRic', 'Dif. da ricezione'], ['difBat', 'Dif. da battuta']];
  var LAYER_HELP = { ric: 'Come ci schieriamo quando riceviamo la battuta.',
    difRic: 'Come difendiamo dopo aver ricevuto e attaccato (cambiopalla).',
    difBat: 'Come difendiamo dopo aver battuto (breakpoint).' };
  var DEFSIG = { 1: 'P1', 2: 'S1', 3: 'C2', 4: 'O1', 5: 'S2', 6: 'C1' }; // sestetto avversario di partenza
  var SIGLE = ['P1', 'P2', 'S1', 'S2', 'S3', 'S4', 'C1', 'C2', 'C3', 'C4', 'O1', 'O2'];

  function esc(x) { return P.esc(x); }
  function S() { return P.state(); }
  function U() { return P.ui(); }
  function $(s) { return document.querySelector(s); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function find(id) { return S().schemes.filter(function (s) { return s.id === id; })[0]; }
  function teamOf() { return P.getTeam(S().settings.activeTeamId) || S().teams[0] || null; }
  function kindOf(layer) { return layer === 'ric' ? 'ricezione' : 'difesa'; }
  function defPos(type) {
    var o = {};
    ZONES.forEach(function (z) { o[z] = { x: DEFAULTS[type][z][0], y: DEFAULTS[type][z][1] }; });
    return o;
  }
  function lab(sc, z, i) { var t = sc.side === 'them' ? (sc.sigle || DEFSIG) : BASE; return t[((z - 1 + i) % 6) + 1]; }
  function seg(act, attr, cur, opts) {
    return '<div class="seg">' + opts.map(function (o) {
      return '<button class="' + (String(cur) === String(o[0]) ? 'on' : '') + '" data-act="' + act + '" data-' + attr + '="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }

  /* Adegua i blocchi creati con le versioni precedenti (schemi di ricezione e di difesa separati) */
  function norm(sc) {
    if (sc.v === 2) return sc;
    var old = sc.rot || [], t = sc.type, out = [];
    for (var i = 0; i < 6; i++) {
      var o = old[i];
      out.push(t === 'difesa'
        ? { ric: defPos('ricezione'), difRic: o ? clone(o) : defPos('difesa'), difBat: o ? clone(o) : defPos('difesa') }
        : { ric: o ? clone(o) : defPos('ricezione'), difRic: defPos('difesa'), difBat: defPos('difesa') });
    }
    sc.rot = out; sc.v = 2; delete sc.type;
    return sc;
  }
  /* posizione di una zona in una rotazione e fase (usata anche dalla schermata di gioco) */
  function pos(sc, rot, layer, z) {
    if (sc) norm(sc);
    var L = sc && sc.rot && sc.rot[rot] && sc.rot[rot][layer];
    return (L && L[z]) || defPos(kindOf(layer))[z];
  }

  /* Regole di sovrapposizione al momento della battuta (solo schieramento di ricezione) */
  function check(sc, r) {
    var out = { zones: {}, msgs: [] }, p = sc.rot[r].ric;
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
      norm(s);
      var nb = badRotations(s), libs = s.libero.filter(function (z) { return z; }).length;
      return '<div class="team-card"><div class="info"><div class="name">' + esc(s.name) + '</div><div class="muted">6 rotazioni &middot; ' +
        (libs ? 'libero in ' + libs + ' rotazioni' : 'senza libero') +
        (nb ? ' &middot; <strong style="color:#b3261e">sovrapposizioni in ricezione in ' + nb + ' rotazioni</strong>' : '') + '</div></div>' +
        '<button class="small primary" data-act="s-edit" data-id="' + s.id + '">Modifica</button>' +
        '<button class="small" data-act="s-dup" data-id="' + s.id + '">Duplica</button>' +
        '<button class="small danger" data-act="s-del" data-id="' + s.id + '">Elimina</button></div>';
    }).join('');
    return '<div class="bar"><button data-act="home">&larr; Home</button><h2>Schemi &middot; ' + esc(t.name) + '</h2></div>' +
      '<div class="panel"><div style="margin-bottom:12px">' + seg('s-tab', 'v', tab, [['us', 'Nostri blocchi'], ['them', 'Blocchi avversari']]) + '</div>' +
      '<div class="panel-h"><h2>Blocchi (' + items.length + ')</h2><button class="primary" data-act="s-new" data-side="' + tab + '">+ Nuovo blocco</button></div>' +
      '<p class="muted">Un blocco contiene le 6 rotazioni e, per ognuna, ricezione, difesa da ricezione e difesa da battuta. Lo richiami intero prima o durante il set.</p>' +
      (rows ? '<div class="team-list">' + rows + '</div>'
            : '<div class="empty">Nessun blocco. Creane uno e trascina le zone sul campo.</div>') + '</div>';
  }

  /* ---------- Editor ---------- */
  function sigHtml(sc) {
    sc.sigle = sc.sigle || clone(DEFSIG);
    return '<label>Sestetto avversario di partenza (zona &rarr; sigla)</label><div class="sigs">' + [1, 2, 3, 4, 5, 6].map(function (z) {
      return '<label>Z' + z + '<select data-sg="' + z + '">' + SIGLE.map(function (x) {
        return '<option' + (sc.sigle[z] === x ? ' selected' : '') + '>' + x + '</option>';
      }).join('') + '</select></label>';
    }).join('') + '</div><label>Libero</label>' + seg('s-libsig', 'v', sc.lib || 'L1', [['L1', 'L1'], ['L2', 'L2']]);
  }

  function editView() {
    var u = U(), sc = find(u.schemeId);
    if (!sc) return null;
    norm(sc);
    var r = u.rot || 0, layer = u.layer || 'ric', v = layer === 'ric' ? check(sc, r) : { zones: {}, msgs: [] }, lib = sc.libero[r];
    var toks = ZONES.map(function (z) {
      var p = sc.rot[r][layer][z];
      return '<div class="tok' + (lib === z ? ' lib' : '') + (v.zones[z] ? ' bad' : '') + '" data-z="' + z +
        '" style="left:' + p.x + '%;top:' + p.y + '%" title="' + lab(sc, z, r) + ' (zona ' + z + ')">' +
        (lib === z ? (sc.side === 'them' ? (sc.lib || 'L1') : 'L') : lab(sc, z, r)) + '</div>';
    }).join('');
    var tabs = ROT_LABELS.map(function (l, i) { return [i, l]; });
    return '<div class="bar"><button data-act="s-list">&larr; Schemi</button><h2>' + esc(sc.name) + '</h2></div>' +
      '<div class="court-wrap"><div class="scourt" id="scourt"><i class="line3"></i>' + toks + '</div>' +
      '<div class="court-side panel"><label>Nome del blocco<input type="text" data-s="name" maxlength="40" value="' + esc(sc.name) + '"></label>' +
      '<label>Squadra</label>' + seg('s-side', 'v', sc.side || 'us', [['us', 'Nostra'], ['them', 'Avversaria']]) +
      (sc.side === 'them' ? sigHtml(sc) : '') +
      '<label style="margin-top:6px">Rotazione</label>' + seg('s-rot', 'n', r, tabs) +
      '<p class="muted" style="margin-top:0">' + (sc.side === 'them' ? 'La rotazione \u00e8 indicata dalla zona del palleggiatore avversario (P1 = in zona 1).' :
        'P1 = palleggiatore in zona 1; poi P6, P5... ogni rotazione ruota di una zona. Ordine di partenza: P, S1, C1, O, S2, C2. L = libero.') + '</p>' +
      '<label>Schieramento</label>' + seg('s-layer', 'v', layer, LAYERS) +
      '<p class="muted" style="margin-top:0">' + LAYER_HELP[layer] + '</p>' +
      '<label>Libero al posto di (vale per tutta la rotazione)</label>' + seg('s-lib', 'z', lib || '', [['', 'Nessuno'], [5, lab(sc, 5, r) + ' (zona 5)'], [6, lab(sc, 6, r) + ' (zona 6)'], [1, lab(sc, 1, r) + ' (zona 1)']]) +
      (layer === 'ric'
        ? (v.msgs.length ? '<div class="state-box warn">' + v.msgs.join('<br>') + '</div>'
                         : '<div class="state-box ok">Posizioni regolari (nessuna sovrapposizione)</div>') : '') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      (layer !== 'ric' ? '<button class="small" data-act="s-fromric">Parti dalla ricezione</button>' : '') +
      '<button class="small" data-act="s-copyall">Copia su tutte le rotazioni</button>' +
      '<button class="small ghost" data-act="s-reset">Ripristina posizioni</button></div></div></div>';
  }

  /* ---------- Azioni ---------- */
  function init(vsp) {
    P = vsp;
    var A = P.actions;
    P.views['schemes'] = listView;
    P.views['scheme-edit'] = editView;
    S().schemes.forEach(norm);
    function cur() { return find(U().schemeId); }
    function layer() { return U().layer || 'ric'; }

    A['s-list'] = function () {
      if (!teamOf()) { P.toast('Crea prima una squadra'); return; }
      P.go('schemes', { tab: U().tab });
    };
    A['s-tab'] = function (el) { U().tab = el.dataset.v; P.render(); };
    A['s-side'] = function (el) {
      var sc = cur(); sc.side = el.dataset.v;
      if (sc.side === 'them' && !sc.sigle) sc.sigle = clone(DEFSIG);
      P.save(); P.render();
    };
    A['s-libsig'] = function (el) { cur().lib = el.dataset.v; P.save(); P.render(); };
    A['s-new'] = function (el) {
      var t = teamOf(), side = el.dataset.side === 'them' ? 'them' : 'us';
      var n = S().schemes.filter(function (s) { return s.teamId === t.id && (s.side || 'us') === side; }).length + 1;
      var sc = { id: P.uid(), v: 2, teamId: t.id, side: side, sigle: side === 'them' ? clone(DEFSIG) : null, lib: 'L1',
        name: (side === 'them' ? 'Avv. blocco ' : 'Blocco ') + n, rot: [], libero: [null, null, null, null, null, null] };
      for (var i = 0; i < 6; i++) sc.rot.push({ ric: defPos('ricezione'), difRic: defPos('difesa'), difBat: defPos('difesa') });
      S().schemes.push(sc); P.save();
      P.go('scheme-edit', { schemeId: sc.id, rot: 0, layer: 'ric', tab: side });
    };
    A['s-edit'] = function (el) { P.go('scheme-edit', { schemeId: el.dataset.id, rot: 0, layer: 'ric', tab: U().tab }); };
    A['s-dup'] = function (el) {
      var o = find(el.dataset.id), c = clone(o);
      c.id = P.uid(); c.name = o.name + ' (copia)';
      S().schemes.push(c); P.save(); P.render();
    };
    A['s-del'] = function (el) {
      var s = find(el.dataset.id);
      P.ask('Eliminare il blocco?', '<strong>' + esc(s.name) + '</strong> verr\u00e0 rimosso.', 'Elimina', true).then(function (yes) {
        if (!yes) return;
        S().schemes = S().schemes.filter(function (x) { return x.id !== s.id; });
        P.save(); P.render();
      });
    };
    A['s-rot'] = function (el) { U().rot = +el.dataset.n; P.render(); };
    A['s-layer'] = function (el) { U().layer = el.dataset.v; P.render(); };
    A['s-lib'] = function (el) { cur().libero[U().rot || 0] = el.dataset.z ? +el.dataset.z : null; P.save(); P.render(); };
    A['s-reset'] = function () { var sc = cur(); sc.rot[U().rot || 0][layer()] = defPos(kindOf(layer())); P.save(); P.render(); };
    A['s-fromric'] = function () { var sc = cur(), r = U().rot || 0; sc.rot[r][layer()] = clone(sc.rot[r].ric); P.save(); P.render(); };
    A['s-copyall'] = function () {
      var sc = cur(), r = U().rot || 0, ly = layer(), name = LAYERS.filter(function (x) { return x[0] === ly; })[0][1];
      P.ask('Copiare su tutte le rotazioni?', 'Le posizioni di "' + name + '" e il libero di ' + ROT_LABELS[r] + ' sostituiranno quelli delle altre 5 rotazioni (solo per questo schieramento).', 'Copia', false).then(function (yes) {
        if (!yes) return;
        for (var i = 0; i < 6; i++) { sc.rot[i][ly] = clone(sc.rot[r][ly]); sc.libero[i] = sc.libero[r]; }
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
        var sc = cur(); sc.name = e.target.value.trim() || 'Blocco senza nome'; P.save();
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
      cur().rot[U().rot || 0][layer()][drag.z] = { x: x, y: y };
    });
    function end() { if (!drag) return; drag = null; P.save(); P.render(); }
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
  }

  window.VSC = { init: init, lab: lab, defPos: defPos, pos: pos, norm: norm, ROT_LABELS: ROT_LABELS };
})();
