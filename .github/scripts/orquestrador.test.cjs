'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { decide, currentState, parseCommand, novasLabels, descartados, run, BOT, VISTO, DESCARTADO } = require('./orquestrador.cjs');

const owner = 'wallauschek';
const base = { owner, actor: owner, association: 'OWNER', labels: [], agentes: true };
const semEfeito = (r) => r && r.add.length === 0 && r.remove.length === 0 && !r.run;

test('issue do Pedro entra na triagem', () => {
  assert.deepStrictEqual(decide({ ...base, kind: 'opened' }).add, ['triagem']);
});

test('issue de outra pessoa não entra no fluxo', () => {
  assert.strictEqual(decide({ ...base, kind: 'opened', actor: 'outra', association: 'NONE' }), null);
});

test('mesmo login sem ser OWNER não conta', () => {
  assert.strictEqual(decide({ ...base, kind: 'opened', association: 'CONTRIBUTOR' }), null);
});

test('/aprovar do Pedro libera a implementação', () => {
  const r = decide({ ...base, kind: 'comment', body: '/aprovar', labels: ['aguarda-spec'] });
  assert.deepStrictEqual(r.add, ['implementacao']);
  assert.deepStrictEqual(r.remove, ['aguarda-spec']);
});

test('/aprovar de outra pessoa é ignorado', () => {
  assert.strictEqual(decide({ ...base, kind: 'comment', body: '/aprovar', labels: ['aguarda-spec'], actor: 'bot', association: 'NONE' }), null);
});

test('/aprovar fora de aguarda-spec não muda nada', () => {
  assert.ok(semEfeito(decide({ ...base, kind: 'comment', body: '/aprovar', labels: ['triagem'] })));
});

test('/aprovar no meio do texto não conta', () => {
  assert.strictEqual(parseCommand('pode /aprovar'), null);
});

test('/agora antecipa a implementação e dispara na hora', () => {
  const r = decide({ ...base, kind: 'comment', body: '/agora', labels: ['implementacao'] });
  assert.deepStrictEqual(r.add, ['agora']);
  assert.strictEqual(r.run, 'implementacao');
  assert.ok(semEfeito(decide({ ...base, kind: 'comment', body: '/agora', labels: ['spec'] })));
});

test('/agora repetido não duplica a label mas dispara de novo', () => {
  const r = decide({ ...base, kind: 'comment', body: '/agora', labels: ['implementacao', 'agora'] });
  assert.deepStrictEqual(r.add, []);
  assert.strictEqual(r.run, 'implementacao');
});

test('/agora com agentes desligados marca a label mas não roda', () => {
  const r = decide({ ...base, agentes: false, kind: 'comment', body: '/agora', labels: ['implementacao'] });
  assert.deepStrictEqual(r.add, ['agora']);
  assert.strictEqual(r.run, '');
});

test('/aprovar não dispara o implementador: ele entra na fila da madrugada', () => {
  assert.strictEqual(decide({ ...base, kind: 'comment', body: '/aprovar', labels: ['aguarda-spec'] }).run, '');
});

test('comando em PR é ignorado', () => {
  assert.strictEqual(decide({ ...base, kind: 'comment', body: '/aprovar', labels: ['aguarda-spec'], isPullRequest: true }), null);
});

test('fechar como concluída limpa os estados', () => {
  const r = decide({ ...base, kind: 'closed-completed', labels: ['aguarda-entrega', 'agora'] });
  assert.deepStrictEqual(r.add, ['concluida']);
  assert.deepStrictEqual(r.remove.sort(), ['agora', 'aguarda-entrega']);
});

test('dois estados ao mesmo tempo é conflito', () => {
  assert.strictEqual(currentState(['spec', 'revisao']), 'conflito');
});

test('issue nova dispara o triador', () => {
  assert.strictEqual(decide({ ...base, kind: 'opened' }).run, 'triagem');
});

test('resposta do Pedro na triagem refaz a triagem', () => {
  const r = decide({ ...base, kind: 'comment', body: 'o público são pequenas empresas', labels: ['triagem'] });
  assert.strictEqual(r.run, 'triagem');
  assert.deepStrictEqual(r.add, []);
});

test('ajuste do Pedro na spec volta para o especificador', () => {
  const r = decide({ ...base, kind: 'comment', body: 'troque o título', labels: ['aguarda-spec'] });
  assert.strictEqual(r.run, 'spec');
  assert.deepStrictEqual(r.add, ['spec']);
  assert.deepStrictEqual(r.remove, ['aguarda-spec']);
});

test('comentário comum de outra pessoa não dispara nada', () => {
  assert.strictEqual(decide({ ...base, kind: 'comment', body: 'oi', labels: ['triagem'], actor: 'x', association: 'NONE' }), null);
});

test('comentário comum em outras etapas não dispara nada', () => {
  assert.ok(semEfeito(decide({ ...base, kind: 'comment', body: 'ok', labels: ['implementacao'] })));
});

// Item 1 da revisão do PR 2: issue presa em spec.

test('agentes desligados: comentário em aguarda-spec não troca a label', () => {
  assert.ok(semEfeito(decide({ ...base, agentes: false, kind: 'comment', body: 'troque o título', labels: ['aguarda-spec'] })));
});

test('agentes desligados: comentário na triagem não roda nada', () => {
  assert.ok(semEfeito(decide({ ...base, agentes: false, kind: 'comment', body: 'resposta', labels: ['triagem'] })));
});

test('agentes desligados: /aprovar continua valendo', () => {
  const r = decide({ ...base, agentes: false, kind: 'comment', body: '/aprovar', labels: ['aguarda-spec'] });
  assert.deepStrictEqual(r.add, ['implementacao']);
});

test('agentes desligados: issue nova entra na triagem sem rodar agente', () => {
  const r = decide({ ...base, agentes: false, kind: 'opened' });
  assert.deepStrictEqual(r.add, ['triagem']);
  assert.strictEqual(r.run, '');
});

test('issue que ficou em spec depois de uma falha: um comentário tenta de novo', () => {
  const r = decide({ ...base, kind: 'comment', body: 'tenta de novo', labels: ['spec'] });
  assert.strictEqual(r.run, 'spec');
  assert.deepStrictEqual(r.add, []);
  assert.deepStrictEqual(r.remove, []);
});

test('issue em spec com agentes desligados: nada muda', () => {
  assert.ok(semEfeito(decide({ ...base, agentes: false, kind: 'comment', body: 'tenta', labels: ['spec'] })));
});

test('/aprovar enquanto a spec está sendo refeita não aprova e explica', () => {
  const r = decide({ ...base, kind: 'comment', body: '/aprovar', labels: ['spec'] });
  assert.ok(semEfeito(r));
  assert.match(r.aviso, /Não aprovei: a spec está sendo refeita/);
});

test('comentário numa issue fechada não roda agente', () => {
  assert.ok(semEfeito(decide({ ...base, kind: 'comment', body: 'ajuste', labels: ['aguarda-spec'], closed: true })));
});

// Item 2 da revisão do PR 2: labels velhas e comentários descartados na fila.

test('novasLabels grava a partir das labels atuais', () => {
  assert.deepStrictEqual(novasLabels(['bug', 'aguarda-spec'], { add: ['spec'], remove: ['aguarda-spec'] }), ['bug', 'spec']);
});

const c = (id, body, extra = {}) => ({ id, body, login: owner, association: 'OWNER', created_at: `2026-12-30T10:0${id}:00Z`, reagido: false, ...extra });

test('descartados acha os comentários do Pedro sem reação do bot, até o último avaliado', () => {
  const lista = descartados({
    currentId: 9, owner,
    comments: [c(1, 'velho', { reagido: true }), c(2, '/aprovar'), c(3, 'ajuste'), c(4, 'de outro', { login: 'x', association: 'NONE' }), c(9, 'atual')],
  });
  assert.deepStrictEqual(lista.map((d) => [d.id, d.cmd]), [[2, 'approve'], [3, null]]);
});

test('nada descartado quando o anterior já foi avaliado', () => {
  assert.deepStrictEqual(descartados({ currentId: 9, owner, comments: [c(1, 'a', { reagido: true }), c(9, 'atual')] }), []);
});

test('/aprovar não aprova se um comentário anterior se perdeu na fila', () => {
  const r = decide({ ...base, kind: 'comment', body: '/aprovar', labels: ['aguarda-spec'], descartados: [{ id: 3, cmd: null, created_at: '2026-12-30T10:03:00Z' }] });
  assert.ok(semEfeito(r));
  assert.match(r.aviso, /Não aprovei a spec/);
});

test('comando perdido na fila vira aviso, e o comentário atual segue', () => {
  const r = decide({ ...base, kind: 'comment', body: 'troque o título', labels: ['aguarda-spec'], descartados: [{ id: 2, cmd: 'approve', created_at: '2026-12-30T10:02:00Z' }] });
  assert.strictEqual(r.run, 'spec');
  assert.match(r.aviso, /`\/aprovar` de 2026-12-30 10:02 UTC/);
});

test('comentário comum perdido não gera aviso: o agente lê todos os comentários', () => {
  const r = decide({ ...base, kind: 'comment', body: 'mais um ajuste', labels: ['aguarda-spec'], descartados: [{ id: 3, cmd: null }] });
  assert.strictEqual(r.aviso, undefined);
});

// run() com um GitHub falso: o evento traz labels velhas, a API traz as atuais.
function githubFalso({ labels, comments = [], reacoes = {} }) {
  const gravado = { setLabels: [], comentarios: [], reacoes: [] };
  const github = {
    paginate: async (fn, args) => fn(args),
    rest: {
      issues: {
        get: async () => ({ data: { number: 7, state: 'open', labels: labels.map((name) => ({ name })) } }),
        listComments: async () => comments,
        setLabels: async ({ labels: l }) => { gravado.setLabels.push(l); },
        createComment: async ({ body }) => { gravado.comentarios.push(body); },
      },
      reactions: {
        listForIssueComment: async ({ comment_id }) => reacoes[comment_id] || [],
        createForIssueComment: async ({ comment_id, content }) => { gravado.reacoes.push([comment_id, content]); },
      },
    },
  };
  return { github, gravado };
}

function nucleo() {
  const out = {};
  return { out, setOutput: (k, v) => { out[k] = v; }, info: () => {} };
}

function eventoComentario(body, id, labelsDoPayload) {
  return {
    eventName: 'issue_comment',
    repo: { owner, repo: 'fabrica' },
    payload: {
      action: 'created',
      issue: { number: 7, labels: labelsDoPayload.map((name) => ({ name })) },
      comment: { id, body, user: { login: owner }, author_association: 'OWNER' },
    },
  };
}

const comentarioApi = (id, body, created_at) => ({ id, body, created_at, user: { login: owner }, author_association: 'OWNER' });

test('run decide com as labels da API, não com as do evento', async () => {
  // O payload ainda diz aguarda-spec; a issue já foi aprovada enquanto o evento esperava na fila.
  const { github, gravado } = githubFalso({
    labels: ['implementacao'],
    comments: [comentarioApi(5, '/aprovar', '2026-12-30T10:05:00Z'), comentarioApi(6, 'troque o título', '2026-12-30T10:06:00Z')],
    reacoes: { 5: [{ user: { login: BOT }, content: VISTO }] },
  });
  const k = nucleo();
  await run({ github, context: eventoComentario('troque o título', 6, ['aguarda-spec']), core: k, env: { FABRICA_AGENTES: 'ligado' } });
  assert.deepStrictEqual(gravado.setLabels, []); // nada de spec junto com implementacao
  assert.strictEqual(k.out.run, '');
  assert.deepStrictEqual(gravado.reacoes, [[6, VISTO]]);
});

test('run troca a label numa gravação só', async () => {
  const { github, gravado } = githubFalso({ labels: ['aguarda-spec', 'bug'], comments: [comentarioApi(6, 'troque o título', '2026-12-30T10:06:00Z')] });
  const k = nucleo();
  await run({ github, context: eventoComentario('troque o título', 6, ['aguarda-spec']), core: k, env: { FABRICA_AGENTES: 'ligado' } });
  assert.deepStrictEqual(gravado.setLabels, [['bug', 'spec']]);
  assert.strictEqual(k.out.run, 'spec');
});

test('run com agentes desligados não troca label nem roda agente', async () => {
  const { github, gravado } = githubFalso({ labels: ['aguarda-spec'], comments: [comentarioApi(6, 'ajuste', '2026-12-30T10:06:00Z')] });
  const k = nucleo();
  await run({ github, context: eventoComentario('ajuste', 6, ['aguarda-spec']), core: k, env: {} });
  assert.deepStrictEqual(gravado.setLabels, []);
  assert.strictEqual(k.out.run, '');
});

test('run avisa o comando que se perdeu na fila e marca com a reação de descartado', async () => {
  const { github, gravado } = githubFalso({
    labels: ['aguarda-spec'],
    comments: [
      comentarioApi(4, 'primeiro', '2026-12-30T10:04:00Z'),
      comentarioApi(5, '/aprovar', '2026-12-30T10:05:00Z'),
      comentarioApi(6, 'troque o título', '2026-12-30T10:06:00Z'),
    ],
    reacoes: { 4: [{ user: { login: BOT }, content: VISTO }] },
  });
  const k = nucleo();
  await run({ github, context: eventoComentario('troque o título', 6, ['aguarda-spec']), core: k, env: { FABRICA_AGENTES: 'ligado' } });
  assert.strictEqual(k.out.run, 'spec');
  assert.strictEqual(gravado.comentarios.length, 1);
  assert.match(gravado.comentarios[0], /`\/aprovar`/);
  assert.deepStrictEqual(gravado.reacoes, [[5, DESCARTADO], [6, VISTO]]);
});

test('/agora em aguarda-spec avisa que falta /aprovar e não muda nada', () => {
  for (const agentes of [true, false]) {
    const r = decide({ ...base, agentes, kind: 'comment', body: '/agora', labels: ['aguarda-spec'] });
    assert.ok(semEfeito(r));
    assert.match(r.aviso, /\/aprovar/);
    assert.match(r.aviso, /Não antecipei/);
  }
});
