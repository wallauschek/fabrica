// Todo o texto da página mora aqui. Os componentes só desenham: trocar um texto neste arquivo
// muda a página sem editar layout. Os ids das seções também ficam aqui, junto dos links que
// apontam para eles.
export type Link = { rotulo: string; href: string };
export type Destaque = { valor: string; descricao: string };
export type Servico = { nome: string; descricao: string };
export type Projeto = { nome: string; descricao: string; tecnologias: string[] };

export type SistemasMapa = {
  portal: string;
  pagamentos: string;
  whatsapp: string;
  api: string;
  fila: string;
  erp: string;
  crm: string;
  bi: string;
};

export type Integracoes = {
  id: string;
  rotulo: string;
  titulo: string;
  aviso: string;
  descricao: string;
  instrucao: string;
  sistemas: SistemasMapa;
  estados: { ativo: string; foraDoAr: string };
  rotulos: {
    mapa: string;
    status: string;
    naFila: string;
    entregues: string;
    enviados: string;
  };
  // Modelos com {sistema} e {n}, usados na região aria-live.
  mensagens: { foraDoAr: string; restaurado: string; filaVazia: string };
};

export type Conteudo = {
  idioma: string;
  nome: string;
  titulo: string;
  resumo: string;
  topo: { rotuloMenu: string; menu: Link[]; disponibilidade: string };
  hero: {
    id: string;
    titulo: string;
    apoio: string;
    principal: Link;
    secundario: Link;
    planos: [string, string, string];
  };
  entrego: { id: string; rotulo: string; texto: string; destaques: Destaque[] };
  servicos: { id: string; rotulo: string; titulo: string; itens: Servico[] };
  integracoes: Integracoes;
  projetos: { id: string; rotulo: string; titulo: string; itens: Projeto[] };
  sobre: { id: string; rotulo: string; titulo: string; texto: string; tags: string[] };
  contato: { id: string; rotulo: string; titulo: string; email: string; href: string };
  rodape: { direitos: string; local: string };
};

export function preencher(modelo: string, valores: Record<string, string | number>): string {
  return modelo.replace(/\{(\w+)\}/g, (_, chave: string) => String(valores[chave] ?? ''));
}

export const conteudo: Conteudo = {
  idioma: 'pt-BR',
  nome: 'Pedro Wallauschek',
  titulo: 'Sistemas críticos e integrações complexas',
  resumo:
    'Sistemas críticos, integrações complexas e tecnologia que sustenta a operação. Mais de 20 anos atuando de ponta a ponta em sistemas que não podem parar.',
  topo: {
    rotuloMenu: 'Principal',
    menu: [
      { rotulo: 'Serviços', href: '#servicos' },
      { rotulo: 'Experiência', href: '#entrego' },
      { rotulo: 'Projetos', href: '#projetos' },
      { rotulo: 'Sobre', href: '#sobre' },
    ],
    disponibilidade: 'Disponível para projetos selecionados',
  },
  hero: {
    id: 'inicio',
    titulo: 'Sistemas críticos, integrações complexas e tecnologia que sustenta a operação.',
    apoio: 'Mais de 20 anos atuando de ponta a ponta em sistemas que não podem parar.',
    principal: { rotulo: 'Vamos conversar', href: '#contato' },
    secundario: { rotulo: 'Ver projetos', href: '#projetos' },
    planos: ['SYS', 'API', 'DATA'],
  },
  entrego: {
    id: 'entrego',
    rotulo: 'O que entrego',
    texto:
      'Não entrego apenas código. Entendo o processo, desenho a solução, conecto as partes e acompanho o sistema depois que ele entra em produção.',
    destaques: [
      { valor: '20+', descricao: 'anos construindo sistemas' },
      { valor: 'Ponta a ponta', descricao: 'do banco à experiência' },
      { valor: 'Operação real', descricao: 'tecnologia que não pode parar' },
    ],
  },
  servicos: {
    id: 'servicos',
    rotulo: 'Serviços',
    titulo: 'Onde experiência faz diferença',
    itens: [
      {
        nome: 'Sistemas sob medida',
        descricao: 'Software desenhado para o processo de quem vai usá-lo, do banco de dados à interface.',
      },
      {
        nome: 'Integrações complexas',
        descricao: 'ERPs, gateways, CRMs e bancos de dados conectados de forma confiável.',
      },
      {
        nome: 'Modernização de legado',
        descricao: 'Evolução gradual, sem interromper a operação.',
      },
      {
        nome: 'Arquitetura e operação',
        descricao: 'Infraestrutura, observabilidade e revisão técnica.',
      },
    ],
  },
  integracoes: {
    id: 'integracoes',
    rotulo: 'Integrações',
    titulo: 'Quando um sistema cai, nenhum pacote se perde.',
    aviso:
      'Simulação com dados sintéticos. Não representa sistemas reais de clientes nem de empregador.',
    descricao:
      'Portal, Pagamentos e WhatsApp enviam pacotes para a API. A API entrega cada pacote à fila, e a fila o repassa ao ERP, ao CRM ou ao BI. Se um desses sistemas cai, os pacotes destinados a ele esperam na fila, na ordem em que chegaram. Quando o sistema volta, a fila entrega tudo, sem perda e sem duplicação.',
    instrucao:
      'Ative o botão do ERP, do CRM ou do BI para derrubar o sistema. Ative de novo para restaurá-lo.',
    sistemas: {
      portal: 'Portal',
      pagamentos: 'Pagamentos',
      whatsapp: 'WhatsApp',
      api: 'API',
      fila: 'Fila',
      erp: 'ERP',
      crm: 'CRM',
      bi: 'BI',
    },
    estados: { ativo: 'ativo', foraDoAr: 'fora do ar' },
    rotulos: {
      mapa: 'Mapa da simulação de integrações',
      status: 'Estado da simulação',
      naFila: 'na fila',
      entregues: 'entregues',
      enviados: 'enviados',
    },
    mensagens: {
      foraDoAr: '{sistema} fora do ar. Os pacotes destinados a ele aguardam na fila.',
      restaurado: '{sistema} restaurado. {n} pacotes na fila serão entregues em ordem.',
      filaVazia: 'Fila vazia. Todos os pacotes foram entregues.',
    },
  },
  projetos: {
    id: 'projetos',
    rotulo: 'Projetos',
    titulo: 'Problemas reais. Soluções que ficam.',
    itens: [
      {
        nome: 'Jornada digital de contratação',
        descricao:
          'Ecossistema ponta a ponta para adesão, renovação e atendimento, integrando regras de negócio, documentos e pagamentos.',
        tecnologias: ['Next.js', 'NestJS', 'SQL Server', 'Filas'],
      },
      {
        nome: 'Pagamentos e conciliação',
        descricao:
          'Integração entre portal, gateway e sistemas internos, com processamento assíncrono, prevenção de duplicidade e reprocessamento seguro.',
        tecnologias: ['APIs', 'Webhooks', 'Redis', 'Observabilidade'],
      },
      {
        nome: 'Ecossistema de atendimento',
        descricao:
          'Conexão de CRM, mensageria e dados operacionais para apoiar comunicação, retenção e acompanhamento da jornada do cliente.',
        tecnologias: ['CRM', 'WhatsApp', 'ETL', 'BI'],
      },
    ],
  },
  sobre: {
    id: 'sobre',
    rotulo: 'Sobre',
    titulo: 'Tecnologia com contexto e responsabilidade.',
    texto:
      'Desenvolvo software desde o início dos anos 2000, passando por banco de dados, backend, integrações, interfaces e infraestrutura. Hoje também trabalho com automação e IA aplicada.',
    tags: [
      'TypeScript',
      'Node.js',
      'Next.js',
      'SQL Server',
      'Integrações',
      'Docker',
      'IA aplicada',
      'Observabilidade',
    ],
  },
  contato: {
    id: 'contato',
    rotulo: 'Contato',
    titulo: 'Tem um problema complexo pedindo uma solução simples?',
    email: 'pedro@pedrowallauschek.com.br',
    href: 'mailto:pedro@pedrowallauschek.com.br',
  },
  rodape: { direitos: '© 2026 Pedro Wallauschek', local: 'Rio de Janeiro, Brasil' },
};
