import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { simularCanvas } from './ambiente';
import { cleanup, render, screen, within } from '@testing-library/react';
import { Pagina } from '@/Pagina';
import { conteudo } from '@/conteudo';
import type { Conteudo } from '@/conteudo';

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function secoes(container: HTMLElement) {
  return Array.from(container.querySelectorAll('header, main > section, footer'));
}

describe('Pagina estática', () => {
  beforeEach(() => {
    simularCanvas();
  });
  afterEach(cleanup);

  it('traz todas as seções na ordem definida', () => {
    const { container } = render(<Pagina conteudo={conteudo} />);
    const ids = secoes(container).map((s) => s.id || s.tagName.toLowerCase());
    expect(ids).toEqual([
      'header',
      conteudo.hero.id,
      conteudo.entrego.id,
      conteudo.servicos.id,
      conteudo.integracoes.id,
      conteudo.projetos.id,
      conteudo.sobre.id,
      conteudo.contato.id,
      'footer',
    ]);
  });

  it('mostra topo, rodapé e disponibilidade', () => {
    render(<Pagina conteudo={conteudo} />);
    expect(screen.getByText('Pedro Wallauschek')).toBeTruthy();
    // Uma no topo e outra no hero: o CSS deixa só uma visível por viewport.
    expect(screen.getAllByText('Disponível para projetos selecionados')).toHaveLength(2);
    expect(screen.getByText('© 2026 Pedro Wallauschek')).toBeTruthy();
    expect(screen.getByText('Rio de Janeiro, Brasil')).toBeTruthy();
  });

  it('destaca os ganchos do texto', () => {
    render(<Pagina conteudo={conteudo} />);
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toBe(
      'Sistemas críticos, integrações complexas e tecnologia que sustenta a operação.',
    );
    expect(
      screen.getByText(
        'Não entrego apenas código. Entendo o processo, desenho a solução, conecto as partes e acompanho o sistema depois que ele entra em produção.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('20+').className).toContain('destaque-numero');
    expect(screen.getByRole('heading', { name: 'Problemas reais. Soluções que ficam.' })).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Tem um problema complexo pedindo uma solução simples?' }),
    ).toBeTruthy();
  });

  it('usa o texto de apoio aprovado no hero', () => {
    render(<Pagina conteudo={conteudo} />);
    expect(
      screen.getByText('Mais de 20 anos atuando de ponta a ponta em sistemas que não podem parar.'),
    ).toBeTruthy();
  });

  it('não usa os termos proibidos', () => {
    const { container } = render(<Pagina conteudo={conteudo} />);
    const alvo = semAcento(`${JSON.stringify(conteudo)} ${container.textContent} ${container.innerHTML}`);
    for (const termo of ['educacao', 'matricula', 'academico', 'aluno']) {
      expect(alvo).not.toContain(termo);
    }
  });

  it('não escreve texto de conteúdo nos componentes', () => {
    // Troca cada texto do conteúdo por um marcador. Se sobrar texto visível, ele veio do layout.
    let n = 0;
    const marcar = (v: unknown): unknown => {
      if (typeof v === 'string') return `⟦${n++}⟧`;
      if (Array.isArray(v)) return v.map(marcar);
      if (v && typeof v === 'object') {
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, marcar(x)]));
      }
      return v;
    };
    const marcado = marcar(conteudo) as Conteudo;
    const { container } = render(<Pagina conteudo={marcado} />);
    const sobra = (container.textContent ?? '').replace(/⟦\d+⟧/g, '').replace(/[\s\d·.,:;()/+-]/g, '');
    expect(sobra).toBe('');
    expect(container.textContent).toContain('⟦');
  });

  it('mostra os projetos só com descrição e tecnologias', () => {
    const { container } = render(<Pagina conteudo={conteudo} />);
    const secao = container.querySelector(`#${conteudo.projetos.id}`) as HTMLElement;
    expect(within(secao).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Jornada digital de contratação',
      'Pagamentos e conciliação',
      'Ecossistema de atendimento',
    ]);
    expect(
      within(secao).getByText(
        'Ecossistema ponta a ponta para adesão, renovação e atendimento, integrando regras de negócio, documentos e pagamentos.',
      ),
    ).toBeTruthy();
    expect(within(secao).getByText('NestJS')).toBeTruthy();
    expect(within(secao).getByText('Webhooks')).toBeTruthy();
    expect(within(secao).getByText('ETL')).toBeTruthy();
    expect(secao.querySelectorAll('a')).toHaveLength(0);
    expect(secao.textContent).not.toMatch(/\d/);
    expect(secao.textContent).not.toMatch(/https?:/);
  });

  it('liga menu e botões às âncoras certas, todas existentes e únicas', () => {
    const { container } = render(<Pagina conteudo={conteudo} />);
    const alvo = (nome: string, indice = 0) =>
      screen.getAllByRole('link', { name: nome })[indice].getAttribute('href');
    expect(alvo('Vamos conversar')).toBe(`#${conteudo.contato.id}`);
    expect(alvo('Ver projetos')).toBe(`#${conteudo.projetos.id}`);
    expect(alvo('Projetos')).toBe(`#${conteudo.projetos.id}`);
    expect(alvo('Serviços')).toBe(`#${conteudo.servicos.id}`);
    expect(alvo('Sobre')).toBe(`#${conteudo.sobre.id}`);
    expect(alvo('Experiência')).toBe(`#${conteudo.entrego.id}`);

    const ids = Array.from(container.querySelectorAll('[id]')).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of container.querySelectorAll('a[href^="#"]')) {
      const id = (a.getAttribute('href') ?? '').slice(1);
      expect(container.querySelector(`[id="${id}"]`), `âncora #${id}`).toBeTruthy();
    }
  });

  it('mostra o e-mail como texto e como link mailto', () => {
    render(<Pagina conteudo={conteudo} />);
    const link = screen.getByRole('link', { name: 'pedro@pedrowallauschek.com.br' });
    expect(link.getAttribute('href')).toBe('mailto:pedro@pedrowallauschek.com.br');
    expect(link.textContent).toBe('pedro@pedrowallauschek.com.br');
  });

  it('usa links e botões reais e uma estrutura de títulos coerente', () => {
    const { container } = render(<Pagina conteudo={conteudo} />);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: conteudo.topo.rotuloMenu })).toBeTruthy();
    for (const a of container.querySelectorAll('a')) {
      expect(a.getAttribute('href')).toBeTruthy();
    }
    // Sem JavaScript nada é clicável fora de links e botões.
    expect(container.querySelectorAll('[onclick], [role="button"]')).toHaveLength(0);
    for (const secao of container.querySelectorAll('main > section')) {
      expect(secao.getAttribute('aria-labelledby')).toBeTruthy();
      const rotulo = container.querySelector(`[id="${secao.getAttribute('aria-labelledby')}"]`);
      expect(rotulo?.textContent?.trim()).toBeTruthy();
    }
  });

  it('descreve em texto o mapa de integrações e avisa que é simulação', () => {
    render(<Pagina conteudo={conteudo} />);
    expect(screen.getByText(conteudo.integracoes.aviso).textContent).toMatch(/Simulação/);
    expect(screen.getByText(conteudo.integracoes.descricao)).toBeTruthy();
    const mapa = screen.getByRole('group', { name: conteudo.integracoes.rotulos.mapa });
    for (const nome of Object.values(conteudo.integracoes.sistemas)) {
      expect(within(mapa).getAllByText(nome).length).toBeGreaterThan(0);
    }
  });
});
