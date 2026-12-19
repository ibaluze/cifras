/* Dicionário de acordes: notas de cada acorde e desenhos para violão, teclado e baixo. Navegador (window.Acordes) e Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./chords.js'));
  else root.Acordes = factory(root.Chords);
})(typeof self !== 'undefined' ? self : this, function (C) {
  const mod = (n) => ((n % 12) + 12) % 12;

  /* Sufixo -> intervalos em semitons. Notação brasileira: 7M, 9 (= com nona), 4 (= sus4), º, 7/9, 5+ ... */
  function intervalos(suf) {
    let s = suf.replace(/[(),]/g, ' ').replace(/\//g, ' ');
    const dim = /º|°|dim/.test(s), meio = /ø/.test(s), menor = /^\s*(m(?!aj)|min)/.test(s);
    s = s.replace(/º|°|ø/g, ' ').replace(/dim7?/, ' ').replace(/^\s*(min|m(?!aj))/, ' ');
    let ter = dim || meio || menor ? 3 : 4, quinta = dim || meio ? 6 : 7, set = dim ? 9 : meio ? 10 : null; const ext = new Set();
    if (/7M|M7|maj|7\+|\bM/.test(s)) { set = 11; s = s.replace(/maj7|7M|M7|7\+/, ' ').replace(/maj|M/, ' '); }
    if (/aug/.test(s) || /(^|\s)\+(?!\d)/.test(s)) { quinta = 8; s = s.replace(/aug|\+/, ' '); }
    if (/sus(?!\d)/.test(s)) ter = 5;
    const re = /(add|sus)?([#b+-]?)(\d+)([+-]?)/g; let m;
    while ((m = re.exec(s))) {
      const a = /[#+]/.test(m[2] + m[4]) ? 1 : /[b-]/.test(m[2] + m[4]) ? -1 : 0;
      if (m[3] === '5') { if (a) quinta = 7 + a; else if (!/\S/.test(suf.replace('5', ''))) ter = null; }
      else if (m[3] === '7') set = set === null ? 10 + (a < 0 && dim ? -1 : 0) : set;
      else if (m[3] === '6') ext.add(9 + a); else if (m[3] === '13') { ext.add(9 + a); if (set === null && !m[1]) set = 10; }
      else if (m[3] === '9') ext.add(mod(2 + a)); else if (m[3] === '2') { if (m[1] === 'add') ext.add(2); else ter = 2; }
      else if (m[3] === '4') { if (m[1] === 'add' || a) ext.add(5 + a); else ter = 5; }
      else if (m[3] === '11') ext.add(5 + a);
    }
    return { ter, quinta, set, ext: [...ext], todos: [...new Set([0, ter, quinta, set, ...ext].filter((x) => x !== null))] };
  }
  function acorde(nome) {
    const c = C.matchChord(nome); if (!c) return null;
    const i = intervalos(c.suffix), r = C.IDX[c.root], b = c.bass ? C.IDX[c.bass] : r;
    const flat = /b/.test(c.root + (c.bass || '')) || (c.root === 'F' && !/#/.test(c.bass || '')) || (i.ter === 3 && /^[CDG]$/.test(c.root));
    // nome certo de cada nota pelo grau (a 7ª maior de Dm é C#, não Db); evita E#, B#, Cb, Fb e dobrados
    const L = 'CDEFGAB', nat = [0, 2, 4, 5, 7, 9, 11], li = L.indexOf(c.root[0]), nomes = {};
    i.todos.forEach((x) => {
      const g = [0, 1, 1, i.ter === 3 ? 2 : 1, 2, 3, i.quinta === 6 ? 4 : 3, 4, i.quinta === 8 ? 4 : 5, i.set === 9 ? 6 : 5, 6, 6][x], l = (li + g) % 7, pc = mod(r + x), dif = mod(pc - nat[l]);
      const n = dif === 0 ? L[l] : dif === 1 && !/[EB]/.test(L[l]) ? L[l] + '#' : dif === 11 && !/[CF]/.test(L[l]) ? L[l] + 'b' : ''; if (n) nomes[pc] = n;
    });
    const nomeNota = (pc) => nomes[mod(pc)] || C.spell(pc, flat);
    return { nome, r, b, i, pcs: i.todos.map((x) => mod(r + x)), nomeNota, notas: i.todos.map((x) => nomeNota(r + x)), baixoExtra: c.bass && !i.todos.some((x) => mod(r + x) === b) ? c.bass : '' };
  }

  /* ---------- violão ---------- */
  const CORDAS = [40, 45, 50, 55, 59, 64];
  const ABERTOS = ['x32010 C', 'xx0232 D', '320003 G', 'xx0231 Dm', 'xx0212 D7', 'xx0222 D7M', 'x32000 C7M', 'x32310 C7', '320001 G7', 'x21202 B7', 'xx0211 Dm7', '022000 Em', '022100 E', 'x02210 Am', 'x02220 A',
    '020100 E7', 'x02020 A7', '022030 Em7', 'x02010 Am7', '021100 E7M', 'x02120 A7M', '320002 G7M', 'xx3210 F7M', 'xx0233 D4', 'x02230 A4', '022200 E4', 'xx0230 D9', 'x02200 A9', 'x32030 C9', '320203 G9', '330013 G4',
    '200232 D/F#', 'x20033 G/B', 'x32010 C', '032010 C/E', '332010 C/G', 'x00232 D/A', 'x02210 Am', '302210 Am/G', '3x0232 D/G'];
  // formas móveis: [corda do baixo, casas relativas]
  const MOVEIS = { '': ['022100', 'x02220'], m: ['022000', 'x02210'], 7: ['020100', 'x02020'], m7: ['020000', 'x02010'], '7M': ['021100', 'x02120'], 4: ['022200', 'x02230'], 9: [null, 'x02200'], 'm7(b5)': [null, 'x0101x'], º: [null, [-9, 0, 1, -1, 1, -9]], 6: [null, 'x02222'], m6: ['022020', null], '7(4)': ['020200', 'x02030'], '7(9)': [null, [-9, 0, -1, 0, 0, -9]], '7M(9)': [null, [-9, 0, -1, 1, 0, -9]], 'm7(9)': [null, [-9, 0, -2, 0, 0, -9]], 5: ['022xxx', 'x022xx'], '7(13)': [[0, -9, 0, 1, 2, -9], null] };
  const casas = (t) => (Array.isArray(t) ? t : t.split('').map((x) => (x === 'x' ? -9 : +x))); // -9 = corda muda
  const chaveI = (a) => a.i.todos.slice().sort((x, y) => x - y).join();
  const IDX_MOV = Object.entries(MOVEIS).map(([suf, f]) => [intervalos(suf).todos.slice().sort((x, y) => x - y).join(), f]);

  function pestana(fr) {
    const f = fr.filter((x) => x > 0); if (!f.length) return { dedos: 0, barre: 0 };
    const min = Math.min(...f), n = f.length; const i0 = fr.indexOf(min);
    const pode = f.filter((x) => x === min).length >= 2 && fr.slice(i0).every((x) => x !== 0);
    return pode ? { dedos: 1 + f.filter((x) => x > min).length, barre: min } : { dedos: n, barre: 0 };
  }
  const cacheV = new Map();
  function violao(nome) {
    if (cacheV.has(nome)) return cacheV.get(nome);
    const a = acorde(nome); if (!a) return [];
    const tons = new Set([...a.pcs, a.b]), so9 = a.i.set === null && a.i.ter === 4 && a.i.ext.includes(2);
    const exige = a.i.todos.filter((x) => !(x === 7 && a.i.todos.length > 3) && !(so9 && x === 4)).map((x) => mod(a.r + x));
    const out = [], visto = new Set();
    const poe = (fr, nota) => { const k = fr.join(); if (visto.has(k)) return; visto.add(k); const p = pestana(fr), f = fr.filter((x) => x > 0); out.push({ frets: fr, barre: p.barre, nota, pos: f.length ? (Math.max(...f) <= 4 ? 1 : Math.min(...f)) : 1 }); };
    for (const l of ABERTOS) { const [t, n] = l.split(' '); const x = acorde(n); if (x.r === a.r && x.b === a.b && chaveI(x) === chaveI(a)) poe(casas(t).map((x) => Math.max(x, -1)), -100); }
    if (a.b === a.r) for (const [k, f] of IDX_MOV) if (k === chaveI(a)) f.forEach((t, q) => { if (!t) return; let d = mod(a.r - (q ? 9 : 4)); const c = casas(t); if (c.some((x) => x > -9 && x + d < 0)) d += 12; if ((d || !out.length) && d < 12) poe(c.map((x) => (x === -9 ? -1 : x + d)), -50 + d); });
    for (let p = 1; p <= 9; p++) {
      const op = CORDAS.map((c) => { const o = [-1]; if (tons.has(mod(c))) o.push(0); for (let f = p; f < p + 4; f++) if (tons.has(mod(c + f))) o.push(f); return o; });
      const fr = [];
      (function vai(i) {
        if (i < 6) { for (const f of op[i]) { if (f < 0 && fr.some((x) => x >= 0) && i < 4) continue; if (f >= 0 && !fr.some((x) => x >= 0) && mod(CORDAS[i] + f) !== a.b) continue; if (i > 4 && f >= 0 && fr[4] < 0) continue; fr.push(f); vai(i + 1); fr.pop(); } return; }
        const soa = fr.filter((x) => x >= 0); if (soa.length < 4) return;
        const pc = new Set(fr.map((x, k) => (x < 0 ? null : mod(CORDAS[k] + x)))); if (!exige.every((x) => pc.has(x))) return;
        const b = pestana(fr); if (b.dedos > 4) return;
        const f = fr.filter((x) => x > 0), lo = f.length ? Math.min(...f) : 0, hi = f.length ? Math.max(...f) : 0, solta = fr.includes(0);
        if (solta && hi > 4) return;
        poe(fr.slice(), lo * 0.9 + b.dedos * 0.7 + (hi - lo) * 0.8 + (6 - soa.length) * 0.8 + (fr[5] < 0 ? 0.8 : 0) + (!pc.has(mod(a.r + a.i.quinta)) ? 1 : 0) + (so9 && !pc.has(mod(a.r + 4)) ? 1.2 : 0) + (b.barre ? 0.6 : 0));
      })(0);
    }
    out.sort((x, y) => x.nota - y.nota);
    const esc = []; for (const v of out) { if (esc.length >= 5) break; if (v.nota <= -50 + 11 || !esc.some((e) => Math.abs(e.pos - v.pos) < 2)) esc.push(v); }
    cacheV.set(nome, esc); return esc;
  }
  /* ---------- teclado: posição fundamental e inversões (semitons a partir do primeiro dó desenhado) ---------- */
  function teclado(nome) {
    const a = acorde(nome); if (!a) return [];
    const ord = a.i.todos.map((x) => ((x === 2 && a.i.ter !== 2) || ((x === 1 || x === 3) && a.i.ext.includes(x) && a.i.ter !== x) || (x === 5 && a.i.ter !== 5) || (x === 9 && a.i.ext.includes(9) && a.i.set === 10) ? x + 12 : x)).sort((x, y) => x - y);
    const cabe = (n) => { const d = Math.floor(Math.min(...n) / 12) * 12; return n.map((x) => x - d); };
    if (a.b !== a.r) {
      const up = a.pcs.filter((x) => x !== a.b || a.pcs.length < 3).map((x) => (x <= a.b ? x + 12 : x)).sort((x, y) => x - y);
      return [{ teclas: cabe([a.b, ...up]), baixo: a.b }];
    }
    const out = [{ teclas: cabe(ord.map((x) => a.r + x)), baixo: a.r }]; const fech = a.i.todos.slice().sort((x, y) => x - y);
    for (let k = 1; k < Math.min(fech.length, 4); k++) out.push({ teclas: cabe([...fech.slice(k), ...fech.slice(0, k).map((x) => x + 12)].map((x) => a.r + x)), inv: k });
    return out;
  }
  /* ---------- baixo: só a nota (com sustenido quando tiver). Em G/B quem o baixo toca é o B ---------- */
  function notaBaixo(nome) { const c = C.matchChord(nome); return c ? C.spell(C.IDX[c.bass || c.root], false) : nome; }
  function baixo(nome) {
    const c = C.matchChord(nome); if (!c) return null; const pc = C.IDX[c.bass || c.root];
    // um lugar só: o mais grave nas primeiras casas (Mi até G#, Lá até C#, Ré em D e D#)
    const corda = [28, 33, 38].findIndex((m) => mod(pc - m) <= 4);
    return { nota: C.spell(pc, false), corda, f: mod(pc - [28, 33, 38][corda]) };
  }

  /* ---------- desenhos (SVG) ---------- */
  const T = (x, y, s, t, e = '') => `<text x="${x}" y="${y}" font-size="${s}" fill="currentColor" stroke="none" text-anchor="middle" ${e}>${t}</text>`;
  function svgViolao(v) {
    const fr = v.frets, f = fr.filter((x) => x > 0), max = f.length ? Math.max(...f) : 1, base = max <= 4 ? 1 : Math.min(...f);
    const x0 = 18, y0 = 20, sx = 11, sy = 15, n = Math.max(4, max - base + 1), W = 84, H = y0 + n * sy + 6;
    let s = `<svg viewBox="0 0 ${W} ${H}" fill="none" stroke="currentColor" stroke-width="1">`;
    for (let i = 0; i < 6; i++) s += `<path d="M${x0 + i * sx} ${y0}V${y0 + n * sy}" opacity=".6"/>`;
    for (let j = 0; j <= n; j++) s += `<path d="M${x0} ${y0 + j * sy}H${x0 + 5 * sx}" ${j === 0 && base === 1 ? 'stroke-width="3.4"' : 'opacity=".6"'}/>`;
    if (base > 1) s += T(7, y0 + sy * 0.75, 10, base + 'ª');
    if (v.barre) { const i0 = fr.indexOf(v.barre), i1 = 5 - [...fr].reverse().findIndex((x) => x >= v.barre); s += `<rect x="${x0 + i0 * sx - 4.6}" y="${y0 + (v.barre - base + 0.5) * sy - 4.6}" width="${(i1 - i0) * sx + 9.2}" height="9.2" rx="4.6" fill="var(--chord)" stroke="none"/>`; }
    fr.forEach((c, i) => { const x = x0 + i * sx; if (c < 0) s += T(x, y0 - 6, 10, '×', 'opacity=".7"'); else if (c === 0) s += `<circle cx="${x}" cy="${y0 - 9.5}" r="3"/>`; else if (c !== v.barre) s += `<circle cx="${x}" cy="${y0 + (c - base + 0.5) * sy}" r="4.6" fill="var(--chord)" stroke="none"/>`; });
    return s + '</svg>';
  }
  function svgTeclado(v, nome) {
    const a = acorde(nome), on = new Set(v.teclas), oit = Math.max(2, Math.ceil((Math.max(...v.teclas) + 1) / 12)), w = 11, H = 46, br = [0, 2, 4, 5, 7, 9, 11], pr = { 1: 1, 3: 2, 6: 4, 8: 5, 10: 6 };
    let s = `<svg viewBox="0 0 ${oit * 7 * w + 2} ${H + 2}" stroke="#222" stroke-width=".8">`;
    const rot = (x, y, k, cor) => `<text x="${x}" y="${y}" font-size="6" font-weight="700" fill="${cor}" stroke="none" text-anchor="middle">${a.nomeNota(k)}</text>`;
    for (let o = 0; o < oit; o++) br.forEach((k, i) => { const x = 1 + (o * 7 + i) * w, t = on.has(o * 12 + k); s += `<rect x="${x}" y="1" width="${w}" height="${H}" rx="1.5" fill="${t ? 'var(--chord)' : '#f4f4f4'}"/>` + (t ? rot(x + w / 2, H - 4, k, '#1b1b1f') : ''); });
    for (let o = 0; o < oit; o++) for (const k in pr) { const x = 1 + (o * 7 + pr[k]) * w - 3.8, t = on.has(o * 12 + +k); s += `<rect x="${x}" y="1" width="7.6" height="28" rx="1.2" fill="${t ? 'var(--chord)' : '#1c1c22'}"/>` + (t ? rot(x + 3.8, 25, +k, '#1b1b1f') : ''); }
    return s + '</svg>';
  }
  function svgBaixo(b) {
    const n = 5, sx = 17, sy = 11, x0 = 24, y0 = 8, W = x0 + n * sx + 6, H = y0 + 3 * sy + 18, nomes = ['G', 'D', 'A', 'E'];
    let s = `<svg viewBox="0 0 ${W} ${H}" fill="none" stroke="currentColor" stroke-width="1">`;
    nomes.forEach((c, i) => { s += `<path d="M${x0} ${y0 + i * sy}H${x0 + n * sx}" stroke-width="${0.8 + i * 0.35}" opacity=".6"/>` + T(6, y0 + i * sy + 3, 8, c, 'opacity=".7"'); });
    for (let j = 0; j <= n; j++) s += `<path d="M${x0 + j * sx} ${y0}V${y0 + 3 * sy}" ${j ? 'opacity=".45"' : 'stroke-width="3"'}/>`;
    [1, 3, 5].forEach((j) => { s += T(x0 + (j - 0.5) * sx, H - 3, 8, j, 'opacity=".6"'); });
    const y = y0 + (3 - b.corda) * sy; s += b.f ? `<circle cx="${x0 + (b.f - 0.5) * sx}" cy="${y}" r="5" fill="var(--chord)" stroke="none"/>` : `<circle cx="${x0 - 7}" cy="${y}" r="3.6" stroke="var(--chord)" stroke-width="1.8"/>`;
    return s + '</svg>';
  }
  const INSTR = { violao: 'Violão', teclado: 'Teclado', baixo: 'Baixo' };
  /* Lista de {svg, leg} com todas as formas; a primeira é a principal */
  function desenhos(nome, instr) {
    if (!C.matchChord(nome)) return [];
    if (instr === 'teclado') return teclado(nome).map((v) => ({ svg: svgTeclado(v, nome), leg: v.inv ? v.inv + 'ª inversão' : 'Posição principal' }));
    if (instr === 'baixo') { const b = baixo(nome); return [{ svg: svgBaixo(b), leg: 'Corda ' + ['Mi (E)', 'Lá (A)', 'Ré (D)'][b.corda] + (b.f ? ', ' + b.f + 'ª casa' : ' solta') }]; }
    return violao(nome).map((v, i) => ({ svg: svgViolao(v), leg: i ? (v.pos > 1 ? v.pos + 'ª casa' : 'Variação') : 'Principal' }));
  }
  return { intervalos, acorde, violao, teclado, baixo, notaBaixo, desenhos, INSTR, CORDAS };
});
