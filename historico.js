/* Histórico de uso, sugestões para o repertório e detector de músicas repetidas.
   Só lógica, sem tela: funciona no navegador (window.Historico) e no Node (testes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./chords.js'));
  else root.Historico = factory(root.Chords);
})(typeof self !== 'undefined' ? self : this, function (C) {
  const DIA = 86400000;
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /* "15/12/2026" ou "15/12/26" -> Date à meia-noite local; vazio se não for data de verdade */
  function parseData(txt) {
    const m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(String(txt || '')); if (!m) return null;
    const a = +m[3] < 100 ? 2000 + +m[3] : +m[3], d = new Date(a, +m[2] - 1, +m[1]);
    return d.getFullYear() === a && d.getMonth() === +m[2] - 1 && d.getDate() === +m[1] ? d : null;
  }
  /* A data do culto vale mais no nome ("Repertório Domingo 20/12/2026") do que no campo "data", que é o dia em que o repertório foi criado. */
  function dataDoSet(set) { return parseData(set && set.name) || parseData(set && set.date); }
  /* Repertório de hoje: só pela data escrita no nome, com ou sem ano ("Culto Virada 31/12"). O campo "data" é o dia da criação e marcaria listas à toa. */
  function ehDoDia(nome, hoje) {
    const h = dia0(hoje || new Date()), d = parseData(nome); if (d) return +d === +h;
    const m = /(?:^|[^\d\/])(\d{1,2})\/(\d{1,2})(?![\d\/])/.exec(String(nome || '')); return !!m && +m[1] === h.getDate() && +m[2] === h.getMonth() + 1;
  }
  const dia0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const fmt = (d) => d ? String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear() : '';
  const diasEntre = (a, b) => Math.round((dia0(b) - dia0(a)) / DIA);

  function quando(dias) {
    if (dias <= 0) return 'hoje';
    if (dias === 1) return 'ontem';
    if (dias < 14) return 'há ' + dias + ' dias';
    if (dias < 60) return 'há ' + Math.round(dias / 7) + ' semanas';
    if (dias < 365) { const m = Math.round(dias / 30); return 'há ' + m + (m === 1 ? ' mês' : ' meses'); }
    const a = Math.round(dias / 365); return 'há ' + a + (a === 1 ? ' ano' : ' anos');
  }

  /* Cultos já realizados (data <= hoje) e agendados (data > hoje), do mais antigo para o mais novo. Repertório sem data não entra. */
  function cultos(sets, hoje) {
    const h = dia0(hoje || new Date());
    const l = (sets || []).map((s) => ({ set: s, data: dataDoSet(s) })).filter((x) => x.data && Array.isArray(x.set.items));
    l.sort((a, b) => a.data - b.data);
    return { feitos: l.filter((x) => x.data <= h), agendados: l.filter((x) => x.data > h), hoje: h };
  }

  /* Uso de cada música: quantas vezes, última vez, datas e próximo culto em que aparece. */
  function analisa(sets, hoje) {
    const { feitos, agendados, hoje: h } = cultos(sets, hoje), uso = new Map();
    const pega = (id) => { if (!uso.has(id)) uso.set(id, { vezes: 0, datas: [], ultima: null, proxima: null }); return uso.get(id); };
    for (const c of feitos) for (const id of new Set(c.set.items.map((i) => i.songId))) { const u = pega(id); u.vezes++; u.datas.push(c.data); u.ultima = c.data; }
    for (const c of agendados) for (const id of new Set(c.set.items.map((i) => i.songId))) { const u = pega(id); if (!u.proxima) u.proxima = c.data; }
    return { uso, feitos, agendados, hoje: h, de: (id) => uso.get(id) || { vezes: 0, datas: [], ultima: null, proxima: null } };
  }

  /* Frase curta para a tela da música. */
  function resumo(an, id) {
    const u = an.de(id), p = [];
    if (u.ultima) p.push('Última vez no culto: ' + fmt(u.ultima) + ' (' + quando(diasEntre(u.ultima, an.hoje)) + ')'); else p.push('Ainda não apareceu em repertório de culto');
    if (u.vezes) p.push('tocada ' + u.vezes + (u.vezes === 1 ? ' vez' : ' vezes'));
    if (u.proxima) p.push('já está no repertório de ' + fmt(u.proxima));
    return p.join(' · ');
  }

  /* Sugestões. Medleys ficam de fora: são montagens, não repertório fixo. */
  function sugestoes(an, songs, opt) {
    const o = { semanas: 6, limite: 8, ...(opt || {}) }, mus = (songs || []).filter((s) => s.kind !== 'medley');
    const cooldown = o.semanas * 7;
    const descansadas = mus.map((s) => ({ song: s, u: an.de(s.id) })).filter((x) => x.u.ultima && !x.u.proxima && diasEntre(x.u.ultima, an.hoje) >= cooldown)
      .map((x) => ({ song: x.song, dias: diasEntre(x.u.ultima, an.hoje), vezes: x.u.vezes })).sort((a, b) => b.dias - a.dias).slice(0, o.limite);
    const nuncaTocadas = mus.filter((s) => !an.de(s.id).vezes && !an.de(s.id).proxima).slice(0, o.limite);
    const maisTocadas = mus.map((s) => ({ song: s, vezes: an.de(s.id).vezes })).filter((x) => x.vezes > 0).sort((a, b) => b.vezes - a.vezes || a.song.title.localeCompare(b.song.title, 'pt-BR')).slice(0, 5);
    return { descansadas, nuncaTocadas, maisTocadas };
  }

  /* Alertas para um repertório: músicas que já estavam no culto anterior (e no anterior a ele). */
  function repetidasDoSet(sets, set, hoje) {
    const { feitos, agendados } = cultos(sets, hoje), todos = feitos.concat(agendados), i = todos.findIndex((x) => x.set === set || x.set.id === set.id);
    if (i < 1) return [];
    const ant = todos[i - 1], ant2 = i > 1 ? todos[i - 2] : null, ids = new Set(ant.set.items.map((x) => x.songId)), ids2 = ant2 ? new Set(ant2.set.items.map((x) => x.songId)) : new Set();
    return [...new Set(set.items.map((x) => x.songId))].filter((id) => ids.has(id)).map((id) => ({ songId: id, anterior: ant.data, seguidas: ids2.has(id) ? 3 : 2 }));
  }

  /* ---------- músicas repetidas ---------- */
  const tituloNorm = (t) => semAcento(t).replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const artistaNorm = (a) => semAcento(a).replace(/[^a-z0-9]+/g, ' ').trim();
  const partesTitulo = (t) => semAcento(t).split(/\s[\/+&]\s|\s\+\s/).map(tituloNorm).filter((x) => x.length > 2);
  function palavrasLetra(texto) {
    const out = []; for (const l of C.parse(texto)) if (l.t === 'lyric') out.push(...semAcento(l.raw).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean));
    const g = new Set(); for (let i = 0; i + 2 < out.length; i++) g.add(out[i] + ' ' + out[i + 1] + ' ' + out[i + 2]); return g;
  }
  function parecido(a, b) { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / Math.min(a.size, b.size); }

  /* Devolve grupos [{ songs:[...], motivos:['titulo'|'letra'|'parte'] }]. Medleys nunca entram. */
  function duplicatas(songs, opt) {
    const o = { letra: 0.85, ...(opt || {}) }, mus = (songs || []).filter((s) => s.kind !== 'medley'), pai = mus.map((_, i) => i), motivos = new Map();
    const raiz = (i) => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
    const pares = [], junta = (i, j, m) => { pares.push([i, j, m]); const a = raiz(i), b = raiz(j); if (a !== b) pai[b] = a; };
    const info = mus.map((s) => ({ t: tituloNorm(s.title), a: artistaNorm(s.artist), partes: partesTitulo(s.title), g: null }));
    for (let i = 0; i < mus.length; i++) for (let j = i + 1; j < mus.length; j++) {
      const x = info[i], y = info[j], mesmoArtista = !x.a || !y.a || x.a === y.a;
      if (x.t && x.t === y.t && mesmoArtista) { junta(i, j, 'titulo'); continue; }
      if (mesmoArtista && ((x.partes.length > 1 && x.partes.includes(y.t)) || (y.partes.length > 1 && y.partes.includes(x.t)))) { junta(i, j, 'parte'); continue; }
      x.g = x.g || palavrasLetra(mus[i].text); y.g = y.g || palavrasLetra(mus[j].text);
      if (Math.min(x.g.size, y.g.size) >= 12 && parecido(x.g, y.g) >= o.letra) junta(i, j, 'letra');
    }
    for (const [i, , m] of pares) { const r = raiz(i); (motivos.get(r) || motivos.set(r, new Set()).get(r)).add(m); }
    const grupos = new Map();
    mus.forEach((s, i) => { const r = raiz(i); (grupos.get(r) || grupos.set(r, []).get(r)).push(s); });
    return [...grupos.entries()].filter(([, l]) => l.length > 1).map(([r, l]) => ({ songs: l.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')), motivos: [...(motivos.get(r) || [])] }))
      .sort((a, b) => a.songs[0].title.localeCompare(b.songs[0].title, 'pt-BR'));
  }
  const MOTIVO = { titulo: 'mesmo título', parte: 'título dentro de outro', letra: 'letra quase igual' };

  return { parseData, dataDoSet, ehDoDia, fmt, diasEntre, quando, cultos, analisa, resumo, sugestoes, repetidasDoSet, duplicatas, MOTIVO };
});
