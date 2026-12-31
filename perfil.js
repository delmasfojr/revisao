// Aba Perfil: quem é o aluno, atalhos (progresso, agenda), preferências, senha e sair da conta.
// Nome e avatar ficam em P.nome e P.avatar (vão com o progresso para o banco); o som é do aparelho.
const AVATARES = ['joinha', 'estudando', 'pensando', 'explicando', 'desafiando', 'ideia', 'capa', 'cafe'];
const avatarAtual = () => AVATARES.includes(P.avatar) ? P.avatar : AVATARES[0];
const nomeDoAluno = () => P.nome || (USER?.email || '').split('@')[0] || 'Aluno';

function telaPerfil() {
  history.replaceState({ t: 'perfil' }, '');
  const licoes = Object.values(P.trilha || {}).reduce((s, n) => s + n, 0), somLigado = Backend.ler('rev_som', true);
  tela(`<div class="topo-trilha"><div class="marca">Meu <span>perfil</span></div></div>
    <main class="progresso pf">
      <section class="pf-quem">
        <button class="pf-foto" id="pf-foto" aria-label="Trocar a figura do perfil"><img src="mascote/${avatarAtual()}.webp" alt=""></button>
        <div><b>${esc(nomeDoAluno())}</b><small>${esc(USER?.email || '')}</small><em>${ACESSO === 'professor' ? 'Professor' : MODOS.map(m => MM.NOMES[m]).join(' · ')}</em></div>
      </section>
      <div class="pf-avatares" id="pf-avatares" hidden>${AVATARES.map(a => `<button data-avatar="${a}" class="${a === avatarAtual() ? 'on' : ''}" aria-label="Figura ${a}"><img src="mascote/${a}.webp" alt=""></button>`).join('')}</div>
      <form class="pf-nome" id="pf-form" hidden>
        <label for="pf-nome">Como quer ser chamado?</label>
        <input id="pf-nome" maxlength="30" autocomplete="given-name" value="${esc(P.nome || '')}" required>
        <button class="btn3d verde">SALVAR</button>
      </form>
      <section class="pf-nums">
        <div>${premio('fogo')}<b>${sequenciaAtual()}</b><small>dias seguidos</small></div>
        <div>${premio('estrela')}<b>${P.xp || 0}</b><small>pontos</small></div>
        <div>${premio('trofeu')}<b>${licoes}</b><small>lições</small></div>
      </section>

      <h2 class="pg-h">Meu <span>estudo</span></h2>
      <div class="pf-lista">
        ${itemLista('pf-prog', 'grafico', 'Progresso e conquistas', 'Tempo de estudo, medalhas e o que falta melhorar')}
        ${itemLista('pf-agenda', 'relogio', 'Minha agenda', 'Seus horários e quanto estudar por dia')}
      </div>
      ${ACESSO === 'professor' ? `<h2 class="pg-h">Área do <span>professor</span></h2>
      <div class="pf-lista">${itemLista('pf-painel', 'engrenagem', 'Painel do professor', 'Liberar alunos e ver o que eles mais erram')}</div>` : ''}

      <h2 class="pg-h">Minha <span>conta</span></h2>
      <div class="pf-lista">
        ${itemLista('pf-editar', 'perfil', 'Mudar meu nome', '')}
        ${itemLista('pf-senha', 'cadeado', 'Trocar a senha', '')}
        <button class="pf-linha" id="pf-som" role="switch" aria-checked="${somLigado}">${ic('raio')}<span><b>Sons do app</b><small>Só neste aparelho</small></span><u class="pf-chave"></u></button>
      </div>
      <button class="btn3d branco pf-sair" id="pf-sair">SAIR DA CONTA</button>
      <p class="pg-sub pf-nota">Seu progresso fica guardado na sua conta. É só entrar de novo.</p>
    </main>
    ${barraInferior('perfil')}`);
  ligarBarra();
  const $ = id => document.getElementById(id);
  $('pf-foto').onclick = () => { $('pf-avatares').hidden = !$('pf-avatares').hidden; };
  raiz.querySelectorAll('[data-avatar]').forEach(b => b.onclick = () => { P.avatar = b.dataset.avatar; salvar(); telaPerfil(); });
  $('pf-editar').onclick = () => { $('pf-form').hidden = false; $('pf-nome').focus(); $('pf-form').scrollIntoView({ block: 'center' }); };
  $('pf-form').onsubmit = e => { e.preventDefault(); const n = $('pf-nome').value.trim(); if (!n) return; P.nome = n; salvar(); telaPerfil(); toast('Nome salvo.'); };
  $('pf-prog').onclick = telaProgresso;
  $('pf-agenda').onclick = () => telaAgenda(!P.agenda);
  if ($('pf-painel')) $('pf-painel').onclick = () => { location.href = 'painel.html'; };
  $('pf-senha').onclick = telaTrocarSenha;
  $('pf-som').onclick = () => { const liga = !Backend.ler('rev_som', true); Backend.gravar('rev_som', liga); $('pf-som').setAttribute('aria-checked', liga); som('ok'); };
  $('pf-sair').onclick = async () => {
    if (!confirm('Sair da sua conta neste aparelho?')) return;
    $('pf-sair').disabled = true; $('pf-sair').textContent = 'SAINDO…';
    await Backend.sair(); telaLogin();
  };
}

function telaTrocarSenha() {
  marcar('senha');
  tela(`<div class="topo-trilha"><button class="pf-volta" id="ts-volta" aria-label="Voltar ao perfil">←</button><div class="marca">Trocar a <span>senha</span></div></div>
    <main class="progresso pf"><form id="ts">
      <input type="email" autocomplete="username" value="${esc(USER?.email || '')}" hidden readonly>
      <label for="ts1">Nova senha (mínimo 6 caracteres)</label>
      <input id="ts1" type="password" autocomplete="new-password" minlength="6" required>
      <label for="ts2">Repita a senha</label>
      <input id="ts2" type="password" autocomplete="new-password" minlength="6" required>
      <button class="btn3d verde" style="margin-top:18px">SALVAR SENHA</button>
      <div class="erro" id="tserr"></div></form></main>
    ${barraInferior('perfil')}`);
  ligarBarra();
  document.getElementById('ts-volta').onclick = voltar;
  document.getElementById('ts').onsubmit = async e => {
    e.preventDefault();
    const s = document.getElementById('ts1').value, err = document.getElementById('tserr'), b = e.target.querySelector('.btn3d');
    err.textContent = '';
    if (s !== document.getElementById('ts2').value) { err.textContent = 'As duas senhas não estão iguais.'; return; }
    b.disabled = true;
    const r = await Backend.criarSenha(s).catch(() => ({ ok: false, erro: 'Sem conexão. Tente de novo.' }));
    b.disabled = false;
    if (!r.ok) { err.textContent = r.erro; return; }
    USER = await Backend.usuario(); voltar(); toast('Senha trocada.');
  };
}
