#!/usr/bin/env node
// Guarda de leitura dos agentes da fábrica (hook PreToolUse de Read, Glob e Grep).
// Só deixa ler dentro do workspace do job, e nunca dentro de .git.
// Sai com 2 para bloquear. Na configuração, onFailure "block" bloqueia também se o hook quebrar.
import { realpathSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// realpath do caminho, ou do maior pedaço inicial que existe (para caminhos que ainda não existem).
function real(p) {
  let atual = p;
  const resto = [];
  for (;;) {
    try {
      return join(realpathSync(atual), ...resto.reverse());
    } catch {
      const pai = dirname(atual);
      if (pai === atual) return p;
      resto.push(basename(atual));
      atual = pai;
    }
  }
}

function expandir(p, cwd) {
  const s = String(p);
  if (s === '~' || s.startsWith('~/')) return join(homedir(), s.slice(1));
  return isAbsolute(s) ? s : resolve(cwd, s);
}

function dentro(raiz, caminho) {
  const rel = relative(raiz, caminho);
  if (rel === '') return true;
  return !rel.startsWith('..') && !isAbsolute(rel);
}

function temGit(rel) {
  return rel.split(/[\\/]+/).includes('.git');
}

// Padrão de Glob ou de filtro do Grep: relativo, sem subir de pasta e sem .git.
function padraoProibido(padrao) {
  const s = String(padrao || '');
  if (!s) return null;
  if (isAbsolute(s) || s.startsWith('~')) return 'padrão com caminho absoluto';
  const partes = s.split(/[\\/]+/);
  if (partes.includes('..')) return 'padrão que sobe de pasta';
  if (partes.some((p) => p === '.git' || p === '.git*' || p === '.g*')) return 'padrão que entra em .git';
  return null;
}

// Devolve o motivo do bloqueio, ou null para deixar seguir.
export function avaliar(entrada, raizInformada) {
  const { tool_name: ferramenta, tool_input: params = {}, cwd = process.cwd() } = entrada || {};
  if (!['Read', 'Glob', 'Grep'].includes(ferramenta)) return null;
  if (!raizInformada) return 'workspace desconhecido';
  const raiz = real(resolve(raizInformada));
  const base = real(expandir(cwd, raiz));

  const checar = (alvo, rotulo) => {
    const caminho = real(expandir(alvo, base));
    if (!dentro(raiz, caminho)) return `${rotulo} fora do workspace: ${caminho}`;
    if (temGit(relative(raiz, caminho))) return `${rotulo} dentro de .git`;
    return null;
  };

  if (ferramenta === 'Read') {
    if (!params.file_path) return 'Read sem file_path';
    return checar(params.file_path, 'leitura');
  }
  const motivo = checar(params.path || base, 'busca');
  if (motivo) return motivo;
  if (ferramenta === 'Glob') return padraoProibido(params.pattern);
  return padraoProibido(params.glob);
}

export function raizDoAmbiente(env = process.env) {
  return env.FABRICA_WORKSPACE || env.CLAUDE_PROJECT_DIR || '';
}

function principal() {
  let entrada;
  try {
    entrada = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    process.stderr.write('Bloqueado: não consegui ler a entrada do hook.\n');
    process.exit(2);
  }
  const motivo = avaliar(entrada, raizDoAmbiente());
  if (motivo) {
    process.stderr.write(`Bloqueado pela fábrica: ${motivo}. Leia só arquivos do repositório, fora de .git.\n`);
    process.exit(2);
  }
  process.exit(0);
}

if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) principal();
