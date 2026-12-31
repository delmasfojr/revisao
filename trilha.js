// PROTÓTIPO — trilha de estudo e lição guiada, com a cara do Delmão.
// Fica por cima do app.js: troca a tela inicial por uma trilha de bolinhas e
// cria a "lição" (perguntas misturadas, CONFERIR/SEGUIR, vidas, faixa de retorno).
// O resto (Banco de questões, painel, login) continua o mesmo do app.

const VIDAS = 5;
const POR_LICAO = 12;
const CORES = ['lar', 'navy'];   // cor de cada aula na trilha, alternando
const ZIGUE = [0, 52, 78, 52, 0, -52, -78, -52];

// ---------- montagem das lições de uma aula ----------
// Os tópicos, na ordem em que aparecem nas questões, viram 3 lições (ou menos, se a aula tiver poucos).
function topicosDa(A) {
  const ordem = [];
  for (const x of [...A.quiz, ...A.vf]) if (!ordem.includes(x.topico)) ordem.push(x.topico);
  return ordem;
}
function gruposDa(A) {
  const ts = topicosDa(A), n = Math.min(3, ts.length) || 1;
  const g = Array.from({ length: n }, () => []);
  ts.forEach((t, i) => g[Math.floor(i * n / ts.length)].push(t));
  return g.filter(x => x.length);
}
// nós da trilha de uma aula: lições + desafio + baú
// Tema com "licoes" (Matemática do zero): cada lição tem uma explicação antes (ensino) e perguntas próprias, em ordem de dificuldade.
function nosDa(A) {
  return [
    ...A.licoes ? A.licoes.map((l, i, all) => ({ tipo: 'licao', licao: i + 1, ensino: l.ensino, grupo: [l.nome], nome: `Lição ${i + 1} de ${all.length}` })) : gruposDa(A).map((g, i, all) => ({ tipo: 'licao', grupo: g, nome: `Lição ${i + 1} de ${all.length}` })),
    { tipo: 'desafio', nome: 'Desafio da aula' },
    { tipo: 'bau', nome: 'Baú da aula' }
  ];
}
// o que o aluno já respondeu nas lições: id → 1 (acertou de primeira) ou 0 (errou). Evita repetir pergunta entre fases.
const visto = id => (P.vistos ||= {})[id];
function marcarVisto(id, ok) { (P.vistos ||= {})[id] = ok ? 1 : 0; }
// ordem de preferência: nunca vista → errada antes → já acertada
const jaViu = x => visto(x.id) === undefined ? 0 : visto(x.id) === 0 ? 1 : 2;
function exerciciosDaLicao(A, grupo, licao) {
  if (licao) return [...A.quiz.map(item => ({ tipo: 'quiz', item })), ...A.vf.map(item => ({ tipo: 'vf', item }))]
    .filter(e => e.item.licao === licao).sort((a, b) => a.item.passo - b.item.passo);
  const lim = Math.max(3, Math.ceil(POR_LICAO / grupo.length));
  const ex = [];
  for (const t of grupo) {
    // só perguntas que o app corrige sozinho (os flashcards ficam na aba Cards); inéditas primeiro, e entre elas as com figura
    const ordem = (a, b) => jaViu(a) - jaViu(b) || (a.figura ? 0 : 1) - (b.figura ? 0 : 1);
    const qs = embaralhar(A.quiz.filter(q => q.topico === t)).sort(ordem);
    const vs = embaralhar(A.vf.filter(v => v.topico === t)).sort(ordem);
    const pool = [];
    while (qs.length || vs.length) {
      if (vs.length) pool.push({ tipo: 'vf', item: vs.shift() });
      if (qs.length) pool.push({ tipo: 'quiz', item: qs.shift() });
    }
    ex.push(...pool.slice(0, lim));
  }
  return ex.slice(0, POR_LICAO);
}
function exerciciosDoDesafio(A) {
  // só as questões de prova da aula: elas nunca aparecem nas lições, então o desafio não repete nada
  // (o quiz e o V/F ficam só nas lições; o que o aluno errar ali volta na própria lição e na Revisão do dia)
  return embaralhar((A.questoes || []).map(q => ({ tipo: 'questao', item: q })));
}

// ---------- progresso na trilha ----------
const feitosNa = num => (P.trilha ||= {})[num] || 0;           // quantos nós desta aula já foram concluídos
let RECEM = null;   // última etapa concluída: a trilha anima ela e libera a próxima
function concluirNo(num, idx) {
  P.trilha ||= {};
  if (feitosNa(num) <= idx) RECEM = { num, idx };
  if (feitosNa(num) <= idx) { P.trilha[num] = idx + 1; P.ultAula = num; }   // ultAula: o Continuar segue daqui
  salvar();
}

// ---------- som (curtinho, sem arquivo) ----------
let audio = null;
function som(tipo) {
  if (!Backend.ler('rev_som', true)) return;   // desligado no Perfil
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const notas = tipo === 'ok' ? [660, 880] : tipo === 'fim' ? [523, 659, 784, 1047] : [220, 196];
    notas.forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.11;
      o.type = tipo === 'no' ? 'sawtooth' : 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(tipo === 'no' ? 0.05 : 0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.2);
    });
  } catch {}
}

// ---------- tela inicial: a trilha ----------
function barraInferior(ativo) {
  const todos = listaAulas().flatMap(a => AULAS[a.aula]?.cards || []);
  const dev = todos.filter(c => pendente(c.id)).length;
  migrarCaderno();
  const err = contarCaderno();
  ABA = ativo;
  const novos = Math.min(99, dev + err);
  return `<nav class="nav-inf">
    <button data-nav="dia" class="${ativo === 'dia' ? 'on' : ''}"><span>${ic('casa')}</span>Hoje</button>
    <button data-nav="trilha" class="${ativo === 'trilha' ? 'on' : ''}"><span>${ic('livro')}</span>Aulas</button>
    <button data-nav="praticar" class="${ativo === 'praticar' ? 'on' : ''}"><span>${ic('raio')}${novos ? `<i>${dev + err > 99 ? '99+' : novos}</i>` : ''}</span>Praticar</button>
    <button data-nav="modo" class="${ativo === 'modo' ? 'on' : ''}"><span>${ic('alvo')}</span>${abaModo().rotulo}</button>
    <button data-nav="perfil" class="${ativo === 'perfil' ? 'on' : ''}"><span>${ic('perfil')}</span>Perfil</button>
  </nav>`;
}
function ligarBarra() {
  raiz.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => {
    IR_ABA[b.dataset.nav]();
  });
}

function topoTrilha() {
  const licoesFeitas = Object.values(P.trilha || {}).reduce((s, n) => s + n, 0);
  return `<div class="topo-trilha">
      <div class="marca">Revisão <span>Delmão</span></div>
      <div class="st" title="Dias seguidos">${premio('fogo')}<b>${sequenciaAtual()}</b></div>
      <div class="st" title="Pontos">${premio('estrela')}<b>${P.xp}</b></div>
      <div class="st" title="Lições concluídas">${premio('trofeu')}<b>${licoesFeitas}</b></div>
    </div>`;
}

telaInicio = () => telaTrilha('base');
// a trilha de lições de um modo: 'base' é a aba Aulas; 'concurso', o Plano Concurso
async function telaTrilha(modo) {
  const naBase = modo === 'base', blocos = INDICE.blocos.filter(b => b.modo === modo);
  history.replaceState({ t: naBase ? 'inicio' : modo }, '');
  if (!blocos.length) {
    tela(`${cabecalho(false)}<main class="fim"><img src="mascote/cafe.webp" alt=""><h1>Aulas <span>a caminho</span></h1><p>O conteúdo está sendo preparado. Volte daqui a pouco!</p></main>${barraInferior(naBase ? 'trilha' : 'modo')}`);
    ligarBarra();
    return;
  }
  await Promise.all(listaAulas().map(a => aula(a.aula)));
  const prox = proximaEtapa(blocos.flatMap(b => b.aulas));   // a mesma etapa do "Continuar"
  let k = 0;

  const htmlAulas = blocos.map(b => `<div class="bloco-nome">${esc(b.nome)}</div>` + b.aulas.map(a => {
    const A = AULAS[a.aula], nos = nosDa(A), feitos = feitosNa(a.aula), cor = CORES[k % 2], lado = k % 2 ? -1 : 1;
    k++;
    const completa = feitos >= nos.length;
    const bolinhas = nos.map((no, i) => {
      const estado = i < feitos ? 'feito' : i === feitos ? 'aberto' : 'fechado';
      const atual = prox?.a.aula === a.aula && prox.idx === i;
      const icone = no.tipo === 'bau' ? premio(estado === 'feito' ? 'bau-aberto' : 'bau')
        : no.tipo === 'desafio' ? premio('coroa')
        : ic(estado === 'feito' ? 'certo' : 'estrela');
      return `<div class="linha" style="--x:${lado * ZIGUE[i % ZIGUE.length]}px">
        ${atual ? `<div class="balao-comecar">BORA!</div>` : ''}
        <button class="no ${no.tipo} ${estado} ${atual ? 'atual' : ''}" data-aula="${a.aula}" data-no="${i}" aria-label="${esc(no.nome)}">${icone}</button>
      </div>`;
    }).join('');
    return `<section class="unidade cor-${cor}" id="aula-${a.aula}">
      <div class="faixa"><div><small>${nomeDaAula(a.aula).toUpperCase()}${completa ? ' · CONCLUÍDA' : ''}</small><b>${esc(A.titulo)}</b></div>
        <button class="guia" data-guia="${a.aula}" title="Treinar esta aula" aria-label="Treinar: ${nomeDaAula(a.aula)}">${ic('livro')}</button></div>
      <div class="caminho">${bolinhas}
        <img class="masc-trilha" style="--lado:${-lado}" src="mascote/${['estudando', 'pensando', 'desafiando', 'ideia', 'joinha', 'explicando'][k % 6]}.webp" alt="">
      </div>
    </section>`;
  }).join('')).join('');

  tela(`${topoTrilha()}${naBase ? '' : seletorModo(modo)}
    <div class="pula-aula"><select id="pula" class="sel" aria-label="Ir para uma aula"><option value="">Ir para a aula…</option>${blocos.map(b => `<optgroup label="${esc(b.nome)}">${b.aulas.map(a => `<option value="${a.aula}">${feitosNa(a.aula) >= nosDa(AULAS[a.aula]).length ? '✓ ' : ''}${numCurto(a.aula)} · ${esc(a.titulo)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <main class="trilha">${htmlAulas}</main>
    ${barraInferior(naBase ? 'trilha' : 'modo')}`);

  ligarBarra(); ligarSeletorModo();
  document.getElementById('pula').onchange = e => { irAte(document.getElementById('aula-' + e.target.value), 'start'); e.target.value = ''; };
  raiz.querySelectorAll('.no').forEach(b => b.onclick = e => { e.stopPropagation(); abrirPopover(b); });
  raiz.querySelectorAll('[data-guia]').forEach(b => b.onclick = () => telaAula(b.dataset.guia));
  raiz.querySelector('main.trilha').addEventListener('click', () => fecharPopover());
  const atual = raiz.querySelector('.no.atual');
  if (RECEM) {
    const feito = raiz.querySelector(`.no[data-aula="${RECEM.num}"][data-no="${RECEM.idx}"]`);
    const prox = raiz.querySelector(`.no[data-aula="${RECEM.num}"][data-no="${RECEM.idx + 1}"]`);
    if (feito) { feito.classList.add('acabou'); setTimeout(() => irAte(feito), 60); }
    if (prox) setTimeout(() => prox.classList.add('liberou'), 700);
    RECEM = null;
  } else if (atual && (naBase || atual.getBoundingClientRect().bottom > innerHeight - 90)) setTimeout(() => irAte(atual), 60);
}

// leva a tela até a etapa; se estiver longe (a trilha é comprida), pula direto em vez de rolar tudo
function irAte(el, block = 'center') {
  if (!el) return;
  const longe = Math.abs(el.getBoundingClientRect().top) > innerHeight * 3;
  el.scrollIntoView({ block, behavior: SEM_MOVIMENTO || longe ? 'instant' : 'smooth' });
}
function fecharPopover() { raiz.querySelectorAll('.popover').forEach(p => p.remove()); }
function abrirPopover(b) {
  const jaAberto = b.parentElement.querySelector('.popover');
  fecharPopover(); if (jaAberto) return;
  const num = b.dataset.aula, idx = +b.dataset.no, A = AULAS[num], no = nosDa(A)[idx];
  const estado = b.classList.contains('feito') ? 'feito' : b.classList.contains('fechado') ? 'fechado' : 'aberto';
  let titulo = no.nome, sub = '', botao = '';
  if (no.tipo === 'licao') sub = no.grupo.join(' · ');
  if (no.tipo === 'desafio') sub = 'Questões no estilo prova, com resolução.';
  if (no.tipo === 'bau') sub = estado === 'feito' ? 'Você já abriu este baú.' : 'Um prêmio por fechar a aula.';
  if (estado === 'fechado') botao = `<div class="pop-trava">${ic('cadeado')} Termine as etapas acima para liberar</div>`;
  else if (no.tipo === 'bau') botao = estado === 'feito' ? '' : `<button class="pop-bt" data-ir>ABRIR +30 PONTOS</button>`;
  else botao = `<button class="pop-bt" data-ir>${estado === 'feito' ? 'PRATICAR DE NOVO +5 PONTOS' : `BORA +${no.tipo === 'desafio' ? 20 : 10} PONTOS`}</button>`;
  const pop = document.createElement('div');
  pop.className = 'popover' + (estado === 'fechado' ? ' trancado' : '');
  pop.innerHTML = `<b>${esc(titulo)}</b><p>${esc(sub)}</p>${botao}`;
  pop.onclick = e => e.stopPropagation();
  b.parentElement.appendChild(pop);
  pop.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const ir = pop.querySelector('[data-ir]');
  if (ir) ir.onclick = () => {
    if (no.tipo === 'bau') return abrirBau(num, idx);
    const ex = no.tipo === 'licao' ? exerciciosDaLicao(A, no.grupo, no.licao) : exerciciosDoDesafio(A);
    const bonus = estado === 'feito' ? 5 : no.tipo === 'desafio' ? 20 : 10;
    jogarLicao(ex, { ensino: no.ensino, titulo: `${nomeDaAula(num)} · ${no.nome}`, aoTerminar: () => concluirNo(num, idx), bonus });
  };
}

function abrirBau(num, idx) {
  concluirNo(num, idx); ganhar(30);
  tela(`<main class="lic-fim bau-tela">
    <div class="bau-palco" id="palco"><div class="raios"></div>${premio('bau', 'b-fechado')}${premio('bau-aberto', 'b-aberto')}</div>
    <h1 class="depois">${nomeDaAula(num)} <span>${/^z/.test(num) ? 'fechado!' : 'fechada!'}</span></h1>
    <p class="fala depois">+<b id="xpbau">0</b> PONTOS PRA CONTA!</p>
    <button class="btn3d verde depois" id="cont">SEGUIR</button>
  </main>`);
  // o baú treme, abre, solta estrelas e confete
  setTimeout(() => {
    document.getElementById('palco')?.classList.add('aberto'); som('fim'); confete(70);
    chuvaDeEstrelas(document.getElementById('palco')); contarAte(document.getElementById('xpbau'), 30);
  }, SEM_MOVIMENTO ? 0 : 1100);
  document.getElementById('cont').onclick = voltar;
}

// ---------- aba Cards: flashcards (os que precisam de "mostrar resposta") ----------
async function telaCards() {
  marcar('cards');
  await Promise.all(listaAulas().map(a => aula(a.aula)));
  const todos = listaAulas().flatMap(a => AULAS[a.aula].cards);
  const dom = todos.filter(c => dominado(c.id)).length;
  tela(`${cabecalho(true)}<main class="trilha">
    <h1 style="margin-top:16px">Flash<span>cards</span></h1>
    <p class="cards-intro">Vire o card, confira e diga se acertou. O que você errar volta na Revisão do dia.</p>
    <div class="cards-dom">${ic('cards')} <b>${dom}</b> de ${todos.length} cards dominados</div>
    ${INDICE.blocos.map(b => `<div class="bloco-nome">${esc(b.nome)}</div><div class="baralhos">${b.aulas.map(a => {
      const cs = AULAS[a.aula].cards, d = cs.filter(c => dominado(c.id)).length, p = cs.filter(c => pendente(c.id)).length;
      return `<button class="baralho" data-baralho="${a.aula}">
        <span class="num">${numCurto(a.aula)}</span>
        <span class="txt"><b>${esc(a.titulo)}</b><small>${d}/${cs.length} dominados${p ? ` · <em>${p} p/ revisar</em>` : ''}</small>
        <span class="barra"><i style="width:${Math.round(100 * d / (cs.length || 1))}%"></i></span></span>
      </button>`;
    }).join('')}</div>`).join('')}
  </main>${barraInferior('praticar')}`);
  ligarBarra();
  raiz.querySelectorAll('[data-baralho]').forEach(b => b.onclick = () => {
    const A = AULAS[b.dataset.baralho];
    const peso = c => pendente(c.id) ? 0 : !P.itens[c.id] ? 1 : 2 + (P.itens[c.id].c || 0);
    jogarFlash(embaralhar(A.cards).sort((x, y) => peso(x) - peso(y)), nomeDaAula(A.aula));
  });
}

// ---------- "Entenda o erro": passo a passo + flashcards do assunto ----------
// Usa a "resolucao" da questão quando existe; senão quebra a "explicacao" em passos (uma frase por passo).
function passosDe(it) {
  const txt = String(it.resolucao || it.explicacao || '').trim();
  if (!txt) return [];
  return txt.split(/<br\s*\/?>|\n|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/).map(s => s.trim()).filter(Boolean);
}
// flashcards da mesma aula e do mesmo tópico da pergunta errada
function cardsDoAssunto(it) {
  const A = AULAS[aulaDoItem(it.id)];
  return A ? (A.cards || []).filter(c => c.topico === it.topico) : [];
}
// errou: os cards do assunto entram na Revisão do dia (sem apagar o que o aluno já sabia)
function mandarParaRevisao(cards) {
  for (const c of cards) {
    const x = P.itens[c.id] || { c: 0, p: 0, v: 0, e: 0 };
    x.p = Math.min(x.p || Date.now(), Date.now());
    P.itens[c.id] = x;
  }
  salvar();
}
// erros = [{ e, marcou }]; abre a tela por cima da lição e chama aoFechar quando o aluno termina
function abrirExplicacao(erros, aoFechar) {
  let i = 0;
  const caixa = document.createElement('div');
  caixa.className = 'explica';
  document.body.appendChild(caixa);
  document.body.style.overflow = 'hidden';
  function fechar() { caixa.remove(); document.body.style.overflow = ''; aoFechar && aoFechar(); }
  function desenhar() {
    const { e, marcou } = erros[i], it = e.item;
    const perg = e.tipo === 'vf' ? it.afirmacao : it.enunciado;
    const certa = e.tipo === 'vf' ? (it.verdadeira ? 'Verdade' : 'Mentira') : it.alternativas[it.correta];
    const passos = passosDe(it), cards = cardsDoAssunto(it).slice(0, 6), ultimo = i === erros.length - 1;
    caixa.innerHTML = `<div class="ex-dentro">
      <div class="ex-top">
        <span class="ex-tit">${ic('livro')} ENTENDA O ERRO${erros.length > 1 ? ` · ${i + 1} de ${erros.length}` : ''}</span>
        <button class="fechar" data-x aria-label="Fechar">${ic('fechar')}</button>
      </div>
      <div class="ex-masc"><img src="mascote/explicando.webp" alt=""><span class="fala">BORA ENTENDER?</span></div>
      <div class="ex-perg">${e.tipo === 'vf' ? '<small>A frase era:</small>' : ''}${perg}</div>
      ${figuraDe(it)}
      <div class="ex-resp">
        ${marcou != null ? `<div class="r-voce">${ic('xis')}<span><small>Você marcou</small>${marcou}</span></div>` : ''}
        <div class="r-certa">${ic('certo')}<span><small>Resposta certa</small>${certa}</span></div>
      </div>
      ${passos.length ? `<h3 class="ex-h">Como resolver</h3>
      <ol class="ex-passos">${passos.map(p => `<li>${p}</li>`).join('')}</ol>` : ''}
      ${typeof cardDoMolde === 'function' ? cardDoMolde(it) : ''}
      ${cards.length ? `<h3 class="ex-h">Relembre o assunto <span>${esc(it.topico)}</span></h3>
      <p class="ex-sub">Toque no card para virar. Eles também entraram na sua <b>Revisão do dia</b>.</p>
      <div class="ex-cards">${cards.map((c, k) => `<button class="ex-card" data-card="${k}">
        <span class="fr"><span>${c.frente}</span>${figuraDe(c)}<small>toque para virar</small></span>
        <span class="vs">${c.verso}</span></button>`).join('')}</div>` : ''}
      <div class="ex-rod"><button class="btn3d verde" data-ok>${ultimo ? 'ENTENDI!' : 'PRÓXIMO ERRO'}</button></div>
    </div>`;
    caixa.scrollTop = 0;
    caixa.querySelector('[data-x]').onclick = fechar;
    caixa.querySelector('[data-ok]').onclick = () => ultimo ? fechar() : (i++, desenhar());
    caixa.querySelectorAll('.ex-card').forEach(b => b.onclick = () => b.classList.toggle('virado'));
    caixa.querySelector('[data-ok]').focus({ preventScroll: true });
  }
  desenhar();
}

// ---------- a lição ----------
// vidas: Infinity = sem vidas (Caderno de erros)
// ensino = [{ titulo, texto, figura }]: telas de explicação antes da primeira pergunta (dá para rever durante a lição)
function telaEnsino(paginas, aoFim, aoSair) {
  let i = 0;
  (function desenhar() {
    const p = paginas[i], ultima = i === paginas.length - 1;
    tela(`<div class="lic ensino">
      <div class="lic-top"><button class="fechar" id="fechar" aria-label="Sair da explicação">${ic('fechar')}</button>
        <div class="ens-pontos" aria-label="Explicação ${i + 1} de ${paginas.length}">${paginas.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="lic-corpo"><div class="lic-tipo">${ic('livro')} APRENDA PRIMEIRO</div>
        <h2 class="ens-tit">${p.titulo}</h2>${figuraDe(p)}<div class="ens-txt">${p.texto}</div></div>
      <footer class="lic-rod"><div class="rod-dentro"><div class="rod-bts">
        ${i ? '<button class="btn3d branco" id="antes">VOLTAR</button>' : ''}<button class="btn3d ${ultima ? 'verde' : ''}" id="cont">${ultima ? 'ENTENDI, BORA!' : 'SEGUIR'}</button></div></div></footer></div>`);
    document.getElementById('fechar').onclick = aoSair;
    if (i) document.getElementById('antes').onclick = () => { i--; desenhar(); };
    const c = document.getElementById('cont'); c.onclick = () => ultima ? aoFim() : (i++, desenhar()); c.focus({ preventScroll: true });
  })();
}
function jogarLicao(exercicios, { titulo, aoTerminar, bonus = 10, vidas: vidasIniciais = VIDAS, aoResponder, ensino }) {
  const sair = voltar;   // volta para a tela de onde a lição foi aberta
  marcar('jogo');
  const fila = [...exercicios], total = exercicios.length, jaErrou = new Set(), erros = [];
  let feitos = 0, acertosDePrimeira = 0, vidas = vidasIniciais, seguidas = 0, xp = 0;
  const mostraVidas = () => vidas === Infinity ? '∞' : vidas;
  let t0 = Date.now();

  function mostrar() {
    if (!fila.length) return fim();
    const e = fila[0], it = e.item;
    const rotulo = { card: [ic('cards'), 'RELEMBRE'], quiz: [ic('raio'), 'QUIZ'], vf: [ic('vf'), 'VERDADE OU MENTIRA?'], questao: [ic('questoes'), 'QUESTÃO DE PROVA'] }[e.tipo];
    const repetida = jaErrou.has(it.id) ? `<div class="lic-tipo repetida">${ic('repetir')} ERRO ANTERIOR</div>` : `<div class="lic-tipo t-${e.tipo}">${rotulo[0]} ${rotulo[1]}</div>`;
    let corpo = '';
    if (e.tipo === 'quiz' || e.tipo === 'questao') {
      const altOrdem = it.alternativas.map((t, k) => ({ t, k })), enemAB = /^e\d\d-[qir]/.test(it.id), ordem = enemAB ? altOrdem : embaralhar(altOrdem);   // Plano ENEM: A–E na ordem (o gabarito comentado cita as letras)
      corpo = `<h2 class="lic-perg">${it.enunciado}</h2>${figuraDe(it)}
        <div class="opcoes">${ordem.map((o, n) => `<button class="opc" data-k="${o.k}"><span class="n">${enemAB ? 'ABCDE'[n] : n + 1}</span><span>${o.t}</span></button>`).join('')}</div>`;
    } else if (e.tipo === 'vf') {
      corpo = `<div class="fala-masc"><img src="mascote/desafiando.webp" alt=""><div class="balao">${it.afirmacao}</div></div>${figuraDe(it)}
        <div class="opcoes vf2"><button class="opc" data-k="0"><span class="n">1</span><span>${ic('xis')} Mentira</span></button><button class="opc" data-k="1"><span class="n">2</span><span>${ic('certo')} Verdade</span></button></div>`;
    } else {
      corpo = `<div class="fala-masc"><img src="mascote/pensando.webp" alt=""><div class="balao">${it.frente}</div></div>
        <div class="verso-card" id="verso" hidden>${it.verso}</div>
        <p class="pense" id="pense">Pense na resposta antes de ver.</p>`;
    }
    tela(`<div class="lic">
      <div class="lic-top">
        <button class="fechar" id="fechar" aria-label="Sair da lição">${ic('fechar')}</button>
        <div class="lic-prog"><i style="width:${100 * feitos / total}%"></i>${seguidas >= 3 ? `<em>${premio('fogo')} ${seguidas} SEGUIDAS</em>` : ''}</div>
        <span class="vidas ${vidas <= 1 ? 'pouca' : ''}">${premio('coracao')}<b>${mostraVidas()}</b></span>
      </div>
      <div class="lic-corpo">${repetida}${corpo}${ensino ? `<button class="ens-rever" id="rever-ens">${ic('livro')} Rever a explicação</button>` : ''}</div>
      <footer class="lic-rod" id="rod">
        <div class="rod-dentro">
          <div class="rod-msg" id="msg"></div>
          <div class="rod-bts" id="bts">${e.tipo === 'card'
            ? `<button class="btn3d" id="mostrar">MOSTRAR RESPOSTA</button>`
            : `<button class="btn3d" id="verificar" disabled>CONFERIR</button>`}</div>
        </div>
      </footer>
    </div>`);
    document.getElementById('fechar').onclick = () => { if (confirm('Sair agora? O progresso desta lição se perde.')) sair(); };
    if (ensino) document.getElementById('rever-ens').onclick = () => telaEnsino(ensino, mostrar, mostrar);
    const tq = performance.now();
    let escolha = null, respondido = false;

    const teclas = ev => {
      const aberta = document.querySelector('.explica');
      if (aberta) { if (ev.key === 'Escape') aberta.querySelector('[data-x]').click(); return; }   // "Entenda o erro" aberto: Enter fica com o botão dele
      if (ev.key === 'Enter') { const b = raiz.querySelector('#cont') || raiz.querySelector('.rod-bts button:not([disabled])'); if (b) { ev.preventDefault(); b.click(); } return; }
      const n = +ev.key; if (!respondido && n >= 1 && n <= 5) raiz.querySelectorAll('.opc')[n - 1]?.click();
    };
    document.addEventListener('keydown', teclas);
    pararJogo = () => document.removeEventListener('keydown', teclas);

    if (e.tipo === 'card') {
      document.getElementById('mostrar').onclick = () => {
        document.getElementById('verso').hidden = false; document.getElementById('pense').hidden = true;
        document.getElementById('bts').innerHTML = `<button class="btn3d branco" id="errei">ERREI</button><button class="btn3d verde" id="acertei">ACERTEI</button>`;
        document.getElementById('errei').onclick = () => resultado(false);
        document.getElementById('acertei').onclick = () => resultado(true);
      };
    } else {
      raiz.querySelectorAll('.opc').forEach(b => b.onclick = () => {
        if (respondido) return;
        raiz.querySelectorAll('.opc').forEach(x => x.classList.toggle('sel', x === b));
        escolha = +b.dataset.k; document.getElementById('verificar').disabled = false;
      });
      document.getElementById('verificar').onclick = () => {
        if (escolha === null) return;
        const ok = e.tipo === 'vf' ? (escolha === 1) === it.verdadeira : escolha === it.correta;
        raiz.querySelectorAll('.opc').forEach(x => {
          x.disabled = true;
          const k = +x.dataset.k, certa = e.tipo === 'vf' ? (k === 1) === it.verdadeira : k === it.correta;
          if (certa) x.classList.add('certa'); else if (k === escolha) x.classList.add('errada');
        });
        resultado(ok);
      };
    }

    function resultado(ok) {
      if (respondido) return; respondido = true;
      document.getElementById('rever-ens')?.remove();   // já respondeu: a explicação do erro fica em COMO RESOLVER
      const primeira = !jaErrou.has(it.id);
      if (primeira) {
        registrar(it, e.tipo === 'card' ? 'card' : e.tipo, ok, performance.now() - tq);
        if (e.tipo === 'card') atualizarCaixa(it.id, ok);
        if (e.tipo === 'questao') { P.q ||= {}; P.q[it.id] = { ok, n: (P.q[it.id]?.n || 0) + 1 }; }
        if (e.tipo === 'quiz' || e.tipo === 'vf') marcarVisto(it.id, ok);
        if (aoResponder) aoResponder(it, ok);
      }
      if (ok) { if (primeira) acertosDePrimeira++; feitos++; seguidas++; xp += primeira ? 2 : 1; som('ok'); }
      else {
        seguidas = 0; jaErrou.add(it.id); som('no');
        if (e.tipo !== 'card') vidas--;            // no "Relembre" o aluno se corrige sozinho: não perde vida
      }
      fila.shift();
      if (!ok) fila.push(e);                        // errou: volta no fim da lição
      if (e.tipo === 'card') return mostrar();      // card: segue direto

      const rod = document.getElementById('rod'); rod.classList.add(ok ? 'r-ok' : 'r-no');
      const cv = raiz.querySelector('.vidas'); cv.querySelector('b').textContent = mostraVidas();
      if (!ok) { cv.classList.remove('perdeu'); void cv.offsetWidth; cv.classList.add('perdeu'); raiz.querySelector('.lic-prog em')?.remove(); }
      const barra = raiz.querySelector('.lic-prog i'); barra.style.width = `${100 * feitos / total}%`;
      if (ok) { barra.classList.remove('brilha'); void barra.offsetWidth; barra.classList.add('brilha'); }
      if (ok && seguidas >= 3) {          // foguinho de "acertos seguidos" pula na hora
        const pr = raiz.querySelector('.lic-prog'); let em = pr.querySelector('em');
        if (!em) { em = document.createElement('em'); pr.appendChild(em); }
        em.innerHTML = `${premio('fogo')} ${seguidas} SEGUIDAS`; em.classList.remove('pula'); void em.offsetWidth; em.classList.add('pula');
      }
      const elogios = ['MANDOU BEM!', 'ISSO AÍ!', 'EXCELENTE!', 'TÁ FERA!', 'PERFEITO!'];
      const certaTxt = e.tipo === 'vf' ? (it.verdadeira ? 'VERDADE' : 'MENTIRA') : it.alternativas[it.correta];
      const explic = e.tipo === 'questao' ? (it.resolucao || it.explicacao) : it.explicacao;
      document.getElementById('msg').innerHTML = `
        ${(() => { const pose = ok ? (seguidas >= 3 ? 'comemorando' : 'joinha') : (vidas <= 1 ? 'frustrado' : 'facepalm');
          return typeof mascoteAnim === 'function' && ANIMADOS.includes(pose) ? mascoteAnim(pose) : `<img src="mascote/${pose}.webp" alt="">`; })()}
        <div><b>${ok ? elogios[Math.floor(Math.random() * elogios.length)] : 'Resposta certa:'}</b>
        ${ok ? '' : `<div class="certa-txt">${certaTxt}</div>`}
        <div class="explic-txt">${explic || ''}</div></div>`;
      let erro = null;
      if (!ok) {
        const marcou = e.tipo === 'vf' ? (escolha === 1 ? 'Verdade' : 'Mentira') : it.alternativas[escolha];
        erro = { e, marcou };
        if (!erros.some(x => x.e.item.id === it.id)) erros.push(erro);
        mandarParaRevisao(cardsDoAssunto(it));
      }
      document.getElementById('bts').innerHTML = (ok ? '' : `<button class="btn3d branco bt-entender" id="entender">${ic('livro')} COMO RESOLVER</button>`)
        + `<button class="btn3d ${ok ? 'verde' : 'vermelho'}" id="cont">SEGUIR</button>`;
      document.getElementById('cont').onclick = () => vidas <= 0 ? semVidas() : mostrar();
      if (!ok) document.getElementById('entender').onclick = () => abrirExplicacao([erro], () => document.getElementById('cont')?.focus({ preventScroll: true }));
      document.getElementById('cont').focus({ preventScroll: true });
    }
  }

  function semVidas() {
    pararJogo(); pararJogo = () => {};
    salvar();                                     // guarda o que ele já viu, mesmo sem terminar
    tela(`<main class="lic-fim">
      ${typeof mascoteAnim === 'function' ? mascoteAnim('frustrado') : '<img src="mascote/frustrado.webp" alt="">'}
      <h1>Acabaram <span>as vidas</span></h1>
      <p>Respira, relê a explicação e tenta de novo. Errar aqui é acertar na prova!</p>
      <div class="botoes2">
        ${erros.length ? `<button class="btn3d branco bt-entender" id="rever">${ic('livro')} REVER O QUE ERREI (${erros.length})</button>` : ''}
        <button class="btn3d" id="denovo">TENTAR DE NOVO</button>
        <button class="btn3d branco" id="volta">VOLTAR PARA A TRILHA</button>
      </div>
    </main>`);
    if (erros.length) document.getElementById('rever').onclick = () => abrirExplicacao(erros);
    document.getElementById('denovo').onclick = () => jogarLicao(exercicios, { titulo, aoTerminar, bonus, vidas: vidasIniciais, aoResponder, ensino });
    document.getElementById('volta').onclick = sair;
  }

  function fim() {
    pararJogo(); pararJogo = () => {};
    const pct = Math.round(100 * acertosDePrimeira / total), seg = Math.round((Date.now() - t0) / 1000);
    const ganho = xp + bonus;
    ganhar(ganho);
    if (aoTerminar) aoTerminar();
    som('fim');
    tela(`<main class="lic-fim">
      ${typeof mascoteAnim === 'function' ? mascoteAnim(pct >= 70 ? 'comemorando' : 'joinha', 'masc-pula') : `<img class="masc-pula" src="mascote/${pct >= 70 ? 'comemorando' : 'joinha'}.webp" alt="">`}
      <h1>Lição <span>concluída!</span></h1>
      <p class="fala">${pct === 100 ? 'GABARITOU!' : pct >= 70 ? 'TÁ FICANDO FERA!' : 'ERROU? AGORA NÃO ERRA MAIS!'}</p>
      <div class="caixas">
        <div class="cx cx-xp"><small>PONTOS</small><b>${premio('estrela')} <span id="xpfim">0</span></b></div>
        <div class="cx cx-prec"><small>${pct >= 90 ? 'MANDOU BEM' : 'PRECISÃO'}</small><b>${ic('alvo')} ${pct}%</b></div>
        <div class="cx cx-tempo"><small>TEMPO</small><b>${ic('relogio')} ${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}</b></div>
      </div>
      <div class="botoes2">
        ${erros.length ? `<button class="btn3d branco bt-entender" id="rever">${ic('livro')} REVER O QUE ERREI (${erros.length})</button>` : ''}
        <button class="btn3d verde" id="cont">SEGUIR</button>
      </div>
    </main>`);
    if (erros.length) document.getElementById('rever').onclick = () => abrirExplicacao(erros);
    contarAte(document.getElementById('xpfim'), ganho);
    if (pct >= 70) confete();
    document.getElementById('cont').onclick = sair;
  }

  if (ensino?.length) telaEnsino(ensino, () => { t0 = Date.now(); mostrar(); }, sair); else mostrar();
}

// voltar do navegador com o "Entenda o erro" aberto: some com ele
window.addEventListener('popstate', () => { document.querySelector('.explica')?.remove(); document.body.style.overflow = ''; });

// iniciar() é chamado no fim de navegacao.js (o último arquivo)
