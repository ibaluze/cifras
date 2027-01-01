/* Lógica de cifras: reconhecer acordes, transpor, separar seções, diagramas.
   Funciona no navegador (window.Chords) e no Node (testes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Chords = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const IDX = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, 'E#': 5, 'B#': 0, Cb: 11, Fb: 4 };
  const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

  const CHORD_RE = /^([A-G][#b]?)((?:maj|min|dim|aug|sus|add|m|M|º|°|ø|\+|-|\d+|[#b]\d+|\/[#b]?\d+[+-]?|\([^)]*\)|,)*)(?:\/([A-G][#b]?))?$/;
  const IGNORE_RE = /^([|()\-–—\/.,:]+|\(?\d+x\)?|\(?x\d+\)?|N\.?C\.?|[A-Za-zÀ-ú0-9ºª ]+:)$/i;
  const TAB_RE = /^\s*[eEBGDAa]?\|?[-0-9hpbrxsSHPB\/\\~|()^*.<>=\s]*[-|][-0-9hpbrxsSHPB\/\\~|()^*.<>=\s]*$/;
  const SECTION_RE = /^\s*(\[[^\]]+\]|(intro(du[cç][aã]o)?|refr[aã]o|pr[eé][- ]?refr[aã]o|verso|ponte|solo|final|coro|interl[uú]dio|primeira parte|segunda parte|terceira parte|parte \d+|estrofe( \d+)?|bridge|chorus|verse|outro)[^\wÀ-ú]*(\d+x)?\s*:?\s*)$/i;

  function matchChord(tok) {
    const m = CHORD_RE.exec(tok);
    return m ? { root: m[1], suffix: m[2], bass: m[3] || null } : null;
  }
  function isChord(tok) { return !!matchChord(tok); }

  function tokens(line) {
    const out = []; const re = /\S+/g; let m;
    while ((m = re.exec(line))) out.push({ text: m[0], col: m.index, chord: matchChord(m[0]) });
    return out;
  }

  function isChordLine(line) {
    const t = tokens(line);
    if (!t.length) return false;
    let chords = 0;
    for (const k of t) {
      if (k.chord) chords++;
      else if (!IGNORE_RE.test(k.text)) return false;
    }
    return chords > 0;
  }

  /* Classifica cada linha: section | chord | tab | blank | lyric */
  function parse(text) {
    const lines = String(text || '').replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
    return lines.flatMap((raw) => {
      if (!raw.trim()) return [{ t: 'blank', raw }];
      const mix = /^\s*(\[[^\]]+\])\s+(.+)$/.exec(raw);
      if (mix && isChordLine(mix[2])) return [{ t: 'section', raw: mix[1], title: mix[1].slice(1, -1) }, { t: 'chord', raw: mix[2], toks: tokens(mix[2]) }];
      return [one(raw)];
    });
    function one(raw) {
      if (SECTION_RE.test(raw) && !isChordLine(raw)) return { t: 'section', raw, title: raw.trim().replace(/^\[|\]$/g, '').replace(/:$/, '') };
      if (isChordLine(raw)) return { t: 'chord', raw, toks: tokens(raw) };
      if (/\|/.test(raw) && TAB_RE.test(raw) && /[-]{2,}/.test(raw)) return { t: 'tab', raw };
      return { t: 'lyric', raw };
    }
  }

  /* Remove tablaturas (linhas de tab e seções só de tab) de uma lista já classificada por parse(). */
  function stripTabs(lines) {
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.t === 'section') {
        let j = i + 1, any = false, onlyTab = true;
        while (j < lines.length && lines[j].t !== 'section') { if (lines[j].t !== 'blank') { any = true; if (lines[j].t !== 'tab') onlyTab = false; } j++; }
        if (/\btab(s|latura|lature)?\b/i.test(l.title) || (any && onlyTab)) { i = j - 1; continue; }
        out.push(l); continue;
      }
      if (l.t === 'tab') continue;
      out.push(l);
    }
    return out.filter((l, k, a) => !(l.t === 'blank' && (k === 0 || a[k - 1].t === 'blank')));
  }

  function noteIndex(n) { return IDX[n]; }
  function spell(i, flat) { return (flat ? FLAT : SHARP)[((i % 12) + 12) % 12]; }

  /* Transpõe um acorde isolado. flat: true/false/undefined (undefined = mantém o estilo do original) */
  function transposeChord(tok, n, flat) {
    const c = matchChord(tok);
    if (!c) return tok;
    const f = (note) => {
      if (!n && /^(E#|B#|Cb|Fb)$/.test(note)) return note; // sem mudar o tom, fica como está na cifra (C#/E#)
      const useFlat = flat === undefined ? note.includes('b') : flat;
      return spell(IDX[note] + n, useFlat);
    };
    return f(c.root) + c.suffix + (c.bass ? '/' + f(c.bass) : '');
  }

  function simplifyChord(tok) {
    const c = matchChord(tok);
    if (!c) return tok;
    const s = c.suffix;
    const minor = /^(m(?!aj)|min)/.test(s);
    return c.root + (minor ? 'm' : '');
  }

  /* Reescreve uma linha de acordes mantendo (quando possível) as colunas. */
  function mapChordLine(line, fn) {
    let out = '';
    for (const k of tokens(line)) {
      const nt = k.chord ? fn(k.text) : k.text;
      if (out.length < k.col) out += ' '.repeat(k.col - out.length);
      else if (out.length > 0 && !out.endsWith(' ')) out += ' ';
      out += nt;
    }
    return out;
  }

  function guessKey(text) {
    for (const l of parse(text)) {
      if (l.t === 'chord') {
        const k = l.toks.find((x) => x.chord);
        if (k) return k.chord.root + (/^(m(?!aj)|min)/.test(k.chord.suffix) ? 'm' : '');
      }
    }
    return '';
  }
  function transposeKey(key, n) {
    if (!key) return key;
    const m = /^([A-G][#b]?)(.*)$/.exec(key);
    if (!m) return key;
    const target = spell(IDX[m[1]] + n, false);
    const rest = m[2];
    const tk = target + rest;
    const flat = FLAT_KEYS.has(tk) || FLAT_KEYS.has(spell(IDX[m[1]] + n, true) + rest);
    return spell(IDX[m[1]] + n, flat) + rest;
  }
  function preferFlatFor(key, n) {
    if (!key) return undefined;
    const t = transposeKey(key, n);
    return FLAT_KEYS.has(t) ? true : (/b/.test(t) ? true : false);
  }

  function transposeText(text, n, flat) {
    if (!n && flat === undefined) return text;
    return parse(text).map((l) => (l.t === 'chord' ? mapChordLine(l.raw, (c) => transposeChord(c, n, flat)) : l.raw)).join('\n');
  }

  /* Seções para montar medleys: cada seção vai de um cabeçalho até o próximo.
     Sem cabeçalhos, quebra por blocos separados por linha em branco. */
  function sections(text) {
    const ls = parse(text);
    const hasHeaders = ls.some((l) => l.t === 'section');
    const out = [];
    let cur = null;
    const push = () => { if (cur && cur.lines.some((l) => l.t !== 'blank')) out.push(cur); cur = null; };
    if (hasHeaders) {
      for (const l of ls) {
        if (l.t === 'section') { push(); cur = { title: l.title, lines: [l] }; }
        else { if (!cur) cur = { title: 'Início', lines: [] }; cur.lines.push(l); }
      }
      push();
    } else {
      for (const l of ls) {
        if (l.t === 'blank') { if (cur) push(); continue; }
        if (!cur) cur = { title: 'Bloco ' + (out.length + 1), lines: [] };
        cur.lines.push(l);
      }
      push();
    }
    return out.map((s, i) => {
      while (s.lines.length && s.lines[s.lines.length - 1].t === 'blank') s.lines.pop();
      const firstText = s.lines.find((l) => l.t === 'lyric' || l.t === 'chord');
      return { idx: i, title: s.title, lines: s.lines.map((l) => l.raw), preview: firstText ? firstText.raw.trim().slice(0, 60) : '' };
    });
  }

  /* Importar do HTML do Cifra Club (ou texto/HTML parecido) */
  function decodeEntities(s) {
    return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  }
  function stripTags(s) { return decodeEntities(s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')); }
  function parseCifraHtml(html) {
    const pre = /<pre[^>]*>([\s\S]*?)<\/pre>/i.exec(html);
    if (!pre) return null;
    const text = stripTags(pre[1]).replace(/\r/g, '').replace(/\s+$/g, '');
    let title = '', artist = '', key = '';
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (h1) title = stripTags(h1[1]).trim();
    const h2 = /<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(html);
    if (h2) artist = stripTags(h2[1]).trim();
    const tt = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    if (tt) {
      const parts = stripTags(tt[1]).split(' - ').map((x) => x.trim());
      if (!title && parts[0]) title = parts[0];
      if (!artist && parts[1] && !/cifra/i.test(parts[1])) artist = parts[1];
    }
    const tom = /id=["']cifra_tom["'][\s\S]*?<a[^>]*>\s*([A-G][#b]?m?)\s*<\/a>/i.exec(html);
    if (tom) key = tom[1];
    return { title, artist, key: key || guessKey(text), text };
  }

  /* Texto copiado da página do Cifra Club com "Selecionar tudo": fica só a cifra. Sem as marcas da página, devolve o texto como veio. */
  const FIM_PAGINA = /^(Composição:.*|Essa informação está errada\?|Informações da música|Revisar composição|Envio por|Colaboração e revisão:?|Todos artistas|Rolagem|Mídia|Opções|compartilhar|mostrar acordes)$/i;
  const ANTES = /^(Violão.*|Guitarra|Teclado|Cavaco.*|Cavaquinho|Ukulele|Baixo|Anúncio)$/i; // Cifras.com.br: instrumento entre o tom e a cifra
  const RITMO = /^(Tempo \d+:.*|Batida .*|\d+ bpm)$/i;
  function limpaCola(bruto, url) {
    const ls = String(bruto || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/\u00a0/g, ' ').replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, ''));
    const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const m = /(?:cifraclub\.com(?:\.br)?|cifras\.com\.br\/cifra)\/([^/?#]+)\/([^/?#]+)/i.exec(url || '');
    const nome = (s) => { if (!s) return ''; const ig = ls.filter((x) => x.trim() && slug(x) === s), l = ig.find((x) => /[A-ZÀ-Ý]/.test(x)) || ig[0]; return l ? l.trim() : s.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' '); };
    const tomRe = /^\s*Tom:\s*([A-G][#b]?m?)\b/;
    const ini = ls.findIndex((l) => tomRe.test(l)); let key = '', de = 0, ate = ls.length, tit = nome(m && m[2]), art = nome(m && m[1]);
    if (!tit && ini > 0) { // sem o link: no celular há uma linha "Artista - Título"; no computador, título e artista vêm logo acima do tom
      const top = ls.slice(0, ini).map((l) => l.trim()).filter(Boolean), par = top.map((l) => l.split(' - ')).find((p) => p.length === 2 && top.includes(p[0]) && top.includes(p[1]));
      if (par) [art, tit] = par;
      else { const u = top.filter((l) => !/^\(.*\)$/.test(l)).slice(-2); if (u.length === 2 && !u.some((l) => isChord(l) || /^\d+$/.test(l))) [tit, art] = u; }
    }
    if (ini >= 0) { key = tomRe.exec(ls[ini])[1]; de = ini + 1; }
    const f = ls.findIndex((l, i) => i >= de && FIM_PAGINA.test(l.trim())); if (f >= 0) ate = f;
    for (let i = ate - 1; i >= de; i--) if (RITMO.test(ls[i].trim())) { de = i + 1; break; }
    while (ate > de && (!ls[ate - 1].trim() || (f >= 0 && ls[ate - 1].trim() === 'Tom'))) ate--;
    while (de < ate && (!ls[de].trim() || (ini >= 0 && ANTES.test(ls[de].trim())))) de++;
    const text = ls.slice(de, ate).join('\n');
    return { title: tit, artist: art, key: key || guessKey(text), text, pagina: ini >= 0 || f >= 0, temAcorde: ls.slice(de, ate).some(isChordLine) };
  }

  /* Arruma qualquer cifra colada (WhatsApp, Word, e-mail, outro app): tira caracteres invisíveis, converte o formato com acorde no meio da letra
     ("[Am]Letra", ChordPro) para acorde em cima da letra, põe os títulos de seção entre colchetes e reconhece "Título - Artista" na primeira linha. */
  function chordProLinha(raw) {
    if (!/\[[^\]]+\]/.test(raw)) return null;
    let letra = '', acordes = '', pos = 0, achou = false, m; const re = /\[([^\]\s]+)\]/g;
    while ((m = re.exec(raw))) {
      if (!isChord(m[1])) continue;
      achou = true; letra += raw.slice(pos, m.index); pos = m.index + m[0].length;
      const col = Math.max(letra.length, acordes.length ? acordes.length + 1 : 0);
      acordes += ' '.repeat(col - acordes.length) + m[1];
      if (letra.length < col) letra += ' '.repeat(col - letra.length); // acordes colados: abre espaço na letra para não sobrepor
    }
    if (!achou) return null;
    letra += raw.slice(pos);
    return /\S/.test(letra) ? [acordes, letra.replace(/\s+$/, '')] : [acordes];
  }
  function organizaCola(bruto) {
    const fez = [];
    let ls = String(bruto || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/\u00a0/g, ' ').replace(/\r/g, '').replace(/\t/g, '    ').split('\n').map((l) => l.replace(/\s+$/, ''));
    if (ls.some((l) => /\[[^\]\s]+\]/.test(l) && chordProLinha(l))) { ls = ls.flatMap((l) => chordProLinha(l) || [l]); fez.push('acordes no meio da letra passaram para cima dela'); }
    let heads = 0; ls = ls.map((l) => { if (l.trim() && !/^\s*\[/.test(l) && SECTION_RE.test(l) && !isChordLine(l)) { heads++; return '[' + l.trim().replace(/:$/, '').trim() + ']'; } return l; });
    if (heads) fez.push(heads + (heads === 1 ? ' título de seção ganhou' : ' títulos de seção ganharam') + ' colchetes');
    let titulo = '', artista = '';
    const i0 = ls.findIndex((l) => l.trim());
    if (i0 >= 0) {
      const m = /^(.{2,60}?)\s+[-–—]\s+(.{2,60})$/.exec(ls[i0].trim()), prox = ls.slice(i0 + 1).find((l) => l.trim());
      if (m && !isChordLine(ls[i0]) && !/^\[/.test(ls[i0]) && prox !== undefined && (/^\[/.test(prox.trim()) || isChordLine(prox))) { titulo = m[1].trim(); artista = m[2].trim(); ls.splice(i0, 1); fez.push('título e artista lidos da primeira linha'); }
    }
    const antes = ls.length, out = [];
    for (const l of ls) { if (!l.trim() && (!out.length || !out[out.length - 1].trim())) continue; out.push(l); }
    while (out.length && !out[out.length - 1].trim()) out.pop();
    if (antes - out.length > 2) fez.push('linhas em branco sobrando foram tiradas');
    const text = out.join('\n');
    return { text, title: titulo, artist: artista, key: guessKey(text), temAcorde: out.some(isChordLine), fez };
  }

  /* ---------- Diagramas de violão ---------- */
  const OPEN = {
    C: 'x32010', D: 'xx0232', G: '320003', Dm: 'xx0231', D7: 'xx0212', Dmaj7: 'xx0222', Cmaj7: 'x32000', C7: 'x32310',
    G7: '320001', B7: 'x21202', Dm7: 'xx0211', Em: '022000', E: '022100', Am: 'x02210', A: 'x02220', E7: '020100', A7: 'x02020',
    Em7: '022030', Am7: 'x02010', Emaj7: '021100', Amaj7: 'x02120', Gmaj7: '320002', Fmaj7: 'xx3210', F: '133211',
  };
  const E_SHAPES = { '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, 2, 1, 1, 0, 0], sus4: [0, 2, 2, 2, 0, 0], sus2: [0, 2, 4, 4, 0, 0] };
  const A_SHAPES = { '': [-1, 0, 2, 2, 2, 0], m: [-1, 0, 2, 2, 1, 0], 7: [-1, 0, 2, 0, 2, 0], m7: [-1, 0, 2, 0, 1, 0], maj7: [-1, 0, 2, 1, 2, 0], sus4: [-1, 0, 2, 2, 3, 0], sus2: [-1, 0, 2, 2, 0, 0] };

  function quality(suffix) {
    const s = suffix.replace(/\([^)]*\)/g, '');
    if (/^(m|min)(?!aj)/.test(s)) return /(7|9|11|13)/.test(s) && !/maj/.test(s) ? 'm7' : 'm';
    if (/maj7|M7|maj9|M9/.test(s)) return 'maj7';
    if (/sus2/.test(s)) return 'sus2';
    if (/sus/.test(s)) return 'sus4';
    if (/(^|[^a-z])(7|9|11|13)/.test(s) && !/add/.test(s)) return '7';
    return '';
  }
  /* Retorna {frets:[6], base, approx} onde frets[i] = -1 mudo, 0 solta, n casa absoluta */
  function diagram(tok) {
    const c = matchChord(tok);
    if (!c) return null;
    const q = quality(c.suffix);
    const approx = !(c.suffix === q || (c.suffix === 'min' && q === 'm'));
    const name = c.root + q;
    const r = IDX[c.root];
    const spelled = spell(r, c.root.includes('b'));
    const open = OPEN[SHARP[r] + q] || OPEN[FLAT[r] + q];
    if (open && !(q === '' && r === 5 && false)) {
      return { frets: open.split('').map((x) => (x === 'x' ? -1 : +x)), approx, name: spelled + q };
    }
    const fe = (r - 4 + 12) % 12, fa = (r - 9 + 12) % 12;
    const useE = fe <= fa || !A_SHAPES[q];
    const f = useE ? fe : fa;
    const shape = (useE ? E_SHAPES : A_SHAPES)[q] || (useE ? E_SHAPES[''] : A_SHAPES['']);
    if (!shape) return null;
    return { frets: shape.map((x) => (x < 0 ? -1 : x + f)), approx, name: spelled + q, barre: f > 0 ? f : 0 };
  }

  return { SHARP, FLAT, IDX, matchChord, isChord, tokens, isChordLine, parse, transposeChord, simplifyChord, mapChordLine,
    guessKey, stripTabs, transposeKey, preferFlatFor, transposeText, sections, parseCifraHtml, limpaCola, organizaCola, stripTags, diagram, spell };
});
