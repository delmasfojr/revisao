// Modos de acesso: Base (todos), ENEM e Concurso (comprados à parte). A 4ª aba da barra acompanha o que o aluno tem.
// Quem protege o conteúdo é o banco (tem_modo, em supabase/03-modos.sql); aqui só se monta a tela certa.
const MM = window.ModosMotor;
let MODOS = [];   // modos ativos de quem está logado (app.js preenche ao entrar)
const temModo = m => MODOS.includes(m);
const abaModo = () => MM.escolher(MODOS, Backend.ler('rev_modo', null));
// aula que o aluno ainda pode abrir (a de um modo vencido continua no progresso, mas não abre)
const podeAbrir = num => /^e\d\d$/.test(num) ? temModo('enem') : listaAulas().some(a => a.aula === num);

function telaModo() {
  return { enem: () => telaPlanoEnem(), concurso: telaPlanoConcurso, convite: telaConvites }[abaModo().tela]();
}

// Quem tem os dois modos troca aqui; o escolhido fica guardado neste aparelho.
function seletorModo(atual) {
  if (!abaModo().troca) return '';
  return `<div class="modo-troca" role="group" aria-label="Escolha o modo">${MM.EXTRAS.map(m =>
    `<button data-modo="${m}" class="${m === atual ? 'on' : ''}" aria-pressed="${m === atual}">${MM.NOMES[m]}</button>`).join('')}</div>`;
}
function ligarSeletorModo() {
  raiz.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { Backend.gravar('rev_modo', b.dataset.modo); telaModo(); });
}

function telaPlanoConcurso() {
  if (!temModo('concurso')) return telaModo();
  return telaTrilha('concurso');
}

// ---------- quem só tem a Base: convite de cada modo ----------
const CONVITES = [
  { modo: 'enem', link: 'linkEnem', fig: 'desafiando', txt: 'Plano montado pelo que mais cai: nivelamento, 43 ilhas e questões no formato da prova.' },
  { modo: 'concurso', link: 'linkConcurso', fig: 'explicando', txt: 'Raciocínio lógico e matemática do jeito que as bancas cobram.' }
];
function telaConvites() {
  history.replaceState({ t: 'modos' }, '');
  const cfg = window.CONFIG || {};
  tela(`${topoTrilha()}<main class="trilha">
    <h1 style="margin-top:16px">Qual é o seu <span>objetivo?</span></h1>
    <p class="pg-sub">Você já tem a Base. Some um modo e estude direto para a sua prova.</p>
    ${CONVITES.map(c => `<section class="modo-card"><img src="mascote/${c.fig}.webp" alt=""><div>
      <h2>${ic('cadeado')} Modo ${MM.NOMES[c.modo]}</h2><p>${c.txt}</p>
      ${/^https:\/\//.test(cfg[c.link] || '') ? `<a class="btn3d" href="${esc(cfg[c.link])}" target="_blank" rel="noopener">QUERO O ${MM.NOMES[c.modo].toUpperCase()}</a>` : '<em>Em breve</em>'}</div></section>`).join('')}
  </main>${barraInferior('modo')}`);
  ligarBarra();
}
