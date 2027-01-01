/* Cifras — app de cifras, medleys e repertórios (PWA + desktop). Tudo salvo no aparelho. */
(() => {
  'use strict';
  const C = window.Chords, A = window.Acordes, H = window.Historico;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const app = $('#app');
  let toastT;

  /* ---------------- dados ---------------- */
  const KEY = 'cifras.v1';
  const SEED = [
    { title: 'Parabéns pra Você', artist: 'Domínio público', key: 'G', text:
`[Parte única]
G                      D7
Parabéns pra você, nesta data querida
D7                     G
Muitas felicidades, muitos anos de vida` },
    { title: 'Ciranda, Cirandinha', artist: 'Domínio público', key: 'C', text:
`[Parte única]
C                       G7
Ciranda, cirandinha, vamos todos cirandar
G7                      C
Vamos dar a meia volta, volta e meia vamos dar` },
    { title: 'Atirei o Pau no Gato', artist: 'Domínio público', key: 'C', text:
`[Parte única]
C                G7
Atirei o pau no gato-to, mas o gato-to
G7               C
Não morreu-reu-reu, dona Chica-ca admirou-se-se
C                G7
Do berrô, do berro que o gato deu: Miau!` },
  ];
  let db = load();
  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.songs)) return { sets: [], listas: [], settings: {}, ...d }; } catch (e) { /* ignora */ }
    const d = { songs: SEED.map((s) => ({ id: uid(), kind: 'song', tr: 0, capo: 0, ...s })), sets: [], listas: [], settings: {} };
    return d;
  }
  function gravar() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('Não consegui salvar (espaço cheio?)'); } }
  function save() { gravar(); if (nuvem) nuvem.agenda(); }

  /* ---------------- servidor da banda ---------------- */
  // Sem login o app é só leitura; o administrador entra nos Ajustes. Quem garante isso é o próprio banco.
  const nuvem = window.NUVEM && window.criaNuvem ? window.criaNuvem({ cfg: window.NUVEM, db: () => db, gravar, mudou: aoBaixar, estado: pintaEstado, cofre: () => { const N = nativeApi(); return N && N.sessaoLer ? { ler: N.sessaoLer, gravar: N.sessaoGravar } : null; }, login: () => { if (!$('#sheet-root').innerHTML) route(); } }) : null;
  // leitor: a banda, sem login. Cria músicas, medleys e repertórios, mas não edita nem apaga o que já foi para a banda.
  const leitor = () => !!nuvem && !nuvem.admin();
  function tiraExemplos() {
    const usados = new Set([...[...db.sets, ...db.listas].flatMap((x) => x.items.map((i) => i.songId)), ...db.songs.flatMap((x) => (x.parts || []).map((p) => p.songId))]);
    db.songs = db.songs.filter((x) => usados.has(x.id) || !SEED.some((e) => e.title === x.title && e.artist === x.artist && e.text === x.text));
  }
  if (nuvem) tiraExemplos();
  gravar();
  let telaVelha = false; // chegou música com um aviso aberto: redesenha quando ele fechar
  let aoVivo = null; // a música aberta diz aqui como se atualizar
  function aoBaixar(ids) {
    const h = location.hash.slice(1) || '/', f = document.activeElement;
    if ($('#sheet-root').innerHTML) { telaVelha = true; return; }
    if (aoVivo) return aoVivo(ids);
    if ((f && /INPUT|TEXTAREA|SELECT/.test(f.tagName))) return;
    if (h === '/' || /^\/set\//.test(h)) { const y = window.scrollY; route(); window.scrollTo(0, y); }
  }
  function pintaEstado(st) {
    const e = $('#syncmsg'); if (e) { e.textContent = st.msg; e.style.color = st.erro ? 'var(--danger)' : ''; }
    const b = $('[data-act=sync]'); if (b) b.classList.toggle('gira', st.msg === 'Sincronizando…');
  }
  async function sincronizar() {
    toast('Sincronizando…'); const x = await nuvem.sincroniza(true);
    toast(!x.ok ? x.erro : x.baixados || x.enviados ? [x.baixados ? x.baixados + ' recebidas' : '', x.enviados ? x.enviados + ' enviadas' : ''].filter(Boolean).join(' · ') : 'Tudo em dia');
  }
  // Ajustes pessoais do músico (tom, capo, simplificada): ficam só no aparelho e caem quando o administrador muda o valor da banda.
  const baseDe = (x) => [x.tr || 0, x.capo || 0, !!x.simplify].join();
  function meu(chave, x) { const m = leitor() && (db.settings.meu || {})[chave]; return m && m.base === baseDe(x) ? { ...x, ...m.v } : x; }
  function guardaMeu(chave, x, v) { (db.settings.meu = db.settings.meu || {})[chave] = { base: baseDe(x), v }; gravar(); }
  const byId = (id) => db.songs.find((s) => s.id === id);
  // Listas pessoais (db.listas): ficam só neste aparelho e nunca vão para o servidor.
  const ehMinha = (id) => db.listas.some((s) => s.id === id);
  const setById = (id) => db.sets.find((s) => s.id === id) || db.listas.find((s) => s.id === id);
  const novaLista = (name, items = []) => { const s = { id: uid(), name, date: new Date().toLocaleDateString('pt-BR'), items }; db.listas.unshift(s); gravar(); return s; };
  // Guarda algo novo criado aqui. Da banda, vai para uma fila que só cria no servidor.
  function cria(x, lista = db.songs) {
    lista.push(x); if (lista === db.songs) jaVi(x.id);
    if (leitor()) { nuvem.novo(x.id); gravar(); nuvem.agenda(50); } else save();
  }
  // Depois de enviado só o administrador mexe: confirma antes.
  function confirmaEnvio(x, f) {
    const par = x.kind && x.kind !== 'medley' ? parecidas(x) : [];
    if (!leitor()) { // administrador: só pergunta se já existir algo parecido
      if (!par.length) return f();
      return openSheet(`<h2>Já existe algo parecido</h2><p class="hint" style="font-size:14px;color:var(--danger)">${par.map((p) => '“' + esc(p.title) + '”' + (p.artist ? ' de ' + esc(p.artist) : '')).join(', ')}.</p><p class="hint" style="font-size:14px">Salvar <b>${esc(x.title)}</b> mesmo assim?</p><div class="actions"><button data-act="close">Conferir de novo</button><button class="primary" data-act="ok">Salvar mesmo assim</button></div>`, { ok: () => { closeSheet(); f(); } });
    }
    const ja = par[0];
    openSheet(`<h2>Enviar para a banda?</h2>${ja ? `<p class="hint" style="font-size:14px;color:var(--danger)">A banda já tem algo parecido: “${esc(ja.title)}”${ja.artist ? ' de ' + esc(ja.artist) : ''}.</p>` : ''}<p class="hint" style="font-size:14px"><b>${esc(x.title || x.name)}</b> vai aparecer para todo mundo. Depois de enviar, só o administrador pode corrigir ou apagar.</p><div class="actions"><button data-act="close">Conferir de novo</button><button class="primary" data-act="ok">Enviar</button></div>`, { ok: () => { closeSheet(); f(); } });
  }
  const DEF = { fontSize: 17, speed: 4, theme: 'dark', chordColor: '', showChords: true, wrap: true, hideTabs: true, instr: 'violao', showDiag: true };
  const cfg = () => ({ ...DEF, ...db.settings });
  const sortSongs = (a) => [...a].sort((x, y) => x.title.localeCompare(y.title, 'pt-BR'));
  const sig = (n) => ((n = Math.round(+n) || 0) > 0 ? '+' + n : String(n));

  function applyTheme() {
    const c = cfg();
    document.documentElement.dataset.theme = c.theme;
    document.documentElement.style.setProperty('--chord', c.chordColor || (c.theme === 'light' ? '#c2410c' : '#ffb020'));
    document.documentElement.style.setProperty('--fs', c.fontSize + 'px');
    const m = $('meta[name=theme-color]'); if (m) m.content = c.theme === 'light' ? '#f4f5f7' : '#0f1216';
  }

  /* ---------------- util de UI ---------------- */
  let acts = {}, sacts = {};
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const table = el.closest('#sheet-root') ? sacts : acts;
    const f = table[el.dataset.act]; if (f) f(el, e);
  });
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }
  function openSheet(html, a = {}) {
    const root = $('#sheet-root');
    root.innerHTML = `<div class="scrim" data-act="close"></div><div class="sheet">${html}</div>`;
    sacts = { close: closeSheet, ...a };
    return $('.sheet', root);
  }
  function closeSheet() { $('#sheet-root').innerHTML = ''; sacts = {}; if (telaVelha) { telaVelha = false; setTimeout(() => aoBaixar(), 0); } }
  const go = (p) => { location.hash = '#' + p; };
  const toggleHtml = (act, on) => `<button class="toggle ${on ? 'on' : ''}" data-act="${act}" aria-pressed="${!!on}"></button>`;
  function download(name, text, type = 'application/json') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  const SWATCHES = ['#ffb020', '#ff6b6b', '#4cc38a', '#4ea8ff', '#c084fc', '#f472b6', '#c2410c', '#0f766e'];

  /* ---------------- render da cifra ---------------- */
  function songHtml(song, o) {
    let lines = C.parse(song.text);
    if (o.hideTabs) lines = C.stripTabs(lines);
    const key = song.key || C.guessKey(song.text);
    const shift = (o.tr || 0) - (o.instr && o.instr !== 'violao' ? 0 : o.capo || 0); // capotraste só existe no violão
    const flat = shift ? C.preferFlatFor(key, shift) : undefined;
    const fn = (c) => { const x = C.transposeChord(c, shift, flat); return o.simplify ? C.simplifyChord(x) : x; };
    const ver = (c) => (o.instr === 'baixo' ? A.notaBaixo(c) : c); // baixo: só a nota
    const chip = (c) => `<span class="ch" data-act="chord" data-c="${esc(c)}">${esc(ver(c))}</span>`;
    const pair = (cl, ll) => {
      const cs = cl.toks.filter((t) => t.chord); const ly = ll.raw; const segs = [];
      if (cs[0].col > 0) segs.push({ c: '', l: ly.slice(0, cs[0].col), join: false });
      cs.forEach((t, k) => {
        const nextCol = k + 1 < cs.length ? cs[k + 1].col : undefined;
        segs.push({ c: fn(t.text), l: ly.slice(t.col, nextCol), nextMid: nextCol !== undefined && /\S/.test(ly[nextCol - 1] || '') && /\S/.test(ly[nextCol] || '') });
      });
      const seg = (s) => `<span class="seg"><span class="c">${s.c ? chip(s.c) : ' '}</span><span class="l">${esc(s.l)}</span></span>`;
      let out = '', grp = '';
      segs.forEach((s, k) => {
        grp += seg(s);
        if (!s.nextMid || k === segs.length - 1) { out += `<span class="grp">${grp}</span>`; grp = ''; }
      });
      return `<div class="line">${out}</div>`;
    };
    const row = (l) => {
      let out = '', len = 0;
      for (const k of l.toks) {
        const ac = k.chord ? fn(k.text) : '', txt = k.chord ? ver(ac) : k.text;
        if (len < k.col) { out += ' '.repeat(k.col - len); len = k.col; } else if (len > 0) { out += ' '; len++; }
        out += k.chord ? chip(ac) : `<span class="lab">${esc(txt)}</span>`; len += txt.length;
      }
      return `<div class="crow">${out}</div>`;
    };
    let h = '';
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.t === 'blank') h += '<div class="gap"></div>';
      else if (l.t === 'section') h += `<div class="sec">${esc(l.title)}</div>`;
      else if (l.t === 'tab') h += `<div class="tab">${esc(l.raw)}</div>`;
      else if (l.t === 'lyric') h += `<div class="ly">${esc(l.raw)}</div>`;
      else if (o.showChords) {
        const nx = lines[i + 1];
        if (nx && nx.t === 'lyric' && l.toks.some((t) => t.chord)) { h += pair(l, nx); i++; } else h += row(l);
      }
    }
    return h;
  }
  function displayChords(song, o) {
    const key = song.key || C.guessKey(song.text); const shift = (o.tr || 0) - (o.instr && o.instr !== 'violao' ? 0 : o.capo || 0); const flat = shift ? C.preferFlatFor(key, shift) : undefined;
    const seen = []; for (const l of C.parse(song.text)) if (l.t === 'chord') for (const k of l.toks) if (k.chord) {
      let x = C.transposeChord(k.text, shift, flat); if (o.simplify) x = C.simplifyChord(x); if (o.instr === 'baixo') x = A.notaBaixo(x); if (!seen.includes(x)) seen.push(x);
    }
    return seen;
  }
  const abasInstr = (at) => '<div class="tabs instr">' + Object.entries(A.INSTR).map(([k, n]) => `<button data-act="instr" data-k="${k}" class="${k === at ? 'on' : ''}">${n}</button>`).join('') + '</div>';
  const cartoes = (nome, instr) => A.desenhos(nome, instr).map((x) => `<div class="dg ${instr}">${x.svg}<div class="hint">${esc(x.leg)}</div></div>`).join('') || '<p class="hint">Sem desenho para este acorde.</p>';
  function chordSheet(name, instr = cfg().instr) {
    const a = A.acorde(name);
    openSheet(`<h2 style="color:var(--chord);font-size:24px">${esc(name)}</h2>${abasInstr(instr)}<p class="hint">${instr === 'baixo' ? 'No baixo, toque a nota <b>' + esc(A.notaBaixo(name)) + '</b>.' : a ? 'Notas: <b>' + esc(a.notas.join(' · ')) + '</b>' + (a.b !== a.r ? ' · baixo em <b>' + esc(name.split('/').pop()) + '</b>' : '') : ''}</p><div class="dgs ${instr}">${cartoes(name, instr)}</div><div class="actions"><button data-act="dic"><svg class="ic"><use href="#i-book"/></svg> Dicionário</button><button data-act="close">Fechar</button></div>`, {
      instr: (el) => chordSheet(name, el.dataset.k),
      dic: () => { const m = C.matchChord(name); dic.r = C.SHARP[C.IDX[m.root]]; dic.s = m.suffix; dic.b = m.bass || ''; closeSheet(); go('/acordes'); },
    });
  }
  /* ---------------- dicionário de acordes ---------------- */
  const dic = { r: 'C', s: '', b: '' };
  const TIPOS = [['', 'maior'], ['m', 'm'], ['7', '7'], ['m7', 'm7'], ['7M', '7M'], ['9', '9'], ['m9', 'm9'], ['7/9', '7/9'], ['m7/9', 'm7/9'], ['7M/9', '7M/9'], ['4', '4 (sus)'], ['7/4', '7/4'], ['6', '6'], ['m6', 'm6'], ['6/9', '6/9'], ['7/13', '7/13'], ['m7/11', 'm7/11'], ['º', 'º (dim)'], ['m7(b5)', 'm7(b5)'], ['5+', '5+ (aum)'], ['7(b9)', '7(b9)'], ['7(#9)', '7(#9)'], ['m7M', 'm7M'], ['5', '5 (power)']];
  function viewDic() {
    const instr = cfg().instr; const nome = dic.r + dic.s + (dic.b ? '/' + dic.b : ''); const a = A.acorde(nome);
    app.innerHTML = `
      <div class="top"><div class="wrap"><button class="icon ghost" data-act="back"><svg class="ic"><use href="#i-back"/></svg></button><h1>Dicionário de acordes</h1></div></div>
      <div class="wrap" style="padding-bottom:110px">
        ${abasInstr(instr)}
        <div class="search"><input id="dq" placeholder="Digite um acorde: C#m7, G/B, D7/9…" autocapitalize="off" autocomplete="off" spellcheck="false"></div>
        <label>Nota</label><div class="chips">${C.SHARP.map((n) => `<button data-act="nota" data-k="${n}" class="${n === dic.r ? 'on' : ''}">${n}</button>`).join('')}</div>
        ${instr === 'baixo' ? '' : `<label>Tipo</label><div class="chips">${TIPOS.map(([k, n]) => `<button data-act="tipo" data-k="${esc(k)}" class="${k === dic.s ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>`}
        <h2 id="dn" style="color:var(--chord);font-size:30px;margin-top:18px">${esc(instr === 'baixo' ? A.notaBaixo(nome) : nome)}</h2>
        ${instr === 'baixo' ? '' : `<p class="hint">Notas: <b>${esc(a.notas.join(' · '))}</b></p>`}
        <div class="dgs ${instr}">${cartoes(nome, instr)}</div>
      </div>${navHtml('acordes')}`;
    $('#dq').onkeydown = (e) => { if (e.key === 'Enter') $('#dq').blur(); };
    $('#dq').onchange = (e) => { const t = e.target.value.trim(), m = C.matchChord(t.charAt(0).toUpperCase() + t.slice(1)); if (!m) return t && toast('Não conheço esse acorde.'); dic.r = m.root; dic.s = m.suffix; dic.b = m.bass || ''; viewDic(); };
    const muda = () => { const y = window.scrollY; viewDic(); window.scrollTo(0, y); };
    acts = {
      nav, back: () => history.length > 1 ? history.back() : go('/'),
      instr: (el) => { db.settings.instr = el.dataset.k; save(); muda(); },
      nota: (el) => { dic.r = el.dataset.k; dic.b = ''; muda(); },
      tipo: (el) => { dic.s = el.dataset.k; dic.b = ''; muda(); },
    };
  }

  /* ---------------- rolagem / tela acesa ---------------- */
  let raf = 0, wake = null;
  function stopScroll() { cancelAnimationFrame(raf); raf = 0; }
  async function keepAwake(on) {
    try { if (on && navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); else if (wake) { await wake.release(); wake = null; } } catch (e) { /* ignora */ }
  }

  /* ---------------- rotas ---------------- */
  function route() {
    aoVivo = null; stopScroll(); fechaTocador(); keepAwake(false); closeSheet(); window.onkeydown = null; window.ontouchstart = window.ontouchend = window.ontouchcancel = window.onwheel = window.onscroll = window.onpointerdown = window.onpointerup = null;
    const h = location.hash.slice(1) || '/'; const [path, qs] = h.split('?'); const p = path.split('/').filter(Boolean); const q = new URLSearchParams(qs || '');
    applyTheme(); window.scrollTo(0, 0);
    if (!p.length) return viewLibrary();
    if (p[0] === 'song' && byId(p[1])) return viewSong(p[1], q);
    if (leitor() && (p[0] === 'edit' || p[0] === 'medley') && p[1] !== 'new') return go('/');
    if (p[0] === 'edit') return viewEdit(p[1], q);
    if (p[0] === 'medley') return viewMedley(p[1]);
    if (p[0] === 'set' && setById(p[1])) return viewSet(p[1]);
    if (p[0] === 'settings') return viewSettings();
    if (p[0] === 'acordes') return viewDic();
    go('/');
  }
  window.addEventListener('hashchange', route);
  // app deixado aberto de um dia para o outro: refaz a lista para marcar o repertório de hoje
  let diaVisto = new Date().toDateString();
  document.addEventListener('visibilitychange', () => {
    const d = new Date().toDateString(); if (document.hidden || d === diaVisto) return; diaVisto = d;
    if ((location.hash.slice(1) || '/') === '/' && !$('#sheet-root .sheet')) { const y = window.scrollY; route(); window.scrollTo(0, y); }
  });

  /* ---------------- biblioteca ---------------- */
  const ui = { tab: 'songs', q: '', tom: '' };
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const tomDe = (s) => (s.key ? C.transposeKey(s.key, meu(s.id, s).tr || 0) : '');
  const bpmDe = (v) => { const n = Math.round(Number(v)); return n >= 20 && n <= 300 ? n : 0; };
  const ic = (n) => `<svg class="ic"><use href="#i-${n}"/></svg>`; // desenhos em index.html
  // favoritas: escolha de cada pessoa, fica só neste aparelho
  const favs = () => db.settings.fav || [];
  const ehFav = (id) => favs().includes(id);
  function viraFav(id) { db.settings.fav = ehFav(id) ? favs().filter((x) => x !== id) : [...favs(), id]; gravar(); return ehFav(id); }
  // sino: versão nova do app e as músicas que chegaram desde a última olhada
  const VIS = 'cifras.vistas';
  const marcaVistas = () => { try { localStorage.setItem(VIS, JSON.stringify(db.songs.map((s) => s.id))); } catch (e) { /* ignora */ } };
  function novas() {
    let v = null; try { v = JSON.parse(localStorage.getItem(VIS)); } catch (e) { /* ignora */ }
    if (!Array.isArray(v)) { if (db.songs.length) marcaVistas(); return []; }
    const t = new Set(v); return db.songs.filter((s) => !t.has(s.id));
  }
  function jaVi(id) { try { const v = JSON.parse(localStorage.getItem(VIS)); if (Array.isArray(v)) localStorage.setItem(VIS, JSON.stringify([...v, id])); } catch (e) { /* ignora */ } }
  function pintaSino() { const b = $('[data-act=avisos]'); if (b) b.classList.toggle('ponto', !!novidade || novas().length > 0); }
  function avisosSheet() {
    const l = novas(), n = novidade;
    openSheet(`<h2>Avisos</h2>${n ? `<div class="item"><span>Versão <b>${esc(n.v)}</b> do app disponível</span><button class="primary" data-act="nova">Atualizar</button></div>` : ''}
      ${l.length ? '<label>Músicas novas da banda</label>' + sortSongs(l).slice(0, 40).map((s) => `<div class="item toca" data-act="abre" data-id="${esc(s.id)}"><span><b>${esc(s.title)}</b><div class="hint" style="margin:0">${esc(s.artist || '')}</div></span>${ic('right')}</div>`).join('') : ''}
      ${!n && !l.length ? '<p class="hint" style="font-size:14px">Nenhum aviso novo.</p>' : ''}
      <div class="actions">${nativeApi() && !n ? `<button data-act="upd">${ic('upload')} Procurar versão nova</button>` : ''}<button data-act="close">Fechar</button></div>`, {
      nova: () => { closeSheet(); n.visto = true; n.f(); }, abre: (el) => { closeSheet(); go('/song/' + el.dataset.id); }, upd: () => { closeSheet(); atualizarApp(); },
    });
    marcaVistas(); pintaSino();
  }
  const ordemTom = (t) => C.IDX[t.replace('m', '')] * 2 + (t.endsWith('m') ? 1 : 0);
  function filtroSheet() {
    const ord = db.settings.ordem || 'titulo', tons = [...new Set(db.songs.map(tomDe).filter(Boolean))].sort((x, y) => ordemTom(x) - ordemTom(y));
    const bt = (act, v, n, on) => `<button data-act="${act}" data-k="${esc(v)}" class="${on ? 'on' : ''}">${esc(n)}</button>`;
    openSheet(`<h2>Filtrar e ordenar</h2><label>Ordenar por</label><div class="chips">${[['titulo', 'Título'], ['artista', 'Artista'], ['tom', 'Tom']].map(([k, n]) => bt('ord', k, n, k === ord)).join('')}</div>
      <label>Só músicas no tom</label><div class="chips">${bt('tom', '', 'Todos', !ui.tom)}${tons.map((t) => bt('tom', t, t, t === ui.tom)).join('')}</div><div class="actions"><button class="primary" data-act="close">Pronto</button></div>`, {
      ord: (el) => { db.settings.ordem = el.dataset.k; gravar(); viewLibrary(); filtroSheet(); },
      tom: (el) => { ui.tom = el.dataset.k; viewLibrary(); filtroSheet(); },
    });
  }
  // barra de baixo
  const navHtml = (at) => `<nav class="nav"><div class="in">${[['inicio', 'home', 'Início'], ['favs', 'star', 'Favoritas'], ['sets', 'list', 'Repertórios'], ['acordes', 'piano', 'Acordes'], ['mais', 'dots', 'Mais']].map(([k, i, n]) => `<button data-act="nav" data-k="${k}" class="${k === at ? 'on' : ''}">${ic(i)}<span>${n}</span></button>`).join('')}</div></nav>`;
  function nav(el) {
    const k = el.dataset.k;
    if (k === 'mais') return maisSheet();
    if (k === 'acordes') return go('/acordes');
    ui.tab = k === 'inicio' ? 'songs' : k; ui.q = ''; ui.tom = '';
    if (location.hash.slice(2)) go('/'); else { viewLibrary(); window.scrollTo(0, 0); }
  }
  function maisSheet() {
    const b = (act, i, n) => `<button class="linha" data-act="${act}">${ic(i)}<span>${n}</span></button>`, vai = (p) => () => { closeSheet(); go(p); };
    openSheet(`<h2>Mais</h2>${b('bib', 'book', 'Biblioteca de músicas cristãs') + b('imp', 'link', 'Importar de link') + b('new', 'pencil', 'Nova cifra') + b('medley', 'layers', 'Novo medley') + b('lista', 'list', 'Nova lista ou repertório') + b('hist', 'star', 'Histórico e sugestões') + b('dups', 'layers', 'Músicas repetidas')}
      ${nuvem ? b('sync', 'sync', 'Sincronizar agora') : ''}${nativeApi() ? b('upd', 'upload', 'Atualizar o app') : ''}${podeInstalar() ? b('instalar', 'phone', 'Instalar no aparelho') : ''}${b('ajustes', 'gear', 'Ajustes')}`, {
      bib: () => { closeSheet(); biblioteca(); }, imp: vai('/edit/new?link=1'), new: vai('/edit/new'), medley: vai('/medley/new'), lista: newSetSheet, ajustes: vai('/settings'), hist: histSheet, dups: dupSheet,
      sync: () => { closeSheet(); sincronizar(); }, upd: () => { closeSheet(); atualizarApp(); }, instalar: () => { closeSheet(); telaInstalar(); },
    });
  }
  function viewLibrary() {
    const ordena = (l) => {
      const o = db.settings.ordem, s = sortSongs(l), t = (x) => { const k = tomDe(x); return k ? ordemTom(k) : 99; };
      return o === 'artista' ? s.sort((x, y) => (x.artist || '').localeCompare(y.artist || '', 'pt-BR')) : o === 'tom' ? s.sort((x, y) => t(x) - t(y)) : s;
    };
    const render = () => {
      const q = semAcento(ui.q).trim(), soTom = /^tom:?\s+(\S+)$/.exec(q);
      const acha = (s) => { const t = tomDe(s).toLowerCase(); return !q || (soTom ? t === soTom[1] : t === q || semAcento(s.title + ' ' + (s.artist || '')).includes(q)); };
      let items = '';
      if (ui.tab === 'sets') {
        const linhas = (l) => l.filter((s) => !q || semAcento(s.name).includes(q)).map((s) => { const h = H.ehDoDia(s.name); return `<div class="row ${h ? 'hoje' : ''}"><div class="main" data-act="openset" data-id="${s.id}"><div class="t">${esc(s.name)}</div><div class="a">${s.items.length} música${s.items.length === 1 ? '' : 's'}${s.date ? ' · ' + esc(s.date) : ''}</div></div>${h ? '<span class="badge m">Hoje</span>' : ''}<button class="icon ghost verde" data-act="playset" data-id="${s.id}" title="Tocar">${ic('play')}</button></div>`; }).join('');
        const minhas = linhas(db.listas), banda = linhas(db.sets);
        items = (minhas ? `<div class="grupo">${ic('lock')} Minhas listas</div>${minhas}` : '') + (banda ? (minhas ? '<div class="grupo">Da banda</div>' : '') + banda : '')
          || `<div class="empty">Nenhum repertório ${q ? 'encontrado' : 'ainda'}.${q ? '' : '<br>Toque no + para criar uma lista sua ou um repertório.'}</div>`;
      } else {
        const list = ordena(db.songs).filter((s) => (ui.tab === 'favs' ? ehFav(s.id) : ui.tab === 'medleys' ? s.kind === 'medley' : s.kind !== 'medley') && (!ui.tom || tomDe(s) === ui.tom) && acha(s));
        items = list.map((s) => {
          const t = tomDe(s), b = bpmDe(s.bpm), f = ehFav(s.id);
          return `<div class="row"><div class="main" data-act="open" data-id="${s.id}"><div class="t">${esc(s.title)}</div><div class="a">${capoTag(s)}${s.kind === 'medley' ? 'Medley · ' + (s.parts?.length || 0) + ' partes' : esc(s.artist || '')}</div></div>${t ? `<span class="badge">Tom: <b>${esc(t)}</b></span>` : ''}${b ? `<span class="badge">BPM: ${b}</span>` : ''}<button class="icon ghost fav ${f ? 'on' : ''}" data-act="fav" data-id="${s.id}" aria-pressed="${f}" aria-label="Favorita">${ic('star')}</button></div>`;
        }).join('')
          || `<div class="empty">${q || ui.tom ? 'Nada encontrado.' : ui.tab === 'favs' ? 'Nenhuma favorita ainda.<br>Toque na estrela de uma música.' : leitor() ? 'Nada por aqui ainda.<br>As cifras da banda aparecem quando houver internet.' : ui.tab === 'medleys' ? 'Nenhum medley ainda.<br>Toque no + e escolha “Novo medley”.' : 'Nenhuma cifra ainda.<br>Toque no + para colar, importar ou digitar uma.'}</div>`;
      }
      $('#list').innerHTML = items;
    };
    const aba = (k, n) => `<button data-act="tab" data-t="${k}" class="${ui.tab === k ? 'on' : ''}">${n}</button>`;
    app.innerHTML = `
      <div class="top home"><div class="wrap"><svg class="marca"><use href="#i-logo"/></svg><h1>Cifras Ibaluze</h1><button class="icon ghost" data-act="avisos" title="Avisos">${ic('bell')}</button>${nuvem ? `<button class="icon ghost" data-act="sync" title="Sincronizar">${ic('sync')}</button>` : ''}<button class="icon ghost" data-act="settings" title="Ajustes">${ic('gear')}</button></div></div>
      <div class="wrap">
        <div class="search"><div class="lupa">${ic('search')}<input id="q" type="search" placeholder="Buscar música, artista ou tom..." value="${esc(ui.q)}"></div><button class="icon ghost ${ui.tom ? 'ponto' : ''}" data-act="filtro" title="Filtrar e ordenar">${ic('tune')}</button></div>
        <div class="tabs">${aba('songs', 'Músicas')}${aba('medleys', 'Medleys')}${aba('sets', 'Repertórios')}<button data-act="acordes">Acordes</button></div>
        <div class="list" id="list"></div>
      </div>
      <button class="fab primary" data-act="fab" aria-label="Novo">${ic('plus')}</button><div id="fabmenu"></div>${navHtml(ui.tab === 'favs' || ui.tab === 'sets' ? ui.tab : 'inicio')}`;
    render(); pintaSino();
    $('#q').oninput = (e) => { ui.q = e.target.value; render(); };
    acts = {
      nav, avisos: avisosSheet, filtro: filtroSheet,
      fav: (el) => { const f = viraFav(el.dataset.id); if (ui.tab === 'favs') return render(); el.classList.toggle('on', f); el.setAttribute('aria-pressed', f); },
      acordes: () => go('/acordes'),
      tab: (el) => { ui.tab = el.dataset.t; viewLibrary(); },
      open: (el) => go('/song/' + el.dataset.id),
      openset: (el) => go('/set/' + el.dataset.id),
      playset: (el) => { const s = setById(el.dataset.id); limpaLista(s); if (s.items.length) go(`/song/${s.items[0].songId}?set=${s.id}&i=0`); else toast('Repertório vazio'); },
      settings: () => go('/settings'), sync: sincronizar,
      fab: () => {
        const m = $('#fabmenu');
        if (m.innerHTML) { m.innerHTML = ''; return; }
        m.innerHTML = `<div class="menu">
          <button data-act="bib">${ic('book')} Biblioteca de músicas cristãs</button>
          <button data-act="new">${ic('pencil')} Nova cifra (colar ou digitar)</button>
          <button data-act="imp">${ic('link')} Importar de link</button>
          <button data-act="newmedley">${ic('layers')} Novo medley</button>
          <button data-act="newset">${ic('list')} Nova lista ou repertório</button></div>`;
      },
      new: () => go('/edit/new'),
      imp: () => go('/edit/new?link=1'), bib: () => { $('#fabmenu').innerHTML = ''; biblioteca(); },
      newmedley: () => go('/medley/new'),
      newset: newSetSheet,
    };
  }
  function newSetSheet() {
    const today = new Date().toLocaleDateString('pt-BR');
    const sh = openSheet(`<h2>Nova lista ou repertório</h2><label>Nome</label><input id="sn" placeholder="Ex.: Culto de domingo" value="Repertório ${today}"><p class="hint" style="font-size:14px"><b>Só para mim:</b> fica neste aparelho e ninguém mais vê. Você muda e apaga quando quiser.</p><p class="hint" style="font-size:14px"><b>Para a banda:</b> ${leitor() ? 'você monta a lista e, quando estiver pronta, toca em Enviar para a banda.' : 'todo mundo vê.'}</p><div class="actions"><button data-act="meu">Só para mim</button><button class="primary" data-act="ok">Para a banda</button></div>`, {
      meu: () => go('/set/' + novaLista($('#sn', sh).value.trim() || 'Minha lista').id),
      ok: () => {
        if (leitor()) return go('/set/' + novaLista($('#sn', sh).value.trim() || 'Repertório').id);
        const name = $('#sn', sh).value.trim() || 'Repertório';
        const s = { id: uid(), name, date: today, items: [] }; db.sets.push(s); save(); go('/set/' + s.id);
      },
    });
    $('#sn', sh).select();
  }

  /* ---------------- tocar música (player oficial do YouTube dentro da cifra) ---------------- */
  const ytId = (u) => { const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:\S*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/.exec(String(u || '')); return m ? m[1] : ''; };
  const ytLink = (u) => { const i = ytId(u); return i ? 'https://youtu.be/' + i : ''; };
  const YT = 'https://www.youtube-nocookie.com';
  let tocador = null; // { f: iframe, recebe }
  window.addEventListener('message', (e) => {
    if (!tocador || e.origin !== YT || e.source !== tocador.f.contentWindow) return;
    let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; } if (d) tocador.recebe(d);
  });
  const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function fechaTocador() { if (!tocador) return; clearInterval(tocador.liga); tocador = null; }
  function abreTocador(song) {
    if (navigator.onLine === false) return toast('Para tocar a música é preciso internet.');
    fechaTocador(); const id = ytId(song.yt), caixa = $('#ouvir'), barra = $('#tocarow');
    caixa.innerHTML = `<div class="video"><iframe title="Tocar música" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" src="${YT}/embed/${id}?enablejsapi=1&autoplay=1&playsinline=1&rel=0&hl=pt-BR${/^https?:/.test(location.origin) ? '&origin=' + encodeURIComponent(location.origin) : ''}"></iframe></div><div id="ytmsg" class="hint"></div>`;
    const f = $('iframe', caixa), v = { pos: 0, dur: 0, est: -1, vel: 1, puxando: false }, T = tocador = { f };
    const manda = (o) => { if (f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ id: 'tocar', channel: 'widget', ...o }), YT); };
    const cmd = (func, ...args) => manda({ event: 'command', func, args });
    const pinta = () => {
      const r = $('#tpos'); if (!r || tocador !== T) return; const toca = v.est === 1 || v.est === 3;
      { const b = $('[data-act=ytplay]'), n = toca ? 'pause' : 'play'; if (b.dataset.ic !== n) { b.dataset.ic = n; b.innerHTML = ic(n); } } $('[data-act=ytplay]').setAttribute('aria-label', toca ? 'Pausar' : 'Tocar');
      r.max = Math.floor(v.dur) || 1; if (!v.puxando) r.value = v.pos; $('#ttempo').textContent = mmss(v.puxando ? +r.value : v.pos) + (v.dur ? ' / ' + mmss(v.dur) : ''); $('[data-act=ytvel]').textContent = String(v.vel).replace('.', ',') + '×';
    };
    T.recebe = (d) => {
      if (!T.ok) { T.ok = true; clearInterval(T.liga); ['onError', 'onStateChange'].forEach((x) => cmd('addEventListener', x)); }
      if (d.event === 'onError') {
        barra.style.display = 'none'; $('.video', caixa).remove(); fechaTocador();
        $('#ytmsg').innerHTML = ([100, 101, 150].includes(+d.info) ? 'O dono deste vídeo não deixa tocar fora do YouTube, ou ele saiu do ar.' : 'O YouTube não conseguiu tocar este vídeo aqui.') + ` <a class="btn" target="_blank" rel="noopener" href="https://youtu.be/${id}" style="margin-top:8px">Abrir no YouTube ↗</a>`;
        return;
      }
      const i = d.info; if (d.event === 'onStateChange' && typeof i === 'number') v.est = i;
      if (i && typeof i === 'object') { if (i.currentTime !== undefined) v.pos = i.currentTime; if (i.duration) v.dur = i.duration; if (i.playerState !== undefined) v.est = i.playerState; if (i.playbackRate) v.vel = i.playbackRate; }
      pinta();
    };
    let n = 0; T.liga = setInterval(() => {
      if (tocador !== T || !f.isConnected) return clearInterval(T.liga);
      manda({ event: 'listening' }); if (++n === 50 && !T.ok) $('#ytmsg').textContent = 'O YouTube está demorando. Confira a internet.'; if (n > 240) clearInterval(T.liga);
    }, 250);
    const vai = (s) => { v.pos = Math.max(0, v.dur ? Math.min(v.dur - 1, s) : s); cmd('seekTo', v.pos, true); pinta(); };
    barra.style.display = 'flex'; pinta();
    const r = $('#tpos'); r.oninput = () => { v.puxando = true; pinta(); }; r.onchange = () => { v.puxando = false; vai(+r.value); };
    Object.assign(acts, {
      ytplay: () => cmd(v.est === 1 || v.est === 3 ? 'pauseVideo' : 'playVideo'),
      ytmenos: () => vai(v.pos - 10), ytmais: () => vai(v.pos + 10),
      ytvel: () => { const l = [1, 0.75, 0.5]; v.vel = l[(l.indexOf(v.vel) + 1) % l.length]; cmd('setPlaybackRate', v.vel); pinta(); },
      ytfecha: () => { fechaTocador(); barra.style.display = 'none'; pintaOuvir(song); },
    });
  }
  // Abre o vídeo no app que a pessoa escolher, pela lista de compartilhar do celular (Android e iPhone).
  const temFora = () => { const N = nativeApi(); return N ? !!N.fora : typeof navigator.share === 'function' && /Android|iPhone|iPad|iPod/.test(navigator.userAgent); };
  async function tocaFora(song) {
    const url = ytLink(song.yt), N = nativeApi(); if (!url) return;
    try { if (N) await N.fora(url); else await navigator.share({ url }); } catch (e) { if (e.name !== 'AbortError') toast('Não consegui abrir a lista de apps.'); }
  }
  function pintaOuvir(song) {
    $('#ouvir').innerHTML = ytId(song.yt) ? '<div class="ouvirow"><button class="tocar" data-act="tocar"><svg class="ic"><use href="#i-play"/></svg> Tocar Música</button>' + (temFora() ? '<button data-act="fora" aria-label="Abrir em outro app">Outro app ↗</button>' : '') + '</div>' : leitor() ? '' : '<button class="tocar ghost" data-act="ytlink">+ Link do YouTube para ouvir aqui</button>';
  }
  function ytSheet(song) {
    const sh = openSheet(`<h2>Tocar Música</h2><p class="hint">Cole o link do YouTube. A música toca dentro da cifra para toda a banda.</p><input id="yu" type="url" placeholder="https://youtu.be/…" value="${esc(song.yt || '')}"><div id="msg" class="hint" style="color:var(--danger)"></div><div class="actions">${song.yt ? '<button class="danger" data-act="tira">Remover link</button>' : '<button data-act="close">Cancelar</button>'}<button class="primary" data-act="ok">Salvar</button></div>`, {
      tira: () => poe(''),
      ok: () => { const l = ytLink($('#yu', sh).value); if (!l) { $('#msg', sh).textContent = 'Esse não é um link de vídeo do YouTube.'; return; } poe(l); },
    });
    const poe = (l) => { song.yt = (byId(song.id) || song).yt = l; save(); closeSheet(); fechaTocador(); $('#tocarow').style.display = 'none'; pintaOuvir(song); toast(l ? 'Link salvo' : 'Link removido'); };
  }

  /* ---------------- capotraste ---------------- */
  // O app guarda o tom que soa; no violão, com capotraste, mostra a forma (tom − casa). Teclado e baixo veem os acordes que soam.
  const capoTag = (s) => { const c = cfg().instr === 'violao' && +meu(s.id, s).capo; return c ? `<b class="ctag">Capo ${c}ª</b> · ` : ''; };
  function capoHtml(song, st, instr) {
    const vio = instr === 'violao', k = song.key || C.guessKey(song.text), soa = k && esc(C.transposeKey(k, st.tr));
    if (!st.capo) return vio ? `<button class="capo" data-act="more">${ic('guitar')}<span>Sem capotraste</span></button>` : '';
    const t = vio ? `Capotraste na ${st.capo}ª casa` : `O violão usa capotraste na ${st.capo}ª casa`;
    const e = vio ? (k ? `Acordes na forma de <b>${esc(C.transposeKey(k, st.tr - st.capo))}</b>, a música soa em <b>${soa}</b>` : 'Os acordes estão na forma, contando a partir do capotraste')
      : `Aqui os acordes são os que soam${k ? `, em <b>${soa}</b>` : ''}`;
    return `<button class="capo ${vio ? 'on' : ''}" data-act="more">${ic('guitar')}<span><b class="ct">${t}</b><small>${e}</small></span></button>`;
  }

  /* ---------------- visualizador ---------------- */
  function viewSong(id, q) {
    const song = byId(id);
    const setId = q.get('set'); const idx = +q.get('i') || 0; const set = setId ? setById(setId) : null;
    let item = set && set.items[idx] && set.items[idx].songId === id ? set.items[idx] : null;
    const kItem = item ? set.id + ':' + id : ''; let playing = false, velha = false;
    // o que está guardado agora. O repertório que chega do servidor troca a lista de itens: procura a música nela de novo.
    const guardado = () => {
      if (kItem) item = (set.items[idx] && set.items[idx].songId === id ? set.items[idx] : set.items.find((i) => i.songId === id)) || null;
      const s = meu(id, song); return { tr: kItem ? (item ? +meu(kItem, item).tr || 0 : st.tr) : +s.tr || 0, capo: +s.capo || 0, simplify: !!s.simplify };
    };
    const st = { tr: 0, capo: 0, simplify: false }; Object.assign(st, guardado()); let visto = { ...st };
    // grava só o que foi mudado nesta tela: o resto pode ter vindo de outro aparelho
    const persist = () => { const g = guardado(); for (const k in st) if (st[k] === visto[k]) st[k] = g[k]; grava(); visto = { ...st }; };
    const grava = () => {
      if (kItem && !item) { if (leitor()) return guardaMeu(id, song, { tr: meu(id, song).tr || 0, capo: st.capo, simplify: st.simplify }); song.capo = st.capo; song.simplify = st.simplify; return save(); } // saiu do repertório
      if (item && ehMinha(set.id)) { item.tr = st.tr; gravar(); if (!leitor()) { song.capo = st.capo; song.simplify = st.simplify; return save(); } }
      if (leitor()) { if (item && !ehMinha(set.id)) guardaMeu(kItem, item, { tr: st.tr }); return guardaMeu(id, song, { tr: item ? meu(id, song).tr || 0 : st.tr, capo: st.capo, simplify: st.simplify }); }
      if (item) item.tr = st.tr; else song.tr = st.tr; song.capo = st.capo; song.simplify = st.simplify; save(); };
    const key = () => song.key || C.guessKey(song.text);
    const baseKey = () => key();
    const keyLabel = () => (baseKey() ? C.transposeKey(baseKey(), st.tr) : sig(st.tr));
    const nav = set ? `<div class="wrap" style="display:flex;align-items:center;gap:8px;padding-top:8px;padding-bottom:0">
      <button class="icon" data-act="prev" ${idx <= 0 ? 'disabled' : ''}><svg class="ic"><use href="#i-left"/></svg></button>
      <div style="flex:1;text-align:center;font-size:13px;color:var(--muted)">${esc(set.name)} · ${idx + 1}/${set.items.length}</div>
      <button class="icon" data-act="next" ${idx >= set.items.length - 1 ? 'disabled' : ''}><svg class="ic"><use href="#i-right"/></svg></button></div>` : '';
    app.innerHTML = `
      <div class="top"><div class="wrap">
        <button class="icon ghost" data-act="back" title="Voltar"><svg class="ic"><use href="#i-back"/></svg></button>
        <h1>${esc(song.title)}<span class="sub"></span></h1>
        <button class="icon ghost fav ${ehFav(id) ? 'on' : ''}" data-act="fav" aria-label="Favorita">${ic('star')}</button>
        <button class="icon ghost" data-act="more" title="Mais opções"><svg class="ic"><use href="#i-dots"/></svg></button></div>${nav}</div>
      <div class="wrap"><div id="ouvir"></div>${abasInstr(cfg().instr)}<div id="capo"></div><div id="strip" class="strip"></div><div class="song ${cfg().showChords ? '' : 'nochords'} ${cfg().wrap ? '' : 'nowrap'}" id="song"></div></div>
      <div class="bar"><div id="tocarow" class="tocarow in" style="display:none">
          <button data-act="ytmenos" aria-label="Voltar 10 segundos">−10</button><button data-act="ytplay" class="primary" aria-label="Tocar"><svg class="ic"><use href="#i-play"/></svg></button><button data-act="ytmais" aria-label="Avançar 10 segundos">+10</button>
          <div class="tp"><input id="tpos" type="range" min="0" max="1" step="1" value="0" aria-label="Posição da música"><span id="ttempo">0:00</span></div>
          <button data-act="ytvel" title="Velocidade da música">1×</button><button data-act="ytfecha" class="ghost" aria-label="Fechar a música"><svg class="ic"><use href="#i-x"/></svg></button></div>
        <div id="speedrow" class="speedrow in" style="display:none;max-width:820px;margin:0 auto 4px">
          <span style="font-size:12px;color:var(--muted)">Velocidade</span><input id="spd" type="range" min="1" max="14" step="1" style="flex:1" value="${cfg().speed}"><span id="spdv" style="width:20px;text-align:right;font-weight:700">${cfg().speed}</span></div>
        <div class="in">
          <div class="grpb"><button data-act="trm">−</button><button class="v k" data-act="trz" title="Tom original" style="background:transparent">${esc(keyLabel())}</button><button data-act="trp">+</button></div>
          <div class="grpb"><button data-act="fm" style="font-size:13px">A</button><button data-act="fp" style="font-size:19px">A</button></div>
          <button class="play" data-act="play"><svg class="ic"><use href="#i-play"/></svg> Rolagem</button>
        </div></div>`;
    const paint = () => {
      const instr = cfg().instr, o = { ...st, instr };
      $('#song').innerHTML = songHtml(song, { ...o, showChords: cfg().showChords, hideTabs: cfg().hideTabs });
      $('#strip').className = 'strip ' + instr;
      $('#strip').innerHTML = cfg().showDiag && cfg().showChords ? displayChords(song, o).map((n) => { const x = A.desenhos(n, instr)[0]; return x ? `<button class="dg" data-act="chord" data-c="${esc(n)}"><b>${esc(n)}</b>${x.svg}</button>` : ''; }).join('') : '';
      $$('.instr button').forEach((b) => b.classList.toggle('on', b.dataset.k === instr));
      $('.v.k').textContent = keyLabel();
      $('#capo').innerHTML = capoHtml(song, st, instr);
      $('.top .sub').innerHTML = [st.capo && instr === 'violao' && `<b class="ctag">capo na ${st.capo}ª casa</b>`, esc(song.kind === 'medley' ? 'Medley' : song.artist || ''), bpmDe(song.bpm) && bpmDe(song.bpm) + ' BPM'].filter(Boolean).join(' · ');
      $('#song').classList.toggle('nochords', !cfg().showChords);
      $('#song').classList.toggle('nowrap', !cfg().wrap);
    };
    paint(); pintaOuvir(song); keepAwake(true);
    // chegou mudança de outro aparelho: atualiza sem perder o lugar; rolando sozinha, espera parar
    aoVivo = (ids) => {
      if (ids && !ids.includes(id) && !ids.includes(setId)) return;
      if (playing) { velha = true; return; }
      velha = false; Object.assign(st, guardado()); visto = { ...st };
      const y = window.scrollY; $('.top h1').firstChild.textContent = song.title; paint(); if (!tocador) pintaOuvir(song); window.scrollTo(0, y);
    };
    const setTr = (n) => { st.tr = ((st.tr + n + 18) % 12) - 6; if (st.tr === -6) st.tr = 6; persist(); paint(); };
    const setFont = (d) => { const c = cfg(); db.settings.fontSize = Math.max(11, Math.min(40, c.fontSize + d)); save(); applyTheme(); };
    const scrollStep = (t) => {
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      if (dedo || t < solta) { acc = 0; raf = requestAnimationFrame(scrollStep); return; }
      acc += cfg().speed * 7 * dt;
      const d = Math.floor(acc); if (d > 0) { window.scrollBy(0, d); acc -= d; }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) return setPlay(false);
      raf = requestAnimationFrame(scrollStep);
    };
    let last = 0, acc = 0, dedo = false, solta = 0; // dedo: arrastando agora; solta: espera o embalo do arraste acabar
    const setPlay = (on) => {
      playing = on; stopScroll();
      $('.play').classList.toggle('on', on); $('.play').innerHTML = on ? '<svg class="ic"><use href="#i-pause"/></svg> Parar' : '<svg class="ic"><use href="#i-play"/></svg> Rolagem'; $('#speedrow').style.display = on ? 'flex' : 'none';
      if (on) { last = performance.now(); acc = 0; dedo = false; solta = 0; raf = requestAnimationFrame(scrollStep); } else if (velha) aoVivo();
    };
    $('#spd').oninput = (e) => { db.settings.speed = +e.target.value; $('#spdv').textContent = e.target.value; save(); };
    const espera = (ms) => { solta = performance.now() + ms; };
    window.ontouchstart = (e) => { if (playing && !e.target.closest('.bar')) dedo = true; };
    window.ontouchend = window.ontouchcancel = (e) => { if (dedo && !(e.touches && e.touches.length)) { dedo = false; espera(250); } };
    window.onwheel = () => { if (playing) espera(400); };
    window.onpointerdown = (e) => { if (playing && e.pointerType === 'mouse' && e.target === document.documentElement) dedo = true; }; // barra de rolagem do PC
    window.onpointerup = (e) => { if (dedo && e.pointerType === 'mouse') { dedo = false; espera(250); } };
    window.onscroll = () => { if (playing && performance.now() < solta) espera(200); };
    window.onkeydown = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === ' ') { e.preventDefault(); setPlay(!playing); }
      else if (e.key === 'ArrowRight') setTr(1); else if (e.key === 'ArrowLeft') setTr(-1);
      else if (e.key === '+' || e.key === '=') setFont(1); else if (e.key === '-') setFont(-1);
    };
    const moveSet = (d) => { const n = set.items[idx + d]; if (n) go(`/song/${n.songId}?set=${set.id}&i=${idx + d}`); };
    const optionsSheet = () => {
      const c = cfg();
      const sh = openSheet(`<h2>Opções</h2><p class="hint" style="margin:0 0 6px">${esc(H.resumo(hist(), id))}</p>
        <div class="item"><span>Capotraste</span><div class="grpb"><button data-act="cm">−</button><span class="v" id="capov">${st.capo ? st.capo + 'ª casa' : 'sem'}</span><button data-act="cp">+</button></div></div>
        <div class="item"><span>Cifra simplificada</span>${toggleHtml('tsimp', st.simplify)}</div>
        <div class="item"><span>Mostrar acordes</span>${toggleHtml('tchords', c.showChords)}</div>
        <div class="item"><span>Mostrar desenhos dos acordes</span>${toggleHtml('tdiag', c.showDiag)}</div>
        <div class="item"><span>Esconder tablaturas</span>${toggleHtml('thtabs', c.hideTabs)}</div>
        <div class="item"><span>Quebrar linhas longas</span>${toggleHtml('twrap', c.wrap)}</div>
        <div class="item"><span>Tema claro</span>${toggleHtml('ttheme', c.theme === 'light')}</div>
        <div class="item" style="display:block"><div style="margin-bottom:8px">Cor dos acordes</div><div class="sw">${SWATCHES.map((s) => `<button data-act="color" data-c="${s}" class="${(c.chordColor || (c.theme === 'light' ? '#c2410c' : '#ffb020')) === s ? 'on' : ''}" style="background:${s}"></button>`).join('')}</div></div>
        <div class="grid">
          <button data-act="allch"><svg class="ic"><use href="#i-guitar"/></svg> Acordes da música</button>
          <button data-act="addset"><svg class="ic"><use href="#i-list"/></svg> Pôr em uma lista</button>
          ${leitor() ? '' : `<button data-act="edit"><svg class="ic"><use href="#i-pencil"/></svg> ${song.kind === 'medley' ? 'Editar medley' : 'Editar cifra'}</button>
          <button data-act="ytl"><svg class="ic"><use href="#i-link"/></svg> Link do YouTube</button>`}
          <button data-act="print"><svg class="ic"><use href="#i-print"/></svg> Imprimir / PDF</button>
          ${leitor() ? '' : '<button class="danger" data-act="del"><svg class="ic"><use href="#i-trash"/></svg> Excluir para sempre</button>'}
        </div>`, {
        del: () => excluirSheet(song),
        cm: () => { st.capo = Math.max(0, st.capo - 1); persist(); $('#capov', sh).textContent = st.capo ? st.capo + 'ª casa' : 'sem'; paint(); },
        cp: () => { st.capo = Math.min(11, st.capo + 1); persist(); $('#capov', sh).textContent = st.capo + 'ª casa'; paint(); },
        tsimp: (el) => { st.simplify = !st.simplify; el.classList.toggle('on', st.simplify); persist(); paint(); },
        tchords: (el) => { db.settings.showChords = !cfg().showChords; el.classList.toggle('on', cfg().showChords); save(); paint(); },
        tdiag: (el) => { db.settings.showDiag = !cfg().showDiag; el.classList.toggle('on', cfg().showDiag); save(); paint(); },
        twrap: (el) => { db.settings.wrap = !cfg().wrap; el.classList.toggle('on', cfg().wrap); save(); paint(); },
        thtabs: (el) => { db.settings.hideTabs = !cfg().hideTabs; el.classList.toggle('on', cfg().hideTabs); save(); paint(); },
        ttheme: (el) => { db.settings.theme = cfg().theme === 'light' ? 'dark' : 'light'; db.settings.chordColor = ''; el.classList.toggle('on', cfg().theme === 'light'); save(); applyTheme(); },
        color: (el) => { db.settings.chordColor = el.dataset.c; save(); applyTheme(); $$('.sw button', sh).forEach((b) => b.classList.toggle('on', b === el)); },
        allch: () => {
          const instr = cfg().instr, list = displayChords(song, { ...st, instr });
          openSheet(`<h2>Acordes da música · ${A.INSTR[instr]}</h2><div class="dgs ${instr}">${list.map((n) => `<button class="dg" data-act="ver" data-c="${esc(n)}"><b style="color:var(--chord)">${esc(n)}</b>${(A.desenhos(n, instr)[0] || { svg: '' }).svg}</button>`).join('')}</div><div class="actions"><button data-act="close">Fechar</button></div>`, { ver: (el) => chordSheet(el.dataset.c) });
        },
        ytl: () => ytSheet(song),
        addset: () => addToSetSheet(song.id),
        edit: () => go(song.kind === 'medley' && song.parts ? '/medley/' + song.id : '/edit/' + song.id),
        print: () => { closeSheet(); setTimeout(() => window.print(), 100); },
      });
    };
    acts = {
      back: () => (set ? go('/set/' + set.id) : go('/')),
      more: optionsSheet, fav: (el) => { el.classList.toggle('on', viraFav(id)); }, tocar: () => abreTocador(song), fora: () => tocaFora(song), ytlink: () => ytSheet(song),
      trm: () => setTr(-1), trp: () => setTr(1), trz: () => { st.tr = leitor() ? (item && !ehMinha(set.id) ? item : song).tr || 0 : 0; persist(); paint(); },
      fm: () => setFont(-1), fp: () => setFont(1),
      play: () => setPlay(!playing),
      prev: () => moveSet(-1), next: () => moveSet(1),
      chord: (el) => chordSheet(el.dataset.c),
      instr: (el) => { db.settings.instr = el.dataset.k; save(); paint(); },
    };
  }
  function excluir(x) {
    db.songs = db.songs.filter((y) => y.id !== x.id); [...db.sets, ...db.listas].forEach((s) => { s.items = s.items.filter((i) => i.songId !== x.id); });
    if (nuvem) nuvem.apagaDeVez(x.id);
  }
  function excluirSheet(x) {
    const reps = db.sets.filter((s) => s.items.some((i) => i.songId === x.id)).length, medley = x.kind === 'medley';
    openSheet(`<h2>Excluir “${esc(x.title)}” para sempre?</h2><p class="hint">${medley ? 'O medley' : 'A música'} some deste aparelho, do servidor e dos aparelhos da banda${reps ? ', e sai de ' + reps + (reps === 1 ? ' repertório' : ' repertórios') : ''}. <b>Não dá para desfazer.</b></p><p class="hint">${medley ? 'As músicas originais continuam na biblioteca.' : 'Medleys já montados com ela não mudam.'}</p><div class="actions"><button data-act="close">Cancelar</button><button class="primary danger" data-act="yes">Excluir para sempre</button></div>`, {
      yes: () => {
        excluir(x); save(); closeSheet(); go('/'); toast('“' + x.title + '” foi excluída para sempre'.replace('excluída', medley ? 'excluído' : 'excluída'));
      },
    });
  }
  function addToSetSheet(songId) {
    const linha = (s) => `<div class="item"><span>${esc(s.name)}</span><button data-act="add" data-id="${s.id}">${s.items.some((i) => i.songId === songId) ? 'Adicionar de novo' : 'Adicionar'}</button></div>`, banda = leitor() ? [] : db.sets;
    const body = (db.listas.length ? '<label>Minhas listas</label>' + db.listas.map(linha).join('') : '') + (banda.length ? '<label>Da banda</label>' + banda.map(linha).join('') : '') || '<p class="hint">Você ainda não tem listas.</p>';
    openSheet(`<h2>Pôr em qual lista?</h2>${body}<div class="actions">${leitor() ? '<button data-act="close">Fechar</button>' : '<button data-act="newone">+ Repertório da banda</button>'}<button class="primary" data-act="minha">+ Nova lista minha</button></div>`, {
      minha: () => {
        const sh = openSheet('<h2>Nova lista minha</h2><p class="hint">Fica neste aparelho e só você vê.</p><label>Nome</label><input id="ln" placeholder="Ex.: Para ensaiar"><div class="actions"><button data-act="close">Cancelar</button><button class="primary" data-act="ok">Criar</button></div>', {
          ok: () => { const s = novaLista($('#ln', sh).value.trim() || 'Minha lista', [{ songId, tr: byId(songId).tr || 0 }]); closeSheet(); toast('Adicionada a “' + s.name + '”'); },
        });
        $('#ln', sh).focus();
      },
      add: (el) => { const s = setById(el.dataset.id); const sg = byId(songId); s.items.push({ songId, tr: sg.tr || 0 }); save(); closeSheet(); toast('Adicionada a “' + s.name + '”'); },
      newone: () => {
        const s = { id: uid(), name: 'Repertório ' + new Date().toLocaleDateString('pt-BR'), date: new Date().toLocaleDateString('pt-BR'), items: [{ songId, tr: byId(songId).tr || 0 }] };
        db.sets.push(s); save(); closeSheet(); toast('Repertório criado com a música');
      },
    });
  }

  /* ---------------- editor de cifra ---------------- */
  // Ponte com o app nativo: PC (Electron: window.nativeApi) ou celular (Capacitor: plugin IbaSync).
  function nativeApi() {
    if (window.nativeApi) return window.nativeApi;
    const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.IbaSync;
    if (!P) return null;
    return {
      phone: true,
      cifra: async (u, js) => { const r = await P.cifra({ url: u, js }); return r && r.data ? (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) : null; },
      cifraVarias: async (u, js, f) => { const r = await P.cifra({ url: u, js, varias: true }); for (const d of JSON.parse((r && r.data) || '[]')) await f(typeof d === 'string' ? JSON.parse(d) : d); },
      fora: (url) => P.fora({ url }),
      pedido: async () => { const r = await P.pedido(); return (r && r.data) || ''; },
      atualiza: async (o) => { const r = await P.atualiza({ ...(o || {}), site: window.SITE || '' }); return r && r.data ? r.data : r; },
      sessaoLer: async () => { const r = await P.sessaoLer(); return r && r.tem ? r.data : null; },
      sessaoGravar: (t) => P.sessaoGravar({ data: t }),
    };
  }
  // Lê a cifra de dentro da página aberta: TODOS os blocos <pre> (a cifra às vezes vem dividida em partes), na ordem da página.
  const EXTRAI = "(function extrai() { var txt = function (e) { return (e && e.textContent || '').replace(/[\\u200b-\\u200f\\u2060\\ufeff]/g, ''); }; var tam = function (t) { return t.replace(/\\s/g, '').length; }; var le = function (d) { var l = [].slice.call(d.querySelectorAll('pre')).filter(function (e) { return !e.parentElement.closest('pre') && txt(e).trim(); }); return { d: d, n: l.length, t: l.map(function (e) { return txt(e).replace(/\\s+$/, ''); }).join('\\n\\n') }; }; var r = le(document); try { var x = new XMLHttpRequest(); x.open('GET', location.href, false); x.send(); if (x.status === 200) { var o = le(new DOMParser().parseFromString(x.responseText, 'text/html')); if (tam(o.t) >= tam(r.t)) r = o; } } catch (e) { } if (!r.n) { var q = [].slice.call(document.querySelectorAll('div,section,article,code,p,span,td')).filter(function (e) { var s = ''; try { s = getComputedStyle(e).whiteSpace; } catch (y) { } return /^pre/.test(s) && txt(e).trim().length > 60; }); q = q.filter(function (e) { return !q.some(function (c) { return c !== e && e.contains(c); }); }); r = { d: document, n: q.length, t: q.map(txt).join('\\n') }; } if (!r.n) { var sel = ''; try { sel = String(getSelection()); } catch (e) { } if (sel.trim().length > 40) r = { d: document, n: 1, t: sel }; } if (!r.n) return null; var d = r.d, pg = txt(d.querySelector('title')).trim().replace(/\\s+-\\s+Cifra Club.*$/i, ''); var h = txt(d.querySelector('h1')).replace(/\\(cifra verificada\\)/i, '').trim() || pg.split(' - ')[0]; var a = txt(d.querySelector('.t3 a, h2 a')).trim(); if (!a && pg.indexOf(h + ' - ') === 0) a = pg.slice(h.length + 3).trim(); var k = txt(d.querySelector('[data-anchor=\"--chord-tone\"], #cifra_tom a')).trim(); return { texto: r.t, partes: r.n, titulo: h, artista: a, tom: k }; })()";
  const limpa = (t) => String(t || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/\u00a0/g, ' ').replace(/\r/g, '');
  const SITE = /^https:\/\/((www|m)\.)?(cifraclub\.com(\.br)?|cifras\.com\.br)\//i;
  const PEDE = 'Cole um link do Cifra Club ou do Cifras.com.br.';
  function lida(d) {
    const texto = limpa(d.texto).trimEnd().replace(/^(\[[^\]\n]+\])(?=\S)/gm, '$1\n'); // Cifras.com.br: "[Refrão]" vem grudado na letra
    const tom = /^[A-G][#b]?m?$/.test(limpa(d.tom).trim()) ? limpa(d.tom).trim() : C.guessKey(texto);
    return { title: limpa(d.titulo).trim(), artist: limpa(d.artista).trim(), key: tom, text: texto, partes: d.partes || 1 };
  }
  const chaveNome = (s) => (s.title + '|' + (s.artist || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9|]+/g, ' ').trim();
  const igual = (s) => db.songs.find((x) => x.id !== s.id && x.kind !== 'medley' && chaveNome(x) === chaveNome(s));
  // Músicas da biblioteca que parecem a mesma que s: mesmo título, título dentro de outro ou letra quase igual.
  function parecidas(s) { const g = H.duplicatas([...db.songs.filter((y) => y.id !== s.id), s]).find((l) => l.songs.includes(s)); return g ? g.songs.filter((y) => y !== s) : []; }
  // ---------- biblioteca: a parte gospel dos sites de cifra dentro do app, uma música por vez; cada música importada já fica salva ----------
  const GOSPEL = { club: 'https://www.cifraclub.com.br/estilos/gospelreligioso/', cifras: 'https://www.cifras.com.br/genero/gospel' };
  function biblioteca() {
    const N = nativeApi(); if (!N || !N.cifraVarias) return androidWeb() ? apkSheet(() => go('/edit/new?link=1&cola=1')) : go('/edit/new?link=1');
    const vai = (k) => () => { closeSheet(); abreBiblioteca(N, GOSPEL[k]); };
    openSheet('<h2>Biblioteca de músicas cristãs</h2><p class="hint">Escolha o site, abra a música e toque em “Importar cifra”. Ela já fica salva e você segue para a próxima.</p><div class="actions"><button class="primary" data-act="club">Cifra Club</button><button class="primary" data-act="cifras">Cifras.com.br</button></div><div class="actions"><button data-act="close">Cancelar</button></div>', { club: vai('club'), cifras: vai('cifras') });
  }
  // No app do site o navegador não deixa pôr o botão "Importar cifra" na página dos outros: no Android, quem importa é a versão completa (APK).
  const APK = 'https://github.com/ibaluze/cifras/releases/latest/download/CifrasIbaluze.apk';
  const androidWeb = () => !nativeApi() && /Android/.test(navigator.userAgent);
  function apkSheet(copiar, link) {
    const abre = 'intent://' + (link ? 'importar?url=' + encodeURIComponent(link) : 'biblioteca') + '#Intent;scheme=cifrasibaluze;package=br.com.ibaluze.cifras;S.browser_fallback_url=' + encodeURIComponent(APK) + ';end';
    openSheet(`<h2>Importar músicas no celular</h2><p class="hint" style="font-size:14px">Quem importa é o app <b>Cifras Importar</b>, o do <b>ícone verde</b>. Este aqui, instalado pelo site, não consegue ler a página das cifras.</p>
      <label>Só na primeira vez</label><div class="actions" style="margin-top:6px"><a class="btn" href="${APK}">1. Instalar o Cifras Importar</a></div><p class="hint">Abra o arquivo baixado e toque em Instalar.</p>
      <label>Sempre</label><div class="actions" style="margin-top:6px"><a class="btn primary" href="${abre}">2. Abrir a Biblioteca</a></div><p class="hint">O que você importar lá aparece aqui e para toda a banda.</p>
      <div class="actions"><button data-act="close">Fechar</button><button data-act="copiar">Copiar e colar</button></div>`, { copiar: () => { closeSheet(); copiar(); } });
  }
  // Aberto pelo app do site ou por Compartilhar (ex.: do aplicativo do Cifra Club): vai direto para a importação.
  async function atendePedido() {
    const N = nativeApi(); if (!N || !N.pedido) return;
    let p = ''; try { p = await N.pedido(); } catch (e) { return; } if (!p) return;
    if (nuvem) await nuvem.pronto;
    const u = (/https:\/\/[^\s"'<>]+/.exec(p) || [''])[0];
    if (SITE.test(u)) return abreBiblioteca(N, u);
    if (p === 'biblioteca') return biblioteca();
    openSheet('<h2>Não achei o link da música</h2><p class="hint" style="font-size:14px">' + PEDE + '</p><div class="actions"><button data-act="close">Fechar</button><button class="primary" data-act="bib">Abrir a Biblioteca</button></div>', { bib: biblioteca });
  }
  async function abreBiblioteca(N, url) {
    let novas = 0, rep = 0;
    try {
      await N.cifraVarias(url, EXTRAI, (d) => {
        const r = lida(d); if (!r.title || !r.text.trim()) return 'Não consegui ler esta música';
        if (igual(r)) { rep++; return '✓ Você já tem esta música'; }
        cria({ id: uid(), kind: 'song', tr: 0, capo: 0, title: r.title, artist: r.artist, key: r.key, text: r.text }); novas++;
        return '✓ Guardada! Escolha a próxima';
      });
    } catch (e) { toast('Não consegui abrir a biblioteca: ' + (e.message || e)); }
    if ((location.hash.slice(1) || '/') === '/') route();
    if (novas || rep) toast([novas ? novas + (novas === 1 ? ' música nova' : ' músicas novas') : '', rep ? rep + ' que você já tinha' : ''].filter(Boolean).join(' · '));
  }
  async function fetchCifra(url) {
    if (!SITE.test(url)) throw new Error(PEDE);
    const N = nativeApi();
    if (N && N.cifra) {
      const d = await N.cifra(url, EXTRAI);
      if (!d || !d.texto) throw new Error('Importação cancelada.');
      return lida(d);
    }
    throw new Error('Abra a música no site, copie tudo e cole aqui.');
  }
  // ---------- atualização do app de PC e do APK: baixa a versão nova direto do site ----------
  let updBusy = false;
  async function instalaNova() {
    const N = nativeApi(); closeSheet(); aviso('Baixando a versão nova…');
    try {
      const i = await N.atualiza({ instalar: true }); aviso(i && i.iniciado ? 'Abrindo a instalação…' : ''); setTimeout(() => aviso(''), 8000);
      if (i && i.erro) openSheet(`<h2>Atualização</h2><p class="hint" style="font-size:14px">${esc(i.erro)}</p><div class="actions"><button data-act="close">Fechar</button><button class="primary" data-act="de_novo">Tentar de novo</button></div>`, { de_novo: instalaNova });
    } catch (e) { aviso(''); toast('Falhou: ' + (e.message || e)); }
  }
  async function atualizarApp() {
    const N = nativeApi(); if (!N || !N.atualiza || updBusy) return;
    updBusy = true; toast('Procurando versão nova…');
    try {
      const r = await N.atualiza({});
      if (r.erro) openSheet(`<h2>Atualização</h2><p class="hint" style="font-size:14px">${esc(r.erro)}</p><div class="actions"><button data-act="close">Fechar</button></div>`);
      else if (!r.disponivel) openSheet(`<h2>Tudo em dia</h2><p class="hint" style="font-size:14px">Você já está na versão mais nova (${esc(r.atual)}).</p><div class="actions"><button data-act="close">Fechar</button></div>`);
      else openSheet(`<h2>Versão ${esc(r.nova)} disponível</h2><p class="hint" style="font-size:14px">Você tem a ${esc(r.atual)}. ${N.phone ? 'O Android vai pedir para confirmar a instalação.' : 'O app fecha, instala a nova versão (removendo a antiga) e abre de novo. Suas músicas ficam guardadas.'}</p><div class="actions"><button data-act="close">Depois</button><button class="primary" data-act="go">Atualizar agora</button></div>`, {
        go: instalaNova,
      });
    } catch (e) { toast('Não consegui atualizar: ' + (e.message || e)); }
    updBusy = false;
  }
  function viewEdit(id, q) {
    const isNew = id === 'new'; const orig = isNew ? null : byId(id);
    if (!isNew && !orig) return go('/');
    const s = isNew ? { id: uid(), kind: 'song', title: '', artist: '', key: '', text: '' } : { ...orig };
    app.innerHTML = `
      <div class="top"><div class="wrap"><button class="icon ghost" data-act="back"><svg class="ic"><use href="#i-back"/></svg></button><h1>${isNew ? 'Nova cifra' : 'Editar cifra'}</h1><button class="primary" data-act="save">Salvar</button></div></div>
      <div class="wrap" style="padding-bottom:60px">
        ${s.kind === 'medley' && s.parts ? '<p class="hint" style="background:var(--panel);padding:10px;border-radius:12px">Este é um medley montado. Se editar o texto aqui, ele deixa de ser atualizado pelo montador.</p>' : ''}
        <label>Título</label><input id="t" value="${esc(s.title)}" placeholder="Nome da música">
        <label>Artista</label><input id="a" value="${esc(s.artist)}" placeholder="Opcional">
        <div class="dupla"><div><label>Tom (vazio = detectar)</label><input id="k" value="${esc(s.key)}" placeholder="Ex.: Am, G, Bb"></div><div><label>BPM (opcional)</label><div class="bpm"><input id="b" type="number" inputmode="numeric" min="20" max="300" value="${bpmDe(s.bpm) || ''}" placeholder="Ex.: 72"><button data-act="bate" title="Toque no ritmo da música">Bater</button></div></div></div>
        <label>Link do YouTube (opcional, para o Tocar Música)</label><input id="y" type="url" value="${esc(s.yt || '')}" placeholder="https://youtu.be/…">
        <label>Cifra (acordes numa linha, letra na linha de baixo)</label>
        <textarea id="x" class="code" spellcheck="false" placeholder="[Intro]&#10;Am   G&#10;&#10;Am          G&#10;Letra da música aqui">${esc(s.text)}</textarea>
        <div class="actions"><button data-act="paste"><svg class="ic"><use href="#i-paste"/></svg> Colar</button><button data-act="organiza"><svg class="ic"><use href="#i-tune"/></svg> Organizar</button><button data-act="link"><svg class="ic"><use href="#i-link"/></svg> Importar de link</button><button data-act="prev"><svg class="ic"><use href="#i-eye"/></svg> Prévia</button></div>
        <p class="hint">Dica: cole a cifra de qualquer lugar (Cifra Club, Cifras.com.br, WhatsApp, Word). O app arruma sozinho; se colar de outro jeito, toque em Organizar. Cabeçalhos entre colchetes, como [Refrão], viram seções que você poderá escolher ao montar medleys.</p>
        ${isNew ? '' : '<div class="actions"><button class="danger" data-act="del"><svg class="ic"><use href="#i-trash"/></svg> Excluir para sempre</button></div>'}
      </div>`;
    const read = () => { s.title = $('#t').value.trim(); s.artist = $('#a').value.trim(); s.key = $('#k').value.trim(); s.text = $('#x').value; };
    const preenche = (r) => {
      if (r.title) $('#t').value = r.title; if (r.artist) $('#a').value = r.artist; $('#k').value = r.key; $('#x').value = r.text;
      toast('Cifra importada: ' + r.text.split('\n').length + ' linhas. Confira e salve.');
    };
    // Arruma o que foi colado: acordes no meio da letra viram acordes em cima, seções ganham colchetes, "Título - Artista" da 1ª linha vai para os campos vazios.
    const aplicaOrg = (v) => {
      const o = C.organizaCola(v);
      if (!o.temAcorde) { $('#x').value = o.text; return toast('Colei, mas não achei acordes. Confira se a cifra veio completa.'); }
      $('#x').value = o.text; if (o.title && !$('#t').value.trim()) $('#t').value = o.title; if (o.artist && !$('#a').value.trim()) $('#a').value = o.artist;
      toast(o.fez.length ? 'Cifra arrumada: ' + o.fez.join('; ') + '.' : 'Cifra colada. Já estava no formato certo.');
    };
    // No site o navegador não pode ler a página do Cifra Club: abre a música, a pessoa copia tudo e o app separa a cifra.
    const siteSheet = () => {
      const CH = 'cifras.link'; let ant = ''; try { ant = sessionStorage.getItem(CH) || ''; } catch (e) { /* ignora */ }
      const cel = /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
      const sh = openSheet(`<h2>Importar por link</h2><p class="hint">Procurar músicas cristãs:</p><div class="actions" style="margin-top:6px"><button data-act="busca" data-k="club">Cifra Club ↗</button><button data-act="busca" data-k="cifras">Cifras.com.br ↗</button></div><label>1. Cole o link da música</label><input id="u" type="url" placeholder="https://www.cifraclub.com.br/artista/musica/" value="${esc(ant)}">
        <div class="actions"><button data-act="abre">2. Abrir a música ↗</button></div>
        <p class="hint" style="font-size:14px">3. Na página, ${cel ? 'segure o dedo em cima da letra, toque em <b>Selecionar tudo</b> e em <b>Copiar</b>' : 'aperte <b>Ctrl+A</b> e depois <b>Ctrl+C</b>'}. Volte para cá.</p>
        <div class="actions"><button data-act="close">Cancelar</button><button class="primary" data-act="cola">4. Colar a cifra</button></div>
        <textarea id="cx" hidden placeholder="Segure o dedo aqui e toque em Colar" style="margin-top:10px;min-height:90px"></textarea><div id="msg" class="hint"></div>`, {
        busca: (el) => { diz(''); window.open(GOSPEL[el.dataset.k], '_blank', 'noopener'); },
        abre: () => {
          const u = $('#u', sh).value.trim(); if (!SITE.test(u)) return diz(PEDE);
          try { sessionStorage.setItem(CH, u); } catch (e) { /* ignora */ } diz(''); window.open(u, '_blank', 'noopener');
        },
        cola: async () => {
          let t = ''; try { t = await navigator.clipboard.readText(); } catch (e) { const c = $('#cx', sh); c.hidden = false; c.focus(); return diz('O aparelho não deixou colar sozinho. Cole no campo acima.'); }
          usa(t);
        },
      });
      const diz = (m) => { const e = $('#msg', sh); e.textContent = m; e.style.color = 'var(--danger)'; };
      const usa = (t) => {
        const r = C.limpaCola(t, $('#u', sh).value.trim());
        if (!r.temAcorde) return diz('O que está copiado não é uma cifra. Na página da música, selecione tudo, copie e tente de novo.');
        try { sessionStorage.removeItem(CH); } catch (e) { /* ignora */ } closeSheet(); preenche(r);
      };
      $('#cx', sh).addEventListener('input', (e) => { if (e.target.value.trim()) usa(e.target.value); });
    };
    const linkSheet = () => {
      const N = nativeApi(); if (!N || !N.cifra) return androidWeb() && !q.get('cola') ? apkSheet(siteSheet) : siteSheet();
      const sh = openSheet(`<h2>Importar de link</h2><label>Endereço da música (Cifra Club ou Cifras.com.br)</label><input id="u" type="url" placeholder="https://www.cifraclub.com.br/artista/musica/"><p class="hint">Vai abrir a página da música numa janela. Se o site pedir verificação, faça; quando a cifra aparecer, toque no botão azul “⬇ Importar cifra”.</p><div class="actions"><button data-act="close">Cancelar</button><button class="primary" data-act="go">Importar</button></div><div id="msg" class="hint"></div>`, {
        go: async (el) => {
          const msg = $('#msg', sh); el.disabled = true; msg.textContent = 'Aguardando você tocar em “Importar cifra” na janela aberta…';
          try {
            const r = await fetchCifra($('#u', sh).value.trim());
            $('#t').value = r.title; $('#a').value = r.artist; $('#k').value = r.key; $('#x').value = r.text; closeSheet(); toast('Cifra importada: ' + r.text.split('\n').length + ' linhas' + (r.partes > 1 ? ' em ' + r.partes + ' partes' : '') + '. Confira e salve.');
          } catch (err) { msg.textContent = err.message; msg.style.color = 'var(--danger)'; el.disabled = false; }
        },
      });
      $('#u', sh).focus();
    };
    $('#x').addEventListener('paste', () => { if ($('#x').value.trim()) return; setTimeout(() => { const v = $('#x').value, r = C.limpaCola(v); if (!v.trim()) return; if (r.pagina && r.temAcorde) preenche(r); else aplicaOrg(v); }, 0); }); // colou direto no campo vazio: arruma como o botão Colar
    if (q.get('link')) setTimeout(linkSheet, 50);
    let batidas = [];
    acts = {
      bate: () => { // toca no ritmo da música e o app calcula o BPM
        const t = performance.now(); if (batidas.length && t - batidas[batidas.length - 1] > 2500) batidas = []; batidas.push(t); batidas = batidas.slice(-9);
        if (batidas.length < 3) return toast('Continue tocando no ritmo…');
        const b = bpmDe(60000 * (batidas.length - 1) / (t - batidas[0])); if (b) $('#b').value = b;
      },
      back: () => history.length > 1 ? history.back() : go('/'),
      paste: async () => { try { const t = await navigator.clipboard.readText(); if (t) { const r = C.limpaCola(t); if (r.pagina && r.temAcorde) preenche(r); else aplicaOrg(t); } } catch (e) { toast('Sem acesso à área de transferência: cole direto no campo.'); } },
      organiza: () => { const v = $('#x').value; if (!v.trim()) return toast('Cole a cifra no campo primeiro.'); aplicaOrg(v); },
      link: linkSheet,
      prev: () => {
        read(); const key = s.key || C.guessKey(s.text);
        openSheet(`<h2>Prévia</h2><div class="song" style="padding:6px 0">${songHtml({ ...s, key }, { tr: 0, capo: 0, showChords: true })}</div><div class="actions"><button data-act="close">Fechar</button></div>`);
      },
      save: () => {
        read(); if (!s.title) return toast('Dê um título à música.'); if (!s.text.trim()) return toast('A cifra está vazia.');
        const y = $('#y').value.trim(); if (y && !ytLink(y)) return toast('O link do YouTube não é de um vídeo.'); if (y || s.yt) s.yt = ytLink(y);
        const bp = $('#b').value.trim(); if (bp && !bpmDe(bp)) return toast('O BPM vai de 20 a 300.'); if (bp || s.bpm) s.bpm = bpmDe(bp);
        if (!s.key) s.key = C.guessKey(s.text);
        if (s.key && !/^[A-G][#b]?m?$/.test(s.key) && leitor()) return toast('O tom precisa ser como Am, G ou Bb.');
        if (isNew) return confirmaEnvio(s, () => { cria(s); go('/song/' + s.id); });
        if (s.kind === 'medley' && s.parts && s.text !== orig.text) { Object.assign(orig, s); delete orig.parts; } else Object.assign(orig, s);
        save(); go('/song/' + s.id);
      },
      del: () => excluirSheet(s),
    };
  }

  /* ---------------- montador de medley ---------------- */
  const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  function composeMedley(m) {
    const out = [];
    m.parts.forEach((p, i) => {
      const s = byId(p.songId); if (!s) return;
      const secs = C.sections(s.text);
      const chosen = Array.isArray(p.secs) ? secs.filter((x) => p.secs.includes(x.idx)) : secs;
      if (!chosen.length) return;
      const key = s.key || C.guessKey(s.text); const tr = p.tr || 0; const flat = tr ? C.preferFlatFor(key, tr) : undefined;
      out.push(`[${i + 1}. ${s.title}]`);
      chosen.forEach((sec) => { out.push(C.transposeText(sec.lines.join('\n'), tr, flat)); out.push(''); });
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function fechaMedley(m) {
    m.text = composeMedley(m);
    const first = m.parts[0]; const fs = byId(first.songId); const fk = fs.key || C.guessKey(fs.text);
    m.key = m.medleyKey || (fk ? C.transposeKey(fk, first.tr || 0) : C.guessKey(m.text));
    m.artist = m.parts.length + (m.parts.length === 1 ? ' música' : ' músicas'); m.tr = 0; m.capo = 0;
  }
  function viewMedley(id) {
    const isNew = id === 'new'; const orig = isNew ? null : byId(id);
    if (!isNew && (!orig || orig.kind !== 'medley')) return go('/');
    const m = isNew ? { id: uid(), kind: 'medley', title: '', artist: 'Medley', key: '', text: '', parts: [], medleyKey: '' } : JSON.parse(JSON.stringify(orig));
    m.parts = m.parts || [];
    const open = new Set();
    const partKey = (p) => { const s = byId(p.songId); return s ? s.key || C.guessKey(s.text) : ''; };
    const render = () => {
      const cards = m.parts.map((p, i) => {
        const s = byId(p.songId);
        if (!s) return `<div class="card"><div class="hd"><div class="t">(música removida)</div><button class="icon danger ghost" data-act="rm" data-i="${i}"><svg class="ic"><use href="#i-x"/></svg></button></div></div>`;
        const secs = C.sections(s.text); const sel = Array.isArray(p.secs) ? p.secs : secs.map((x) => x.idx);
        const k = partKey(p);
        return `<div class="card">
          <div class="hd"><div class="t">${i + 1}. ${esc(s.title)}<div class="hint" style="margin:0;font-weight:400">${sel.length}/${secs.length} trechos${k ? ' · ' + esc(k) + ' → <b style="color:var(--chord)">' + esc(C.transposeKey(k, p.tr || 0)) + '</b>' : ''}</div></div>
            <button class="icon" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''}><svg class="ic"><use href="#i-up"/></svg></button><button class="icon" data-act="dn" data-i="${i}" ${i === m.parts.length - 1 ? 'disabled' : ''}><svg class="ic"><use href="#i-down"/></svg></button><button class="icon danger" data-act="rm" data-i="${i}"><svg class="ic"><use href="#i-x"/></svg></button></div>
          <div class="actions" style="margin:10px 0 0"><div class="grpb" style="flex:0 0 auto"><button data-act="pm" data-i="${i}">−</button><span class="v" style="min-width:48px;text-align:center;font-weight:700">${sig(p.tr || 0)}</span><button data-act="pp" data-i="${i}">+</button></div><button data-act="secs" data-i="${i}">${open.has(i) ? 'Ocultar trechos ▴' : 'Escolher trechos ▾'}</button></div>
          ${open.has(i) ? `<div class="secs"><div style="display:flex;gap:8px;margin-bottom:4px"><button data-act="all" data-i="${i}" style="min-height:34px;padding:4px 10px">Todos</button><button data-act="none" data-i="${i}" style="min-height:34px;padding:4px 10px">Nenhum</button></div>${secs.map((x) => `<label class="chk" style="margin:0;color:var(--text);font-size:15px"><input type="checkbox" data-act="sec" data-i="${i}" data-s="${x.idx}" ${sel.includes(x.idx) ? 'checked' : ''}><span><b>${esc(x.title)}</b><div class="pv">${esc(x.preview)}</div></span></label>`).join('')}</div>` : ''}
        </div>`;
      }).join('');
      $('#parts').innerHTML = cards || '<div class="empty">Nenhuma música no medley.<br>Toque em “Adicionar música”.</div>';
      $$('#parts input[type=checkbox]').forEach((cb) => { cb.onchange = () => toggleSec(+cb.dataset.i, +cb.dataset.s, cb.checked); });
    };
    const toggleSec = (i, sIdx, on) => {
      const p = m.parts[i]; const all = C.sections(byId(p.songId).text).map((x) => x.idx);
      let sel = Array.isArray(p.secs) ? [...p.secs] : [...all];
      sel = on ? [...new Set([...sel, sIdx])] : sel.filter((x) => x !== sIdx);
      p.secs = sel.sort((a, b) => a - b); if (p.secs.length === all.length) p.secs = null; render();
    };
    app.innerHTML = `
      <div class="top"><div class="wrap"><button class="icon ghost" data-act="back"><svg class="ic"><use href="#i-back"/></svg></button><h1>${isNew ? 'Novo medley' : 'Editar medley'}</h1><button class="primary" data-act="save">Salvar</button></div></div>
      <div class="wrap" style="padding-bottom:60px">
        <label>Nome do medley</label><input id="mt" value="${esc(m.title)}" placeholder="Ex.: Medley de adoração">
        <label>Tom do medley (opcional)</label>
        <div style="display:flex;gap:8px"><select id="mk"><option value="">Manter o tom de cada música</option>${ROOTS.map((r) => `<option value="${r}">${r}</option>`).join('')}${ROOTS.map((r) => `<option value="${r}m">${r}m</option>`).join('')}</select><button data-act="eq" style="white-space:nowrap">Igualar</button></div>
        <p class="hint">“Igualar” transpõe cada parte para o tom escolhido. Depois você ainda pode ajustar cada parte com − e +.</p>
        <div id="parts"></div>
        <div class="actions"><button class="primary" data-act="add">+ Adicionar música</button><button data-act="prev"><svg class="ic"><use href="#i-eye"/></svg> Prévia</button></div>
        ${isNew ? '' : '<div class="actions"><button class="danger" data-act="del"><svg class="ic"><use href="#i-trash"/></svg> Excluir para sempre</button></div>'}
      </div>`;
    $('#mk').value = m.medleyKey || ''; $('#mt').oninput = (e) => { m.title = e.target.value; };
    $('#mk').onchange = (e) => { m.medleyKey = e.target.value; };
    render();
    const move = (i, d) => { const j = i + d; [m.parts[i], m.parts[j]] = [m.parts[j], m.parts[i]]; open.clear(); render(); };
    acts = {
      back: () => history.length > 1 ? history.back() : go('/'),
      up: (el) => move(+el.dataset.i, -1), dn: (el) => move(+el.dataset.i, 1),
      rm: (el) => { m.parts.splice(+el.dataset.i, 1); open.clear(); render(); },
      pm: (el) => { const p = m.parts[+el.dataset.i]; p.tr = (((p.tr || 0) - 1 + 18) % 12) - 6; render(); },
      pp: (el) => { const p = m.parts[+el.dataset.i]; p.tr = (((p.tr || 0) + 1 + 18) % 12) - 6; render(); },
      secs: (el) => { const i = +el.dataset.i; open.has(i) ? open.delete(i) : open.add(i); render(); },
      all: (el) => { m.parts[+el.dataset.i].secs = null; render(); },
      none: (el) => { m.parts[+el.dataset.i].secs = []; render(); },
      eq: () => {
        const target = $('#mk').value; if (!target) return toast('Escolha o tom do medley primeiro.');
        const tIdx = C.IDX[target.replace('m', '')];
        m.parts.forEach((p) => { const k = partKey(p); if (!k) return; let d = (tIdx - C.IDX[/^([A-G][#b]?)/.exec(k)[1]] + 12) % 12; if (d > 6) d -= 12; p.tr = d; });
        render(); toast('Partes ajustadas para ' + target);
      },
      add: () => {
        const list = sortSongs(db.songs).filter((s) => s.id !== m.id);
        const sh = openSheet(`<h2>Adicionar ao medley</h2><input id="pq" type="search" placeholder="Buscar"><div class="pick" id="pk"></div><div class="actions"><button data-act="close">Fechar</button></div>`, {
          pick: (el) => { const s = byId(el.dataset.id); m.parts.push({ songId: s.id, tr: 0, secs: null }); render(); toast('“' + s.title + '” adicionada'); },
        });
        const paint = () => { const q = $('#pq', sh).value.toLowerCase(); $('#pk', sh).innerHTML = list.filter((s) => (s.title + ' ' + s.artist).toLowerCase().includes(q)).map((s) => `<div class="item" data-act="pick" data-id="${s.id}" style="cursor:pointer"><span><b>${esc(s.title)}</b><div class="hint" style="margin:0">${esc(s.artist || '')}</div></span><span class="badge k">${esc(s.key || '')}</span></div>`).join('') || '<p class="hint">Nenhuma música.</p>'; };
        $('#pq', sh).oninput = paint; paint();
      },
      prev: () => {
        const tmp = { ...m, text: composeMedley(m) }; tmp.key = C.guessKey(tmp.text);
        openSheet(`<h2>Prévia</h2><div class="song" style="padding:6px 0">${songHtml(tmp, { tr: 0, capo: 0, showChords: true })}</div><div class="actions"><button data-act="close">Fechar</button></div>`);
      },
      save: () => {
        m.title = $('#mt').value.trim(); if (!m.title) return toast('Dê um nome ao medley.');
        const parts = m.parts.filter((p) => byId(p.songId) && !(Array.isArray(p.secs) && !p.secs.length));
        if (!parts.length) return toast('Adicione ao menos uma música.');
        m.parts = parts; fechaMedley(m);
        if (isNew) return confirmaEnvio(m, () => { cria(m); go('/song/' + m.id); });
        Object.assign(orig, m); save(); go('/song/' + m.id);
      },
      del: () => excluirSheet(m),
    };
  }

  /* ---------------- repertório ---------------- */
  /* ---------------- histórico, sugestões, músicas repetidas e PDF do repertório ---------------- */
  // O histórico sai dos repertórios da banda que têm data (no nome, como “Domingo 20/12/2026”, ou no campo data). Nada novo para preencher.
  const hist = () => H.analisa(db.sets, new Date());
  const subMusica = (s, extra) => esc([s.artist, tomDe(s) && 'Tom ' + tomDe(s), extra].filter(Boolean).join(' · '));
  const linhaMusica = (s, extra) => `<div class="item toca" data-act="abre" data-id="${esc(s.id)}"><span><b>${esc(s.title)}</b><div class="hint" style="margin:0">${subMusica(s, extra)}</div></span>${ic('right')}</div>`;
  function histSheet() {
    const an = hist(), sg = H.sugestoes(an, db.songs), bloco = (t, l) => (l ? `<label>${t}</label>${l}` : '');
    const vazio = !an.feitos.length && !an.agendados.length;
    openSheet(`<h2>Histórico e sugestões</h2>${vazio
      ? '<p class="hint" style="font-size:14px">Ainda não há repertório com data. O histórico nasce dos repertórios da banda: ponha a data no nome (ex.: “Domingo 20/12/2026”).</p>'
      : `<p class="hint" style="font-size:14px">${an.feitos.length} culto${an.feitos.length === 1 ? '' : 's'} no histórico${an.agendados.length ? ' · próximo: ' + esc(H.fmt(an.agendados[0].data)) : ''}.</p>`}
      ${bloco('Há tempo sem tocar', sg.descansadas.map((x) => linhaMusica(x.song, 'última ' + H.quando(x.dias) + ' · ' + x.vezes + '×')).join(''))}
      ${bloco('Nunca apareceram em um culto', sg.nuncaTocadas.map((s) => linhaMusica(s)).join(''))}
      ${bloco('Mais tocadas', sg.maisTocadas.map((x) => linhaMusica(x.song, x.vezes + (x.vezes === 1 ? ' vez' : ' vezes'))).join(''))}
      <div class="actions"><button data-act="close">Fechar</button></div>`, { abre: (el) => { closeSheet(); go('/song/' + el.dataset.id); } });
  }
  // Sugestões para um repertório: avisa o que repete o culto anterior e oferece músicas que estão há tempo sem tocar. add = null quando a pessoa só pode ler.
  function sugestoesSet(set, add) {
    const desenha = () => {
      const an = hist(), dentro = new Set(set.items.map((i) => i.songId)), sg = H.sugestoes(an, db.songs.filter((s) => !dentro.has(s.id)), { limite: 6 });
      const rep = H.repetidasDoSet(db.sets, set, new Date()).filter((r) => byId(r.songId));
      const btn = (s) => (add ? `<button data-act="poe" data-id="${esc(s.id)}">+ Pôr</button>` : '');
      const linha = (s, extra, semBtn) => `<div class="item"><span><b>${esc(s.title)}</b><div class="hint" style="margin:0">${subMusica(s, extra)}</div></span>${semBtn ? '' : btn(s)}</div>`;
      openSheet(`<h2>Sugestões para este repertório</h2>
        ${rep.length ? `<label>Já estavam no culto anterior</label>${rep.map((r) => linha(byId(r.songId), 'culto de ' + H.fmt(r.anterior) + (r.seguidas > 2 ? ' e do anterior a ele' : ''), true)).join('')}` : ''}
        ${sg.descansadas.length ? `<label>Há tempo sem tocar</label>${sg.descansadas.map((x) => linha(x.song, 'última ' + H.quando(x.dias) + ' · ' + x.vezes + '×')).join('')}` : ''}
        ${sg.nuncaTocadas.length ? `<label>Nunca apareceram em um culto</label>${sg.nuncaTocadas.map((s) => linha(s)).join('')}` : ''}
        ${!rep.length && !sg.descansadas.length && !sg.nuncaTocadas.length ? '<p class="hint" style="font-size:14px">Nada a sugerir agora: nenhuma repetição e nenhuma música parada há tempo.</p>' : ''}
        <div class="actions"><button class="primary" data-act="close">Pronto</button></div>`, { poe: (el) => { add(el.dataset.id); desenha(); } });
    };
    desenha();
  }
  function dupSheet() {
    const g = H.duplicatas(db.songs), an = hist();
    const musica = (s) => { const u = an.de(s.id); return `<div class="item"><span><b>${esc(s.title)}</b><div class="hint" style="margin:0">${subMusica(s, u.vezes ? 'tocada ' + u.vezes + '×' : 'nunca tocada em culto')}</div></span><button data-act="abre" data-id="${esc(s.id)}">Abrir</button>${leitor() ? '' : `<button class="icon danger" data-act="del" data-id="${esc(s.id)}" aria-label="Excluir">${ic('trash')}</button>`}</div>`; };
    openSheet(`<h2>Músicas repetidas</h2>${g.length
      ? `<p class="hint" style="font-size:14px">${g.length} grupo${g.length === 1 ? '' : 's'} com músicas parecidas. Abra para comparar${leitor() ? '. Só o administrador pode excluir.' : ' e use a lixeira para tirar a que sobrar.'}</p>${g.map((x) => `<label>${esc(x.motivos.map((m) => H.MOTIVO[m]).join(' · '))}</label>${x.songs.map(musica).join('')}`).join('')}`
      : '<p class="hint" style="font-size:14px">Nenhuma música repetida na biblioteca.</p>'}<div class="actions"><button data-act="close">Fechar</button></div>`, {
      abre: (el) => { closeSheet(); go('/song/' + el.dataset.id); }, del: (el) => { const s = byId(el.dataset.id); if (s) excluirSheet(s); },
    });
  }
  // PDF do repertório: monta uma folha de impressão (capa com a ordem + uma música por página, no tom do repertório) e abre o "Salvar como PDF" do aparelho.
  function limpaPdf() { const r = $('#printroot'); if (r) r.remove(); document.body.classList.remove('pdf'); }
  function pdfSet(set) {
    const o = { simplify: false, sem: false };
    openSheet(`<h2>Exportar PDF</h2><p class="hint" style="font-size:14px">Uma música por página, no tom do repertório, com a ordem do culto na primeira folha. Na janela que abrir, escolha “Salvar como PDF”.</p>
      <div class="item"><span>Cifra simplificada</span>${toggleHtml('psimp', false)}</div><div class="item"><span>Só a letra (sem acordes)</span>${toggleHtml('pletra', false)}</div>
      <div class="actions"><button data-act="close">Cancelar</button><button class="primary" data-act="go">${ic('print')} Gerar PDF</button></div>`, {
      psimp: (el) => { o.simplify = !o.simplify; el.classList.toggle('on', o.simplify); },
      pletra: (el) => { o.sem = !o.sem; el.classList.toggle('on', o.sem); },
      go: () => { closeSheet(); imprimeSet(set, o); },
    });
  }
  function imprimeSet(set, o) {
    const it = set.items.map((x) => ({ x, s: byId(x.songId) })).filter((y) => y.s);
    if (!it.length) return toast('Repertório vazio');
    limpaPdf();
    const dados = it.map(({ x, s }) => { const tr = +meu(set.id + ':' + s.id, x).tr || 0, m = meu(s.id, s), k = s.key || C.guessKey(s.text); return { s, tr, capo: +m.capo || 0, simp: o.simplify || !!m.simplify, tom: k ? C.transposeKey(k, tr) : '' }; });
    const dt = H.dataDoSet(set), r = document.createElement('div'); r.id = 'printroot';
    r.innerHTML = `<section class="pj"><h1>${esc(set.name)}</h1><div class="pa">${esc(dt ? H.fmt(dt) : set.date || '')}${set.date || dt ? ' · ' : ''}${dados.length} música${dados.length === 1 ? '' : 's'}</div>
      <ol class="pidx">${dados.map((d) => `<li><b>${esc(d.s.title)}</b>${d.s.artist && d.s.kind !== 'medley' ? ' — ' + esc(d.s.artist) : ''}${d.tom ? ' <span>Tom ' + esc(d.tom) + '</span>' : ''}</li>`).join('')}</ol></section>`
      + dados.map((d, i) => `<section class="pj"><h2>${i + 1}. ${esc(d.s.title)}</h2><div class="pa">${esc([d.s.kind === 'medley' ? 'Medley' : d.s.artist, d.tom && 'Tom ' + d.tom, d.capo ? 'capotraste na ' + d.capo + 'ª casa' : '', bpmDe(d.s.bpm) && bpmDe(d.s.bpm) + ' BPM'].filter(Boolean).join(' · '))}</div>
        <div class="song">${songHtml(d.s, { tr: d.tr, capo: d.capo, simplify: d.simp, instr: 'violao', showChords: !o.sem, hideTabs: true })}</div></section>`).join('');
    document.body.appendChild(r); document.body.classList.add('pdf');
    window.addEventListener('afterprint', limpaPdf, { once: true }); setTimeout(() => window.print(), 150);
  }
  function limpaLista(s) { if (ehMinha(s.id) && db.songs.length) s.items = s.items.filter((i) => byId(i.songId)); } // música que a banda apagou sai da lista pessoal
  function viewSet(id) {
    const set = setById(id), minha = ehMinha(id), so = leitor() && !minha; limpaLista(set);
    const save2 = () => (minha ? gravar() : save());
    const render = () => {
      const rep = new Map(H.repetidasDoSet(db.sets, set, new Date()).map((r) => [r.songId, r]));
      $('#items').innerHTML = set.items.map((it, i) => {
        const s = byId(it.songId); if (!s) return '';
        const k = s.key || C.guessKey(s.text);
        return `<div class="row"><div class="main" data-act="play" data-i="${i}"><div class="t">${i + 1}. ${esc(s.title)}</div><div class="a">${capoTag(s)}${s.kind === 'medley' ? 'Medley' : esc(s.artist || '')}${rep.has(s.id) ? ' · <span style="color:var(--danger)">também no culto de ' + esc(H.fmt(rep.get(s.id).anterior)) + '</span>' : ''}</div></div>
          ${so ? (k ? `<span class="badge k">${esc(C.transposeKey(k, meu(set.id + ':' + s.id, it).tr || 0))}</span>` : '') : `<div class="grpb"><button data-act="tm" data-i="${i}">−</button><span class="v k" style="min-width:42px;text-align:center;font-weight:700;color:var(--chord)">${k ? esc(C.transposeKey(k, it.tr || 0)) : sig(it.tr || 0)}</span><button data-act="tp" data-i="${i}">+</button></div>
          <button class="icon" data-act="iup" data-i="${i}" ${i === 0 ? 'disabled' : ''}><svg class="ic"><use href="#i-up"/></svg></button><button class="icon" data-act="idn" data-i="${i}" ${i === set.items.length - 1 ? 'disabled' : ''}><svg class="ic"><use href="#i-down"/></svg></button><button class="icon danger" data-act="irm" data-i="${i}"><svg class="ic"><use href="#i-x"/></svg></button>`}</div>`;
      }).join('') || '<div class="empty">Repertório vazio.</div>';
    };
    app.innerHTML = `
      <div class="top"><div class="wrap"><button class="icon ghost" data-act="back"><svg class="ic"><use href="#i-back"/></svg></button><h1>${esc(set.name)}<span class="sub">${minha ? 'Só você vê · ' : ''}${set.items.length} música${set.items.length === 1 ? '' : 's'}</span></h1><button class="primary" data-act="play0"><svg class="ic"><use href="#i-play"/></svg> Tocar</button></div></div>
      <div class="wrap">
        ${so ? '' : `<label>Nome</label><input id="sn" value="${esc(set.name)}">
        <div class="actions"><button class="primary" data-act="add">+ Adicionar músicas</button>${minha ? '<button data-act="envia"><svg class="ic"><use href="#i-upload"/></svg> Enviar para a banda</button>' : ''}</div>`}
        <div class="actions" style="margin-top:10px"><button data-act="sug">${ic('star')} Sugestões</button><button data-act="pdf">${ic('print')} Exportar PDF</button></div>
        <div class="list" id="items" style="padding-top:12px"></div>
        ${so ? '<div class="actions"><button data-act="copia"><svg class="ic"><use href="#i-list"/></svg> Copiar para minhas listas</button></div>' : `<div class="actions"><button class="danger" data-act="del">Excluir ${minha ? 'lista' : 'repertório'}</button></div>`}
      </div>`;
    if (!so) $('#sn').oninput = (e) => { set.name = e.target.value || 'Repertório'; save2(); };
    render();
    const mv = (i, d) => { const j = i + d; [set.items[i], set.items[j]] = [set.items[j], set.items[i]]; save2(); render(); };
    const bump = (i, d) => { const it = set.items[i]; it.tr = (((it.tr || 0) + d + 18) % 12) - 6; save2(); render(); };
    acts = {
      back: () => go('/'),
      play: (el) => go(`/song/${set.items[+el.dataset.i].songId}?set=${set.id}&i=${el.dataset.i}`),
      sug: () => sugestoesSet(set, so ? null : (sid) => { set.items.push({ songId: sid, tr: byId(sid).tr || 0 }); save2(); render(); }),
      pdf: () => pdfSet(set),
      play0: () => (set.items.length ? go(`/song/${set.items[0].songId}?set=${set.id}&i=0`) : toast('Repertório vazio')),
      iup: (el) => mv(+el.dataset.i, -1), idn: (el) => mv(+el.dataset.i, 1),
      irm: (el) => { set.items.splice(+el.dataset.i, 1); save2(); render(); },
      copia: () => { const s = novaLista(set.name, JSON.parse(JSON.stringify(set.items))); toast('Copiada: agora você pode mudar a sua'); go('/set/' + s.id); },
      envia: () => {
        if (!set.items.length) return toast('Adicione músicas antes de enviar.');
        openSheet(`<h2>Enviar para a banda?</h2><p class="hint" style="font-size:14px"><b>${esc(set.name)}</b> vira um repertório que todo mundo vê.${leitor() ? ' Depois de enviar, só o administrador pode mudar ou apagar.' : ''} A sua lista continua aqui, só para você.</p><div class="actions"><button data-act="close">Cancelar</button><button class="primary" data-act="ok">Enviar</button></div>`, {
          ok: () => { const s = { id: uid(), name: set.name, date: new Date().toLocaleDateString('pt-BR'), items: JSON.parse(JSON.stringify(set.items)) }; closeSheet(); cria(s, db.sets); toast('Repertório enviado para a banda'); go('/set/' + s.id); },
        });
      },
      tm: (el) => bump(+el.dataset.i, -1), tp: (el) => bump(+el.dataset.i, 1),
      add: () => {
        const list = sortSongs(db.songs); const chosen = new Set();
        const sh = openSheet(`<h2>Adicionar músicas</h2><input id="pq" type="search" placeholder="Buscar"><div class="pick" id="pk"></div><div class="actions"><button data-act="close">Cancelar</button><button class="primary" data-act="ok">Adicionar</button></div>`, {
          ok: () => { chosen.forEach((sid) => set.items.push({ songId: sid, tr: byId(sid).tr || 0 })); save2(); closeSheet(); render(); },
        });
        const paint = () => {
          const q = $('#pq', sh).value.toLowerCase();
          $('#pk', sh).innerHTML = list.filter((s) => (s.title + ' ' + s.artist).toLowerCase().includes(q)).map((s) => `<label class="chk" style="margin:0;color:var(--text)"><input type="checkbox" data-id="${s.id}" ${chosen.has(s.id) ? 'checked' : ''}><span><b>${esc(s.title)}</b> ${s.kind === 'medley' ? '<span class="badge m">MEDLEY</span>' : ''}<div class="pv">${esc(s.artist || '')}</div></span></label>`).join('');
          $$('#pk input', sh).forEach((cb) => { cb.onchange = () => (cb.checked ? chosen.add(cb.dataset.id) : chosen.delete(cb.dataset.id)); });
        };
        $('#pq', sh).oninput = paint; paint();
      },
      del: () => openSheet(`<h2>Excluir “${esc(set.name)}”?</h2><p class="hint">As músicas continuam na biblioteca.</p><div class="actions"><button data-act="close">Cancelar</button><button class="primary danger" data-act="yes">Excluir</button></div>`, {
        yes: () => { if (minha) db.listas = db.listas.filter((x) => x.id !== set.id); else db.sets = db.sets.filter((x) => x.id !== set.id); save2(); closeSheet(); go('/'); },
      }),
    };
  }

  /* ---------------- ajustes e backup ---------------- */
  function viewSettings() {
    const c = cfg();
    app.innerHTML = `
      <div class="top"><div class="wrap"><button class="icon ghost" data-act="back"><svg class="ic"><use href="#i-back"/></svg></button><h1>Ajustes</h1></div></div>
      <div class="wrap" style="padding-bottom:60px">
        <div class="item" style="display:flex;justify-content:space-between;align-items:center;padding:16px 0"><span>Tema claro</span>${toggleHtml('ttheme', c.theme === 'light')}</div>
        <div style="padding:8px 0 16px"><div style="margin-bottom:8px">Cor dos acordes</div><div class="sw">${SWATCHES.map((s) => `<button data-act="color" data-c="${s}" class="${(c.chordColor || (c.theme === 'light' ? '#c2410c' : '#ffb020')) === s ? 'on' : ''}" style="background:${s}"></button>`).join('')}</div></div>
        <label>Tamanho da letra padrão: <b id="fsv">${c.fontSize}px</b></label><input id="fs" type="range" min="11" max="40" value="${c.fontSize}" style="padding:0;border:0">
        <div class="item" style="display:flex;justify-content:space-between;align-items:center;padding:16px 0"><span>Quebrar linhas longas</span>${toggleHtml('twrap', c.wrap)}</div>
        <div class="item" style="display:flex;justify-content:space-between;align-items:center;padding:16px 0"><span>Esconder tablaturas</span>${toggleHtml('thtabs', c.hideTabs)}</div>
        ${nuvem ? `<h3 style="margin-top:18px">Biblioteca da banda</h3>
        <p class="hint">${nuvem.admin() ? 'Você é o administrador (' + esc(nuvem.email()) + '). Tudo que você criar, editar ou excluir vai para os aparelhos da banda.' : 'As músicas e repertórios chegam sozinhos do servidor. Você pode criar novos; só o administrador muda ou apaga os que já existem.'}</p>
        <p class="hint" id="syncmsg">${esc(nuvem.st.msg)}</p>
        <div class="actions"><button class="primary" data-act="sync"><svg class="ic"><use href="#i-sync"/></svg> Sincronizar agora</button>${nuvem.admin() ? '<button data-act="sair">Sair</button>' : '<button data-act="entrar"><svg class="ic"><use href="#i-lock"/></svg> Sou o administrador</button>'}</div>` : ''}
        <h3 style="margin-top:18px">Atualização</h3>
        <p class="hint" id="updmsg">${nativeApi() ? 'Baixa a versão mais nova direto da internet.' : 'Quando sai versão nova, o app avisa ao abrir com internet.'}</p>
        <div class="actions">${nativeApi() ? '<button class="primary" data-act="upd"><svg class="ic"><use href="#i-upload"/></svg> Atualizar o app</button>' : ''}${podeInstalar() ? '<button class="primary" data-act="instalar"><svg class="ic"><use href="#i-phone"/></svg> Instalar no aparelho</button>' : ''}</div>
        <h3 style="margin-top:18px">Backup</h3>
        <p class="hint">${nuvem ? 'Guarde em arquivo uma cópia das músicas e das suas listas. Suas listas ficam só neste aparelho: se for trocar de celular, exporte antes.' : 'Suas músicas, medleys e repertórios ficam só neste aparelho. Exporte um arquivo para levar do PC ao celular (ou o contrário).'}</p>
        <div class="actions"><button data-act="exp"><svg class="ic"><use href="#i-download"/></svg> Exportar backup</button><button data-act="imp"><svg class="ic"><use href="#i-upload"/></svg> Importar backup</button></div>
        <p class="hint">${db.songs.length} cifras · ${db.sets.length} repertórios · ${db.listas.length} listas suas</p>
        <p class="hint" style="margin-top:22px">Cifras Ibaluze · versão ${esc(window.APP_VERSION || '?')}</p>
      </div>`;
    $('#fs').oninput = (e) => { db.settings.fontSize = +e.target.value; $('#fsv').textContent = e.target.value + 'px'; save(); applyTheme(); };
    acts = {
      back: () => go('/'),
      ttheme: (el) => { db.settings.theme = cfg().theme === 'light' ? 'dark' : 'light'; db.settings.chordColor = ''; save(); viewSettings(); applyTheme(); },
      twrap: (el) => { db.settings.wrap = !cfg().wrap; el.classList.toggle('on', cfg().wrap); save(); },
      thtabs: (el) => { db.settings.hideTabs = !cfg().hideTabs; el.classList.toggle('on', cfg().hideTabs); save(); },
      upd: atualizarApp, instalar: telaInstalar, sync: sincronizar, entrar: entrarSheet,
      sair: () => { nuvem.sair(); toast('Você saiu: este aparelho agora é da banda.'); viewSettings(); },
      color: (el) => { db.settings.chordColor = el.dataset.c; save(); applyTheme(); $$('.sw button').forEach((b) => b.classList.toggle('on', b === el)); },
      exp: () => download('cifras-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(db, null, 1)),
      imp: () => $('#file-in').click(),
    };
  }
  function entrarSheet() {
    const sh = openSheet(`<h2>Entrar como administrador</h2><p class="hint">Use o usuário que você criou no Supabase. A banda não precisa disso.</p><label>E-mail</label><input id="le" type="email" autocomplete="username"><label>Senha</label><input id="ls" type="password" autocomplete="current-password"><div class="actions"><button data-act="close">Cancelar</button><button class="primary" data-act="go">Entrar</button></div><div id="msg" class="hint"></div>`, {
      go: async (el) => {
        const msg = $('#msg', sh); el.disabled = true; msg.style.color = ''; msg.textContent = 'Entrando…';
        try { await nuvem.entrar($('#le', sh).value.trim(), $('#ls', sh).value); closeSheet(); viewSettings(); await sincronizar(); }
        catch (e) { msg.textContent = e.message; msg.style.color = 'var(--danger)'; el.disabled = false; }
      },
    });
    $('#ls', sh).onkeydown = (e) => { if (e.key === 'Enter') $('[data-act=go]', sh).click(); };
    $('#le', sh).focus();
  }
  $('#file-in').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); if (!Array.isArray(d.songs)) throw new Error('arquivo inválido');
      let listas = 0; for (const s of Array.isArray(d.listas) ? d.listas : []) { if (!s || !s.id || !Array.isArray(s.items)) continue; const i = db.listas.findIndex((x) => x.id === s.id); if (i >= 0) db.listas[i] = s; else db.listas.push(s); listas++; }
      if (leitor()) { gravar(); toast(listas ? listas + (listas === 1 ? ' lista sua recuperada' : ' listas suas recuperadas') : 'Esse backup não tem listas suas.'); e.target.value = ''; return route(); } // a banda só recupera as próprias listas
      const have = new Set(db.songs.map((s) => s.id)); let n = 0;
      d.songs.forEach((s) => { const i = db.songs.findIndex((x) => x.id === s.id); if (i >= 0) db.songs[i] = s; else { db.songs.push(s); n++; } });
      (d.sets || []).forEach((s) => { const i = db.sets.findIndex((x) => x.id === s.id); if (i >= 0) db.sets[i] = s; else db.sets.push(s); });
      save(); toast(n + ' cifras novas importadas'); route();
    } catch (err) { toast('Não consegui ler esse backup.'); }
    e.target.value = '';
  };

  /* ---------------- site: instalar e atualizar ---------------- */
  function aviso(txt, botao, f) {
    const a = $('#aviso'); a.innerHTML = txt ? `<span>${esc(txt)}</span>${botao ? `<button class="primary">${esc(botao)}</button>` : ''}` : ''; a.classList.toggle('on', !!txt);
    if (botao) $('button', a).onclick = () => { aviso(''); f(); };
  }
  // Versão nova: na tela inicial abre o aviso grande; com uma música aberta, só a barra, para não atrapalhar quem está tocando.
  // Aparece uma vez a cada abertura do app; a barra vira aviso grande quando a pessoa volta à tela inicial.
  let novidade = null;
  function avisaVersao(v, texto, f) { if (novidade && novidade.v === v) return; novidade = { v, texto, f, visto: false }; pintaSino(); mostraVersao(); }
  function mostraVersao() {
    const n = novidade; if (!n || n.visto) return;
    if (location.hash.slice(2) || $('#sheet-root').innerHTML || $('#inst')) return aviso('Versão nova do app', 'Atualizar', () => { n.visto = true; n.f(); });
    n.visto = true; aviso('');
    openSheet(`<h2>Nova versão disponível</h2><p class="hint" style="font-size:15px;line-height:1.5">Saiu a versão <b>${esc(n.v)}</b> do Cifras Ibaluze${window.APP_VERSION ? ' (você tem a ' + esc(window.APP_VERSION) + ')' : ''}. ${esc(n.texto)}</p><div class="actions"><button data-act="close">Depois</button><button class="primary" data-act="go"><svg class="ic"><use href="#i-upload"/></svg> Atualizar agora</button></div>`, { go: () => { closeSheet(); n.f(); } });
  }
  window.addEventListener('hashchange', () => setTimeout(mostraVersao, 0));
  function jaAtualizou() {
    const v = window.APP_VERSION, k = 'cifras.versao'; if (!v) return;
    try { const a = localStorage.getItem(k); if (a && a !== v) setTimeout(() => toast('App atualizado para a versão ' + v + ' ✓'), 1600); localStorage.setItem(k, v); } catch (e) { /* ignora */ }
  }
  const ehSite = () => 'serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !nativeApi();
  const instalado = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  function podeInstalar() { return ehSite() && !instalado(); }
  let pedido = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedido = e; });
  window.addEventListener('appinstalled', () => { pedido = null; const p = $('#inst .passos'); if (p) p.innerHTML = '<b>Pronto!</b><br>Feche esta página e abra o <b>Cifras Ibaluze</b> pelo ícone na tela inicial.'; });
  function comoInstalar() {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'No iPhone, abra este link no <b>Safari</b>, toque em <b>Compartilhar</b> (o quadrado com a seta) e depois em <b>Adicionar à Tela de Início</b>.';
    if (/; wv\)|FBAN|FBAV|Instagram/.test(ua)) return 'Você abriu por dentro de outro app. Toque no menu <b>⋮</b>, escolha <b>Abrir no Chrome</b> e toque em Instalar de novo.';
    if (/Android/.test(ua)) return 'Toque no menu <b>⋮</b> do Chrome e depois em <b>Adicionar à tela inicial</b> ou <b>Instalar app</b>. Se o app já estiver instalado, abra pelo ícone.';
    return 'No Chrome ou no Edge, clique no ícone de instalar no fim da barra de endereço. Se já estiver instalado, abra pelo ícone.';
  }
  function telaInstalar() {
    const velha = $('#inst'); if (velha) velha.remove();
    const t = document.createElement('div'); t.id = 'inst';
    t.innerHTML = '<svg class="marca"><use href="#i-logo"/></svg><h1>Cifras Ibaluze</h1><p>As cifras e os repertórios da banda, mesmo sem internet.</p><button class="primary" id="ib"><svg class="ic"><use href="#i-phone"/></svg> Instalar</button><div class="passos"></div><button class="ghost" id="iw">Usar sem instalar</button><div class="baixar"></div>';
    document.body.appendChild(t);
    $('#iw').onclick = () => { try { sessionStorage.setItem('cifras.web', '1'); } catch (e) { /* ignora */ } t.remove(); };
    $('#ib').onclick = async () => {
      const b = $('#ib'); b.disabled = true;
      for (let i = 0; i < 15 && !pedido; i++) await new Promise((r) => setTimeout(r, 200)); // o navegador demora um pouco para liberar
      b.disabled = false;
      if (!pedido) { $('.passos', t).innerHTML = comoInstalar(); return; }
      const p = pedido; pedido = null; p.prompt(); const r = await p.userChoice;
      $('.passos', t).innerHTML = r && r.outcome === 'accepted' ? 'Instalando… o ícone aparece na tela inicial em alguns segundos.' : 'Instalação cancelada. Toque em Instalar para tentar de novo.';
    };
    fetch('versao.json?t=' + Date.now()).then((r) => r.json()).then((v) => {
      const l = (u, n) => (/^https:\/\/github\.com\//.test(u) ? `<a href="${esc(u)}">${n}</a>` : '');
      $('.baixar', t).innerHTML = '<small>Para quem edita as músicas:</small> ' + l(v.setupUrl, 'programa para Windows') + ' · ' + l(v.apkUrl, 'APK para Android');
    }).catch(() => {});
  }
  function ligaSite() {
    const sw = navigator.serviceWorker; let tinha = !!sw.controller;
    sw.addEventListener('controllerchange', () => { if (tinha) location.reload(); tinha = true; });
    if (navigator.storage && navigator.storage.persist && instalado()) navigator.storage.persist().catch(() => {});
    sw.register('sw.js').then((reg) => {
      const entra = () => reg.waiting && reg.waiting.postMessage('atualiza');
      const pronta = () => {
        if (!reg.waiting || !sw.controller) return;
        const fala = (v) => avisaVersao(v, 'É rápido e suas músicas continuam no aparelho.', entra);
        fetch('versao.json?t=' + Date.now()).then((r) => r.json()).then((x) => fala(x.versao || 'nova'), () => fala('nova'));
      };
      pronta();
      reg.addEventListener('updatefound', () => { const n = reg.installing; if (n) n.addEventListener('statechange', () => { if (n.state === 'installed') pronta(); }); });
      const procura = () => { if (!document.hidden) reg.update().catch(() => {}); };
      document.addEventListener('visibilitychange', procura); setInterval(procura, 3600000);
    }).catch(() => {});
  }
  if (ehSite()) { ligaSite(); let web = false; try { web = !!sessionStorage.getItem('cifras.web'); } catch (e) { /* ignora */ } if (!instalado() && !web) telaInstalar(); }
  else if (nativeApi() && nativeApi().atualiza) {
    let ultima = 0;
    const procura = async () => {
      if (document.hidden || updBusy || Date.now() - ultima < 600000) return; ultima = Date.now();
      try { const N = nativeApi(), r = await N.atualiza({}); if (r && r.disponivel) avisaVersao(r.nova, N.phone ? 'O Android vai pedir para confirmar a instalação. Suas músicas continuam guardadas.' : 'O app fecha, instala e abre de novo sozinho. Suas músicas continuam guardadas.', instalaNova); else if (r && r.erro) ultima = 0; } catch (e) { ultima = 0; /* sem internet */ }
    };
    setTimeout(procura, 1800); document.addEventListener('visibilitychange', procura); window.addEventListener('online', procura); setInterval(procura, 3600000);
  }
  jaAtualizou();
  setTimeout(atendePedido, 1300); window.addEventListener('pedido', () => atendePedido()); document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(atendePedido, 200); });
  // mudança feita pelo Claude: redesenha a tela, menos quando há edição, janela ou campo em uso
  function mostra() {
    const h = location.hash.slice(1), f = document.activeElement;
    if ($('#sheet-root').innerHTML || /^\/(edit|medley|settings)/.test(h) || (f && /INPUT|TEXTAREA|SELECT/.test(f.tagName))) return;
    const y = window.scrollY; route(); window.scrollTo(0, y);
  }
  window.__cifras = { fetchCifra, ytLink, bpmDe, nuvem, get db() { return db; }, songHtml, composeMedley, route, save, byId, uid, leitor, excluir, fechaMedley, igual, mostra };
  route();
  const spl = $('#splash'); if (spl) setTimeout(() => { spl.classList.add('sai'); setTimeout(() => spl.remove(), 350); }, 1100);
  if (nuvem) {
    nuvem.sincroniza();
    const puxa = () => { if (!document.hidden) nuvem.sincroniza(false, true); };
    setInterval(puxa, 10000); document.addEventListener('visibilitychange', puxa); window.addEventListener('online', puxa);
  }
})();
