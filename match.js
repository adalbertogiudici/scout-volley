/* Volley Scout Pro - Fase 2: impostazione partita
   Passi: 1 Gara, 2 Convocate (max 14), 3 Ruoli (palleggiatori, libero), 4 Sestetto sul campo.
   Si appoggia a window.VSP (esposto da app.js). */
(function () {
  'use strict';
  var P = null;
  var STEPS = ['Gara', 'Convocate', 'Ruoli', 'Sestetto'];
  var GRID = [5, 4, 6, 3, 1, 2]; // righe del campo: retro | prima linea (rete a destra)

  function esc(x) { return P.esc(x); }
  function S() { return P.state(); }
  function U() { return P.ui(); }
  function byNum(a, b) { return a.number - b.number; }
  function player(t, id) { return t.players.filter(function (p) { return p.id === id; })[0]; }
  function has(arr, id) { return arr.indexOf(id) > -1; }
  function drop(arr, id) { return arr.filter(function (x) { return x !== id; }); }
  function isEditing(m) { return S().matches.some(function (x) { return x.id === m.id; }); }

  function newDraft(t) {
    return {
      id: P.uid(), teamId: t.id, date: new Date().toISOString().slice(0, 10),
      opponent: { name: '', logo: null }, venue: 'home',
      roster: [], setterCount: 1, setters: [], libero: null, liberoFor: [],
      lineup: {}, firstServe: 'us', rolesInit: false, receptionSchemeId: null, defenseSchemeId: null, oppRecSchemeId: null, oppDefSchemeId: null, status: 'bozza', createdAt: Date.now()
    };
  }

  /* ---------- Vista principale ---------- */
  function view() {
    var u = U(), m = u.draft, t = P.getTeam(m.teamId), st = u.step || 1;
    var tabs = STEPS.map(function (n, i) {
      if (u.setMode && i < 2) return '';
      return '<button class="step' + (i + 1 === st ? ' on' : '') + (i + 1 < st ? ' done' : '') +
        '" data-act="m-step" data-n="' + (i + 1) + '">' + (i + 1) + '. ' + n + '</button>';
    }).join('');
    var body = [stepGara, stepConv, stepRuoli, stepSestetto][st - 1](m, t);
    return '<div class="bar"><button data-act="m-exit">&larr; ' + (u.setMode ? 'Partita' : 'Home') + '</button><h2>' +
      (u.setMode ? 'Set ' + u.setMode.n + ' &middot; formazione' : (isEditing(m) ? 'Modifica partita' : 'Nuova partita')) + ' &middot; ' + esc(t.name) + '</h2></div>' +
      '<div class="steps">' + tabs + '</div><div class="panel">' + body + '</div>' +
      '<div class="foot">' + (st > 1 ? '<button data-act="m-back">Indietro</button>' : '<span></span>') +
      (st < 4 ? '<button class="primary" data-act="m-next">Avanti</button>'
              : '<button class="primary" data-act="m-save">' + (u.setMode ? 'Inizia set ' + u.setMode.n : 'Salva partita') + '</button>') + '</div>';
  }

  function seg(act, attr, cur, opts) {
    return '<div class="seg">' + opts.map(function (o) {
      return '<button class="' + (String(cur) === String(o[0]) ? 'on' : '') + '" data-act="' + act + '" data-' + attr + '="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }

  /* Passo 1 */
  function stepGara(m, t) {
    return '<div class="two"><label>Data<input type="date" data-m="date" value="' + esc(m.date) + '"></label>' +
      '<label>Squadra<input type="text" value="' + esc(t.name) + '" disabled></label></div>' +
      '<label>Avversaria<input type="text" data-m="opp" maxlength="40" placeholder="Nome squadra avversaria" value="' + esc(m.opponent.name) + '"></label>' +
      '<div class="logo-row">' + P.logoHtml({ name: m.opponent.name || '?', logo: m.opponent.logo }, 'big') +
      '<div class="col"><label class="btn" style="margin:0" tabindex="0">Logo avversaria (facoltativo)' +
      '<input type="file" id="opp-logo" accept="image/*" hidden></label>' +
      (m.opponent.logo ? '<button class="small ghost" data-act="m-logo-clear">Rimuovi logo</button>' : '') + '</div></div>' +
      '<label>Campo</label>' + seg('m-venue', 'v', m.venue, [['home', 'In casa'], ['away', 'In trasferta']]) +
      '<div style="margin-top:12px"><button class="small" data-act="g-nums">Numeri di maglia avversarie</button></div>';
  }

  /* Passo 2 */
  function stepConv(m, t) {
    var chips = t.players.slice().sort(byNum).map(function (p) {
      return '<button class="chip' + (has(m.roster, p.id) ? ' on' : '') + '" data-act="m-toggle" data-id="' + p.id + '">' +
        '<b>' + p.number + '</b> ' + esc(p.name) + '<small>' + p.role + (p.role2 ? '/' + p.role2 : '') + '</small></button>';
    }).join('');
    return '<div class="panel-h"><h3>Atlete convocate</h3><span class="count">' + m.roster.length + ' / 14</span></div>' +
      '<div class="chips">' + chips + '</div>' +
      '<p class="muted">Tocca per convocare o rimuovere. Servono almeno 6 atlete, massimo 14.</p>';
  }

  /* Passo 3 */
  function chipsOf(m, t, act, isOn, skip) {
    return '<div class="chips">' + t.players.filter(function (p) { return has(m.roster, p.id) && !(skip && skip(p)); })
      .sort(byNum).map(function (p) {
        return '<button class="chip' + (isOn(p) ? ' on' : '') + '" data-act="' + act + '" data-id="' + p.id + '"><b>' +
          p.number + '</b> ' + esc(p.name) + '<small>' + p.role + '</small></button>';
      }).join('') + '</div>';
  }
  function schemiHtml(m, t) {
    function sel(type, side, curId, key) {
      var o = S().schemes.filter(function (x) { return x.teamId === t.id && x.type === type && (x.side || 'us') === side; }).map(function (x) {
        return '<option value="' + x.id + '"' + (x.id === curId ? ' selected' : '') + '>' + esc(x.name) + '</option>';
      }).join('');
      return '<select data-m="' + key + '"><option value="">Nessuno</option>' + o + '</select>';
    }
    return '<h3 style="margin-top:18px">Blocchi di rotazioni</h3><div class="two"><label>Nostra ricezione' + sel('ricezione', 'us', m.receptionSchemeId, 'rec') +
      '</label><label>Nostra difesa' + sel('difesa', 'us', m.defenseSchemeId, 'def') + '</label>' +
      '<label>Ricezione avversaria' + sel('ricezione', 'them', m.oppRecSchemeId, 'orec') +
      '</label><label>Difesa avversaria' + sel('difesa', 'them', m.oppDefSchemeId, 'odef') + '</label></div>' +
      '<p class="muted">I blocchi si creano in "Schemi ricezione/difesa" e si possono cambiare anche in partita.</p>';
  }
  function stepRuoli(m, t) {
    return '<h3>Palleggiatori</h3>' +
      seg('m-setcount', 'n', m.setterCount, [[1, '1 palleggiatore (5-1)'], [2, '2 palleggiatori (4-2)']]) +
      '<p class="muted">Scegli ' + m.setterCount + (m.setterCount === 1 ? ' atleta' : ' atlete') + '.</p>' +
      chipsOf(m, t, 'm-setter', function (p) { return has(m.setters, p.id); }, function (p) { return p.id === m.libero; }) +
      '<h3 style="margin-top:18px">Libero</h3>' +
      '<div class="chips"><button class="chip' + (!m.libero ? ' on' : '') + '" data-act="m-libero" data-id="">Nessun libero</button></div>' +
      chipsOf(m, t, 'm-libero', function (p) { return m.libero === p.id; }) +
      (m.libero ? '<h3 style="margin-top:18px">Il libero entra al posto di</h3>' +
        chipsOf(m, t, 'm-lfor', function (p) { return has(m.liberoFor, p.id); }, function (p) { return p.id === m.libero; }) +
        '<p class="muted">Entra in automatico in seconda linea al posto di queste atlete.</p>' : '') + schemiHtml(m, t);
  }

  /* Passo 4 */
  function stepSestetto(m, t) {
    var cells = GRID.map(function (z) {
      var p = m.lineup[z] && player(t, m.lineup[z]);
      return '<button class="zone' + (p ? ' filled' : '') + '" data-act="m-zone" data-z="' + z + '"><span class="zn">' + z + '</span>' +
        (p ? '<span class="jersey">' + p.number + '</span><span class="zname">' + esc(p.name) + (has(m.setters, p.id) ? ' (P)' : '') + '</span>'
           : '<span class="zadd">+</span>') + '</button>';
    }).join('');
    var lib = m.libero && player(t, m.libero);
    return '<div class="court-wrap"><div class="court">' + cells + '</div>' +
      '<div class="court-side"><h3>Sestetto iniziale</h3>' +
      '<p class="muted">Tocca una zona per scegliere l\'atleta. La zona indica la rotazione di partenza; la zona 1 serve.</p>' +
      '<label>Si inizia con</label>' + seg('m-first', 'v', m.firstServe, [['us', 'Battuta'], ['them', 'Ricezione']]) +
      '<div class="state-box" style="margin-top:14px">' +
      (m.setters.length ? 'Palleggiatori: ' + m.setters.map(function (id) { var p = player(t, id); return p ? '<b>' + p.number + '</b>' : ''; }).join(', ') + '<br>' : '') +
      (lib ? 'Libero: <b>' + lib.number + '</b> ' + esc(lib.name) : 'Nessun libero') + '</div>' +
      '<p class="muted">Il sestetto pu\u00f2 anche non avere un palleggiatore: in gara potrai segnare azioni senza palleggiatore.</p></div></div>';
  }

  /* ---------- Elenco partite in home ---------- */
  function homeList() {
    var ms = S().matches.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var rows = ms.map(function (m) {
      var t = P.getTeam(m.teamId);
      return '<div class="team-card">' + P.logoHtml({ name: m.opponent.name, logo: m.opponent.logo }, '') +
        '<div class="info"><div class="name">vs ' + esc(m.opponent.name) + '</div><div class="muted">' +
        new Date(m.date + 'T12:00:00').toLocaleDateString('it-IT') + ' &middot; ' + (m.venue === 'home' ? 'Casa' : 'Trasferta') +
        ' &middot; ' + (t ? esc(t.name) : 'squadra eliminata') + ' &middot; ' + m.roster.length + ' convocate</div></div>' +
        '<button class="small primary" data-act="g-play" data-id="' + m.id + '">' + (m.sets && m.sets.length ? 'Riprendi' : 'Gioca') + '</button>' +
        '<button class="small" data-act="m-edit" data-id="' + m.id + '">Modifica</button>' +
        '<button class="small danger" data-act="m-del" data-id="' + m.id + '">Elimina</button></div>';
    }).join('');
    return '<div class="panel" style="margin-top:20px"><div class="panel-h"><h2>Partite</h2></div>' +
      (rows ? '<div class="team-list">' + rows + '</div>'
            : '<div class="empty">Nessuna partita. Usa "Nuova partita" per prepararne una.</div>') + '</div>';
  }

  /* ---------- Validazione passi ---------- */
  function check(m, step) {
    if (step === 1) {
      if (!m.opponent.name.trim()) return 'Inserisci il nome dell\'avversaria';
      if (!m.date) return 'Inserisci la data';
    }
    if (step === 2 && m.roster.length < 6) return 'Servono almeno 6 convocate';
    if (step === 3 && m.setters.length !== m.setterCount) return 'Scegli ' + m.setterCount + (m.setterCount === 1 ? ' palleggiatore' : ' palleggiatori');
    if (step === 4) {
      if (!GRID.every(function (z) { return m.lineup[z]; })) return 'Riempi tutte e 6 le zone';
    }
    return '';
  }
  function initRoles(m, t) {
    if (m.rolesInit) return;
    m.rolesInit = true;
    var inR = t.players.filter(function (p) { return has(m.roster, p.id); });
    var l = inR.filter(function (p) { return p.role === 'L'; })[0];
    if (l) { m.libero = l.id; m.liberoFor = inR.filter(function (p) { return p.role === 'C'; }).map(function (p) { return p.id; }); }
    m.setters = inR.filter(function (p) { return p.role === 'P' && p.id !== m.libero; }).slice(0, m.setterCount).map(function (p) { return p.id; });
  }
  function removeFromAll(m, id) {
    m.setters = drop(m.setters, id); m.liberoFor = drop(m.liberoFor, id);
    if (m.libero === id) m.libero = null;
    Object.keys(m.lineup).forEach(function (z) { if (m.lineup[z] === id) delete m.lineup[z]; });
  }

  /* ---------- Azioni ---------- */
  function init(vsp) {
    P = vsp;
    var A = P.actions;
    P.views['match-setup'] = function () { return U().draft ? view() : null; };
    function D() { return U().draft; }
    function T() { return P.getTeam(D().teamId); }
    function go(step) { U().step = step; P.render(); }

    A['m-new'] = function () {
      var teams = S().teams;
      var t = P.getTeam(S().settings.activeTeamId) || teams[0];
      if (!t) { P.toast('Crea prima una squadra'); return; }
      if (t.players.length < 6) { P.toast('La rosa ha meno di 6 atlete'); return; }
      P.go('match-setup', { draft: newDraft(t), step: 1, teamId: t.id });
    };
    A['m-edit'] = function (el) {
      var m = S().matches.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (!m || !P.getTeam(m.teamId)) { P.toast('Squadra non trovata'); return; }
      P.go('match-setup', { draft: JSON.parse(JSON.stringify(m)), step: 1, teamId: m.teamId });
    };
    A['m-del'] = function (el) {
      var m = S().matches.filter(function (x) { return x.id === el.dataset.id; })[0];
      P.ask('Eliminare la partita?', 'Partita contro <strong>' + esc(m.opponent.name) + '</strong>.', 'Elimina', true).then(function (yes) {
        if (!yes) return;
        S().matches = S().matches.filter(function (x) { return x.id !== m.id; });
        P.save(); P.render();
      });
    };
    A['m-exit'] = function () { var u = U(); if (u.setMode) { P.go('game', { matchId: u.setMode.matchId }); return; } P.go('home'); };
    A['m-step'] = function (el) { var n = +el.dataset.n; if (n < U().step) go(n); };
    A['m-back'] = function () { var u = U(); if (u.setMode && u.step <= 3) { P.go('game', { matchId: u.setMode.matchId }); return; } go(u.step - 1); };
    A['m-next'] = function () {
      var st = U().step, err = check(D(), st);
      if (err) { P.toast(err); return; }
      if (st === 2) initRoles(D(), T());
      go(st + 1);
    };
    A['m-venue'] = function (el) { D().venue = el.dataset.v; P.render(); };
    A['m-logo-clear'] = function () { D().opponent.logo = null; P.render(); };
    A['m-toggle'] = function (el) {
      var m = D(), id = el.dataset.id;
      if (has(m.roster, id)) { m.roster = drop(m.roster, id); removeFromAll(m, id); }
      else if (m.roster.length >= 14) { P.toast('Massimo 14 convocate'); return; }
      else m.roster.push(id);
      P.render();
    };
    A['m-setcount'] = function (el) {
      var m = D(); m.setterCount = +el.dataset.n; m.setters = m.setters.slice(0, m.setterCount); P.render();
    };
    A['m-setter'] = function (el) {
      var m = D(), id = el.dataset.id;
      if (has(m.setters, id)) m.setters = drop(m.setters, id);
      else { m.setters.push(id); if (m.setters.length > m.setterCount) m.setters.shift(); }
      P.render();
    };
    A['m-libero'] = function (el) {
      var m = D(), id = el.dataset.id || null;
      if (id) { m.setters = drop(m.setters, id); m.liberoFor = drop(m.liberoFor, id);
        Object.keys(m.lineup).forEach(function (z) { if (m.lineup[z] === id) delete m.lineup[z]; }); }
      m.libero = (id && m.libero === id) ? null : id;
      if (!m.libero) m.liberoFor = [];
      P.render();
    };
    A['m-lfor'] = function (el) {
      var m = D(), id = el.dataset.id;
      m.liberoFor = has(m.liberoFor, id) ? drop(m.liberoFor, id) : m.liberoFor.concat(id);
      P.render();
    };
    A['m-first'] = function (el) { D().firstServe = el.dataset.v; P.render(); };
    A['m-zone'] = function (el) {
      var m = D(), t = T(), z = el.dataset.z;
      var list = t.players.filter(function (p) { return has(m.roster, p.id) && p.id !== m.libero; }).sort(byNum).map(function (p) {
        var where = Object.keys(m.lineup).filter(function (k) { return m.lineup[k] === p.id; })[0];
        return '<button class="chip' + (m.lineup[z] === p.id ? ' on' : '') + '" data-act="m-pick" data-z="' + z + '" data-id="' + p.id + '"><b>' +
          p.number + '</b> ' + esc(p.name) + '<small>' + p.role + (where ? ' &middot; zona ' + where : '') + '</small></button>';
      }).join('');
      P.modal('<div class="dlg"><h3>Zona ' + z + (z === '1' ? ' (battuta)' : '') + '</h3><div class="chips">' + list + '</div>' +
        '<div class="row"><button class="ghost" data-act="m-pick" data-z="' + z + '" data-id="">Svuota zona</button>' +
        '<button class="ghost" data-close>Chiudi</button></div></div>');
    };
    A['m-pick'] = function (el) {
      var m = D(), z = el.dataset.z, id = el.dataset.id;
      Object.keys(m.lineup).forEach(function (k) { if (m.lineup[k] === id) delete m.lineup[k]; });
      if (id) m.lineup[z] = id; else delete m.lineup[z];
      P.closeModal(); P.render();
    };
    A['m-save'] = function () {
      var m = D(), err = check(m, 4);
      if (err) { P.toast(err); return; }
      if (U().setMode) { window.VSG.startSet(m, U().setMode.matchId); return; }
      m.status = 'pronta'; m.rolesInit = true;
      var list = S().matches, i = -1;
      list.forEach(function (x, k) { if (x.id === m.id) i = k; });
      if (i > -1) list[i] = m; else list.push(m);
      P.save(); P.go('home'); P.toast('Partita salvata');
    };

    /* Campi di testo e logo avversaria (senza ridisegnare: il focus resta) */
    document.addEventListener('input', function (e) {
      var k = e.target.dataset && e.target.dataset.m, u = U();
      if (!k || u.view !== 'match-setup') return;
      if (k === 'date') u.draft.date = e.target.value;
      if (k === 'opp') u.draft.opponent.name = e.target.value;
      if (k === 'rec') u.draft.receptionSchemeId = e.target.value || null;
      if (k === 'def') u.draft.defenseSchemeId = e.target.value || null;
      if (k === 'orec') u.draft.oppRecSchemeId = e.target.value || null;
      if (k === 'odef') u.draft.oppDefSchemeId = e.target.value || null;
    });
    document.addEventListener('change', function (e) {
      if (e.target.id !== 'opp-logo' || !e.target.files[0]) return;
      P.readLogo(e.target.files[0]).then(function (d) { U().draft.opponent.logo = d; P.render(); },
        function () { P.toast('Immagine non leggibile'); });
    });
  }

  window.VSM = { init: init, view: view, homeList: homeList };
})();
