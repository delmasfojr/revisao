// Painel do professor: bloco da liberação automática da Hotmart (produtos ligados ao app e compras recebidas).
// Carregado antes do painel.js, que chama blocoHotmart() depois de montar a tela. Banco: supabase/04-hotmart.sql.
const HOT = { planos: [], compras: [], ver: 'todas', busca: '', aberto: null };
const PRAZO_HOT = d => d ? (PRAZOS.find(x => x[0] === String(d)) || [0, `${d} dias`])[1] : 'Sem prazo';

// O que mostrar em cada compra. "grave" = pede alguma coisa do professor.
function situacaoCompra(c) {
  if (c.status === 'devolvida') return { tipo: 'vencido', txt: 'Reembolsada: acesso retirado' };
  if (c.status === 'cancelada') return { tipo: 'vencido', txt: 'Cancelada' };
  if (!c.modos) return { tipo: 'perto', grave: true, txt: 'Paga, mas o produto ainda não abre nada' };
  if (c.ignorar) return { tipo: 'vencido', txt: 'Você tirou este acesso' };
  return situacao({ expira_em: c.fim });
}
// Produtos que já venderam e ainda não estão ligados a nenhum modo.
function produtosSoltos(compras, planos) {
  const m = new Map(), tem = new Set(planos.map(p => p.codigo));
  for (const c of compras) if (c.status === 'paga' && !c.modos && c.produto && !tem.has(c.produto)) {
    if (!m.has(c.produto)) m.set(c.produto, { codigo: c.produto, nome: c.produto_nome || '', n: 0 });
    m.get(c.produto).n++;
  }
  return [...m.values()];
}
const nomesModos = l => ORDEM_MODOS.filter(x => l.includes(x)).map(x => NOME_MODO[x]).join(' + ');

async function blocoHotmart() {
  if (!Backend.online) return;
  let el = document.getElementById('hotmart');
  if (!el) {
    document.getElementById('alunos').closest('.sec-p').insertAdjacentHTML('afterend', '<div class="sec-p" id="hotmart"></div>');
    el = document.getElementById('hotmart');
  }
  const sb = Backend.banco(), titulo = '<h2>Vendas da <span>Hotmart</span></h2>';
  const [p, c] = await Promise.all([sb.from('planos').select('*').order('nome'), sb.from('compras').select('*').order('paga_em', { ascending: false }).limit(1000)]);
  const erro = p.error || c.error;
  if (erro) {
    const falta = ['PGRST205', '42P01'].includes(erro.code);
    el.innerHTML = titulo + (falta ? '<p class="vazio">A liberação automática ainda não foi ligada. Por enquanto, libere os alunos no quadro de cima.</p>' : `<p class="erro">${esc(erro.message)}</p>`);
    return;
  }
  HOT.planos = p.data; HOT.compras = c.data;
  const soltos = produtosSoltos(HOT.compras, HOT.planos), espera = HOT.compras.filter(x => situacaoCompra(x).grave).length;
  if (!espera) HOT.ver = 'todas';
  const produto = (x, solto) => `<div class="aluno-m"><div class="aluno"><span>${esc(x.nome || 'Produto')}<small>Código ${esc(x.codigo)}${solto ? ` · ${x.n} compra${x.n === 1 ? '' : 's'} sem acesso` : ''}</small></span></div>
      <div class="modo-al"><small class="pz ${solto ? 'perto' : ''}">${solto ? 'Ainda não abre nada no app' : `Abre ${nomesModos(x.modos)} · ${PRAZO_HOT(x.dias)}`}</small>
      <button class="mudar" data-plano="${esc(x.codigo)}">${solto ? 'escolher o que abre' : 'mudar'}</button>${solto ? '' : `<button data-solta="${esc(x.codigo)}">desligar</button>`}</div></div>`;
  el.innerHTML = `${titulo}
    <p class="vazio">Quem compra um produto ligado aqui entra sozinho no app. Reembolso tira o acesso. Alunos liberados por você no quadro de cima não mudam.</p>
    <div id="hot-planos">${soltos.map(x => produto(x, true)).join('')}${HOT.planos.map(x => produto(x)).join('')}</div>
    <button class="mini" id="hot-novo" style="margin-top:8px">Ligar um produto pelo código</button>
    <h3 style="margin:18px 0 4px">Compras${HOT.compras.length ? ` (${HOT.compras.length}${HOT.compras.length === 1000 ? ' mais recentes' : ''})` : ''}</h3>
    ${espera && espera < HOT.compras.length ? `<div class="filtro"><button class="mini filtro-al ${HOT.ver === 'todas' ? 'on' : ''}" data-hver="todas">Todas</button><button class="mini filtro-al ${HOT.ver === 'espera' ? 'on' : ''}" data-hver="espera">Sem acesso (${espera})</button></div>` : ''}
    ${HOT.compras.length > 8 ? `<input id="hot-busca" type="search" placeholder="Procurar nome ou e-mail" aria-label="Procurar compra" value="${esc(HOT.busca)}" style="margin-top:8px">` : ''}
    <div id="hot-lista"></div>`;
  el.querySelectorAll('[data-hver]').forEach(b => b.onclick = () => { HOT.ver = b.dataset.hver; el.querySelectorAll('[data-hver]').forEach(x => x.classList.toggle('on', x === b)); listarCompras(); });
  const q = document.getElementById('hot-busca'); if (q) q.oninput = () => { HOT.busca = q.value; listarCompras(); }; else HOT.busca = '';
  el.querySelectorAll('[data-plano]').forEach(b => b.onclick = () => {
    const cod = b.dataset.plano; editarPlano(b.closest('.aluno-m'), HOT.planos.find(x => x.codigo === cod) || soltos.find(x => x.codigo === cod));
  });
  el.querySelectorAll('[data-solta]').forEach(b => b.onclick = () => {
    if (confirm('Desligar este produto do app? Quem comprar daqui para a frente não entra sozinho. Quem já comprou continua com o acesso.')) chamarHot('tirar_plano', { p_codigo: b.dataset.solta });
  });
  document.getElementById('hot-novo').onclick = e => editarPlano(e.target, null);
  listarCompras();
}

async function chamarHot(nome, dados) {
  const { data, error } = await Backend.banco().rpc(nome, dados);
  if (error) { alert('Erro: ' + error.message); return null; }
  await blocoHotmart();
  return data ?? true;
}

function editarPlano(depoisDe, x) {
  const aberto = document.getElementById('hot-form'), mesmo = aberto?.previousElementSibling === depoisDe;
  aberto?.remove(); if (mesmo) return;
  const ja = x && x.modos, dias = ja && x.dias ? String(x.dias) : ja ? '' : '365';
  const op = PRAZOS.filter(p => p[0] !== 'data'); if (dias && !op.some(p => p[0] === dias)) op.push([dias, `${dias} dias`]);
  depoisDe.insertAdjacentHTML('afterend', `<div id="hot-form" class="novo-prazo">
    ${x ? '' : '<label for="hot-cod">Código do produto na Hotmart (ou da oferta)</label><input id="hot-cod" autocomplete="off">'}
    <label for="hot-nome">Nome para você reconhecer</label><input id="hot-nome" value="${esc(x?.nome || '')}">
    <fieldset class="modos-novo"><legend>O que ele abre?</legend>${ORDEM_MODOS.map(v => `<label><input type="checkbox" name="hot-modo" value="${v}" ${ja && x.modos.includes(v) ? 'checked' : ''}> ${NOME_MODO[v]}</label>`).join('')}</fieldset>
    <label for="hot-dias" style="margin-top:12px">Por quanto tempo, contando da compra?</label>
    <select id="hot-dias" class="sel">${op.map(([v, t]) => `<option value="${v}" ${v === dias ? 'selected' : ''}>${v ? t : 'Sem prazo'}</option>`).join('')}</select>
    <p class="vazio">Produto de assinatura não usa esse tempo: vale até a próxima cobrança, com 3 dias de folga.</p>
    ${ja ? '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="hot-todos" style="width:20px;height:20px;margin:0"> Mudar também quem já comprou</label>' : ''}
    <button class="principal" id="hot-ok">Salvar</button></div>`);
  document.getElementById('hot-ok').onclick = async e => {
    const cod = x ? x.codigo : document.getElementById('hot-cod').value.trim(), modos = [...document.querySelectorAll('[name=hot-modo]:checked')].map(i => i.value);
    if (!cod) return alert('Escreva o código do produto.');
    if (!modos.length) return alert('Marque o que o produto abre.');
    e.target.disabled = true;
    const n = await chamarHot('salvar_plano', { p_codigo: cod, p_nome: document.getElementById('hot-nome').value.trim() || null, p_modos: modos,
      p_dias: +document.getElementById('hot-dias').value || null, p_todos: !!document.getElementById('hot-todos')?.checked });
    if (n === null) e.target.disabled = false;
    else alert('Produto salvo.' + (typeof n === 'number' && n ? ` ${n} compra${n === 1 ? ' atualizada' : 's atualizadas'}.` : ''));
  };
}

function listarCompras() {
  const t = HOT.busca.trim().toLowerCase(), el = document.getElementById('hot-lista');
  const l = HOT.compras.filter(c => (HOT.ver === 'todas' || situacaoCompra(c).grave) && (!t || `${c.email} ${c.nome || ''}`.toLowerCase().includes(t)));
  el.innerHTML = l.slice(0, 50).map(c => {
    const s = situacaoCompra(c), muda = c.status === 'paga' && c.modos;
    return `<div class="aluno-m"><div class="aluno"><span>${esc(c.nome || c.email)}<small>${esc(c.nome ? c.email : '')}</small></span></div>
      <div class="modo-al"><small>${c.modos ? nomesModos(c.modos) : esc(c.produto_nome || 'Produto')} · ${dataBr(c.paga_em)}<br><span class="pz ${s.tipo}">${s.txt}</span></small>
      ${muda ? `<button ${c.ignorar ? 'class="mudar"' : ''} data-compra="${esc(c.transacao)}">${c.ignorar ? 'devolver' : 'tirar'}</button>` : ''}</div></div>`;
  }).join('') + (l.length > 50 ? '<p class="vazio">Mostrando as 50 mais recentes. Use a busca para achar as outras.</p>' : '')
    || `<p class="vazio">${HOT.compras.length ? 'Nenhuma compra aqui.' : 'Nenhuma compra recebida ainda.'}</p>`;
  el.querySelectorAll('[data-compra]').forEach(b => b.onclick = () => {
    const c = HOT.compras.find(x => x.transacao === b.dataset.compra);
    if (c.ignorar || confirm(`Tirar do app o acesso desta compra de ${c.email}? Isso não faz reembolso na Hotmart.`)) chamarHot('ignorar_compra', { p_transacao: c.transacao, p_ignorar: !c.ignorar });
  });
}
