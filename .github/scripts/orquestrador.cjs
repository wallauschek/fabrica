'use strict';

// Máquina de estados da fábrica. Regra fixa, sem LLM.
const STATES = [
  'triagem', 'spec', 'aguarda-spec', 'implementacao',
  'revisao', 'verificacao', 'aguarda-entrega', 'concluida', 'bloqueado',
];

const COMMANDS = { approve: '/aprovar', now: '/agora' };
const BOT = 'github-actions[bot]';
// Reação que o orquestrador põe em cada comentário do Pedro que ele avaliou.
const VISTO = 'eyes';
// Reação num comando que ficou na fila do concurrency e foi descartado sem rodar.
const DESCARTADO = 'confused';
// Quantos comentários anteriores, no máximo, o orquestrador confere a cada evento.
const JANELA = 20;

function currentState(labels) {
  const found = labels.filter((l) => STATES.includes(l));
  return found.length === 1 ? found[0] : found.length === 0 ? null : 'conflito';
}

function isOwner(login, owner, association) {
  return Boolean(login) && login === owner && association === 'OWNER';
}

function parseCommand(body) {
  const first = String(body || '').trim().split(/\s+/)[0];
  if (first === COMMANDS.approve) return 'approve';
  if (first === COMMANDS.now) return 'now';
  return null;
}

function labelNames(labels) {
  return (labels || []).map((l) => (typeof l === 'string' ? l : l.name));
}

// Labels depois da decisão, calculadas sobre as labels atuais e gravadas numa chamada só.
function novasLabels(atuais, { add = [], remove = [] }) {
  const set = new Set(atuais.filter((l) => !remove.includes(l)));
  for (const l of add) set.add(l);
  return [...set];
}

// Comentários do Pedro, anteriores ao atual, que nenhum run avaliou.
// O concurrency do GitHub guarda um só run pendente por grupo: um evento que chega enquanto
// outro espera cancela o que esperava, e o comentário dele fica sem a reação do bot.
// comments: [{ id, login, association, body, created_at, reagido }]; reagido = o bot já reagiu.
// Olha do mais novo para trás e para no primeiro que o bot já reagiu.
function descartados({ comments, currentId, owner }) {
  const doPedro = comments
    .filter((c) => c.id < currentId && isOwner(c.login, owner, c.association))
    .sort((a, b) => b.id - a.id)
    .slice(0, JANELA);
  const out = [];
  for (const c of doPedro) {
    if (c.reagido) break;
    out.push({ id: c.id, created_at: c.created_at, cmd: parseCommand(c.body) });
  }
  return out.reverse();
}

function quando(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : ` de ${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

function avisoDescartados(lista, aprovacaoRecusada) {
  if (aprovacaoRecusada) {
    return [
      '### Fila do orquestrador',
      'Não aprovei a spec. Um comentário seu anterior ao `/aprovar` ficou na fila e não foi processado:',
      ...lista.map((d) => `- comentário${quando(d.created_at)}${d.cmd ? ` (\`${COMMANDS[d.cmd]}\`)` : ''}`),
      '',
      'Se ele pedia ajuste, comente o ajuste de novo e eu refaço a spec. Se a spec está boa assim, comente `/aprovar` de novo.',
    ].join('\n');
  }
  return [
    '### Fila do orquestrador',
    'Estes comandos ficaram na fila e foram descartados sem rodar:',
    ...lista.filter((d) => d.cmd).map((d) => `- \`${COMMANDS[d.cmd]}\`${quando(d.created_at)}`),
    '',
    'Se ainda valem, comente de novo.',
  ].join('\n');
}

// Decide o que fazer com um evento. Devolve { add, remove, run, note, aviso? } ou null.
// agentes: a variável FABRICA_AGENTES está ligada. Desligada, nenhum comentário troca label
// para rodar agente, então nada fica num estado esperando um agente que não vai rodar.
// descartados: comentários do Pedro que se perderam na fila (ver descartados()).
function decide(event) {
  const { kind, labels = [], actor, owner, association, body, isPullRequest, closed, agentes = false } = event;
  const perdidos = event.descartados || [];
  if (isPullRequest) return null;
  const state = currentState(labels);

  if (kind === 'opened') {
    if (!isOwner(actor, owner, association)) return null; // só issues do Pedro entram
    if (state) return null;
    return { add: ['triagem'], remove: [], run: agentes ? 'triagem' : '', note: agentes ? 'entrou na triagem' : 'entrou na triagem, agentes desligados' };
  }

  if (kind === 'comment') {
    if (!isOwner(actor, owner, association)) return null;
    const cmd = parseCommand(body);
    const comAviso = (r) => {
      if (!perdidos.some((d) => d.cmd)) return r;
      const extra = avisoDescartados(perdidos, false);
      return { ...r, aviso: r.aviso ? `${r.aviso}\n\n${extra}` : extra };
    };
    const nada = { add: [], remove: [], run: '', note: 'nada a fazer' };
    if (closed) return { ...nada, note: 'issue fechada' };

    if (!cmd) {
      // Comentário comum do Pedro: resposta da triagem, nova tentativa ou ajuste na spec.
      if (!agentes) return comAviso({ ...nada, note: 'agentes desligados, labels mantidas' });
      if (state === 'triagem') return comAviso({ add: [], remove: [], run: 'triagem', note: 'triagem refeita com o comentário' });
      // Em spec, a última tentativa do especificador não terminou: o comentário tenta de novo.
      if (state === 'spec') return comAviso({ add: [], remove: [], run: 'spec', note: 'spec tentada de novo' });
      if (state === 'aguarda-spec') return comAviso({ add: ['spec'], remove: ['aguarda-spec'], run: 'spec', note: 'spec refeita com o ajuste' });
      return comAviso(nada);
    }
    if (cmd === 'approve' && state === 'aguarda-spec') {
      if (perdidos.length) return { ...nada, note: 'aprovação recusada: comentário perdido na fila', aviso: avisoDescartados(perdidos, true) };
      return { add: ['implementacao'], remove: ['aguarda-spec'], run: '', note: 'spec aprovada' };
    }
    if (cmd === 'approve' && state === 'spec') {
      return comAviso({
        ...nada,
        note: 'aprovação recusada: spec em andamento',
        aviso: '### Fila do orquestrador\nNão aprovei: a spec está sendo refeita, ou a última tentativa não terminou. Espere a nova spec para aprovar, ou comente qualquer coisa para tentar de novo.',
      });
    }
    // /agora antes da aprovação não antecipa nada: a spec ainda espera o /aprovar.
    if (cmd === 'now' && state === 'aguarda-spec') {
      return comAviso({
        ...nada,
        note: 'antecipação recusada: falta /aprovar',
        aviso: '### Fila do orquestrador\nNão antecipei: a spec ainda espera o seu `/aprovar`. Aprove a spec e depois comente `/agora`.',
      });
    }
    // /agora só antecipa a implementação; as outras etapas pesadas seguem o fluxo delas.
    if (cmd === 'now' && state === 'implementacao') {
      return comAviso({ add: labels.includes('agora') ? [] : ['agora'], remove: [], run: agentes ? 'implementacao' : '', note: agentes ? 'antecipada' : 'antecipada, agentes desligados' });
    }
    return comAviso(nada);
  }

  if (kind === 'closed-completed') {
    if (state === 'concluida') return null;
    return { add: ['concluida'], remove: STATES.filter((s) => s !== 'concluida' && labels.includes(s)).concat(labels.includes('agora') ? ['agora'] : []), run: '', note: 'concluída' };
  }

  return null;
}

async function reagidoPeloBot(github, repo, commentId) {
  const reacoes = await github.paginate(github.rest.reactions.listForIssueComment, { ...repo, comment_id: commentId, per_page: 100 });
  return reacoes.some((r) => r.user && r.user.login === BOT);
}

async function run({ github, context, core, env = process.env }) {
  const p = context.payload;
  core.setOutput('run', '');
  if (!p.issue) return;
  let kind = null;
  let actor = null;
  let association = null;
  let body = null;
  if (context.eventName === 'issues' && p.action === 'opened') {
    kind = 'opened'; actor = p.issue.user.login; association = p.issue.author_association;
  } else if (context.eventName === 'issue_comment' && p.action === 'created') {
    kind = 'comment'; actor = p.comment.user.login; association = p.comment.author_association; body = p.comment.body;
  } else if (context.eventName === 'issues' && p.action === 'closed' && p.issue.state_reason === 'completed') {
    kind = 'closed-completed';
  }
  if (!kind) return;

  const repo = { owner: context.repo.owner, repo: context.repo.repo };
  const base = { ...repo, issue_number: p.issue.number };
  // O evento pode ter esperado na fila do concurrency: as labels do payload podem estar velhas.
  const { data: issue } = await github.rest.issues.get(base);
  const labels = labelNames(issue.labels);

  let perdidos = [];
  if (kind === 'comment' && isOwner(actor, repo.owner, association)) {
    const comments = await github.paginate(github.rest.issues.listComments, { ...base, per_page: 100 });
    const candidatos = comments
      .filter((c) => c.id < p.comment.id && isOwner(c.user && c.user.login, repo.owner, c.author_association))
      .sort((a, b) => b.id - a.id)
      .slice(0, JANELA);
    const vistos = [];
    for (const c of candidatos) {
      const reagido = await reagidoPeloBot(github, repo, c.id);
      vistos.push({ id: c.id, login: c.user.login, association: c.author_association, body: c.body, created_at: c.created_at, reagido });
      if (reagido) break;
    }
    perdidos = descartados({ comments: vistos, currentId: p.comment.id, owner: repo.owner });
  }

  const result = decide({
    kind, actor, association, body, labels,
    owner: repo.owner,
    isPullRequest: Boolean(issue.pull_request),
    closed: kind === 'comment' && issue.state === 'closed',
    agentes: env.FABRICA_AGENTES === 'ligado',
    descartados: perdidos,
  });
  if (!result) { core.info('nada a fazer'); return; }

  const finais = novasLabels(labels, result);
  const mudou = finais.length !== labels.length || finais.some((l) => !labels.includes(l));
  if (mudou) await github.rest.issues.setLabels({ ...base, labels: finais });
  if (result.aviso) await github.rest.issues.createComment({ ...base, body: result.aviso });
  if (kind === 'comment') {
    for (const d of perdidos) {
      await github.rest.reactions.createForIssueComment({ ...repo, comment_id: d.id, content: d.cmd ? DESCARTADO : VISTO });
    }
    await github.rest.reactions.createForIssueComment({ ...repo, comment_id: p.comment.id, content: VISTO });
  }
  core.setOutput('run', result.run || '');
  core.setOutput('issue', String(issue.number));
  core.info(`issue #${issue.number}: ${result.note}`);
}

module.exports = { STATES, BOT, VISTO, DESCARTADO, currentState, isOwner, parseCommand, labelNames, novasLabels, descartados, decide, run };
