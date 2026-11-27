/* Volley Scout Pro - statistiche
   Tabelle: fondamentali, giocatori, cambiopalla/breakpoint, distribuzione, set vinti/persi, zone di attacco (campo in 9).
   Legge solo i dati salvati (match.sets[].actions e .rallies): nessun calcolo e' salvato, tutto si rifa a ogni apertura.
   Positivita' = (punti + positivi) / totale. Efficacia = azioni "top" / totale
   (top = simbolo "punto"; dove non esiste, il primo simbolo "positivo", es. la # in ricezione). Efficienza = (top - errori) / totale. */
(function () {
  'use strict';
  var P = null;
  var FUNDS = [['battuta', 'Battuta'], ['ricezione', 'Ricezione'], ['alzata', 'Alzata'], ['attacco', 'Attacco'], ['muro', 'Muro'], ['difesa', 'Difesa']];
  var TABS = [['fond', 'Fondamentali'], ['gioc', 'Giocatori'], ['cp', 'Cambiopalla e breakpoint'], ['dist', 'Distribuzione'], ['set', 'Set vinti/persi'], ['cen', 'Attacchi centrali'], ['zone', 'Zone di attacco']];
  var ROTS = ['P1', 'P6', 'P5', 'P4', 'P3', 'P2'];
  var PHASES = [['cambiopalla', 'Cambiopalla'], ['breakpoint', 'Breakpoint'], ['contrattacco', 'Contrattacco']];

  function esc(x) { return P.esc(x); }
  function S() { return P.state(); }
  function st() {
    var u = P.ui();
    u.st = Object.assign({ tab: 'fond', fm: 'all', fs: 'all', fund: 'attacco', pl: 'all', pos: 'all', osg: 'all', opos: 'all' }, u.st || {});
    return u.st;
  }
  function pct(n, d) { return d ? Math.round(n / d * 100) + '%' : '-'; }
  function ratio(n, w) { return w ? '1 ogni ' + (n / w).toFixed(1).replace('.', ',') : '-'; }
  function teamOf() { return P.getTeam(S().settings.activeTeamId) || S().teams[0] || null; }

  function gather(t) {
    var f = st(), sets = [];
    S().matches.forEach(function (m) {
      if (m.teamId !== t.id || !m.sets || (f.fm !== 'all' && m.id !== f.fm)) return;
      m.sets.forEach(function (s) { if (f.fs === 'all' || String(s.n) === f.fs) sets.push({ m: m, s: s }); });
    });
    var acts = [], rl = [];
    sets.forEach(function (x) {
      (x.s.actions || []).forEach(function (a) { acts.push(a); });
      (x.s.rallies || []).forEach(function (r) { if (r.w) rl.push(r); });
    });
    return { sets: sets, acts: acts, rl: rl };
  }

  /* ---------- Calcoli ---------- */
  function topTest(fund) {
    var ys = VSS.syms(fund), hasP = ys.some(function (y) { return y.k === 'punto'; });
    var first = ys.filter(function (y) { return y.k === 'positivo'; })[0];
    return function (a) { return hasP ? a.k === 'punto' : !!first && a.k === 'positivo' && a.sym === first.s; };
  }
  function fstats(list, fund) {
    var top = topTest(fund), o = { tot: list.length, top: 0, err: 0, pos: 0 };
    list.forEach(function (a) {
      if (top(a)) o.top++;
      if (a.k === 'errore') o.err++;
      if (a.k === 'punto' || a.k === 'positivo') o.pos++;
    });
    return o;
  }
  function statCells(o) { return [o.tot, o.top, o.err, pct(o.pos, o.tot), pct(o.top, o.tot), pct(o.top - o.err, o.tot)]; }
  var STAT_HEAD = ['Tot', 'Top', 'Errori', 'Positività', 'Efficacia', 'Efficienza'];

  /* ---------- HTML di base ---------- */
  function table(head, rows, lastBold) {
    return '<div class="tw"><table class="stat"><thead><tr>' + head.map(function (h, i) { return '<th' + (i ? ' class="n"' : '') + '>' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r, ri) {
        return '<tr' + (lastBold && ri === rows.length - 1 ? ' class="tot"' : '') + '>' + r.map(function (c, i) { return '<td' + (i ? ' class="n"' : '') + '>' + c + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  function seg(act, cur, opts) {
    return '<div class="seg">' + opts.map(function (o) {
      return '<button class="' + (cur === o[0] ? 'on' : '') + '" data-act="' + act + '" data-v="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }
  function sel(key, cur, opts, label) {
    return '<label style="margin:0">' + label + '<select data-st="' + key + '">' + opts.map(function (o) {
      return '<option value="' + o[0] + '"' + (String(cur) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    }).join('') + '</select></label>';
  }

  /* ---------- Tabelle ---------- */
  function tabFond(g) {
    var rows = FUNDS.map(function (f) { return [f[1]].concat(statCells(fstats(g.acts.filter(function (a) { return a.fund === f[0]; }), f[0]))); });
    var mu = g.acts.filter(function (a) { return a.fund === 'muro'; });
    var mt = mu.filter(function (a) { return a.k !== 'errore'; }).length;
    var muro = '<h3 style="margin-top:18px">Muro: palloni toccati</h3>' +
      table(['', 'Muri', 'Toccati senza errore', 'di cui punto', '% toccati'], [['Squadra', mu.length, mt, mu.filter(function (a) { return a.k === 'punto'; }).length, pct(mt, mu.length)]]) +
      '<p class="muted">Toccati senza errore = tutti i muri che non sono errori (punti, tocchi positivi, neutri e negativi).</p>';
    return '<h3>Squadra per fondamentale</h3>' + table(['Fondamentale'].concat(STAT_HEAD), rows) + muro + legend();
  }
  function legend() {
    return '<p class="muted">Top = punto (in ricezione, difesa e alzata il primo simbolo positivo). Positività = (punti + positivi) / totale. ' +
      'Efficacia = top / totale. Efficienza = (top &minus; errori) / totale. I simboli si impostano in "Simboli scouting".</p>';
  }
  function tabGioc(g, t) {
    var f = st(), muro = f.fund === 'muro', by = {};
    var list = g.acts.filter(function (a) { return a.fund === f.fund; });
    function touched(l) { return l.filter(function (a) { return a.k !== 'errore'; }).length; }
    list.forEach(function (a) { var k = a.who || '-'; (by[k] = by[k] || []).push(a); });
    var rows = Object.keys(by).map(function (id) {
      var p = t.players.filter(function (x) { return x.id === id; })[0];
      return { num: p ? p.number : 999, label: p ? '<b>' + p.number + '</b> ' + esc(p.name) : 'Senza atleta', list: by[id] };
    }).sort(function (a, b) { return a.num - b.num; }).map(function (r) {
      return [r.label].concat(statCells(fstats(r.list, f.fund)), muro ? [touched(r.list)] : []);
    });
    rows.push(['Squadra'].concat(statCells(fstats(list, f.fund)), muro ? [touched(list)] : []));
    return seg('st-fund', f.fund, FUNDS) + (list.length ? table(['Atleta'].concat(STAT_HEAD, muro ? ['Toccati'] : []), rows, true) : '<div class="empty">Nessuna azione di questo fondamentale.</div>') +
      (muro ? '<p class="muted">Toccati = muri senza errore.</p>' : '');
  }
  function rotRows(rl, srv) {
    var map = {}, keys = ROTS.concat(['Altro']), tn = 0, tw = 0;
    keys.forEach(function (k) { map[k] = { n: 0, w: 0 }; });
    rl.filter(function (r) { return r.srv === srv; }).forEach(function (r) {
      var k = ROTS.indexOf(r.rot) > -1 ? r.rot : 'Altro';
      map[k].n++; tn++;
      if (r.w === 'us') { map[k].w++; tw++; }
    });
    var rows = keys.filter(function (k) { return k !== 'Altro' || map[k].n; }).map(function (k) {
      return [k, map[k].n, map[k].w, pct(map[k].w, map[k].n), ratio(map[k].n, map[k].w)];
    });
    rows.push(['Generale', tn, tw, pct(tw, tn), ratio(tn, tw)]);
    return rows;
  }
  function tabCp(g) {
    return '<h3>Cambiopalla (quando riceviamo)</h3>' + table(['Rotazione', 'Ricezioni', 'Cambiopalla', '%', 'Ritmo'], rotRows(g.rl, 'them'), true) +
      '<h3 style="margin-top:18px">Breakpoint (quando battiamo)</h3>' + table(['Rotazione', 'Battute', 'Breakpoint', '%', 'Ritmo'], rotRows(g.rl, 'us'), true) +
      '<p class="muted">Ritmo = ogni quante ricezioni si ottiene un cambiopalla, ogni quante battute un breakpoint.</p>';
  }
  function tabDist(g) {
    return PHASES.map(function (ph) {
      var list = g.acts.filter(function (a) { return a.fund === 'attacco' && a.ph === ph[0]; });
      var keys = ROTS.concat(['Altro']), map = {};
      keys.forEach(function (k) { map[k] = [0, 0, 0, 0]; });
      list.forEach(function (a) {
        var k = ROTS.indexOf(a.rot) > -1 ? a.rot : 'Altro', c = a.z === 4 ? 0 : a.z === 3 ? 1 : a.z === 2 ? 2 : 3;
        map[k][c]++;
      });
      function cell(n, tot) { return n ? n + ' <span class="muted">(' + pct(n, tot) + ')</span>' : '-'; }
      var sum = [0, 0, 0, 0];
      var rows = keys.filter(function (k) { return k !== 'Altro' || map[k].some(Boolean); }).map(function (k) {
        var tot = map[k].reduce(function (a, b) { return a + b; }, 0);
        map[k].forEach(function (n, i) { sum[i] += n; });
        return [k].concat(map[k].map(function (n) { return cell(n, tot); }), [tot]);
      });
      var all = sum.reduce(function (a, b) { return a + b; }, 0);
      rows.push(['Totale'].concat(sum.map(function (n) { return cell(n, all); }), [all]));
      return '<h3' + (ph[0] === 'cambiopalla' ? '' : ' style="margin-top:18px"') + '>' + ph[1] + '</h3>' +
        (list.length ? table(['Rotazione', 'Zona 4', 'Zona 3', 'Zona 2', '2ª linea', 'Tot'], rows, true) : '<div class="empty">Nessun attacco in questa fase.</div>');
    }).join('') + '<p class="muted">Quanti attacchi, per rotazione, da ogni posizione di attacco.</p>';
  }
  function tabSet(g) {
    var groups = [['Set vinti', []], ['Set persi', []]];
    g.sets.forEach(function (x) {
      if (!x.s.done) return;
      groups[x.s.score.us > x.s.score.them ? 0 : 1][1].push(x.s);
    });
    if (!groups[0][1].length && !groups[1][1].length) return '<div class="empty">Nessun set chiuso: chiudi almeno un set per vedere questa tabella.</div>';
    var keys = FUNDS.map(function (f) { return f[0]; }).concat(['gen']);
    function count(sets) {
      var o = {};
      keys.forEach(function (k) { o[k] = [0, 0]; });
      sets.forEach(function (s) {
        (s.rallies || []).forEach(function (r) {
          var k = r.fund || 'gen';
          if (r.w === 'us' && r.kind === 'punto') o[k][0]++;
          if (r.w === 'them' && r.kind === 'errore') o[k][1]++;
        });
      });
      return o;
    }
    var a = count(groups[0][1]), b = count(groups[1][1]), ta = [0, 0], tb = [0, 0];
    var rows = keys.map(function (k) {
      ta[0] += a[k][0]; ta[1] += a[k][1]; tb[0] += b[k][0]; tb[1] += b[k][1];
      return [k === 'gen' ? 'Generico' : FUNDS.filter(function (f) { return f[0] === k; })[0][1], a[k][0], a[k][1], b[k][0], b[k][1]];
    });
    rows.push(['Totale', ta[0], ta[1], tb[0], tb[1]]);
    return table(['', 'Vinti: punti', 'Vinti: errori', 'Persi: punti', 'Persi: errori'], rows, true) +
      '<p class="muted">Set vinti: ' + groups[0][1].length + ', persi: ' + groups[1][1].length + '. Punti = punti nostri; errori = errori nostri. "Generico" = punti e errori inseriti con i tasti generici.</p>';
  }

  /* ---------- Attacchi dei centrali (nostri e avversari) per tipo ---------- */
  function tabCen(g, t) {
    var types = VSS.CENTRAL.filter(function (x) { return VSS.centralTypes().indexOf(x) > -1; });
    g.acts.forEach(function (a) { if (a.cen && a.type && types.indexOf(a.type) < 0 && VSS.CENTRAL.indexOf(a.type) > -1) types.push(a.type); });
    function isC(id) { var p = t.players.filter(function (x) { return x.id === id; })[0]; return !!p && (p.role === 'C' || p.role2 === 'C'); }
    var ours = g.acts.filter(function (a) { return a.fund === 'attacco' && a.cen; });
    var rows = types.map(function (ty) { return ['Attacco ' + ty].concat(statCells(fstats(ours.filter(function (a) { return a.type === ty; }), 'attacco'))); });
    rows.push(['Tipo non indicato'].concat(statCells(fstats(ours.filter(function (a) { return !a.type; }), 'attacco'))));
    rows.push(['Tutti gli attacchi dei centrali'].concat(statCells(fstats(ours, 'attacco'))));
    var pls = {};
    ours.forEach(function (a) { (pls[a.who] = pls[a.who] || []).push(a); });
    var prow = Object.keys(pls).map(function (id) {
      var p = t.players.filter(function (x) { return x.id === id; })[0], l = pls[id], st = fstats(l, 'attacco');
      return { num: p ? p.number : 999, cells: [p ? '<b>' + p.number + '</b> ' + esc(p.name) : 'Senza atleta'].concat(
        types.map(function (ty) { return l.filter(function (a) { return a.type === ty; }).length || '-'; }),
        [l.filter(function (a) { return !a.type; }).length || '-', st.tot, pct(st.top, st.tot)]) };
    }).sort(function (a, b) { return a.num - b.num; }).map(function (r) { return r.cells; });
    var theirs = g.acts.filter(function (a) { return (a.fund === 'difesa' || a.fund === 'muro') && a.cen; });
    var trows = types.map(function (ty) {
      var l = theirs.filter(function (a) { return a.type === ty; });
      return ['Attacco ' + ty, l.length, l.filter(function (a) { return a.fund === 'muro'; }).length, l.filter(function (a) { return a.fund === 'difesa'; }).length, l.filter(function (a) { return a.k === 'errore'; }).length];
    });
    var nt = theirs.filter(function (a) { return !a.type; });
    trows.push(['Tipo non indicato', nt.length, nt.filter(function (a) { return a.fund === 'muro'; }).length, nt.filter(function (a) { return a.fund === 'difesa'; }).length, nt.filter(function (a) { return a.k === 'errore'; }).length]);
    trows.push(['Tutti i centrali avversari', theirs.length, theirs.filter(function (a) { return a.fund === 'muro'; }).length, theirs.filter(function (a) { return a.fund === 'difesa'; }).length, theirs.filter(function (a) { return a.k === 'errore'; }).length]);
    return '<h3>Nostri centrali: attacchi per tipo</h3>' + (ours.length ? table(['Tipo di attacco'].concat(STAT_HEAD), rows, true) : '<div class="empty">Nessun attacco di centrale scoutizzato.</div>') +
      (prow.length ? '<h3 style="margin-top:18px">Per atleta e tipo (numero di attacchi)</h3>' + table(['Atleta'].concat(types, ['Non ind.', 'Tot', 'Efficacia']), prow) : '') +
      '<h3 style="margin-top:18px">Centrali avversarie: attacchi affrontati per tipo</h3>' +
      (theirs.length ? table(['Tipo di attacco', 'Affrontati', 'a muro', 'in difesa', 'Nostri errori'], trows, true) : '<div class="empty">Nessun attacco avversario di centrale scoutizzato (tocca la sigla C1-C4 quando fai muro o difesa).</div>') +
      '<p class="muted">I tipi si scelgono in "Impostazioni scouting". Nostri errori = muri o difese di quei palloni segnati con un simbolo errore.</p>';
  }

  /* ---------- Zone di attacco (campo diviso in 9) ---------- */
  function posMatch(v, z) {
    if (v === 'all') return true;
    if (v === 'back') return z === 1 || z === 5 || z === 6;
    return String(z) === v;
  }
  function heat(list, netLeft, title) {
    var c = [0, 0, 0, 0, 0, 0, 0, 0, 0], tot = 0, mx = 0;
    list.forEach(function (a) { c[a.cell]++; tot++; });
    c.forEach(function (n) { mx = Math.max(mx, n); });
    var cells = '';
    for (var r = 0; r < 3; r++) for (var k = 0; k < 3; k++) {
      var row = netLeft ? 2 - r : r, col = netLeft ? 2 - k : k, n = c[row * 3 + col];
      cells += '<div class="hc" style="background:rgba(27,138,75,' + (mx ? (n / mx * 0.85).toFixed(2) : 0) + ')"><b>' + n + '</b><span>' + pct(n, tot) + '</span></div>';
    }
    return '<div class="heatbox"><h3>' + title + '</h3><div class="heat ' + (netLeft ? 'netl' : 'netr') + '">' + cells + '</div>' +
      '<div class="muted">' + tot + ' palloni</div></div>';
  }
  function tabZone(g, t) {
    var f = st();
    var ours = g.acts.filter(function (a) { return a.fund === 'attacco' && a.cell != null && a.cside === 'them'; });
    var theirs = g.acts.filter(function (a) { return (a.fund === 'difesa' || a.fund === 'muro') && a.opp && a.cell != null && a.cside === 'us'; });
    var pls = {}, sgs = {};
    ours.forEach(function (a) { if (a.who) pls[a.who] = 1; });
    theirs.forEach(function (a) { var o = sgs[a.opp] = sgs[a.opp] || {}; if (a.onum != null) o[a.onum] = 1; });
    var plOpts = [['all', 'Tutte']].concat(t.players.filter(function (p) { return pls[p.id]; }).sort(function (a, b) { return a.number - b.number; })
      .map(function (p) { return [p.id, p.number + ' ' + p.name]; }));
    var sgOpts = [['all', 'Tutte']].concat(Object.keys(sgs).sort().map(function (x) { var ns = Object.keys(sgs[x]); return [x, ns.length === 1 ? x + ' (n. ' + ns[0] + ')' : x]; }));
    var posOpts = [['all', 'Tutte'], ['4', 'Zona 4'], ['3', 'Zona 3'], ['2', 'Zona 2'], ['back', '2ª linea']];
    var fo = ours.filter(function (a) { return (f.pl === 'all' || a.who === f.pl) && posMatch(f.pos, a.az); });
    var ft = theirs.filter(function (a) { return (f.osg === 'all' || a.opp === f.osg) && posMatch(f.opos, a.az); });
    return '<div class="heatrow"><div><h3>I nostri attacchi</h3><div class="crow">' + sel('pl', f.pl, plOpts, 'Atleta') + sel('pos', f.pos, posOpts, 'Da posizione') + '</div>' +
      heat(fo, true, 'Dove cadono (campo avversario)') + '</div>' +
      '<div><h3>Attacchi avversari</h3><div class="crow">' + sel('osg', f.osg, sgOpts, 'Avversaria') + sel('opos', f.opos, posOpts, 'Da posizione') + '</div>' +
      heat(ft, false, 'Dove cadono (nostro campo)') + '</div></div>' +
      '<p class="muted">La zona di caduta si deduce dalla posizione dell\'avversaria che difende (nostri attacchi) o della nostra difensora (attacchi avversari); se tocchi il campo vale il tocco. ' +
      'I nostri attacchi senza avversaria o tocco, e gli attacchi avversari senza sigla, non compaiono.</p>';
  }

  /* ---------- Vista ---------- */
  function view() {
    var t = teamOf();
    if (!t) return null;
    var f = st(), u = P.ui();
    var ms = S().matches.filter(function (m) { return m.teamId === t.id && m.sets && m.sets.length; });
    var mOpts = [['all', 'Tutte le partite']].concat(ms.map(function (m) {
      return [m.id, 'vs ' + m.opponent.name + ' (' + new Date(m.date + 'T12:00:00').toLocaleDateString('it-IT') + ')'];
    }));
    var sOpts = [['all', 'Tutti i set'], ['1', 'Set 1'], ['2', 'Set 2'], ['3', 'Set 3'], ['4', 'Set 4'], ['5', 'Set 5']];
    var back = u.from === 'game' && u.matchId ? '<button data-act="g-back">&larr; Partita</button>' : '<button data-act="home">&larr; Home</button>';
    var g = gather(t);
    var body = { fond: tabFond, gioc: tabGioc, cp: tabCp, dist: tabDist, set: tabSet, cen: tabCen, zone: tabZone }[f.tab](g, t);
    var tabs = TABS.map(function (x) { return '<button class="step' + (f.tab === x[0] ? ' on' : '') + '" data-act="st-tab" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('');
    return '<div class="bar">' + back + '<h2>Statistiche &middot; ' + esc(t.name) + '</h2></div>' +
      (ms.length ? '<div class="crow" style="margin-bottom:10px">' + sel('fm', f.fm, mOpts, 'Partita') + sel('fs', f.fs, sOpts, 'Set') + '</div>' +
        '<div class="steps" style="flex-wrap:wrap">' + tabs + '</div><div class="panel">' + body + '</div>'
        : '<div class="panel"><div class="empty">Nessuna partita giocata. Avvia una partita con "Gioca" e scoutizza qualche azione.</div></div>');
  }

  function init(vsp) {
    P = vsp;
    var A = P.actions;
    P.views['stats'] = view;
    A['st-open'] = function (el) {
      P.go('stats', { from: el.dataset.from || 'home', matchId: el.dataset.m || null, st: { fm: el.dataset.m || 'all' } });
    };
    A['g-back'] = function () { P.go('game', { matchId: P.ui().matchId }); };
    A['st-tab'] = function (el) { st().tab = el.dataset.v; P.render(); };
    A['st-fund'] = function (el) { st().fund = el.dataset.v; P.render(); };
    document.addEventListener('change', function (e) {
      var k = e.target.dataset && e.target.dataset.st;
      if (!k || P.ui().view !== 'stats') return;
      st()[k] = e.target.value; P.render();
    });
  }

  window.VST = { init: init };
})();
