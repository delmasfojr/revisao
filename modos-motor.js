// Modos de acesso — a parte sem tela: o que a 4ª aba mostra para cada aluno.
(function (raiz) {
  const EXTRAS = ['enem', 'concurso'], NOMES = { base: 'Base', enem: 'ENEM', concurso: 'Concurso' };
  // modos: os ativos do aluno. preferido: o último que ele abriu (só vale se ainda tiver acesso).
  function escolher(modos, preferido) {
    const meus = EXTRAS.filter(m => (modos || []).includes(m));
    if (!meus.length) return { tela: 'convite', rotulo: 'Modos', troca: false };
    const m = meus.includes(preferido) ? preferido : meus[0];
    return { tela: m, rotulo: NOMES[m], troca: meus.length > 1 };
  }
  // Em que ordem o "Continuar" procura a próxima etapa. Há dois caminhos: a Matemática do zero (z01, z02…) e o curso.
  // Segue o caminho da última etapa feita. Sem esse dado (quem é de antes da Matemática do zero): quem já fez aula do curso fica no curso; aluno novo começa do zero.
  function ordemDeEstudo(aulas, trilha, ultAula) {
    const doZero = n => /^z\d+$/.test(n), feitas = Object.keys(trilha || {}).filter(n => trilha[n] > 0);
    const noZero = ultAula ? doZero(ultAula) : !feitas.some(n => !doZero(n));
    const zero = aulas.filter(a => doZero(a.aula)), curso = aulas.filter(a => !doZero(a.aula));
    return noZero ? [...zero, ...curso] : [...curso, ...zero];
  }
  const API = { EXTRAS, NOMES, escolher, ordemDeEstudo };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.ModosMotor = API;
})(typeof window !== 'undefined' ? window : globalThis);
