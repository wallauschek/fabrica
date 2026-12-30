// Conteúdo da landing. A base traz só a estrutura: o texto de verdade entra pela primeira
// demanda do piloto, com a spec aprovada pelo Pedro. Nada aqui é dado real.
export type Habilidade = { nome: string; descricao: string };

export type Conteudo = {
  nome: string;
  titulo: string;
  resumo: string;
  habilidades: Habilidade[];
  contato: { rotulo: string; href: string };
};

export const conteudo: Conteudo = {
  nome: 'Nome a definir',
  titulo: 'Título a definir',
  resumo: 'Resumo a definir na primeira demanda.',
  habilidades: [
    { nome: 'Habilidade a definir', descricao: 'Descrição a definir.' },
  ],
  contato: { rotulo: 'Fale comigo', href: '#contato' },
};
