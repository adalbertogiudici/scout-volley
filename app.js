/* Volley Scout Pro - Fase 1
   Home, squadre (logo + 3 colori), rosa atlete, salvataggio locale, export/import JSON,
   cancellazione partite con conferma. JavaScript puro, nessun build step. */
(function () {
  'use strict';

  /* ================= Costanti e modello dati ================= */
  var KEY = 'volleyScoutPro.v1';
  var SCHEMA = 'volley-scout-pro';
  var ROLES = { P: 'Palleggiatore', S: 'Schiacciatore', C: 'Centrale', O: 'Opposto', L: 'Libero' };
  var DEFAULT_COLORS = { primary: '#1d3f72', secondary: '#f2a900', accent: '#e4572e' };

  /* Struttura del JSON (identica a quella salvata in locale ed esportata):
     {
       schema, version,
       teams:   [{ id, name, logo(dataURL|null), colors:{primary,secondary,accent},
                   players:[{ id, name, number, role, role2 }] }],
       matches: [],   // Fase 2
       schemes: [],   // Fase 3 (schemi ricezione/difesa)
       settings:{ activeTeamId },
       meta:    { lastSavedAt, lastExportedAt, serverReadyAt }
     } */
  function blank() {
    return {
      schema: SCHEMA, version: 1,
      teams: [], matches: [], schemes: [], opponents: {},
      settings: { activeTeamId: null },
      meta: { lastSavedAt: 0, lastExportedAt: 0, serverReadyAt: 0 }
    };
  }

  var state = load();
  var ui = { view: 'home', teamId: null };

  /* ================= Utilità ================= */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function initials(name) {
    var p = String(name || '?').trim().split(/\s+/);
    return (p[0][0] + (p[1] ? p[1][0] : '')).toUpperCase();
  }
  function ink(hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#14202e' : '#ffffff';
  }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ================= Persistenza locale ================= */
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.schema === SCHEMA) {
          var b = blank();
          b.teams = s.teams || [];
          b.matches = s.matches || [];
          b.schemes = s.schemes || [];
          b.opponents = s.opponents || {};
          b.settings = Object.assign(b.settings, s.settings || {});
          b.meta = Object.assign(b.meta, s.meta || {});
          return b;
        }
      }
    } catch (e) { /* dati illeggibili: si riparte da vuoto */ }
    return blank();
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('Spazio locale esaurito: esporta i dati JSON'); }
  }
  /* save() = modifica dei dati: richiama ogni volta che cambia qualcosa */
  function save() {
    state.meta.lastSavedAt = Date.now();
    persist();
    renderChrome();
  }

  function statusInfo() {
    var m = state.meta;
    if (m.serverReadyAt && m.serverReadyAt >= m.lastSavedAt) return { cls: 'ready', label: 'Pronto per server' };
    if (m.lastExportedAt && m.lastExportedAt >= m.lastSavedAt) return { cls: 'exported', label: 'Esportato' };
    return { cls: 'local', label: 'Salvato in locale' };
  }

  function exportPayload() {
    return {
      schema: SCHEMA, version: state.version,
      exportedAt: new Date().toISOString(),
      teams: state.teams, matches: state.matches, schemes: state.schemes, opponents: state.opponents,
      settings: state.settings
    };
  }

  /* ================= Helper dati ================= */
  function getTeam(id) { return state.teams.filter(function (t) { return t.id === id; })[0] || null; }
  function activeTeam() { return getTeam(state.settings.activeTeamId) || getTeam(ui.teamId); }

  /* ================= Tema e intestazione ================= */
  function renderChrome() {
    var t = activeTeam();
    var c = t ? t.colors : DEFAULT_COLORS;
    var st = document.documentElement.style;
    st.setProperty('--c1', c.primary);   st.setProperty('--c1-ink', ink(c.primary));
    st.setProperty('--c2', c.secondary); st.setProperty('--c2-ink', ink(c.secondary));
    st.setProperty('--c3', c.accent);    st.setProperty('--c3-ink', ink(c.accent));

    $('#brand').innerHTML = (t ? logoHtml(t, '') : '') +
      '<div>' + (t ? esc(t.name) : 'Volley Scout Pro') +
      '<small>' + (t ? 'Volley Scout Pro' : 'Scouting pallavolo') + '</small></div>';

    var s = statusInfo();
    var btn = $('#status');
    btn.className = 'status ' + s.cls;
    btn.textContent = s.label;
    btn.title = state.meta.lastSavedAt
      ? 'Ultimo salvataggio: ' + new Date(state.meta.lastSavedAt).toLocaleString('it-IT')
      : 'Nessun dato salvato';
  }

  function logoHtml(team, extra) {
    if (team.logo) return '<img class="logo ' + extra + '" src="' + team.logo + '" alt="Logo ' + esc(team.name) + '">';
    return '<div class="logo ph ' + extra + '">' + esc(initials(team.name)) + '</div>';
  }

  /* ================= Viste ================= */
  function render() {
    var v = $('#view');
    var team = ui.view === 'team' ? getTeam(ui.teamId) : null;
    var ext = !team && window.VSP ? VSP.views[ui.view] : null;
    var html = team ? teamView(team) : (ext ? ext() : null);
    if (html == null) { ui.view = 'home'; html = homeView(); }
    v.innerHTML = html;
    document.body.classList.toggle('in-game', ui.view === 'game');
    if (window.VSW) VSW.view(ui.view);
    renderChrome();
  }

  function homeView() {
    var teams = state.teams.map(function (t) {
      var active = t.id === state.settings.activeTeamId ? ' active' : '';
      return '<div class="team-card' + active + '">' + logoHtml(t, '') +
        '<div class="info"><div class="name">' + esc(t.name) + '</div>' +
        '<div class="muted">' + t.players.length + ' atlete</div>' +
        '<div class="dots"><i style="background:' + t.colors.primary + '"></i><i style="background:' +
        t.colors.secondary + '"></i><i style="background:' + t.colors.accent + '"></i></div></div>' +
        '<button class="primary" data-act="team-open" data-id="' + t.id + '">Apri</button></div>';
    }).join('');

    return '<section class="home">' +
      '<div><div class="panel"><div class="panel-h"><h2>Squadre</h2>' +
      '<button class="primary" data-act="team-new">+ Nuova squadra</button></div>' +
      (teams ? '<div class="team-list">' + teams + '</div>'
             : '<div class="empty">Nessuna squadra. Creane una per inserire logo, colori e atlete.</div>') +
      '</div>' + (window.VSM ? VSM.homeList() : '') + '</div>' +
      '<div class="panel actions"><h2>Azioni</h2>' +
      '<button class="primary" data-act="m-new">Nuova partita<span class="sub">Gara, convocate, ruoli e sestetto</span></button>' +
      '<button data-act="s-list">Schemi ricezione/difesa<span class="sub">Crea e richiama gli schemi della squadra</span></button>' +
      '<button data-act="sym-open">Impostazioni scouting<span class="sub">Simboli e attacchi dei centrali</span></button>' +
      '<button data-act="st-open">Statistiche<span class="sub">Tabelle e zone di attacco</span></button>' +
      '<button data-act="data">Dati JSON<span class="sub">Esporta, importa, prepara per server</span></button>' +
      '<button class="danger" data-act="matches-clear"' + (state.matches.length ? '' : ' disabled') + '>' +
      'Cancella tutte le partite<span class="sub">' + state.matches.length + ' partite salvate</span></button>' +
      '</div></section>';
  }

  function teamView(t) {
    var players = t.players.slice().sort(function (a, b) { return a.number - b.number; });
    var rows = players.map(function (p) {
      return '<tr><td class="num"><span class="jersey">' + p.number + '</span></td>' +
        '<td>' + esc(p.name) + '</td>' +
        '<td>' + roleTag(p.role) + '</td>' +
        '<td>' + (p.role2 ? roleTag(p.role2) : '<span class="muted">-</span>') + '</td>' +
        '<td class="act"><button class="small" data-act="player-edit" data-id="' + p.id + '">Modifica</button>' +
        '<button class="small danger" data-act="player-del" data-id="' + p.id + '">Elimina</button></td></tr>';
    }).join('');

    return '<div class="bar"><button data-act="home">&larr; Home</button><h2>' + esc(t.name) + '</h2></div>' +
      '<section class="team-grid">' +
      '<div class="panel"><h3>Squadra e colori</h3>' +
      '<label>Nome squadra<input type="text" data-f="name" maxlength="40" value="' + esc(t.name) + '"></label>' +
      '<div class="logo-row">' + logoHtml(t, 'big') +
      '<div class="col"><label class="btn" style="margin:0" tabindex="0">Scegli logo' +
      '<input type="file" id="logo-file" accept="image/*" hidden></label>' +
      (t.logo ? '<button class="small ghost" data-act="logo-clear">Rimuovi logo</button>' : '') + '</div></div>' +
      '<div class="colors">' +
      '<label>Primario<input type="color" data-c="primary" value="' + t.colors.primary + '"></label>' +
      '<label>Secondario<input type="color" data-c="secondary" value="' + t.colors.secondary + '"></label>' +
      '<label>Accento<input type="color" data-c="accent" value="' + t.colors.accent + '"></label></div>' +
      '<p class="muted">I colori cambiano subito il tema dell\'app.</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
      '<button class="small ghost" data-act="colors-reset">Colori predefiniti</button>' +
      '<button class="small danger" data-act="team-del">Elimina squadra</button></div></div>' +

      '<div class="panel"><div class="panel-h"><h2>Rosa (' + t.players.length + ')</h2>' +
      '<button class="primary" data-act="player-add">+ Aggiungi atleta</button></div>' +
      (rows ? '<table><thead><tr><th>N.</th><th>Nome</th><th>Ruolo</th><th>Secondario</th><th></th></tr></thead><tbody>' +
              rows + '</tbody></table>'
            : '<div class="empty">Rosa vuota. Aggiungi le atlete con nome, numero e ruolo.</div>') +
      '<p class="muted" style="margin-bottom:0">La scelta delle 14 convocate avviene all\'impostazione della partita.</p>' +
      '</div></section>';
  }

  function roleTag(r) {
    return '<span class="role-tag' + (r === 'L' ? ' l' : '') + '">' + r + ' - ' + ROLES[r] + '</span>';
  }

  /* ================= Dialog ================= */
  function modal(html) {
    var d = $('#dlg');
    d.innerHTML = html;
    d.returnValue = '';
    d.onclose = null;
    if (!d.open) d.showModal();
    return d;
  }
  function closeModal() { var d = $('#dlg'); if (d.open) d.close(); }

  function ask(title, body, okLabel, danger) {
    return new Promise(function (resolve) {
      var d = modal('<form method="dialog" class="dlg"><h3>' + esc(title) + '</h3><p>' + body + '</p>' +
        '<div class="row"><button value="no" class="ghost">Annulla</button>' +
        '<button value="yes" class="' + (danger ? 'danger solid' : 'primary') + '">' + esc(okLabel) + '</button></div></form>');
      d.onclose = function () { resolve(d.returnValue === 'yes'); };
    });
  }

  function roleOptions(sel) {
    return Object.keys(ROLES).map(function (k) {
      return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + k + ' - ' + ROLES[k] + '</option>';
    }).join('');
  }

  function playerDialog(team, p) {
    var d = modal('<form class="dlg" id="pf"><h3>' + (p ? 'Modifica atleta' : 'Nuova atleta') + '</h3>' +
      '<label>Nome<input type="text" name="name" required maxlength="40" value="' + esc(p ? p.name : '') + '"></label>' +
      '<div class="two"><label>Numero<input type="number" name="number" min="0" max="99" required value="' + (p ? p.number : '') + '"></label>' +
      '<label>Ruolo principale<select name="role">' + roleOptions(p ? p.role : 'S') + '</select></label></div>' +
      '<label>Ruolo secondario (facoltativo)<select name="role2"><option value="">Nessuno</option>' + roleOptions(p ? p.role2 : '') + '</select></label>' +
      '<p class="err" id="pe"></p>' +
      '<div class="row"><button type="button" class="ghost" data-close>Annulla</button><button class="primary">Salva</button></div></form>');

    $('#pf', d).onsubmit = function (e) {
      e.preventDefault();
      var f = e.target;
      var name = f.name.value.trim();
      var number = parseInt(f.number.value, 10);
      var role = f.role.value, role2 = f.role2.value;
      var err = '';
      if (!name) err = 'Inserisci il nome.';
      else if (isNaN(number) || number < 0 || number > 99) err = 'Il numero deve essere tra 0 e 99.';
      else if (role2 && role2 === role) err = 'Il ruolo secondario deve essere diverso dal principale.';
      else if (team.players.some(function (x) { return x.number === number && (!p || x.id !== p.id); }))
        err = 'Il numero ' + number + ' \u00e8 gi\u00e0 assegnato.';
      if (err) { $('#pe', d).textContent = err; return; }

      if (p) { p.name = name; p.number = number; p.role = role; p.role2 = role2; }
      else team.players.push({ id: uid(), name: name, number: number, role: role, role2: role2 });
      save(); closeModal(); render();
    };
    setTimeout(function () { $('input[name=name]', d).focus(); }, 50);
  }

  function dataDialog() {
    var s = statusInfo();
    var d = modal('<div class="dlg"><h3>Dati JSON</h3>' +
      '<div class="state-box">Stato attuale: <strong>' + s.label + '</strong>.<br>' +
      'Salvato in locale = modifiche solo su questo dispositivo. Esportato = file scaricato. ' +
      'Pronto per server = JSON copiato e invariato dall\'ultima modifica.</div>' +
      '<div class="muted" id="persist" style="margin-top:8px"></div><div class="stack">' +
      '<button class="primary" data-act="export">Esporta file JSON</button>' +
      '<button data-act="copy">Copia JSON per server / altra app</button>' +
      '<label class="btn" style="margin:0" tabindex="0">Importa file JSON<input type="file" id="import-file" accept=".json,application/json" hidden></label>' +
      '</div><div class="row"><button class="ghost" data-close>Chiudi</button></div></div>');
    $('#import-file', d).onchange = importFile;
    if (window.VSW) VSW.persistInfo($('#persist', d));
  }

  /* ================= Export / Import ================= */
  function doExport() {
    var blob = new Blob([JSON.stringify(exportPayload(), null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'volley-scout-pro_' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    state.meta.lastExportedAt = Date.now(); persist(); renderChrome();
    toast('File JSON esportato');
  }

  function doCopy() {
    var text = JSON.stringify(exportPayload());
    function ok() {
      state.meta.lastExportedAt = state.meta.serverReadyAt = Date.now();
      persist(); renderChrome(); closeModal(); toast('JSON copiato: pronto per server');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, function () { toast('Copia non riuscita: usa Esporta file'); });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('Copia non riuscita: usa Esporta file'); }
      ta.remove();
    }
  }

  function importFile(e) {
    var file = e.target.files[0];
    if (!file) return;
    var r = new FileReader();
    r.onload = function () {
      var data;
      try { data = JSON.parse(r.result); } catch (x) { toast('File non valido: JSON illeggibile'); return; }
      if (!data || data.schema !== SCHEMA || !Array.isArray(data.teams)) { toast('File non valido: non \u00e8 un export di Volley Scout Pro'); return; }
      ask('Importare i dati?',
        'Il file contiene <strong>' + data.teams.length + ' squadre</strong> e <strong>' + (data.matches || []).length +
        ' partite</strong>. I dati attuali su questo dispositivo verranno sostituiti.', 'Importa', true)
        .then(function (yes) {
          if (!yes) return;
          var b = blank();
          b.teams = data.teams; b.matches = data.matches || []; b.schemes = data.schemes || []; b.opponents = data.opponents || {};
          b.settings = Object.assign(b.settings, data.settings || {});
          state = b; ui = { view: 'home', teamId: null };
          save(); state.meta.lastExportedAt = state.meta.lastSavedAt; persist();
          render(); toast('Dati importati');
        });
    };
    r.readAsText(file);
  }

  /* ================= Logo ================= */
  function readLogo(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 256 / Math.max(img.width, img.height, 1));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k));
        c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(); };
      img.src = url;
    });
  }

  /* ================= Azioni (click) ================= */
  var actions = {
    'home': function () { ui.view = 'home'; render(); },
    'data': dataDialog,
    'export': doExport,
    'copy': doCopy,

    'team-new': function () {
      var t = { id: uid(), name: 'Nuova squadra', logo: null, colors: Object.assign({}, DEFAULT_COLORS), players: [] };
      state.teams.push(t);
      state.settings.activeTeamId = t.id;
      ui = { view: 'team', teamId: t.id };
      save(); render();
    },
    'team-open': function (el) {
      ui = { view: 'team', teamId: el.dataset.id };
      state.settings.activeTeamId = el.dataset.id;
      save(); render();
    },
    'team-del': function () {
      var t = getTeam(ui.teamId);
      ask('Eliminare la squadra?', 'Verr\u00e0 eliminata <strong>' + esc(t.name) + '</strong> con tutta la rosa.', 'Elimina squadra', true)
        .then(function (yes) {
          if (!yes) return;
          state.teams = state.teams.filter(function (x) { return x.id !== t.id; });
          state.schemes = state.schemes.filter(function (x) { return x.teamId !== t.id; });
          if (state.settings.activeTeamId === t.id) state.settings.activeTeamId = null;
          ui = { view: 'home', teamId: null };
          save(); render();
        });
    },
    'logo-clear': function () { getTeam(ui.teamId).logo = null; save(); render(); },
    'colors-reset': function () { getTeam(ui.teamId).colors = Object.assign({}, DEFAULT_COLORS); save(); render(); },

    'player-add': function () { playerDialog(getTeam(ui.teamId), null); },
    'player-edit': function (el) {
      var t = getTeam(ui.teamId);
      playerDialog(t, t.players.filter(function (p) { return p.id === el.dataset.id; })[0]);
    },
    'player-del': function (el) {
      var t = getTeam(ui.teamId);
      var p = t.players.filter(function (x) { return x.id === el.dataset.id; })[0];
      ask('Eliminare l\'atleta?', esc(p.name) + ' (n. ' + p.number + ') sar\u00e0 rimossa dalla rosa.', 'Elimina', true)
        .then(function (yes) {
          if (!yes) return;
          t.players = t.players.filter(function (x) { return x.id !== p.id; });
          save(); render();
        });
    },

    'matches-clear': function () {
      ask('Cancellare tutte le partite?',
        'Verranno eliminate <strong>' + state.matches.length + ' partite</strong> e tutti i dati di scouting. Squadre e rose restano. L\'operazione non si pu\u00f2 annullare.',
        'Cancella partite', true)
        .then(function (yes) {
          if (!yes) return;
          state.matches = [];
          save(); render(); toast('Partite cancellate');
        });
    }
  };

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) { closeModal(); return; }
    var el = e.target.closest('[data-act]');
    if (el && actions[el.dataset.act] && !el.disabled) actions[el.dataset.act](el);
  });

  /* Campi della squadra: salvataggio a ogni modifica, senza ridisegnare la vista (il focus resta) */
  document.addEventListener('input', function (e) {
    var t = getTeam(ui.teamId);
    if (!t) return;
    if (e.target.dataset.f === 'name') {
      t.name = e.target.value.trim() || 'Squadra senza nome';
      save();
      $('.bar h2').textContent = t.name;
    } else if (e.target.dataset.c) {
      t.colors[e.target.dataset.c] = e.target.value;
      save();
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target.id !== 'logo-file') return;
    var file = e.target.files[0], t = getTeam(ui.teamId);
    if (!file || !t) return;
    readLogo(file).then(function (data) { t.logo = data; save(); render(); },
                        function () { toast('Immagine non leggibile'); });
  });

  /* ================= Avvio ================= */
  window.VSP = {
    state: function () { return state; }, ui: function () { return ui; },
    go: function (v, extra) { ui = Object.assign({ view: v, teamId: ui.teamId }, extra || {}); render(); },
    render: render, save: save, esc: esc, uid: uid, modal: modal, closeModal: closeModal, ask: ask,
    toast: toast, readLogo: readLogo, getTeam: getTeam, logoHtml: logoHtml, actions: actions, views: {}
  };
  if (window.VSM) VSM.init(window.VSP);
  if (window.VSC) VSC.init(window.VSP);
  if (window.VSG) VSG.init(window.VSP);
  if (window.VSS) VSS.init(window.VSP);
  if (window.VST) VST.init(window.VSP);
  render();
})();
