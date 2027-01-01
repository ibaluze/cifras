/* Sincronização com o servidor da banda. Banda (sem login): baixa e envia só o que criou. Administrador (com login): baixa e envia o que mudou. */
(function (raiz) {
  'use strict';
  // texto estável (o banco reordena as chaves do JSON) + hash curto, para saber o que mudou
  const estavel = (v) => (Array.isArray(v) ? '[' + v.map((x) => estavel(x === undefined ? null : x)).join(',') + ']'
    : v && typeof v === 'object' ? '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + estavel(v[k])).join(',') + '}' : JSON.stringify(v));
  function hash(o) {
    const s = estavel(o); let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  const SES = 'cifras.sessao', PAG = 500;

  // o: { cfg, db(), gravar(), mudou(ids), estado(txt), cofre(), login() }
  // cofre: { ler(), gravar(txt) } do app nativo, gravado na hora. O localStorage sozinho atrasa: se o app fecha logo depois
  // (atualização), volta uma chave de login antiga, o servidor recusa e o administrador cai. null = nunca usado, '' = saiu.
  function criaNuvem(o) {
    const { url, chave } = o.cfg; let rodando = null, timer = 0, ses = null;
    try { ses = JSON.parse(localStorage.getItem(SES)); } catch (e) { /* sem sessão */ }
    const noCofre = async (t) => { const c = o.cofre && o.cofre(); if (c) try { await c.gravar(t); } catch (e) { /* fica o localStorage */ } };
    const guarda = (s) => { ses = s; if (s) localStorage.setItem(SES, JSON.stringify(s)); else localStorage.removeItem(SES); return noCofre(s ? JSON.stringify(s) : ''); };
    const pronto = (async () => {
      const c = o.cofre && o.cofre(); if (!c) return;
      let t = null; try { t = await c.ler(); } catch (e) { return; }
      const antes = !!ses; let g = null; try { g = t ? JSON.parse(t) : null; } catch (e) { t = null; }
      if (t === '') { ses = null; localStorage.removeItem(SES); }
      else if (g && g.rt && (!ses || g.exp >= ses.exp)) { ses = g; localStorage.setItem(SES, JSON.stringify(g)); }
      else if (ses) await noCofre(JSON.stringify(ses));
      if (antes !== !!ses && o.login) o.login();
    })();
    // só estas respostas querem dizer "login inválido"; qualquer outra (wi-fi com tela de acesso, servidor fora) não desloga
    const VENCEU = /^(refresh_token_not_found|refresh_token_already_used|session_not_found|session_expired|user_not_found|user_banned|bad_jwt)$/;
    const st = { msg: 'Ainda não sincronizado', erro: false };
    const diz = (m, erro = false) => { st.msg = m; st.erro = erro; if (o.estado) o.estado(st); };
    const reg = () => { const d = o.db(); d.sync = d.sync || { cursor: '', ult: {} }; return d.sync; };

    async function req(cam, op = {}, token) {
      let r;
      try { r = await fetch(url + cam, { ...op, cache: 'no-store', headers: { apikey: chave, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(op.headers || {}) } }); }
      catch (e) { const x = new Error('Sem conexão com o servidor'); x.rede = true; throw x; }
      const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* não é JSON */ }
      if (!r.ok) {
        const c = j && (j.error_code || j.code);
        const x = new Error(c === 'PGRST205' || c === 'PGRST202' ? 'O banco ainda não foi criado (falta rodar o script no Supabase)' : (j && (j.msg || j.message || j.error_description)) || 'Erro ' + r.status);
        x.status = r.status; x.code = c; throw x;
      }
      return j;
    }
    const sessao = (j, email) => ({ at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: email || (j.user && j.user.email) || '' });
    async function token() {
      if (!ses) return null;
      if (ses.exp - Date.now() > 60000) return ses.at;
      try { await guarda(sessao(await req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: ses.rt }) }), ses.email)); return ses.at; }
      catch (e) { if (VENCEU.test(e.code || '')) { await guarda(null); throw new Error('Seu login venceu: entre de novo nos Ajustes'); } throw e; }
    }
    async function entrar(email, senha) {
      await pronto; let j;
      try { j = await req('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password: senha }) }); }
      catch (e) {
        if (e.code === 'invalid_credentials') throw new Error('E-mail ou senha incorretos.');
        if (e.code === 'email_not_confirmed') throw new Error('Falta confirmar o e-mail desse usuário no Supabase.');
        throw e;
      }
      if (await req('/rest/v1/rpc/sou_admin', { method: 'POST', body: '{}' }, j.access_token) !== true) throw new Error('Esse usuário não é o administrador da banda.');
      await guarda(sessao(j, email));
    }

    const locais = () => { const d = o.db(); return [...d.songs.map((x) => [x, x.kind === 'medley' ? 'medley' : 'song']), ...d.sets.map((x) => [x, 'set'])]; };
    function mudancas() {
      const ult = reg().ult, vistos = new Set(), up = [];
      for (const [x, tipo] of locais()) { vistos.add(x.id); const h = hash(x); if (ult[x.id] !== h) up.push({ h, linha: { id: x.id, tipo, dados: JSON.parse(JSON.stringify(x)), apagado: false } }); }
      for (const id of Object.keys(ult)) if (!vistos.has(id)) up.push({ h: null, linha: { id, tipo: 'song', apagado: true } });
      return up;
    }
    async function baixar(completo) {
      const s = reg(); let pos = 0; const linhas = [];
      const desde = completo ? '' : s.cursor;
      for (;;) {
        const l = await req('/rest/v1/itens?select=id,tipo,dados,apagado,atualizado&order=atualizado.asc,id.asc&limit=' + PAG + '&offset=' + pos + (desde ? '&atualizado=gt.' + encodeURIComponent(desde) : ''));
        linhas.push(...l); if (l.length < PAG) break; pos += PAG;
      }
      const d = o.db(), ids = [];
      for (const r of linhas) {
        const lista = r.tipo === 'set' ? d.sets : d.songs, i = lista.findIndex((x) => x.id === r.id), local = i >= 0 ? lista[i] : null;
        // administrador: o que foi mudado aqui e ainda não subiu vale mais que o do servidor
        // apagado para sempre (sem conteúdo) vale em todo lugar, até sobre edição pendente
        if (ses && !(r.apagado && !Object.keys(r.dados || {}).length) && (local ? s.ult[r.id] !== hash(local) : !!s.ult[r.id])) { if (local && !r.apagado && hash(local) === hash(r.dados)) s.ult[r.id] = hash(local); continue; }
        if (r.apagado) { if (local) { lista.splice(i, 1); ids.push(r.id); } delete s.ult[r.id]; continue; }
        const h = hash(r.dados);
        if (!local) { lista.push(r.dados); ids.push(r.id); }
        else if (hash(local) !== h) { for (const k of Object.keys(local)) delete local[k]; Object.assign(local, r.dados); ids.push(r.id); } // no lugar: a tela aberta continua valendo
        s.ult[r.id] = h;
      }
      if (linhas.length) s.cursor = linhas[linhas.length - 1].atualizado;
      if (linhas.length) o.gravar(); return ids;
    }
    // tira também o conteúdo do servidor; sobra só o código do item, para os outros aparelhos saberem que saiu
    function apagaDeVez(id) { const s = reg(); (s.limpar = s.limpar || {})[id] = 1; }
    async function enviar() {
      const up = mudancas(), s = reg(), limpar = s.limpar || {};
      for (const [apagado, vez] of [[false, false], [true, false], [true, true]]) {
        const g = up.filter((u) => u.linha.apagado === apagado && (!apagado || !!limpar[u.linha.id] === vez));
        for (let i = 0; i < g.length; i += 50) {
          const p = g.slice(i, i + 50), t = await token();
          if (apagado) await req('/rest/v1/itens?id=in.(' + p.map((u) => encodeURIComponent('"' + u.linha.id + '"')).join(',') + ')', { method: 'PATCH', body: vez ? '{"apagado":true,"dados":{}}' : '{"apagado":true}', headers: { Prefer: 'return=minimal' } }, t);
          else await req('/rest/v1/itens', { method: 'POST', body: JSON.stringify(p.map((u) => u.linha)), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } }, t);
          p.forEach((u) => { if (apagado) { delete s.ult[u.linha.id]; delete limpar[u.linha.id]; } else s.ult[u.linha.id] = u.h; }); o.gravar();
        }
      }
      delete s.novos; return up.length;
    }
    // Banda: o que a pessoa criou espera aqui até chegar ao servidor. Só cria; se o código já existir lá, o servidor ignora.
    const fila = () => Object.keys(reg().novos || {});
    function novo(id) { const s = reg(); (s.novos = s.novos || {})[id] = 1; }
    async function enviarNovos() {
      const s = reg(); let n = 0, erro = null;
      const meus = locais().filter(([x]) => s.novos && s.novos[x.id]), vivos = new Set(meus.map(([x]) => x.id));
      for (const id of fila()) if (!vivos.has(id)) delete s.novos[id];
      for (const [x, tipo] of meus) {
        const dados = JSON.parse(JSON.stringify(x));
        try { await req('/rest/v1/itens', { method: 'POST', body: JSON.stringify({ id: x.id, tipo, dados }), headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' } }); } catch (e) { erro = e; if (e.rede) break; continue; }
        delete s.novos[x.id]; s.ult[x.id] = hash(dados); n++; o.gravar();
      }
      if (erro) throw erro.rede ? erro : new Error('Não consegui enviar o que você criou: ' + erro.message);
      return n;
    }
    // quieto: a busca automática não pisca "Sincronizando…" na tela
    function sincroniza(completo, quieto) {
      if (rodando) return rodando;
      clearTimeout(timer);
      rodando = (async () => {
        await pronto; if (!quieto) diz('Sincronizando…');
        try {
          const ids = await baixar(completo); const n = ses ? await enviar() : await enviarNovos();
          diz('Sincronizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
          if (ids.length && o.mudou) o.mudou(ids);
          return { ok: true, baixados: ids.length, enviados: n };
        } catch (e) { diz(e.message, true); return { ok: false, erro: e.message }; }
      })().finally(() => { rodando = null; if (!st.erro && (ses ? mudancas().length : fila().length)) agenda(); });
      return rodando;
    }
    function agenda(ms = 1500) { if (!ses && !fila().length) return; clearTimeout(timer); timer = setTimeout(() => sincroniza(), ms); }
    return { admin: () => !!ses, email: () => (ses ? ses.email : ''), st, entrar, sair: () => guarda(null), sincroniza, agenda, novo, apagaDeVez, pronto, pendentes: () => (ses ? mudancas().length : fila().length) };
  }
  raiz.criaNuvem = criaNuvem;
})(window);
