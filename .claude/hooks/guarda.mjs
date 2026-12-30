#!/usr/bin/env node
// Hook PreToolUse da fábrica: bloqueia escrita nos arquivos que definem a própria fábrica
// e comandos que fogem do que o agente pode fazer. Sai com 2 para bloquear (o motivo vai para o agente).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const PROTEGIDOS = [
  /(^|\/)\.claude\//i, // agentes, hooks e configurações do Claude Code, em qualquer pasta
  /^\.github\//i,
  /(^|\/)CLAUDE(\.local)?\.md$/i, // instruções do Claude Code, em qualquer pasta
  /^packages\/factory-mcp\//i,
  /(^|\/)\.mcp\.json$/i, // servidores MCP do projeto
  /(^|\/)\.npmrc$/i, // registro e scripts do pnpm
  /(^|\/)pnpm-workspace\.yaml$/i,
  /(^|\/)pnpm-lock\.yaml$/i,
  /(^|\/)\.env(\.|$)/i,
];

export function relativo(caminho, raiz) {
  let p = String(caminho || '').replace(/\\/g, '/');
  const r = String(raiz || '').replace(/\\/g, '/').replace(/\/$/, '');
  if (r && p.startsWith(r + '/')) p = p.slice(r.length + 1);
  return p.replace(/^\.\//, '');
}

export function avaliar(entrada, raiz, env = process.env) {
  // Vale só para os agentes da fábrica, que rodam com FABRICA_ETAPA definida no workflow.
  if (!env.FABRICA_ETAPA) return null;
  const nome = entrada.tool_name;
  const ti = entrada.tool_input || {};
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(nome)) {
    const p = relativo(ti.file_path || ti.notebook_path, raiz);
    if (p.startsWith('/') || p.includes('..')) return 'só é permitido escrever dentro do repositório';
    if (PROTEGIDOS.some((r) => r.test(p))) return `o arquivo ${p} define a própria fábrica e só o Pedro altera`;
    return null;
  }
  if (nome === 'Bash') {
    const c = String(ti.command || '');
    if (/[;&|`$<>]/.test(c.replace(/\|\|/g, '')) ) return 'encadeamento, redirecionamento e substituição de comando não são permitidos';
    // O agente só faz commit; quem empurra e abre o PR é o job de publicação, sem modelo.
    if (/^git\s+push\b/.test(c)) return 'push é feito pela fábrica depois que você termina, não pelo agente';
    if (/^gh\b/.test(c)) return 'o gh não está disponível para o agente';
    if (/--force|--no-verify|-f\b/.test(c) && /^git\b/.test(c)) return 'force e --no-verify não são permitidos';
    // .git guarda o token que a ação do Claude Code usa para o push: nenhum comando o lê.
    if (/(^|[\s'"=:])\.git(\/|\s|$)/.test(c) || /--no-index\b|--output\b|--ext-diff\b|--textconv\b/.test(c)) return 'comandos que leem .git por fora do git não são permitidos';
    if (/^git\s+(-c|--config-env|config|remote|credential)\b/.test(c)) return 'configuração do git é da fábrica, não do agente';
    if (/^pnpm\s+(exec|dlx|x|create|publish|login|logout|config|env|link)\b/.test(c)) return 'esse comando do pnpm roda código fora dos scripts do repositório';
    return null;
  }
  return null;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const entrada = JSON.parse(readFileSync(0, 'utf8') || '{}');
  const motivo = avaliar(entrada, process.env.CLAUDE_PROJECT_DIR || process.cwd());
  if (motivo) {
    process.stderr.write(`Bloqueado pela fábrica: ${motivo}\n`);
    process.exit(2);
  }
}
