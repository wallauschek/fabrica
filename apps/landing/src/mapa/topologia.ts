// Estrutura do mapa de integrações: ids, rotas e posições. Não tem texto de conteúdo.
export const ORIGENS = ['portal', 'pagamentos', 'whatsapp'] as const;
export const DESTINOS = ['erp', 'crm', 'bi'] as const;

export type Origem = (typeof ORIGENS)[number];
export type Destino = (typeof DESTINOS)[number];
export type NoId = Origem | Destino | 'api' | 'fila';

// Para onde cada origem pode enviar pacotes.
export const ROTAS: Record<Origem, readonly Destino[]> = {
  portal: ['erp', 'crm'],
  pagamentos: ['erp', 'bi'],
  whatsapp: ['crm', 'bi'],
};

// Caixa de cada nó em porcentagem do quadro: x (esquerda), y (centro vertical), l (largura).
export type Caixa = { x: number; y: number; l: number };

export const NOS: Record<NoId, Caixa> = {
  portal: { x: 0, y: 20, l: 24 },
  pagamentos: { x: 0, y: 50, l: 24 },
  whatsapp: { x: 0, y: 80, l: 24 },
  api: { x: 33, y: 50, l: 12 },
  fila: { x: 53, y: 50, l: 14 },
  erp: { x: 76, y: 20, l: 24 },
  crm: { x: 76, y: 50, l: 24 },
  bi: { x: 76, y: 80, l: 24 },
};

export type Ponto = { x: number; y: number };

export const saidaDe = (id: NoId): Ponto => ({ x: NOS[id].x + NOS[id].l, y: NOS[id].y });
export const entradaEm = (id: NoId): Ponto => ({ x: NOS[id].x, y: NOS[id].y });
