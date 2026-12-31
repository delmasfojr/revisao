// Painel do professor: o que os alunos mais erram (por assunto e por questão) e quem tem acesso.
const m = document.getElementById('m');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const semHtml = s => String(s ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
const TIPO = { card: 'Flashcard', quiz: 'Quiz', vf: 'Verdade ou mentira', questao: 'Questão' };
const MINIMO = Backend.online ? 5 : 1;   // abaixo disso a porcentagem ainda não diz nada
let ITENS = {}, AULAS = {}, INDICE = null;   // AULAS: só os títulos; as perguntas vêm quando precisa (carregarItens)
const BAIXADAS = new Set();

function textoItem(id) {
  const it = ITENS[id]; if (!it) return { t: id, r: '' };
  if (it.frente) return { t: it.frente, r: it.verso };
  if (it.afirmacao) return { t: it.afirmacao, r: (it.verdadeira ? 'VERDADE. ' : 'MENTIRA. ') + it.explicacao };
  return { t: it.enunciado, r: 'Resposta: ' + it.alternativas[it.correta] + '. ' + (it.resolucao || it.explicacao) };
}

async function iniciar() {
  await Backend.iniciar();
  const u = await Backend.usuario();
  if (!u) return telaEntrar();
  let acesso;
  try { acesso = await Backend.acesso(); } catch { m.innerHTML = '<h1>Sem <span>conexão</span></h1><p>Não consegui falar com o servidor.</p><button class="principal" onclick="location.reload()">Tentar de novo</button>'; return; }
  if (acesso !== 'professor') { return telaEntrar(`Você está na conta <b>${esc(u.email)}</b>, que não é de professor. Entre com a sua conta de professor.`); }
  m.innerHTML = '<p>Carregando…</p>';
  try { await carregarConteudo(); }
  catch (e) { m.innerHTML = `<h1>Não <span>carregou</span></h1><p class="erro">${esc(e.message)}</p><button class="principal" onclick="location.reload()">Tentar de novo</button>`; return; }
  // os arquivos de dados/ só existem no PC do professor (não são publicados)
  const temArquivos = Backend.online && await fetch('dados/indice.json', { cache: 'reload' }).then(r => r.ok).catch(() => false);
  m.innerHTML = `
    <div class="sec-p" style="margin-top:0"><h2>Liberar <span>alunos</span></h2>
      <p class="vazio">Cole os e-mails de quem comprou (um por linha). No app, o aluno toca em <b>Primeiro acesso / esqueci a senha</b>, recebe um código nesse e-mail e cria a senha dele.</p>
      <textarea id="novos" aria-label="E-mails para liberar" placeholder="aluno1@email.com&#10;aluno2@email.com"></textarea>
      <fieldset class="modos-novo"><legend>O que a pessoa comprou?</legend>
        ${ORDEM_MODOS.map(m => `<label><input type="checkbox" name="modo-novo" value="${m}"> ${NOME_MODO[m]}</label>`).join('')}</fieldset>
      <p class="vazio">ENEM e Concurso já incluem a Base. Marque Base só para quem comprou apenas ela.</p>
      <label for="prazo">Por quanto tempo?</label>
      ${campoPrazo('prazo', ultimoPrazo())}
      <button class="principal" id="liberar" style="margin-top:10px">Liberar acesso</button>
      <p class="vazio">Se a pessoa já tiver o modo marcado, ele fica com o prazo que você escolher aqui. Os outros modos dela não mudam.</p>
      <div id="alunos" style="margin-top:12px"></div>
    </div>
    ${Backend.online ? '' : '<div class="aviso"><b>Modo teste:</b> os números abaixo são só das respostas feitas neste aparelho.</div>'}
    <div class="filtro"><label for="dias" style="margin:0">Período</label>
      <select id="dias" class="sel"><option value="7">Últimos 7 dias</option><option value="30" selected>Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="0">Tudo</option></select></div>
    <div id="dados"></div>
    ${Backend.online ? `<div class="sec-p"><h2>Conteúdo das <span>aulas</span></h2>
      <p class="vazio">O banco tem <span id="qtd">${quantas()}</span>. ${temArquivos ? 'Depois que o Claude preparar aulas novas, toque aqui para mandar tudo o que está neste PC para o app dos alunos.'
        : 'Para mandar aulas novas, use o painel no seu PC: na pasta <b>App de Revisão</b>, dê dois cliques em <b>Abrir painel no PC.bat</b>.'}</p>
      ${temArquivos ? '<button class="principal" id="enviar">Enviar aulas para o banco</button><p id="envst" class="vazio"></p>' : ''}</div>` : ''}`;
  document.getElementById('dias').onchange = carregar;
  ligarPrazo('prazo');
  document.getElementById('liberar').onclick = liberar;
  const bt = document.getElementById('enviar');
  if (bt) bt.onclick = async () => {
    const st = document.getElementById('envst'); bt.disabled = true;
    try {
      const n = await Backend.enviarConteudo(t => st.textContent = t);
      await carregarConteudo(); BAIXADAS.clear();
      document.getElementById('qtd').textContent = quantas();
      st.textContent = `✓ ${n} aula${n === 1 ? '' : 's'} no banco. Os alunos já veem a versão nova.`;
    } catch (e) { st.textContent = 'Erro: ' + e.message; }
    bt.disabled = false;
  };
  carregar(); listarAlunos(); blocoHotmart();
}

// Painel aberto sem login (ou com conta de aluno): entra aqui mesmo.
function telaEntrar(aviso) {
  m.innerHTML = `<h1>Entre como <span>professor</span></h1>
    ${aviso ? `<div class="aviso">${aviso}</div>` : ''}
    <form id="fe" class="sec-p">
      <label for="pe" style="margin-top:0">E-mail de professor</label>
      <input id="pe" type="email" autocomplete="username" required>
      <label for="ps">Senha</label>
      <input id="ps" type="password" autocomplete="current-password" required>
      <button class="principal" style="margin-top:14px">Entrar</button>
      <button type="button" class="link" id="pcod">Esqueci a senha (receber código)</button>
      <div class="erro" id="perr"></div>
    </form>`;
  document.getElementById('pcod').onclick = async () => {
    try { sessionStorage.setItem('rev_voltar_painel', '1'); } catch {}   // depois de entrar pelo app, volta para cá
    if (aviso) await Backend.sair();
    location.href = './';
  };
  document.getElementById('fe').onsubmit = async e => {
    e.preventDefault();
    const b = e.target.querySelector('.principal'), err = document.getElementById('perr');
    b.disabled = true; b.textContent = 'Entrando…'; err.textContent = '';
    const r = await Backend.entrarComSenha(document.getElementById('pe').value.trim().toLowerCase(), document.getElementById('ps').value);
    if (r.ok) return location.reload();
    b.disabled = false; b.textContent = 'Entrar'; err.textContent = r.erro;
  };
}

const ehIlha = n => /^e\d\d$/.test(n);
function quantas() {
  const n = Object.keys(AULAS), ilhas = n.filter(ehIlha).length, aulas = n.filter(x => /^\d/.test(x)).length;
  return `${aulas} aula${aulas === 1 ? '' : 's'}${ilhas ? ` e ${ilhas} ilhas do ENEM` : ''}`;
}
async function carregarConteudo() {
  INDICE = await Backend.carregarIndice({ comEnem: true });
  AULAS = {}; for (const a of INDICE.blocos.flatMap(b => b.aulas)) AULAS[a.aula] = a;
}
// Baixa só as aulas das questões que vão aparecer (baixar todas levava quase 1 minuto).
async function carregarItens(nums) {
  await Promise.all([...new Set(nums)].filter(n => AULAS[n] && !BAIXADAS.has(n)).map(async n => {
    try {
      const A = await Backend.carregarAula(n, INDICE);
      for (const x of [...(A.cards || []), ...(A.quiz || []), ...(A.questoes || []), ...(A.vf || [])]) ITENS[x.id] = x;
      BAIXADAS.add(n);
    } catch {}   // sem o texto, a questão aparece pelo código
  }));
}

async function carregar() {
  const dias = +document.getElementById('dias').value, d = document.getElementById('dados');
  d.innerHTML = '<p>Carregando…</p>';
  let itens, geral;
  try { [itens, geral] = await Promise.all([Backend.painelItens(dias), Backend.painelGeral(dias)]); }
  catch (e) { d.innerHTML = `<p class="erro">Erro ao carregar: ${esc(e.message)}</p>`; return; }

  // por assunto (aula + tópico)
  const porTopico = new Map();
  for (const i of itens) {
    const k = i.aula + '|' + i.topico;
    const o = porTopico.get(k) || { aula: i.aula, topico: i.topico, tentativas: 0, erros: 0 };
    o.tentativas += i.tentativas; o.erros += i.erros; porTopico.set(k, o);
  }
  const taxa = o => o.erros / o.tentativas;
  const topicos = [...porTopico.values()].filter(o => o.tentativas >= MINIMO).sort((a, b) => taxa(b) - taxa(a) || b.erros - a.erros).slice(0, 15);
  const questoes = itens.filter(o => o.tentativas >= MINIMO && o.erros > 0).sort((a, b) => taxa(b) - taxa(a) || b.erros - a.erros).slice(0, 25);
  await carregarItens(questoes.map(o => o.aula));
  if (questoes.some(o => !ITENS[o.item])) await carregarItens(['enivel']);
  const pct = geral.respostas ? Math.round(100 * geral.acertos / geral.respostas) : 0;

  d.innerHTML = `
    <div class="cards3">
      <div class="stat"><b>${geral.alunos}</b><small>alunos ativos</small></div>
      <div class="stat"><b>${geral.respostas}</b><small>respostas</small></div>
      <div class="stat"><b>${pct}%</b><small>de acerto</small></div>
    </div>
    <div class="sec-p"><h2>Assuntos que <span>mais erram</span></h2>
      ${topicos.length ? topicos.map(o => `<div class="linha">
        <div><div class="t">${esc(o.topico)}</div><small>Aula ${o.aula} · ${esc(AULAS[o.aula]?.titulo || '')} · ${o.erros} erro${o.erros === 1 ? "" : "s"} em ${o.tentativas} resposta${o.tentativas === 1 ? "" : "s"}</small></div>
        <div class="pct">${Math.round(100 * taxa(o))}%</div>
        <div class="bar"><i style="width:${100 * taxa(o)}%"></i></div></div>`).join('')
      : `<p class="vazio">Ainda não há respostas suficientes (mínimo de ${MINIMO} por assunto).</p>`}
    </div>
    <div class="sec-p"><h2>Questões que <span>mais erram</span></h2>
      ${questoes.length ? questoes.map((o, n) => { const tx = textoItem(o.item); return `<div class="linha">
        <div><small>${TIPO[o.tipo] || o.tipo} · Aula ${o.aula} · ${esc(o.topico)} · ${o.erros} erro${o.erros === 1 ? "" : "s"} em ${o.tentativas}${Backend.online ? ` · ${o.alunos} alunos` : ''}</small>
          <div class="q"><b>${tx.t}</b></div></div>
        <div class="pct">${Math.round(100 * taxa(o))}%</div>
        <div class="bar"><i style="width:${100 * taxa(o)}%"></i></div>
        <div class="acoes"><button class="mini" data-post="${n}">💡 Copiar ideia de post</button></div></div>`; }).join('')
      : '<p class="vazio">Nenhum erro registrado nesse período.</p>'}
    </div>`;
  d.querySelectorAll('[data-post]').forEach(b => b.onclick = async () => {
    const o = questoes[+b.dataset.post], tx = textoItem(o.item);
    const texto = `IDEIA DE POST: assunto que meus alunos mais erram\n` +
      `Aula ${o.aula} · ${AULAS[o.aula]?.titulo || ''} · ${o.topico}\n` +
      `${Math.round(100 * taxa(o))}% de erro em ${o.tentativas} respostas\n\n` +
      `Pergunta: ${semHtml(tx.t)}\n${semHtml(tx.r)}`;
    try { await navigator.clipboard.writeText(texto); b.textContent = '✓ Copiado! Cole no app de carrosséis'; }
    catch { prompt('Copie o texto:', texto); }
  });
}

// ---------- prazo de acesso ----------
// O banco (eh_liberado) já barra quem passou da data; aqui o professor escolhe e enxerga essa data.
const PRAZOS = [['', 'Sem prazo (até eu tirar)'], ['30', '30 dias'], ['90', '3 meses (90 dias)'], ['180', '6 meses (180 dias)'], ['365', '1 ano'], ['data', 'Até uma data…']];
const ultimoPrazo = () => { const p = Backend.ler('rev_prazo', ''); return PRAZOS.some(x => x[0] === p) && p !== 'data' ? p : ''; };
const diaLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function campoPrazo(id, valor) {
  return `<div class="prazo"><select id="${id}" class="sel">${PRAZOS.map(([v, t]) => `<option value="${v}" ${v === valor ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <input id="${id}-data" type="date" min="${diaLocal(new Date())}" aria-label="Último dia de acesso" hidden></div>`;
}
function ligarPrazo(id) {
  const s = document.getElementById(id), d = document.getElementById(id + '-data');
  s.onchange = () => { d.hidden = s.value !== 'data'; if (!d.hidden) d.focus(); };
}
// Vale até o fim do último dia, no horário de quem está liberando. null = sem prazo.
function lerPrazo(id) {
  const v = document.getElementById(id).value;
  if (!v) return null;
  let d;
  if (v === 'data') {
    const t = document.getElementById(id + '-data').value;
    if (!/^\d{4}-\d\d-\d\d$/.test(t)) throw new Error('Escolha o último dia de acesso.');
    if (t < diaLocal(new Date())) throw new Error('Essa data já passou.');
    const [a, m, dia] = t.split('-').map(Number); d = new Date(a, m - 1, dia);
  } else { d = new Date(); d.setDate(d.getDate() + +v); }
  d.setHours(23, 59, 59, 0);
  return d.toISOString();
}
const dataBr = iso => new Date(iso).toLocaleDateString('pt-BR');
function situacao(a) {
  if (!a.expira_em) return { tipo: 'livre', txt: 'Sem prazo' };
  const falta = new Date(a.expira_em) - Date.now(), hoje0 = new Date(); hoje0.setHours(0, 0, 0, 0);
  if (falta <= 0) return { tipo: 'vencido', txt: `Venceu em ${dataBr(a.expira_em)}` };
  const fim = new Date(a.expira_em); fim.setHours(0, 0, 0, 0);
  const n = Math.round((fim - hoje0) / 864e5);
  return { tipo: n <= 7 ? 'perto' : 'livre', txt: n === 0 ? 'Vence hoje' : `Até ${dataBr(a.expira_em)} (${n === 1 ? 'falta 1 dia' : `faltam ${n} dias`})` };
}
let ALUNOS = [], VER = 'todos', BUSCA = '';

// Um aluno por linha, com os modos dele. Vencido = nenhum modo no prazo.
function agrupar(acessos) {
  const m = new Map();
  for (const x of acessos) {
    if (!m.has(x.email)) m.set(x.email, { email: x.email, modos: [] });
    m.get(x.email).modos.push({ ...x, s: situacao(x) });
  }
  for (const a of m.values()) a.modos.sort((x, y) => ORDEM_MODOS.indexOf(x.modo) - ORDEM_MODOS.indexOf(y.modo));
  return [...m.values()];
}
const NOME_MODO = { base: 'Base', enem: 'ENEM', concurso: 'Concurso' }, ORDEM_MODOS = Object.keys(NOME_MODO);
const temSituacao = (a, t) => a.modos.some(x => x.s.tipo === t);
const ativo = a => a.modos.some(x => x.s.tipo !== 'vencido');

async function listarAlunos() {
  const el = document.getElementById('alunos');
  try { ALUNOS = agrupar(await Backend.listarAcessos()); }
  catch (e) { el.innerHTML = `<p class="erro">${esc(e.message)}</p>`; return; }
  const conta = t => ALUNOS.filter(a => temSituacao(a, t)).length, venc = conta('vencido'), perto = conta('perto');
  const ativos = ALUNOS.filter(ativo).length, fora = ALUNOS.length - ativos;
  if ((VER === 'vencido' && !venc) || (VER === 'perto' && !perto)) VER = 'todos';
  const op = (v, t) => `<button class="mini filtro-al ${VER === v ? 'on' : ''}" data-ver="${v}" aria-pressed="${VER === v}">${t}</button>`;
  el.innerHTML = `<p class="vazio">${ativos} aluno${ativos === 1 ? '' : 's'} com acesso${fora ? ` e ${fora} com tudo vencido` : ''}.</p>
    ${venc || perto ? `<div class="filtro">${op('todos', `Todos (${ALUNOS.length})`)}${perto ? op('perto', `Vencem em até 7 dias (${perto})`) : ''}${venc ? op('vencido', `Vencidos (${venc})`) : ''}</div>` : ''}
    ${ALUNOS.length > 8 ? `<input id="busca-al" type="search" placeholder="Procurar e-mail" aria-label="Procurar e-mail" value="${esc(BUSCA)}">` : ''}
    <div id="lista-al"></div>`;
  el.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => { VER = b.dataset.ver; el.querySelectorAll('[data-ver]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); mostrarAlunos(); });
  const q = document.getElementById('busca-al');
  if (q) q.oninput = () => { BUSCA = q.value; mostrarAlunos(); }; else BUSCA = '';
  mostrarAlunos();
}
function mostrarAlunos() {
  const el = document.getElementById('lista-al'), t = BUSCA.trim().toLowerCase();
  const l = ALUNOS.filter(a => (VER === 'todos' || temSituacao(a, VER)) && (!t || a.email.includes(t)));
  el.innerHTML = l.map(a => `<div class="aluno-m" data-email="${esc(a.email)}">
      <div class="aluno"><span>${esc(a.email)}</span><button data-tudo>tirar tudo</button></div>
      ${a.modos.map(x => `<div class="modo-al"><b>${NOME_MODO[x.modo]}</b><small class="pz ${x.s.tipo}">${x.s.txt}</small>
        <button class="mudar" data-mudar="${x.modo}">${x.s.tipo === 'vencido' ? 'renovar' : 'mudar prazo'}</button><button data-tirar="${x.modo}" aria-label="Tirar ${NOME_MODO[x.modo]} de ${esc(a.email)}">tirar</button></div>`).join('')}
    </div>`).join('')
    || (ALUNOS.length ? '<p class="vazio">Nenhum aluno aqui.</p>' : '');
  const emailDe = b => b.closest('[data-email]').dataset.email;
  const tirar = async (email, modo, pergunta) => {
    if (!confirm(pergunta)) return;
    try { await Backend.tirarAcesso(email, modo); } catch (e) { alert('Erro: ' + e.message); }
    listarAlunos();
  };
  el.querySelectorAll('[data-tudo]').forEach(b => b.onclick = () => tirar(emailDe(b), null, `Tirar TODOS os acessos de ${emailDe(b)}?`));
  el.querySelectorAll('[data-tirar]').forEach(b => b.onclick = () => {
    const email = emailDe(b), m = b.dataset.tirar, outros = ALUNOS.find(a => a.email === email).modos.filter(x => x.modo !== m && x.s.tipo !== 'vencido');
    tirar(email, m, `Tirar ${NOME_MODO[m]} de ${email}?` + (!outros.length ? ' A pessoa fica sem nenhum acesso.'
      : m === 'base' ? ` Ela continua vendo a Base, que vem junto com ${outros.map(x => NOME_MODO[x.modo]).join(' e ')}.` : ''));
  });
  el.querySelectorAll('[data-mudar]').forEach(b => b.onclick = () => {
    const linha = b.closest('.modo-al'), aberto = document.getElementById('novo-prazo'), mesma = aberto?.previousElementSibling === linha;
    aberto?.remove();
    if (mesma) return;
    linha.insertAdjacentHTML('afterend', `<div id="novo-prazo" class="novo-prazo"><label for="pz1">Novo prazo de ${NOME_MODO[b.dataset.mudar]}, contando de hoje</label>${campoPrazo('pz1', '30')}
      <button class="principal" id="pz-ok">Salvar prazo</button></div>`);
    ligarPrazo('pz1');
    document.getElementById('pz-ok').onclick = async e => {
      e.target.disabled = true;
      try { await Backend.liberar([emailDe(b)], [b.dataset.mudar], lerPrazo('pz1')); await listarAlunos(); }
      catch (x) { alert(x.message); e.target.disabled = false; }
    };
  });
}

async function liberar() {
  const t = document.getElementById('novos'), b = document.getElementById('liberar');
  b.disabled = true;
  try {
    const modos = [...document.querySelectorAll('[name=modo-novo]:checked')].map(x => x.value);
    const expira = lerPrazo('prazo'), n = await Backend.liberar(t.value.split(/[\s,;]+/), modos, expira);
    if (n) { t.value = ''; Backend.gravar('rev_prazo', document.getElementById('prazo').value); listarAlunos(); }
    alert(n ? `${n} e-mail${n > 1 ? 's' : ''} liberado${n > 1 ? 's' : ''} em ${modos.map(m => NOME_MODO[m]).join(' + ')}, ${expira ? 'até ' + dataBr(expira) : 'sem prazo'}.` : 'Nenhum e-mail válido.');
  } catch (e) { alert('Erro: ' + e.message); }
  b.disabled = false;
}

iniciar();
