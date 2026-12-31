// Navegação: as 5 abas (Hoje, Aulas, Praticar, ENEM/Concurso/Modos, Perfil), a tela Praticar e o "voltar".
// Carregar por ÚLTIMO: é aqui que o app começa (iniciar()).
// Cada tela anota onde está em history.state.t. Telas de aba usam replaceState; telas de dentro usam marcar().
// Assim, voltar (seta da tela ou botão do celular) leva para a tela de onde a pessoa veio.
var ABA = 'dia';   // última aba aberta (barraInferior atualiza)
const IR_ABA = { dia: () => telaMeuDia(), trilha: () => telaInicio(), praticar: () => telaPraticar(), modo: () => telaModo(), perfil: () => telaPerfil() };
const ROTAS = {
  meudia: IR_ABA.dia, inicio: IR_ABA.trilha, praticar: IR_ABA.praticar, enem: () => telaPlanoEnem(), concurso: () => telaPlanoConcurso(), modos: IR_ABA.modo, perfil: IR_ABA.perfil,
  cards: () => telaCards(), erros: () => telaCaderno(), progresso: () => telaProgresso(), agenda: () => telaAgenda(!P.agenda), senha: () => telaTrocarSenha(),
  aula: s => telaAula(s.num), questoes: s => telaFiltroQuestoes(s.aulas),
  nivel: () => telaNivelamento(), banco: async () => telaBancoEnem(await carregarEnem('emapa'))
};
const DE_DENTRO = ['jogo', 'aula', 'questoes', 'cards', 'erros', 'progresso', 'agenda', 'senha', 'nivel', 'banco', 'casa', 'moldes'];

function marcar(t, dados) {
  history[history.state?.t === t ? 'replaceState' : 'pushState']({ t, ...dados }, '');
}
function voltar() {
  if (DE_DENTRO.includes(history.state?.t)) history.back();   // sempre há uma tela do app embaixo
  else IR_ABA[ABA]();
}
window.addEventListener('popstate', async e => {
  if (!P) return;
  try { await carregarAulas(); await (ROTAS[e.state?.t] || IR_ABA[ABA])(e.state || {}); }
  catch (x) { console.error(x); IR_ABA[ABA](); }
});

// ---------- peças usadas em mais de uma tela ----------
function itemLista(id, icone, titulo, sub, num) {
  return `<button class="pf-linha" id="${id}">${ic(icone)}<span><b>${titulo}</b>${sub ? `<small>${sub}</small>` : ''}</span>${num ? `<em class="pr-num">${num > 99 ? '99+' : num}</em>` : ''}<i>›</i></button>`;
}
const cardsPendentes = () => listaAulas().flatMap(a => AULAS[a.aula].cards).filter(c => pendente(c.id));
function jogarRevisaoDoDia() {
  const dev = cardsPendentes();
  if (!dev.length) return toast('Nada pendente agora. Bora treinar um baralho?');
  jogarFlash(embaralhar(dev).slice(0, 30), 'Revisão do dia');
}

// ---------- aba Praticar ----------
async function telaPraticar() {
  history.replaceState({ t: 'praticar' }, '');
  try { await carregarAulas(); } catch (e) { console.error(e); return toast('Não consegui carregar as aulas. Tente de novo.'); }
  migrarCaderno();
  const todos = listaAulas().flatMap(a => AULAS[a.aula].cards), dev = cardsPendentes().length, err = contarCaderno();
  const qs = listaAulas().flatMap(a => questoesDa(AULAS[a.aula])), fraco = pontoFraco();
  tela(`${topoTrilha()}<main class="trilha">
    <h1 style="margin-top:16px">Bora <span>praticar</span></h1>
    <button class="revdia-cards ${dev ? '' : 'vazia'}" id="pr-rev"><img src="mascote/${dev ? 'desafiando' : 'cafe'}.webp" alt="">
      <span><b>Revisão do dia</b><small>${dev ? `${dev} card${dev > 1 ? 's' : ''} esperando por você` : 'Nada pendente agora. Bora treinar?'}</small></span></button>
    <h2 class="pg-h">Consertar <span>erros</span></h2>
    <div class="pf-lista">
      ${itemLista('pr-err', 'caderno', 'Caderno de erros', err ? 'Refaça o que você errou' : 'Nenhum erro pendente', err)}
      ${fraco ? itemLista('pr-fraco', 'raio', 'Treinar ponto fraco', esc(fraco.topico)) : ''}
    </div>
    <h2 class="pg-h">Treinar <span>por aula</span></h2>
    <div class="pf-lista">
      ${itemLista('pr-cards', 'cards', 'Flashcards', `${todos.filter(c => dominado(c.id)).length} de ${todos.length} cards dominados`)}
      ${itemLista('pr-q', 'questoes', 'Banco de questões', `${qs.length} questões com resolução · ${resumoQ(qs)}`)}
    </div>
  </main>${barraInferior('praticar')}`);
  ligarBarra();
  const liga = (id, f) => { const b = document.getElementById(id); if (b) b.onclick = f; };
  liga('pr-rev', jogarRevisaoDoDia); liga('pr-err', telaCaderno); liga('pr-cards', telaCards);
  liga('pr-fraco', () => telaAula(fraco.aula));
  liga('pr-q', () => telaFiltroQuestoes(listaAulas().map(a => a.aula)));
}

iniciar();
