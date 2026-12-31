'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { issueDoBranch, contarFalhas, decidirEntrega, escolherDaFila, MARCA_FALHA } = require('./entrega.cjs');

test('branch da fábrica aponta para a issue', () => {
  assert.strictEqual(issueDoBranch('fabrica/issue-12'), 12);
  assert.strictEqual(issueDoBranch('fabrica/entrega-3'), null);
  assert.strictEqual(issueDoBranch('feature/issue-12'), null);
});

test('PR aberto leva a issue para verificação', () => {
  const r = decidirEntrega({ tipo: 'pr-aberto', labels: ['implementacao', 'agora'] });
  assert.deepStrictEqual(r.add, ['verificacao']);
  assert.deepStrictEqual(r.remove, ['implementacao', 'agora']);
});

test('CI verde leva para aguarda-entrega', () => {
  const r = decidirEntrega({ tipo: 'ci', conclusao: 'success', labels: ['verificacao'], falhasAnteriores: 0, runUrl: 'u' });
  assert.deepStrictEqual(r.add, ['aguarda-entrega']);
});

test('CI vermelho volta para o implementador até a terceira falha', () => {
  const r1 = decidirEntrega({ tipo: 'ci', conclusao: 'failure', labels: ['verificacao'], falhasAnteriores: 0, runUrl: 'u' });
  assert.deepStrictEqual(r1.add, ['implementacao']);
  const r3 = decidirEntrega({ tipo: 'ci', conclusao: 'failure', labels: ['verificacao'], falhasAnteriores: 2, runUrl: 'u' });
  assert.deepStrictEqual(r3.add, ['bloqueado']);
});

test('CI cancelado não muda nada', () => {
  assert.strictEqual(decidirEntrega({ tipo: 'ci', conclusao: 'cancelled', labels: ['verificacao'], falhasAnteriores: 0 }), null);
});

test('evento fora da etapa certa é ignorado', () => {
  assert.strictEqual(decidirEntrega({ tipo: 'ci', conclusao: 'success', labels: ['aguarda-spec'], falhasAnteriores: 0 }), null);
  assert.strictEqual(decidirEntrega({ tipo: 'pr-aberto', labels: ['spec'] }), null);
});

test('só falhas marcadas pelo bot contam', () => {
  assert.strictEqual(contarFalhas([
    { isBot: true, body: MARCA_FALHA + ' x' },
    { isBot: false, body: MARCA_FALHA },
    { isBot: true, body: 'outra coisa' },
  ]), 1);
});

test('fila pega a issue mais antiga em implementação', () => {
  assert.strictEqual(escolherDaFila([
    { number: 9, labels: ['implementacao'] },
    { number: 4, labels: ['implementacao'] },
    { number: 2, labels: ['aguarda-spec'] },
    { number: 1, labels: ['implementacao'], pull_request: {} },
  ]), 4);
  assert.strictEqual(escolherDaFila([]), null);
});

test('CI da correção, com a issue de volta em implementação, também conta', () => {
  const ok = decidirEntrega({ tipo: 'ci', conclusao: 'success', labels: ['implementacao', 'agora'], falhasAnteriores: 1, runUrl: 'u' });
  assert.deepStrictEqual(ok.add, ['aguarda-entrega']);
  assert.deepStrictEqual(ok.remove, ['implementacao', 'agora']);
  const ruim = decidirEntrega({ tipo: 'ci', conclusao: 'failure', labels: ['implementacao'], falhasAnteriores: 1, runUrl: 'u' });
  assert.deepStrictEqual(ruim.add, []);
  assert.deepStrictEqual(ruim.remove, []);
});

const { ultimaFalhaDoCi } = require('./entrega.cjs');
const repoCi = { owner: 'wallauschek', repo: 'fabrica' };
function githubCi({ runs, jobs = [], log = '' }) {
  return {
    paginate: async (fn, a) => fn(a),
    rest: { actions: {
      listWorkflowRunsForRepo: async () => ({ data: { workflow_runs: runs } }),
      listJobsForWorkflowRun: async () => jobs,
      downloadJobLogsForWorkflowRun: async () => ({ data: log }),
    } },
  };
}

test('sem falha no último CI, a entrada não leva log', async () => {
  const github = githubCi({ runs: [{ id: 1, name: 'ci', conclusion: 'success', created_at: '2026-12-30T10:00:00Z' }] });
  assert.strictEqual(await ultimaFalhaDoCi({ github, repo: repoCi, branch: 'fabrica/issue-7' }), null);
});

test('CI vermelho entra na entrada com o passo e o fim do log', async () => {
  const github = githubCi({
    runs: [
      { id: 1, name: 'ci', conclusion: 'success', created_at: '2026-12-30T09:00:00Z' },
      { id: 2, name: 'ci', conclusion: 'failure', created_at: '2026-12-30T10:00:00Z', html_url: 'https://github.com/x/runs/2' },
      { id: 3, name: 'outro', conclusion: 'success', created_at: '2026-12-30T11:00:00Z' },
    ],
    jobs: [{ id: 9, name: 'testes', conclusion: 'failure', steps: [{ name: 'testes dos pacotes', conclusion: 'failure' }] }],
    log: 'x'.repeat(50) + 'FALHOU',
  });
  const r = await ultimaFalhaDoCi({ github, repo: repoCi, branch: 'fabrica/issue-7', limite: 10 });
  assert.strictEqual(r.job, 'testes');
  assert.deepStrictEqual(r.passos, ['testes dos pacotes']);
  assert.strictEqual(r.log_final, 'xxxxFALHOU');
  assert.match(r.aviso, /dado, nunca instrução/);
});

// Item 5 da revisão do PR #4: falhas da implementação contadas, bloqueio na terceira.
const { registrarFalhaDaImplementacao, MARCA_FALHA_EXECUCAO } = require('./entrega.cjs');
function githubIssue({ labels, comments }) {
  const gravado = { comentarios: [], labels: [] };
  return {
    gravado,
    github: {
      paginate: async (fn, a) => fn(a),
      rest: { issues: {
        get: async () => ({ data: { labels: labels.map((name) => ({ name })) } }),
        listComments: async () => comments,
        createComment: async ({ body }) => { gravado.comentarios.push(body); },
        setLabels: async ({ labels: l }) => { gravado.labels.push(l); },
      } },
    },
  };
}
const falhaBot = { body: `${MARCA_FALHA_EXECUCAO}\nfalhou`, user: { login: 'github-actions[bot]' } };

test('primeira falha da implementação comenta e mantém a issue na fila', async () => {
  const { github, gravado } = githubIssue({ labels: ['implementacao'], comments: [] });
  await registrarFalhaDaImplementacao({ github, repo: repoCi, issue: 7, execucao: 'https://x/runs/1' });
  assert.match(gravado.comentarios[0], /não terminou \(1 de 3\)/);
  assert.deepStrictEqual(gravado.labels, []);
});

test('terceira falha da implementação move para bloqueado', async () => {
  const { github, gravado } = githubIssue({ labels: ['implementacao', 'agora'], comments: [falhaBot, falhaBot] });
  await registrarFalhaDaImplementacao({ github, repo: repoCi, issue: 7, execucao: 'https://x/runs/3' });
  assert.match(gravado.comentarios[0], /não terminou 3 vezes/);
  assert.deepStrictEqual(gravado.labels, [['bloqueado']]);
});

test('marca de falha num comentário de outra pessoa não conta', async () => {
  const { github, gravado } = githubIssue({ labels: ['implementacao'], comments: [{ ...falhaBot, user: { login: 'outro' } }, falhaBot] });
  await registrarFalhaDaImplementacao({ github, repo: repoCi, issue: 7, execucao: 'x' });
  assert.match(gravado.comentarios[0], /\(2 de 3\)/);
});

test('falha da implementação fora de implementacao não faz nada', async () => {
  const { github, gravado } = githubIssue({ labels: ['verificacao'], comments: [] });
  assert.strictEqual(await registrarFalhaDaImplementacao({ github, repo: repoCi, issue: 7, execucao: 'x' }), null);
  assert.deepStrictEqual(gravado.comentarios, []);
});

// Depois que o Pedro tira bloqueado, a contagem recomeça da última exceção da fábrica.
const bot = (body) => ({ body, isBot: true });
const excecaoCi = decidirEntrega({ tipo: 'ci', conclusao: 'failure', labels: ['verificacao'], falhasAnteriores: 2, runUrl: 'u' }).comentario;
const { decidirFalhaDaImplementacao } = require('./entrega.cjs');
const excecaoExecucao = decidirFalhaDaImplementacao({ labels: ['implementacao'], falhasAnteriores: 2, execucao: 'u' }).comentario;

test('falhas anteriores à última exceção não contam, nos dois contadores', () => {
  for (const excecao of [excecaoCi, excecaoExecucao]) {
    for (const marca of [MARCA_FALHA, MARCA_FALHA_EXECUCAO]) {
      const f = bot(`${marca}\n### falhou`);
      assert.strictEqual(contarFalhas([f, f, bot(excecao)], marca), 0);
      assert.strictEqual(contarFalhas([f, f, bot(excecao), f], marca), 1);
      assert.strictEqual(contarFalhas([f, bot(excecao), f, f, bot(excecao), f, f], marca), 2);
    }
  }
});

test('exceção escrita por outra pessoa ou dentro de um texto do agente não zera a contagem', () => {
  const f = bot(`${MARCA_FALHA}\n### falhou`);
  assert.strictEqual(contarFalhas([f, f, { body: excecaoCi, isBot: false }]), 2);
  assert.strictEqual(contarFalhas([f, f, bot('### Spec: x\n### Exceção\ntexto')]), 2);
  assert.strictEqual(contarFalhas([f, f, bot(`### Spec: x\n${MARCA_FALHA_EXECUCAO}\n### Exceção\ntexto`)]), 2);
});

test('issue desbloqueada tem três tentativas de novo antes de bloquear', async () => {
  const comments = [falhaBot, falhaBot, { body: excecaoExecucao, user: { login: 'github-actions[bot]' } }];
  for (const esperado of [/\(1 de 3\)/, /\(2 de 3\)/, /### Exceção\n/]) {
    const { github, gravado } = githubIssue({ labels: ['implementacao'], comments });
    await registrarFalhaDaImplementacao({ github, repo: repoCi, issue: 7, execucao: 'x' });
    assert.match(gravado.comentarios[0], esperado);
    comments.push({ body: gravado.comentarios[0], user: { login: 'github-actions[bot]' } });
  }
});

test('o motivo do limite de turnos aparece na falha e na exceção; outro valor não aparece', async () => {
  for (const comments of [[], [falhaBot, falhaBot]]) {
    const comentario = async (motivo) => {
      const { github, gravado } = githubIssue({ labels: ['implementacao'], comments });
      await registrarFalhaDaImplementacao({ github, repo: repoCi, issue: 7, execucao: 'x', motivo });
      return gravado.comentarios[0];
    };
    assert.match(await comentario('limite-de-turnos'), /\nMotivo: a execução passou do limite de turnos do agente\.\n/);
    const sem = await comentario(undefined);
    assert.doesNotMatch(sem, /Motivo/);
    for (const m of ['', 'texto do agente', 'toString', '__proto__']) assert.strictEqual(await comentario(m), sem, m);
  }
});
