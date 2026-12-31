// Camada de dados. Com Supabase configurado (config.js), fala com o banco;
// sem ele, roda em "modo teste" e guarda tudo neste aparelho.
const Backend = (() => {
  const cfg = window.CONFIG || {};
  const online = !!(cfg.supabaseUrl && cfg.supabaseKey);
  let sb = null;

  // Online, o progresso e a fila de respostas ficam guardados POR ALUNO ("rev_prog:<id>"): assim, quem
  // entra depois no mesmo aparelho não herda os dados do anterior. Sem ninguém logado, não lê nem grava.
  let dono = null;
  const DO_ALUNO = ['rev_prog', 'rev_fila'];
  const chave = k => !online || !DO_ALUNO.includes(k) ? k : dono ? `${k}:${dono}` : null;
  const ler = (k, d) => { try { const c = chave(k), v = c && JSON.parse(localStorage.getItem(c)); return v ?? d; } catch { return d; } };
  const gravar = (k, v) => { try { const c = chave(k); if (c) localStorage.setItem(c, JSON.stringify(v)); } catch {} };

  // Dados guardados antes dessa separação: vão para quem já estava logado neste aparelho. Sem ninguém
  // logado não dá para saber de quem são: ficam à parte (":sem-dono") e não entram na conta de ninguém.
  async function separarDadosAntigos() {
    if (!DO_ALUNO.some(k => localStorage.getItem(k) !== null)) return;
    let id = null;
    try { id = (await sb.auth.getSession()).data.session?.user?.id; } catch {}
    // sem internet a sessão vencida não volta, mas o aluno continua anotado no aparelho
    if (!id) try { id = JSON.parse(localStorage.getItem(`sb-${new URL(cfg.supabaseUrl).hostname.split('.')[0]}-auth-token`))?.user?.id; } catch {}
    for (const k of DO_ALUNO) {
      const v = localStorage.getItem(k); if (v === null) continue;
      const nova = `${k}:${id || 'sem-dono'}`;
      if (localStorage.getItem(nova) === null) localStorage.setItem(nova, v);
      localStorage.removeItem(k);
    }
  }

  async function iniciar() {
    if (!online) return;
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    try { await separarDadosAntigos(); } catch {}
  }

  async function usuario() {
    if (!online) return ler('rev_teste_user', null);
    const { data } = await sb.auth.getSession();
    const u = data.session?.user;
    dono = u?.id || null;
    return u ? { id: u.id, email: u.email, temSenha: !!u.user_metadata?.tem_senha } : null;
  }

  async function entrarComSenha(email, senha) {
    if (!online) { gravar('rev_teste_user', { id: 'teste', email, temSenha: true }); return { ok: true }; }
    const { error } = await sb.auth.signInWithPassword({ email, password: senha });
    if (!error) return { ok: true };
    if (/invalid login|credentials/i.test(error.message))
      return { ok: false, erro: 'E-mail ou senha errados. Se é seu primeiro acesso ou você esqueceu a senha, toque em "Primeiro acesso / esqueci a senha".' };
    return { ok: false, erro: traduzir(error.message) };
  }

  // Depois de entrar pelo código: cria (ou troca) a senha deste aluno.
  async function criarSenha(senha) {
    if (!online) { const u = ler('rev_teste_user', {}); gravar('rev_teste_user', { ...u, temSenha: true }); return { ok: true }; }
    const { error } = await sb.auth.updateUser({ password: senha, data: { tem_senha: true } });
    if (!error) return { ok: true };
    if (/should be different|same/i.test(error.message)) {
      await sb.auth.updateUser({ data: { tem_senha: true } });
      return { ok: true };
    }
    if (/at least|short|weak/i.test(error.message)) return { ok: false, erro: 'Senha fraca: use pelo menos 6 caracteres.' };
    return { ok: false, erro: traduzir(error.message) };
  }

  async function pedirCodigo(email) {
    if (!online) return { ok: true };
    // emailRedirectTo: se o e-mail vier com link em vez de código, o link também entra no app
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
    return error ? { ok: false, erro: traduzir(error.message) } : { ok: true };
  }

  async function confirmarCodigo(email, codigo) {
    if (!online) { gravar('rev_teste_user', { id: 'teste', email }); return { ok: true }; }
    const { error } = await sb.auth.verifyOtp({ email, token: codigo, type: 'email' });
    return error ? { ok: false, erro: traduzir(error.message) } : { ok: true };
  }

  async function sair() {
    if (online) {
      // manda o que ainda não subiu (no máximo 3 s de espera); se não der, fica guardado para este aluno
      await Promise.race([Promise.all([enviarProgresso(), enviarFila()]), new Promise(r => setTimeout(r, 3000))]);
      dono = null;
      await sb.auth.signOut();
    }
    try { localStorage.removeItem('rev_teste_user'); } catch {}
  }

  // 'professor' | 'aluno' | 'bloqueado'
  // Modo teste no PC: ?modos=enem,concurso simula um aluno com esses modos (?modos= vazio = bloqueado). Sem isso, professor.
  const MODOS = ['base', 'enem', 'concurso'];
  const simulados = () => {
    const q = new URLSearchParams(location.search).get('modos');
    if (q === null) return null;
    const l = MODOS.filter(m => q.split(',').includes(m));
    return l.length && !l.includes('base') ? ['base', ...l] : l;
  };
  async function acesso() {
    if (!online) return !simulados() ? 'professor' : simulados().length ? 'aluno' : 'bloqueado';
    const { data, error } = await sb.rpc('meu_acesso');
    if (error) throw error;
    return data;
  }

  // Modos ativos de quem está logado: 'base', 'enem', 'concurso'. Quem barra o conteúdo é o banco; isto só monta as telas.
  async function modos() {
    if (!online) return simulados() || MODOS;
    const { data, error } = await sb.rpc('meus_modos');
    if (error) throw error;
    return data || [];
  }

  // ---------- conteúdo das aulas ----------
  const PLANO_ENEM = 'Plano ENEM';
  // Online, o conteúdo fica no banco e só quem tem acesso lê (os arquivos de dados/ não são publicados).
  // No modo teste (e no PC do professor), vem dos arquivos de dados/.
  // O Plano ENEM (bloco 'Plano ENEM') fica fora da trilha normal; só o painel pede junto (comEnem).
  async function carregarIndice({ comEnem = false } = {}) {
    if (!online) {
      const i = await (await fetch('dados/indice.json')).json(), meus = await modos();
      // conteúdo novo ainda em teste: só aparece no PC; nem o painel nem publicar_aulas.py enviam
      const rasc = await fetch('dados/rascunho.json').then(r => r.ok ? r.json() : null).catch(() => null);
      if (rasc && !comEnem) i.blocos = [...rasc.blocos, ...i.blocos];
      return { ...i, blocos: i.blocos.filter(b => meus.includes(b.modo)) };
    }
    const { data, error } = await sb.from('conteudo').select('aula, ordem, bloco, modo, titulo').order('ordem');
    if (error) throw error;
    const blocos = [];
    for (const r of data) {
      if (r.bloco === PLANO_ENEM && !comEnem) continue;
      let b = blocos.find(x => x.nome === r.bloco);
      if (!b) blocos.push(b = { nome: r.bloco, modo: r.modo, aulas: [] });
      b.aulas.push({ aula: r.aula, titulo: r.titulo });
    }
    return { blocos };
  }
  async function carregarAula(num, indice) {
    if (!online) {
      const a = indice.blocos.flatMap(b => b.aulas).find(x => x.aula === num);
      return (await fetch('dados/' + a.arquivo)).json();
    }
    const { data, error } = await sb.from('conteudo').select('dados').eq('aula', num).single();
    if (error) throw error;
    return data.dados;
  }
  // Professor: lê os arquivos de dados/ deste PC e grava no banco.
  async function enviarConteudo(aviso) {
    const indice = await (await fetch('dados/indice.json', { cache: 'reload' })).json();
    const linhas = []; let ordem = 0;
    for (const b of indice.blocos) for (const a of b.aulas) {
      if (!MODOS.includes(b.modo)) throw new Error(`o bloco "${b.nome}" está sem modo no indice.json`);
      const dados = await (await fetch('dados/' + a.arquivo, { cache: 'reload' })).json();
      linhas.push({ aula: a.aula, ordem: ++ordem, bloco: b.nome, modo: b.modo, titulo: a.titulo, dados, atualizado_em: new Date().toISOString() });
      aviso && aviso(`Lendo aula ${a.aula}…`);
    }
    const { error } = await sb.from('conteudo').upsert(linhas, { onConflict: 'aula' });
    if (error) throw error;
    // tira do banco as aulas que saíram do índice
    // (o Plano ENEM não está no indice.json: é enviado pelo publicar_aulas.py e não sai daqui)
    const { data } = await sb.from('conteudo').select('aula, bloco');
    const sobra = (data || []).filter(r => r.bloco !== PLANO_ENEM).map(r => r.aula).filter(x => !linhas.some(l => l.aula === x));
    if (sobra.length) await sb.from('conteudo').delete().in('aula', sobra);
    return linhas.length;
  }

  // ---------- respostas (o que alimenta o painel) ----------
  const FILA = 'rev_fila';
  function registrar(ev) {
    const r = { ...ev, criado_em: new Date().toISOString() };
    if (!online) { const log = ler('rev_log', []); log.push(r); gravar('rev_log', log.slice(-5000)); return; }
    const fila = ler(FILA, []); fila.push(r); gravar(FILA, fila);
    enviarFila();
  }
  let enviando = false;
  async function enviarFila() {
    if (!online || enviando || !dono) return;
    const de = dono;
    const fila = ler(FILA, []);
    if (!fila.length) return;
    enviando = true;
    try {
      const lote = fila.slice(0, 200);
      const { error } = await sb.from('respostas').insert(lote.map(r => ({
        item: r.item, tipo: r.tipo, aula: r.aula, topico: r.topico, acertou: r.acertou, ms: r.ms, criado_em: r.criado_em
      })));
      if (!error && dono === de) { gravar(FILA, ler(FILA, []).slice(lote.length)); }
    } catch {} finally { enviando = false; }
    if (ler(FILA, []).length && navigator.onLine) setTimeout(enviarFila, 3000);
  }
  window.addEventListener('online', enviarFila);

  // ---------- progresso do aluno (caixas de revisão, XP, sequência) ----------
  async function carregarProgresso() {
    const local = ler('rev_prog', null);
    if (!online) return local;
    try {
      const { data } = await sb.from('progresso').select('dados, atualizado_em').maybeSingle();
      if (data && (!local || new Date(data.atualizado_em) > new Date(local.atualizado_em || 0))) return data.dados;
    } catch {}
    return local;
  }
  let timer = null, porEnviar = null;
  async function enviarProgresso() {
    clearTimeout(timer);
    const p = porEnviar; porEnviar = null;
    if (!p || !dono) return;
    try { await sb.from('progresso').upsert({ dados: p, atualizado_em: p.atualizado_em }); } catch {}
  }
  function salvarProgresso(p) {
    p.atualizado_em = new Date().toISOString();
    gravar('rev_prog', p);
    if (!online) return;
    clearTimeout(timer);
    porEnviar = p;
    timer = setTimeout(enviarProgresso, 1500);
  }

  // ---------- painel do professor ----------
  async function painelItens(dias) {
    if (!online) {
      const desde = dias ? Date.now() - dias * 864e5 : 0;
      const m = new Map();
      for (const r of ler('rev_log', [])) {
        if (new Date(r.criado_em).getTime() < desde) continue;
        const k = r.item;
        const o = m.get(k) || { item: r.item, tipo: r.tipo, aula: r.aula, topico: r.topico, tentativas: 0, erros: 0, alunos: 1 };
        o.tentativas++; if (!r.acertou) o.erros++;
        m.set(k, o);
      }
      return [...m.values()];
    }
    const { data, error } = await sb.rpc('painel_itens', { dias: dias || 36500 });
    if (error) throw error;
    return data.map(r => ({ ...r, tentativas: +r.tentativas, erros: +r.erros, alunos: +r.alunos }));
  }
  async function painelGeral(dias) {
    if (!online) {
      const itens = await painelItens(dias);
      const t = itens.reduce((s, i) => s + i.tentativas, 0), e = itens.reduce((s, i) => s + i.erros, 0);
      return { alunos: t ? 1 : 0, respostas: t, acertos: t - e };
    }
    const { data, error } = await sb.rpc('painel_geral', { dias: dias || 36500 });
    if (error) throw error;
    const r = data[0] || {};
    return { alunos: +r.alunos || 0, respostas: +r.respostas || 0, acertos: +r.acertos || 0 };
  }
  // Um acesso por linha: { email, modo, criado_em, expira_em }. De 1000 em 1000 (limite do Supabase por pedido).
  async function listarAcessos() {
    if (!online) return ler('rev_acessos', []);
    const tudo = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from('acessos').select('email, modo, criado_em, expira_em')
        .order('criado_em', { ascending: false }).order('email').order('modo').range(de, de + 999);
      if (error) throw error;
      tudo.push(...data);
      if (data.length < 1000) return tudo;
    }
  }
  // expira: data em ISO ou null (sem prazo). Quem já tinha o modo fica com o prazo novo (renovação); os outros modos não mudam.
  async function liberar(emails, modos, expira = null) {
    emails = [...new Set(emails.map(e => e.trim().toLowerCase()).filter(e => /^\S+@\S+\.\S+$/.test(e)))];
    if (!modos.length) throw new Error('Marque pelo menos um modo.');
    if (!emails.length) return 0;
    const linhas = emails.flatMap(email => modos.map(modo => ({ email, modo, expira_em: expira })));
    if (!online) {
      const l = ler('rev_acessos', []);
      for (const n of linhas) {
        const x = l.find(x => x.email === n.email && x.modo === n.modo);
        if (x) x.expira_em = expira; else l.unshift({ ...n, criado_em: new Date().toISOString() });
      }
      gravar('rev_acessos', l); return emails.length;
    }
    const { error } = await sb.from('acessos').upsert(linhas, { onConflict: 'email,modo' });
    if (error) throw error;
    return emails.length;
  }
  // sem modo: tira todos os acessos da pessoa
  async function tirarAcesso(email, modo = null) {
    if (!online) { gravar('rev_acessos', ler('rev_acessos', []).filter(x => x.email !== email || (modo && x.modo !== modo))); return; }
    let q = sb.from('acessos').delete().eq('email', email);
    if (modo) q = q.eq('modo', modo);
    const { error } = await q;
    if (error) throw error;
  }

  function traduzir(m) {
    if (/rate limit|too many/i.test(m)) return 'Muitas tentativas. Espere alguns minutos e tente de novo.';
    if (/expired|invalid/i.test(m)) return 'Código errado ou vencido. Peça um novo.';
    if (/email/i.test(m) && /invalid/i.test(m)) return 'E-mail inválido.';
    return m;
  }

  return { online, banco: () => sb, iniciar, usuario, entrarComSenha, criarSenha, pedirCodigo, confirmarCodigo, sair, acesso, modos, registrar, enviarFila,
    carregarIndice, carregarAula, enviarConteudo,
    carregarProgresso, salvarProgresso, painelItens, painelGeral, listarAcessos, liberar, tirarAcesso, ler, gravar };
})();
