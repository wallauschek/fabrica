'use strict';
// Publicação da branch do implementador, sem modelo, num runner do GitHub.
// O pacote vem de um job onde um agente rodou: é tratado como não confiável.
// Nada daqui executa código dele. Só a árvore final é conferida e publicada, num commit
// novo da fábrica: os commits do agente, as mensagens e os autores deles não saem daqui.
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');

// Os mesmos caminhos que o hook .claude/hooks/guarda.mjs protege (um teste confere que são iguais).
const PROTEGIDOS = [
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

// Formatos de credenciais que nunca podem sair num PR público.
const SEGREDOS = [
  { nome: 'token do GitHub', re: /(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/ },
  { nome: 'token da Anthropic', re: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { nome: 'chave privada', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { nome: 'chave da AWS', re: /AKIA[0-9A-Z]{16}/ },
  { nome: 'token do Slack', re: /xox[abprs]-[A-Za-z0-9-]{10,}/ },
];

const BRANCH = /^fabrica\/issue-(\d+)$/;
const SHA = /^[0-9a-f]{40}$/;
const MAX_BLOB = 20 * 1024 * 1024;

// raw: saída de `git diff-tree -r -z --no-renames base topo`, como Buffer ou texto.
// Com -z, cada mudança vira ":<modo> <modo> <sha> <sha> <status>" NUL "<caminho>" NUL,
// e o caminho sai como está, sem aspas nem escapes, com acento ou não.
function lerRawZ(raw) {
  const partes = Buffer.isBuffer(raw) ? raw.toString('utf8').split('\0') : String(raw || '').split('\0');
  const entradas = [];
  for (let i = 0; i + 1 < partes.length; i += 2) {
    const meta = partes[i].replace(/^\n+/, '');
    if (!meta) break;
    const m = meta.match(/^:(\d{6}) (\d{6}) ([0-9a-f]+) ([0-9a-f]+) ([A-Z])\d*$/);
    if (!m) throw new Error(`linha do diff que não entendi: ${meta.slice(0, 80)}`);
    entradas.push({ antigo: m[1], novo: m[2], shaNovo: m[4], status: m[5], caminho: partes[i + 1] });
  }
  return entradas;
}

function segredosEm(texto) {
  return SEGREDOS.filter((s) => s.re.test(texto)).map((s) => s.nome);
}

// entradas: lerRawZ(). lerBlob(sha) devolve o conteúdo do arquivo, inteiro, como Buffer.
function conferirArvore(entradas, lerBlob) {
  const problemas = [];
  for (const e of entradas) {
    const c = e.caminho;
    if (PROTEGIDOS.some((r) => r.test(c))) problemas.push(`${c}: arquivo da própria fábrica, só o Pedro altera`);
    if ([e.antigo, e.novo].includes('120000')) problemas.push(`${c}: atalho (symlink) não é aceito`);
    if ([e.antigo, e.novo].includes('160000')) problemas.push(`${c}: submódulo não é aceito`);
    for (const s of segredosEm(c)) problemas.push(`nome de arquivo parece ${s}`);
    if (e.status === 'D' || e.novo === '160000') continue;
    // O conteúdo inteiro, texto ou binário, lido byte a byte: nenhum prefixo de diff a contornar.
    const blob = lerBlob(e.shaNovo);
    if (blob.length > MAX_BLOB) { problemas.push(`${c}: arquivo maior que 20 MB`); continue; }
    for (const s of segredosEm(blob.toString('latin1'))) problemas.push(`${c}: parece ${s}`);
  }
  if (!entradas.length) problemas.push('a branch não muda nenhum arquivo');
  return [...new Set(problemas)];
}

function seguro(texto) {
  return String(texto ?? '').replace(/@/g, '@\u200b').replace(/<!--/g, '&lt;!--').replace(/-->/g, '--&gt;');
}

// Título e corpo do PR montados só com a issue e a spec: nenhum texto do agente.
function textoDoPR({ issue, spec, arquivos }) {
  const titulo = `#${issue.number}: ${String((spec && spec.titulo) || issue.title).replace(/[\r\n]+/g, ' ').slice(0, 200)}`;
  const criterios = (spec && spec.criterios_de_aceite) || [];
  const corpo = [
    `Antes: a issue #${issue.number} tinha uma spec aprovada e nenhum código.`,
    '',
    'Depois: a implementação dessa spec, feita pelo implementador da fábrica e publicada sem modelo num commit da fábrica, depois de conferir caminhos, modos e credenciais da árvore final.',
    '',
    `**Critérios de aceite da spec:** ${criterios.length}. O texto completo está na issue.`,
    `**Arquivos alterados:** ${Number(arquivos) || 0}.`,
    '',
    `Closes #${issue.number}`,
  ].join('\n');
  return { titulo: seguro(titulo), corpo };
}

function mensagemDoCommit(issue) {
  return `Implement issue #${Number(issue)}\n\nPublished by the factory from the checked tree of the implementer's branch.\n`;
}

// Só valores que a fábrica calculou e conferiu, com delimitador aleatório.
function escreverOutputs(arquivo, valores) {
  let texto = '';
  for (const [nome, valor] of Object.entries(valores)) {
    if (!/^[a-z]+$/.test(nome)) throw new Error(`nome de output inválido: ${nome}`);
    const v = String(valor);
    if (!SHA.test(v) && !/^\d+$/.test(v)) throw new Error(`output ${nome} com valor que não é SHA nem número`);
    const fim = `FIM_${crypto.randomBytes(16).toString('hex')}`;
    texto += `${nome}<<${fim}\n${v}\n${fim}\n`;
  }
  if (arquivo) fs.appendFileSync(arquivo, texto);
  return texto;
}

function git(args, opcoes = {}) {
  return execFileSync('git', args, { maxBuffer: 256 * 1024 * 1024, ...opcoes });
}
const gitTexto = (args) => git(args, { encoding: 'utf8' }).trim();

// Ref que o pacote leva: um commit único da árvore do agente, sem o histórico dele.
const PACOTE = 'refs/fabrica/pacote';

function revOuNulo(rev) {
  try { return gitTexto(['rev-parse', '--verify', '--quiet', rev]); } catch { return null; }
}

// Confere a árvore de `topo` contra a main e decide em cima de que commit ela vai.
// O PR mostra a diferença entre a árvore e merge-base(main, parent). Se a branch já foi
// publicada sobre uma main nova e o agente partiu de uma main velha, merge-base(main, topo)
// sozinho não vê que um arquivo protegido voltaria à versão antiga. Por isso as duas bases.
function conferirTopo(topo, branch) {
  const parent = revOuNulo(`refs/remotes/origin/${branch}^{commit}`) || gitTexto(['merge-base', 'origin/main', topo]);
  const bases = [...new Set([gitTexto(['merge-base', 'origin/main', topo]), gitTexto(['merge-base', 'origin/main', parent])])];
  const tree = gitTexto(['rev-parse', '--verify', `${topo}^{tree}`]);
  const problemas = [];
  let arquivos = 0;
  for (const base of bases) {
    const entradas = lerRawZ(git(['diff-tree', '-r', '-z', '--no-renames', '--no-ext-diff', base, topo]));
    problemas.push(...conferirArvore(entradas, (sha) => git(['cat-file', 'blob', sha])));
    arquivos = entradas.length; // a última base é a do PR: merge-base(main, parent)
  }
  return { tree, parent, base: bases[bases.length - 1], arquivos, problemas: [...new Set(problemas)] };
}

function recusar(problemas) {
  console.error('A branch não foi publicada:');
  for (const p of problemas) console.error(`- ${p}`);
  process.exit(1);
}

// node publicar.cjs empacotar <branch> <arquivo>
// No job do agente: confere a branch e gera um pacote com um commit único da árvore dela,
// em cima da base que a publicação vai usar. O histórico do agente não sai do runner.
function empacotar(branch, arquivo) {
  if (!BRANCH.test(String(branch || ''))) throw new Error(`branch inválida: ${branch}`);
  const topo = revOuNulo(`refs/heads/${branch}^{commit}`);
  if (!topo) recusar([`o agente não criou a branch ${branch}`]);
  const r = conferirTopo(topo, branch);
  if (r.problemas.length) recusar(r.problemas);
  const env = { ...process.env, GIT_AUTHOR_NAME: 'fabrica', GIT_AUTHOR_EMAIL: 'pacote@fabrica.invalid', GIT_COMMITTER_NAME: 'fabrica', GIT_COMMITTER_EMAIL: 'pacote@fabrica.invalid' };
  const sha = git(['commit-tree', r.tree, '-p', r.parent, '-m', 'Factory package'], { encoding: 'utf8', env }).trim();
  git(['update-ref', PACOTE, sha]);
  git(['bundle', 'create', arquivo, PACOTE, `^${r.parent}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  console.log(`pacote de ${branch}: um commit, ${r.arquivos} arquivo(s), nenhum caminho protegido, nenhuma credencial.`);
}

// node publicar.cjs conferir <bundle> <branch>
// No job publicar: lê o pacote numa ref local, confere de novo e escreve tree, base, parent e arquivos.
function conferir(bundle, branch) {
  if (!BRANCH.test(String(branch || ''))) throw new Error(`branch inválida: ${branch}`);
  git(['bundle', 'verify', bundle], { stdio: ['ignore', 'pipe', 'pipe'] });
  const ref = 'refs/fabrica/entrega';
  git(['fetch', '--no-tags', '--no-recurse-submodules', bundle, `+${PACOTE}:${ref}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  const topo = gitTexto(['rev-parse', '--verify', `${ref}^{commit}`]);
  const r = conferirTopo(topo, branch);
  const excluir = ['^origin/main', ...(revOuNulo(`refs/remotes/origin/${branch}`) ? [`^refs/remotes/origin/${branch}`] : [])];
  const novos = Number(gitTexto(['rev-list', '--count', topo, ...excluir]));
  if (novos !== 1) r.problemas.push(`o pacote traz ${novos} commits; precisa ser um commit único em cima da branch publicada`);
  if (r.problemas.length) recusar(r.problemas);
  escreverOutputs(process.env.GITHUB_OUTPUT, { tree: r.tree, base: r.base, parent: r.parent, arquivos: r.arquivos });
  console.log(`branch ${branch} conferida: ${r.arquivos} arquivo(s), nenhum caminho protegido, nenhuma credencial.`);
}

// node publicar.cjs commit <tree> <parent> <issue>
// Cria o commit único da fábrica. Autor e committer vêm do ambiente (o app da fábrica).
function commit(tree, parent, issue) {
  if (!SHA.test(tree) || !SHA.test(parent) || !/^\d+$/.test(String(issue))) throw new Error('commit: argumentos inválidos');
  const sha = git(['commit-tree', tree, '-p', parent, '-F', '-'], { input: mensagemDoCommit(issue), encoding: 'utf8' }).trim();
  escreverOutputs(process.env.GITHUB_OUTPUT, { sha });
  console.log(`commit da fábrica: ${sha}`);
}

module.exports = { PROTEGIDOS, SEGREDOS, lerRawZ, conferirArvore, textoDoPR, mensagemDoCommit, escreverOutputs };

if (require.main === module) {
  const [modo, ...args] = process.argv.slice(2);
  if (modo === 'empacotar') empacotar(...args);
  else if (modo === 'conferir') conferir(...args);
  else if (modo === 'commit') commit(...args);
  else { console.error('uso: publicar.cjs empacotar <branch> <arquivo> | conferir <bundle> <branch> | commit <tree> <parent> <issue>'); process.exit(2); }
}
