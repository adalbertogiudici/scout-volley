/* Volley Scout Pro - scouting delle azioni
   Ogni azione (battuta, ricezione, alzata, attacco, muro, difesa) viene salvata in set.actions con fase
   (cambiopalla / breakpoint / contrattacco), rotazione, atleta, simbolo, avversaria coinvolta, tipo, zone.
   I simboli (3-6 per fondamentale) hanno un significato configurabile: punto, errore, positivo, neutro, negativo. */
(function () {
  'use strict';
  var P = null, G = null;
  var ALL = ['#', '+', '!', '/', '-', '='];
  var FUNDS = [['battuta', 'Battuta'], ['ricezione', 'Ricezione'], ['alzata', 'Alzata'], ['attacco', 'Attacco'], ['muro', 'Muro'], ['difesa', 'Difesa']];
  var KINDS = [['punto', 'Punto'], ['positivo', 'Positivo'], ['neutro', 'Neutro'], ['negativo', 'Negativo'], ['errore', 'Errore']];
  var DEF = {
    battuta:   { '#': ['punto', 'Ace'], '+': ['positivo', 'Ricezione difficile'], '!': ['neutro', 'Ricezione facile'], '-': ['negativo', 'Ricezione ottima'], '=': ['errore', 'Errore'] },
    ricezione: { '#': ['positivo', 'Perfetta'], '+': ['positivo', 'Positiva'], '!': ['neutro', 'Discreta'], '-': ['negativo', 'Scarsa'], '/': ['negativo', 'Rigiocata'], '=': ['errore', 'Ace avversario'] },
    alzata:    { '#': ['positivo', 'Perfetta'], '+': ['positivo', 'Buona'], '!': ['neutro', 'Discreta'], '-': ['negativo', 'Difficile'], '=': ['errore', 'Errore'] },
    attacco:   { '#': ['punto', 'Punto'], '+': ['positivo', 'Positivo'], '!': ['neutro', 'Difeso'], '-': ['negativo', 'Negativo'], '/': ['errore', 'Murato'], '=': ['errore', 'Errore'] },
    muro:      { '#': ['punto', 'Punto muro'], '+': ['positivo', 'Tocco positivo'], '!': ['neutro', 'Tocco'], '-': ['negativo', 'Subito'], '=': ['errore', 'Errore'] },
    difesa:    { '#': ['positivo', 'Perfetta'], '+': ['positivo', 'Positiva'], '!': ['neutro', 'Discreta'], '-': ['negativo', 'Scarsa'], '=': ['errore', 'Persa'] }
  };
  var SERVE = ['Float', 'Jump float', 'Jump spin'], ATT = ['Alta', 'Veloce', 'Pipe', 'Pallonetto'];
  var TYPES = { battuta: SERVE, ricezione: SERVE, alzata: [], attacco: ATT, muro: ATT, difesa: ATT };
  var CENTRAL = ['1', '2', '7', 'Gancio', 'L', 'Fast'];   // attacchi dei centrali (si attivano nelle impostazioni)
  var PHASES = { cambiopalla: 'Cambiopalla', breakpoint: 'Breakpoint', contrattacco: 'Contrattacco' };

  function esc(x) { return P.esc(x); }
  function sc() { var u = P.ui(); if (!u.sc) u.sc = { tip: 'coperto' }; return u.sc; }

  function centralTypes() {
    var st = P.state().settings;
    if (!st.centralTypes) st.centralTypes = CENTRAL.slice();
    return st.centralTypes;
  }
  function actorPlayer(s, t, c) { return c.z ? G.player(t, G.libAt(s, c.z) ? s.libero : s.base[c.z]) : null; }
  /* tipi di attacco proposti: per i centrali (nostri che attaccano, avversari che affrontiamo) quelli scelti nelle impostazioni */
  function typesFor(fund, s, t, c) {
    var p = actorPlayer(s, t, c);
    if (fund === 'attacco' && p && (p.role === 'C' || p.role2 === 'C')) return { list: centralTypes(), cen: true };
    if ((fund === 'difesa' || fund === 'muro') && c.opp && c.opp.charAt(0) === 'C') return { list: centralTypes(), cen: true };
    return { list: TYPES[fund] || [], cen: false };
  }

  /* ---------- Simboli ---------- */
  function build(f) {
    var o = {};
    ALL.forEach(function (sy) { var d = DEF[f][sy]; o[sy] = d ? { on: true, k: d[0], l: d[1] } : { on: false, k: 'neutro', l: '' }; });
    return o;
  }
  function cfg(f) {
    var st = P.state().settings;
    st.symbols = st.symbols || {};
    if (!st.symbols[f]) st.symbols[f] = build(f);
    return st.symbols[f];
  }
  function syms(f) {
    var c = cfg(f);
    return ALL.filter(function (sy) { return c[sy].on; }).map(function (sy) { return { s: sy, k: c[sy].k, l: c[sy].l }; });
  }
  function symView() {
    var rows = FUNDS.map(function (f) {
      var c = cfg(f[0]);
      return '<div class="panel" style="margin-bottom:12px"><div class="panel-h"><h3 style="margin:0">' + f[1] + '</h3>' +
        '<button class="small ghost" data-act="sym-reset" data-f="' + f[0] + '">Ripristina</button></div><table><tbody>' +
        ALL.map(function (sy) {
          var e = c[sy], at = ' data-sf="' + f[0] + '" data-ss="' + sy + '"';
          return '<tr><td style="width:70px"><label style="margin:0"><input type="checkbox"' + at + ' data-sx="on"' + (e.on ? ' checked' : '') +
            '> <b style="font-size:20px">' + sy + '</b></label></td><td style="width:170px"><select' + at + ' data-sx="k">' +
            KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (e.k === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') +
            '</select></td><td><input type="text"' + at + ' data-sx="l" maxlength="30" placeholder="Descrizione" value="' + esc(e.l) + '"></td></tr>';
        }).join('') + '</tbody></table></div>';
    }).join('');
    var ct = centralTypes();
    var central = '<div class="panel" style="margin-bottom:12px"><h3>Attacchi dei centrali</h3>' +
      '<p class="muted">Scegli quelli che le squadre giocano. Compaiono prima dell\'esito quando attacca una centrale (nostra o avversaria) e sono riportati nelle tabelle.</p>' +
      '<div class="chips">' + CENTRAL.map(function (x) {
        return '<label class="chip' + (ct.indexOf(x) > -1 ? ' on' : '') + '" style="margin:0"><input type="checkbox" data-ct="' + x + '"' + (ct.indexOf(x) > -1 ? ' checked' : '') + '> ' + esc(x) + '</label>';
      }).join('') + '</div></div>';
    return '<div class="bar"><button data-act="home">&larr; Home</button><h2>Impostazioni scouting</h2></div>' + central +
      '<p class="muted">Per ogni fondamentale tieni attivi da 3 a 6 simboli e scegli cosa significano. <strong>Punto</strong> = punto per noi, ' +
      '<strong>Errore</strong> = punto per l\'avversaria; gli altri lasciano proseguire l\'azione. Lo stesso simbolo pu\u00f2 avere significati diversi in ogni fondamentale.</p>' + rows;
  }

  /* ---------- Logica ---------- */
  function zoneAt(x, y) {
    var front = x >= 50, row = y < 33.3 ? 0 : y < 66.7 ? 1 : 2;
    return [front ? 4 : 5, front ? 3 : 6, front ? 2 : 1][row];
  }
  /* 9 zone: colonna 0 fondo - 2 rete, riga 0 alto - 2 basso (coordinate del campo, come negli schemi) */
  function cellAt(x, y) { return (y < 33.3 ? 0 : y < 66.7 ? 1 : 2) * 3 + (x < 33.3 ? 0 : x < 66.7 ? 1 : 2); }
  function nextFund(s, f) {
    return { battuta: 'muro', ricezione: s.optSet ? 'alzata' : 'attacco', alzata: 'attacco', attacco: 'muro', muro: 'difesa', difesa: s.optSet ? 'alzata' : 'attacco' }[f];
  }
  function oppZone(s, sg) {
    var fake = { side: 'them' };
    for (var z = 1; z <= 6; z++) if (VSC.lab(fake, z, s.orot) === sg) return z;
    return null;
  }

  function commit(sy) {
    var m = G.curMatch(), s = G.curSet(m), t = P.getTeam(m.teamId), c = sc();
    var fund = c.fund || s.rally.next, z = null, who = null;
    if (fund === 'battuta') { z = 1; who = s.base[1]; }
    else if (fund === 'alzata') { if (!s.noSetter) { z = G.zoneOfSetter(s.base, s.setters); who = z ? s.base[z] : null; } }
    else {
      if (!c.z) { P.toast('Tocca l\'atleta in campo'); return; }
      z = c.z; who = G.libAt(s, z) ? s.libero : s.base[z];
    }
    var p = who && G.player(t, who);
    var tf = typesFor(fund, s, t, c);
    /* mani out: punto dopo un tocco a muro con palla uscita. Si registra col bottone "Mani out", oppure toccando il muro
       (striscia a rete) e poi il punto d'uscita (anche fuori campo). Se l'uscita e' dentro il campo e' un punto normale. */
    var isAtt = fund === 'attacco', blk = isAtt && c.blk ? 1 : 0;
    var inside = c.to && c.to.side === 'them' && !c.to.out && c.to.cell != null;
    var mo = isAtt && sy.k === 'punto' && (c.mo || (blk && !inside)) ? 1 : 0;
    /* zona di caduta dedotta: dove si trova l'avversaria che difende/riceve (nostro attacco e battuta),
       oppure dove si trova la nostra difensora/ricevitrice (ricezione, difesa, muro); il tocco sul campo ha la precedenza */
    var cell = null, cside = null, oz = c.opp ? oppZone(s, c.opp) : null;
    if (fund === 'attacco' || fund === 'battuta') {
      cside = 'them';
      if (c.to && c.to.side === 'them') cell = c.to.cell;
      else if (oz) { var q = G.tokenPos(s, 'them', oz); cell = cellAt(q.x, q.y); }
    } else if (z) {
      cside = 'us';
      if (c.to && c.to.side === 'us') cell = c.to.cell;
      else { var q2 = G.tokenPos(s, 'us', z); cell = cellAt(q2.x, q2.y); }
    }
    if (mo) cell = null;   // la mani out non entra nella mappa delle 9 zone: ha un conteggio a parte
    G.push(s);
    var a = {
      id: P.uid(), t: Date.now(), set: s.n, rn: s.rallies.length, fund: fund,
      ph: fund === 'battuta' ? 'breakpoint' : (s.rally.cyc === 0 ? s.rally.start : 'contrattacco'), cyc: s.rally.cyc,
      who: who, num: p ? p.number : null, z: z, sym: sy.s, k: sy.k, l: sy.l,
      opp: c.opp || null, onum: c.opp ? G.oppNum(m, c.opp) : null, oz: oz, cell: cell, cside: cside, az: fund === 'attacco' ? z : oz, type: (c.type && tf.list.indexOf(c.type) > -1) ? c.type : null, cen: tf.cen ? 1 : 0, from: c.from || null,
      to: c.to ? { side: c.to.side, z: c.to.z } : null, tip: fund === 'attacco' ? c.tip : null,
      mo: mo, blk: blk, exit: isAtt && c.to && c.to.out ? c.to.out : null,
      rot: G.rotLabel(s), orot: s.orot, noSetter: s.noSetter, srv: s.serving, us: s.score.us, them: s.score.them
    };
    s.actions.push(a);
    if (sy.k === 'punto' || sy.k === 'errore') {
      G.addPoint(s, sy.k === 'punto' ? 'us' : 'them', sy.k, true, { fund: fund, act: a.id, who: who });
    } else {
      if (fund === 'attacco') s.rally.cyc++;
      s.rally.next = nextFund(s, fund);
      if (fund !== 'ricezione' && fund !== 'alzata') s.phase = 'difesa';
      s.layerOv = null;
    }
    G.afterChange(s);
  }

  /* ---------- Composer ---------- */
  function chips(act, attr, list, cur) {
    return list.map(function (v) {
      return '<button class="chip' + (cur === v ? ' on' : '') + '" data-act="' + act + '" data-v="' + v + '">' + v + '</button>';
    }).join('');
  }
  function composer(m, s, t) {
    if (s.done) return '';
    var c = sc(), fund = c.fund || s.rally.next;
    var who;
    if (fund === 'battuta') who = 'Battuta: atleta in zona 1';
    else if (fund === 'alzata') who = s.noSetter ? 'Senza palleggiatore' : 'Palleggiatore in campo (automatico)';
    else if (c.z) {
      var p = G.player(t, G.libAt(s, c.z) ? s.libero : s.base[c.z]);
      who = p ? '<b>' + p.number + '</b> ' + esc(p.name) + ' (zona ' + c.z + ')' : '';
    } else who = '<span class="warn-txt">Tocca l\'atleta in campo</span>';
    var hint = { battuta: 'Facoltativo: avversaria colpita', ricezione: 'Facoltativo: da dove ha battuto, tipo', alzata: '',
      attacco: 'Facoltativo: avversaria che difende; oppure Mani out, oppure muro + uscita', muro: 'Facoltativo: avversaria che attacca',
      difesa: 'Facoltativo: avversaria che attacca' }[fund];
    var tf = typesFor(fund, s, t, c), typ = tf.list;
    var on = c.opp ? G.oppNum(m, c.opp) : null;
    var info = (c.opp ? ' &middot; avversaria <b>' + c.opp + '</b>' + (on != null ? ' (n. ' + on + ')' : '') : '') + (c.mo ? ' &middot; <b>mani out</b>' : '') + (c.blk ? ' &middot; muro toccato' : '') +
      (c.to ? (c.to.out ? ' &middot; palla uscita: ' + c.to.out : ' &middot; palla in zona ' + c.to.z + (c.to.side === 'them' ? ' avv.' : ' nostra')) : '');
    var recent = s.actions.slice(-6).reverse().map(function (a) {
      return '<span class="act k-' + a.k + '" title="' + esc(a.l) + '">' + a.fund.slice(0, 3) + ' ' + (a.num != null ? a.num : '-') + ' <b>' + a.sym + '</b></span>';
    }).join('');
    return '<div class="panel composer"><div class="crow"><div class="cfund">' + FUNDS.map(function (f) {
        return '<button class="' + (fund === f[0] ? 'primary' : '') + '" data-act="g-fund" data-f="' + f[0] + '">' + f[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="crow"><div>' + who + info + '</div>' + (hint ? '<div class="muted">' + hint + '</div>' : '') +
      '<button class="small ghost" data-act="g-clear-sc">Azzera selezione</button></div>' +
      ((typ.length || fund === 'battuta' || fund === 'ricezione' || fund === 'attacco') ? '<div class="crow">' +
        (typ.length ? '<span class="muted">' + (tf.cen ? 'Attacco centrale' : 'Tipo') + '</span>' + chips('g-ctype', 'v', typ, c.type) : '') +
        (fund === 'ricezione' || fund === 'battuta' ? '<span class="muted">Da zona</span>' + chips('g-cfrom', 'v', ['5', '6', '1'], c.from) : '') +
        (fund === 'attacco' ? '<button class="small ' + (c.blk ? 'primary' : '') + '" data-act="g-blk">Muro toccato</button>' + '<button class="small" data-act="g-tip">Pallonetto avv.: <b>' + (c.tip === 'scoperto' ? 'nessuno' : 'coperto') + '</b></button>' : '') + '</div>' : '') +
      '<div class="csyms">' + syms(fund).map(function (y) {
        return '<button class="sy k-' + y.k + '" data-act="g-sym" data-s="' + y.s + '"><span class="sym">' + y.s + '</span><span class="sl">' + esc(y.l) + '</span></button>';
      }).join('') + (fund === 'attacco' ? '<button class="sy k-punto mo" data-act="g-mosym"><span class="sym">MO</span><span class="sl">Mani out</span></button>' : '') + '</div>' + '<div class="crow recent"><span class="muted">Fase: <b>' + (PHASES[s.rally.cyc === 0 ? s.rally.start : 'contrattacco']) + '</b></span>' +
        '<button class="small ' + (s.optSet ? 'primary' : 'ghost') + '" data-act="g-optset">Scout alzata: ' + (s.optSet ? 's\u00ec' : 'no') + '</button>' +
        (recent ? '<span class="muted">Ultime</span>' + recent : '') + '</div>' + '</div>';
  }

  function init(vsp) {
    P = vsp; G = window.VSG.api;
    var A = P.actions;
    P.views['symbols'] = symView;
    A['sym-open'] = function () { P.go('symbols'); };
    A['sym-reset'] = function (el) { P.state().settings.symbols[el.dataset.f] = build(el.dataset.f); P.save(); P.render(); };
    A['g-fund'] = function (el) { sc().fund = el.dataset.f; P.render(); };
    A['g-ctype'] = function (el) { var c = sc(); c.type = c.type === el.dataset.v ? null : el.dataset.v; P.render(); };
    A['g-cfrom'] = function (el) { var c = sc(); c.from = c.from === el.dataset.v ? null : el.dataset.v; P.render(); };
    /* "Mani out": registra subito l'attacco come punto (primo simbolo "punto" dell'attacco) con la mani out */
    A['g-mosym'] = function () {
      var y = syms('attacco').filter(function (x) { return x.k === 'punto'; })[0];
      if (!y) { P.toast('Nessun simbolo "punto" attivo per l\'attacco: attivalo nelle impostazioni'); return; }
      var c = sc(); c.fund = 'attacco'; c.mo = true; c.to = null; c.blk = false;
      commit(y);
    };
    A['g-mo'] = function () { var c = sc(); c.mo = !c.mo; if (c.mo) { c.to = null; c.blk = false; } P.render(); };
    A['g-blk'] = function () { var c = sc(); c.blk = !c.blk; if (c.blk) c.mo = false; P.render(); };
    A['g-tip'] = function () { var c = sc(); c.tip = c.tip === 'scoperto' ? 'coperto' : 'scoperto'; P.render(); };
    A['g-clear-sc'] = function () { reset(); P.render(); };
    A['g-optset'] = function () { var s = G.curSet(G.curMatch()); s.optSet = !s.optSet; P.save(); P.render(); };
    A['g-otok'] = function (el) { var c = sc(); c.opp = c.opp === el.dataset.sg ? null : el.dataset.sg; P.render(); };
    A['g-sym'] = function (el) {
      var m = G.curMatch(), s = G.curSet(m), fund = sc().fund || s.rally.next;
      var y = syms(fund).filter(function (x) { return x.s === el.dataset.s; })[0];
      if (y) commit(y);
    };

    /* tocco sul campo (fuori dalle atlete): zona in cui e' caduta la palla; tocco nella fascia intorno al campo avversario: palla uscita */
    document.addEventListener('click', function (e) {
      if (P.ui().view !== 'game' || !e.target.closest || e.target.closest('.pt, .netz')) return;
      var s = G.curSet(G.curMatch());
      if (s.done) return;
      var h = e.target.closest('.half');
      if (h) {
        var r = h.getBoundingClientRect(), sx = (e.clientX - r.left) / r.width * 100, sy = (e.clientY - r.top) / r.height * 100;
        var side = h.classList.contains('opp') ? 'them' : 'us';
        var mirror = side === 'us' ? s.flip : !s.flip;
        var ox = mirror ? 100 - sx : sx, oy = mirror ? 100 - sy : sy;
        var c = sc(); c.to = { side: side, z: zoneAt(ox, oy), cell: cellAt(ox, oy), sx: sx, sy: sy }; c.mo = false;
        P.render();
        return;
      }
      if (e.target.closest('.gout')) {
        var oh = document.querySelector('.half.opp');
        if (!oh) return;
        var q = oh.getBoundingClientRect(), px = (e.clientX - q.left) / q.width * 100, py = (e.clientY - q.top) / q.height * 100;
        var mir = !s.flip, tx = mir ? 100 - px : px, ty = mir ? 100 - py : py, out = null;
        if (ty >= 0 && ty <= 100 && tx < 0) out = 'fondo';
        else if (tx >= 0 && tx <= 100 && (ty < 0 || ty > 100)) out = 'laterale';
        if (!out) return;
        var c2 = sc(); c2.to = { side: 'them', out: out, z: null, cell: null, sx: px, sy: py }; c2.mo = false;
        P.render();
      }
    });

    /* impostazione simboli */
    function onSym(e) {
      var d = e.target.dataset;
      if (d && d.ct) {
        var cur = centralTypes(), on = e.target.checked;
        if (!on && cur.length <= 1) { e.target.checked = true; P.toast('Tieni almeno un tipo'); return; }
        P.state().settings.centralTypes = CENTRAL.filter(function (x) { return x === d.ct ? on : cur.indexOf(x) > -1; });
        P.save(); P.render(); return;
      }
      if (!d || !d.sf) return;
      var c = cfg(d.sf)[d.ss];
      if (d.sx === 'on') {
        var n = ALL.filter(function (x) { return cfg(d.sf)[x].on; }).length;
        if (!e.target.checked && n <= 3) { e.target.checked = true; P.toast('Servono almeno 3 simboli'); return; }
        c.on = e.target.checked;
      } else if (d.sx === 'k') c.k = e.target.value;
      else c.l = e.target.value;
      P.save();
    }
    document.addEventListener('change', onSym);
    document.addEventListener('input', function (e) { if (e.target.dataset && e.target.dataset.sx === 'l') onSym(e); });
  }

  function reset() { var u = P.ui(); u.sc = { tip: (u.sc && u.sc.tip) || 'coperto' }; }
  function marker(side) {
    var c = sc();
    return c.to && c.to.side === side ? '<i class="ball" style="left:' + c.to.sx + '%;top:' + c.to.sy + '%"></i>' : '';
  }

  window.VSS = {
    init: init, syms: syms, centralTypes: centralTypes, CENTRAL: CENTRAL, composer: composer, reset: reset, marker: marker, sel: function () { return P ? sc() : {}; },
    pick: function (z) { sc().z = z; P.render(); }
  };
})();
