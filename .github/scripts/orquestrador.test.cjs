'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { decide, currentState, parseCommand } = require('./orquestrador.cjs');

const owner = 'wallauschek';
const base = { owner, actor: owner, association: 'OWNER', labels: [] };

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

test('/aprovar fora de aguarda-spec é ignorado', () => {
  assert.strictEqual(decide({ ...base, kind: 'comment', body: '/aprovar', labels: ['triagem'] }), null);
});

test('/aprovar no meio do texto não conta', () => {
  assert.strictEqual(parseCommand('pode /aprovar'), null);
});

test('/agora antecipa só nas etapas pesadas', () => {
  assert.deepStrictEqual(decide({ ...base, kind: 'comment', body: '/agora', labels: ['implementacao'] }).add, ['agora']);
  assert.strictEqual(decide({ ...base, kind: 'comment', body: '/agora', labels: ['spec'] }), null);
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
  assert.strictEqual(decide({ ...base, kind: 'comment', body: 'ok', labels: ['implementacao'] }), null);
});
