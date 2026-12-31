import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Pagina } from '@/Pagina';
import { conteudo } from '@/conteudo';
import { definirAba, simularCanvas, simularMedia, simularObservador, simularQuadros } from './ambiente';

const t = conteudo.integracoes;

function mapa() {
  return screen.getByRole('group', { name: t.rotulos.mapa });
}

function botao(nome: string) {
  return within(mapa()).getByRole('button', { name: new RegExp(`^${nome}`) });
}

function filaDe(destino: string) {
  const el = mapa().querySelector(`[data-fila-destino="${destino}"]`);
  return Number(el?.textContent);
}

describe('mapa de integrações', () => {
  beforeEach(() => {
    definirAba('visible');
    simularCanvas();
    simularObservador();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('mostra origens e destinos, com botões reais só para os destinos', () => {
    simularQuadros();
    render(<Pagina conteudo={conteudo} />);
    const grupo = mapa();
    expect(within(grupo).getAllByRole('button')).toHaveLength(3);
    for (const nome of ['ERP', 'CRM', 'BI']) {
      expect(botao(nome).getAttribute('aria-pressed')).toBe('false');
      expect(botao(nome).getAttribute('type')).toBe('button');
    }
    for (const nome of ['Portal', 'Pagamentos', 'WhatsApp', 'API', 'Fila']) {
      expect(within(grupo).getByText(nome)).toBeTruthy();
    }
    expect(screen.getByText(t.aviso)).toBeTruthy();
    expect(grupo.querySelector('canvas')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('derruba um sistema ao ativar o botão e anuncia em região aria-live moderada', () => {
    simularQuadros();
    render(<Pagina conteudo={conteudo} />);
    const regiao = screen.getByRole('status');
    expect(regiao.getAttribute('aria-live')).toBe('polite');
    fireEvent.click(botao('ERP'));
    expect(botao('ERP').getAttribute('aria-pressed')).toBe('true');
    expect(botao('ERP').textContent).toContain('fora do ar');
    expect(botao('ERP').className).toContain('no-fora');
    expect(botao('CRM').className).toContain('no-ativo');
    expect(regiao.textContent).toBe('ERP fora do ar. Os pacotes destinados a ele aguardam na fila.');
    fireEvent.click(botao('ERP'));
    expect(botao('ERP').getAttribute('aria-pressed')).toBe('false');
    expect(botao('ERP').textContent).toContain('ativo');
  });

  it('anima com quadros agendados e cancela ao sair da tela', () => {
    const quadros = simularQuadros();
    const { unmount } = render(<Pagina conteudo={conteudo} semAnimacaoA />);
    expect(quadros.pedir).toHaveBeenCalled();
    expect(quadros.pendentes()).toBe(1);
    unmount();
    expect(quadros.pendentes()).toBe(0);
  });

  it('com reduzir movimento não anima, mas o clique atualiza estado e fila em texto', () => {
    simularMedia({ reduzir: true });
    const quadros = simularQuadros();
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // todo pacote sai do Portal para o ERP
    render(<Pagina conteudo={conteudo} />);
    expect(quadros.pedir).not.toHaveBeenCalled();

    fireEvent.click(botao('ERP'));
    expect(quadros.pedir).not.toHaveBeenCalled();
    expect(botao('ERP').textContent).toContain('fora do ar');
    const acumulados = filaDe('erp');
    expect(acumulados).toBeGreaterThan(0);
    expect(mapa().querySelector('[data-fila-total]')?.textContent).toBe(String(acumulados));

    fireEvent.click(botao('ERP'));
    expect(filaDe('erp')).toBe(0);
    expect(screen.getByRole('status').textContent).toBe(t.mensagens.filaVazia);
    const entregues = document.querySelector('.mapa-estado .entregues')?.textContent ?? '';
    expect(Number.parseInt(entregues, 10)).toBeGreaterThanOrEqual(acumulados);
  });

  it('entrega a fila inteira sem perda ao restaurar com a animação ligada', () => {
    const quadros = simularQuadros();
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    render(<Pagina conteudo={conteudo} />);
    fireEvent.click(botao('ERP'));
    let tempo = 0;
    const rodar = (n: number) =>
      act(() => {
        for (let i = 0; i < n; i++) quadros.quadro((tempo += 20));
      });
    rodar(400);
    const acumulados = filaDe('erp');
    expect(acumulados).toBeGreaterThan(0);
    fireEvent.click(botao('ERP'));
    expect(screen.getByRole('status').textContent).toBe(
      `ERP restaurado. ${acumulados} pacotes na fila serão entregues em ordem.`,
    );
    rodar(600);
    expect(filaDe('erp')).toBe(0);
    expect(screen.getByRole('status').textContent).toBe(t.mensagens.filaVazia);
  });

  it('a página continua completa sem a animação C, sem apagar código', () => {
    simularQuadros();
    const { container } = render(<Pagina conteudo={conteudo} semAnimacaoC />);
    expect(within(mapa()).queryAllByRole('button')).toHaveLength(0);
    expect(container.querySelector('.mapa-canvas')).toBeNull();
    expect(screen.getByText(t.descricao)).toBeTruthy();
    expect(screen.getByText(t.aviso)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
    for (const id of [conteudo.servicos.id, conteudo.projetos.id, conteudo.contato.id]) {
      expect(container.querySelector(`#${id}`)).toBeTruthy();
    }
  });
});
