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
