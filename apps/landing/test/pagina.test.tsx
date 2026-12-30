import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { Pagina } from '@/Pagina';
import type { Conteudo } from '@/conteudo';

const exemplo: Conteudo = {
  nome: 'Pessoa Exemplo',
  titulo: 'Desenvolvedora full stack',
  resumo: 'Resumo sintético para teste.',
  habilidades: [
    { nome: 'TypeScript', descricao: 'Aplicações de ponta a ponta.' },
    { nome: 'Automação', descricao: 'Fluxos com agentes.' },
  ],
  contato: { rotulo: 'Fale comigo', href: 'mailto:contato@exemplo.invalid' },
};

describe('Pagina', () => {
  afterEach(cleanup);

  it('mostra o título principal e o resumo', () => {
    render(<Pagina conteudo={exemplo} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Desenvolvedora full stack' })).toBeTruthy();
    expect(screen.getByText('Resumo sintético para teste.')).toBeTruthy();
  });

  it('lista cada habilidade', () => {
    render(<Pagina conteudo={exemplo} />);
    const secao = screen.getByRole('region', { name: 'Habilidades' });
    expect(within(secao).getAllByRole('listitem')).toHaveLength(2);
  });

  it('leva ao canal de contato', () => {
    render(<Pagina conteudo={exemplo} />);
    const links = screen.getAllByRole('link', { name: 'Fale comigo' });
    expect(links.every((l) => l.getAttribute('href') === 'mailto:contato@exemplo.invalid')).toBe(true);
  });
});
