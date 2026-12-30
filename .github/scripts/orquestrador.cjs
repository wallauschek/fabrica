'use strict';

// Máquina de estados da fábrica. Regra fixa, sem LLM.
const STATES = [
  'triagem', 'spec', 'aguarda-spec', 'implementacao',
  'revisao', 'verificacao', 'aguarda-entrega', 'concluida', 'bloqueado',
];

const COMMANDS = { approve: '/aprovar', now: '/agora' };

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

// Decide o que fazer com um evento. Devolve { add, remove, note } ou null.
function decide(event) {
  const { kind, labels = [], actor, owner, association, body, isPullRequest } = event;
  if (isPullRequest) return null;
  const state = currentState(labels);

  if (kind === 'opened') {
    if (!isOwner(actor, owner, association)) return null; // só issues do Pedro entram
    if (state) return null;
    return { add: ['triagem'], remove: [], run: 'triagem', note: 'entrou na triagem' };
  }

  if (kind === 'comment') {
    if (!isOwner(actor, owner, association)) return null;
    const cmd = parseCommand(body);
    if (!cmd) {
      // Comentário comum do Pedro: resposta às perguntas da triagem ou ajuste pedido na spec.
      if (state === 'triagem') return { add: [], remove: [], run: 'triagem', note: 'triagem refeita com a resposta' };
      if (state === 'aguarda-spec') return { add: ['spec'], remove: ['aguarda-spec'], run: 'spec', note: 'spec refeita com o ajuste' };
      return null;
    }
    if (cmd === 'approve' && state === 'aguarda-spec') {
      return { add: ['implementacao'], remove: ['aguarda-spec'], note: 'spec aprovada' };
    }
    if (cmd === 'now' && ['implementacao', 'revisao', 'verificacao'].includes(state)) {
      return labels.includes('agora') ? null : { add: ['agora'], remove: [], note: 'antecipada' };
    }
    return null;
  }

  if (kind === 'closed-completed') {
    if (state === 'concluida') return null;
    return { add: ['concluida'], remove: STATES.filter((s) => s !== 'concluida' && labels.includes(s)).concat(labels.includes('agora') ? ['agora'] : []), note: 'concluída' };
  }

  return null;
}

async function run({ github, context, core }) {
  const p = context.payload;
  const issue = p.issue;
  if (!issue) return;
  let kind = null;
  let actor = null;
  let association = null;
  let body = null;
  if (context.eventName === 'issues' && p.action === 'opened') {
    kind = 'opened'; actor = issue.user.login; association = issue.author_association;
  } else if (context.eventName === 'issue_comment' && p.action === 'created') {
    kind = 'comment'; actor = p.comment.user.login; association = p.comment.author_association; body = p.comment.body;
  } else if (context.eventName === 'issues' && p.action === 'closed' && issue.state_reason === 'completed') {
    kind = 'closed-completed';
  }
  if (!kind) return;

  const result = decide({
    kind, actor, association, body,
    owner: context.repo.owner,
    labels: issue.labels.map((l) => (typeof l === 'string' ? l : l.name)),
    isPullRequest: Boolean(issue.pull_request),
  });
  if (!result) { core.info('nada a fazer'); core.setOutput('run', ''); return; }

  const base = { owner: context.repo.owner, repo: context.repo.repo, issue_number: issue.number };
  for (const name of result.remove) {
    await github.rest.issues.removeLabel({ ...base, name }).catch((e) => { if (e.status !== 404) throw e; });
  }
  if (result.add.length) await github.rest.issues.addLabels({ ...base, labels: result.add });
  core.setOutput('run', result.run || '');
  core.setOutput('issue', String(issue.number));
  core.info(`issue #${issue.number}: ${result.note}`);
}

module.exports = { STATES, currentState, isOwner, parseCommand, decide, run };
