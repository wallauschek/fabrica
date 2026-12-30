// Testes da guarda de leitura (item 4 da revisão do PR 2).
import test from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, realpathSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { avaliar } from './leitura.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const fora = realpathSync(mkdtempSync(join(tmpdir(), 'fabrica-fora-')));
const raiz = realpathSync(mkdtempSync(join(tmpdir(), 'fabrica-ws-')));
mkdirSync(join(raiz, '.git'));
writeFileSync(join(raiz, '.git', 'config'), '[remote]');
mkdirSync(join(raiz, 'docs'));
writeFileSync(join(raiz, 'docs', 'a.md'), 'ok');
writeFileSync(join(fora, 'segredo.txt'), 'não');
symlinkSync(join(fora, 'segredo.txt'), join(raiz, 'docs', 'atalho.md'));
symlinkSync(fora, join(raiz, 'pasta-de-fora'));

const ler = (file_path) => avaliar({ tool_name: 'Read', tool_input: { file_path }, cwd: raiz }, raiz);

test('lê arquivo do repositório', () => {
  assert.strictEqual(ler(join(raiz, 'docs', 'a.md')), null);
  assert.strictEqual(ler('docs/a.md'), null);
});

test('nega leitura fora do workspace', () => {
  assert.match(ler(join(fora, 'segredo.txt')), /fora do workspace/);
  assert.match(ler('../segredo.txt'), /fora do workspace/);
});

test('nega /proc, /etc e a home do runner', () => {
  assert.match(ler('/proc/self/environ'), /fora do workspace/);
  assert.match(ler('/etc/passwd'), /fora do workspace/);
  assert.match(ler('~/.ssh/id_rsa'), /fora do workspace/);
  assert.match(ler(join(homedir(), 'actions-runner', '.credentials')), /fora do workspace/);
});

test('nega .git, mesmo dentro do workspace', () => {
  assert.match(ler('.git/config'), /\.git/);
  assert.match(ler(join(raiz, 'docs', '..', '.git', 'config')), /\.git/);
});

test('nega atalho (symlink) que aponta para fora', () => {
  assert.match(ler('docs/atalho.md'), /fora do workspace/);
  assert.match(ler('pasta-de-fora/segredo.txt'), /fora do workspace/);
});

test('arquivo que ainda não existe é julgado pelo caminho', () => {
  assert.strictEqual(ler('docs/novo.md'), null);
  assert.match(ler('/tmp/nao-existe/x'), /fora do workspace/);
});

test('Glob e Grep só buscam dentro do workspace', () => {
  const glob = (tool_input) => avaliar({ tool_name: 'Glob', tool_input, cwd: raiz }, raiz);
  const grep = (tool_input) => avaliar({ tool_name: 'Grep', tool_input, cwd: raiz }, raiz);
  assert.strictEqual(glob({ pattern: '**/*.md' }), null);
  assert.strictEqual(grep({ pattern: 'x', path: 'docs' }), null);
  assert.match(glob({ pattern: '*', path: '/etc' }), /fora do workspace/);
  assert.match(glob({ pattern: '/etc/*' }), /absoluto/);
  assert.match(glob({ pattern: '../**/*' }), /sobe de pasta/);
  assert.match(glob({ pattern: '.git/**' }), /\.git/);
  assert.match(grep({ pattern: 'token', path: '/proc/self' }), /fora do workspace/);
  assert.match(grep({ pattern: 'token', path: '~' }), /fora do workspace/);
  assert.match(grep({ pattern: 'x', glob: '../../**' }), /sobe de pasta/);
  assert.match(grep({ pattern: 'url', path: '.git' }), /\.git/);
});

test('outras ferramentas passam direto para as outras travas', () => {
  assert.strictEqual(avaliar({ tool_name: 'mcp__fabrica__ler_demanda', tool_input: {} }, raiz), null);
});

test('sem workspace definido, nega', () => {
  assert.match(avaliar({ tool_name: 'Read', tool_input: { file_path: 'a' } }, ''), /workspace desconhecido/);
});

// O hook de verdade, como o Claude Code chama: JSON no stdin, código de saída 2 bloqueia.
function chamar(entrada, env) {
  return spawnSync(process.execPath, [join(aqui, 'leitura.mjs')], {
    input: typeof entrada === 'string' ? entrada : JSON.stringify(entrada),
    env: { PATH: process.env.PATH, ...env },
    encoding: 'utf8',
  });
}

test('hook sai com 2 e explica quando nega, e com 0 quando deixa', () => {
  const negado = chamar({ tool_name: 'Read', tool_input: { file_path: '/proc/self/environ' }, cwd: raiz }, { FABRICA_WORKSPACE: raiz });
  assert.strictEqual(negado.status, 2);
  assert.match(negado.stderr, /Bloqueado pela fábrica/);
  const ok = chamar({ tool_name: 'Read', tool_input: { file_path: join(raiz, 'docs', 'a.md') }, cwd: raiz }, { CLAUDE_PROJECT_DIR: raiz });
  assert.strictEqual(ok.status, 0);
});

test('hook nega quando a entrada não é JSON', () => {
  assert.strictEqual(chamar('lixo', { FABRICA_WORKSPACE: raiz }).status, 2);
});
