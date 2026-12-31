import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ler = (caminho: string) => readFileSync(fileURLToPath(new URL(caminho, import.meta.url)), 'utf8');
const css = ler('../app/globals.css');
const layout = ler('../app/layout.tsx');

function token(nome: string): string {
  const achado = css.match(new RegExp(`--${nome}:\\s*(#[0-9a-fA-F]{6})`));
  if (!achado) throw new Error(`token --${nome} ausente`);
  return achado[1].toLowerCase();
}

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}

describe('tema escuro', () => {
  it('usa as cores aprovadas', () => {
    expect(token('fundo')).toBe('#0b0f14');
    expect(token('superficie')).toBe('#141b23');
    expect(token('texto')).toBe('#e8eef4');
    expect(token('secundario')).toBe('#93a3b3');
    expect(token('ciano')).toBe('#35d6e8');
    expect(token('sobre-ciano')).toBe('#04222a');
    expect(token('verde')).toBe('#7cf0b2');
  });

  it('é um tema único, sem neon, Matrix nem gradiente roxo', () => {
    expect(css).not.toMatch(/prefers-color-scheme/);
    expect(css).not.toMatch(/text-shadow|box-shadow/);
    expect(css).not.toMatch(/purple|violet|linear-gradient\([^)]*#[0-9a-f]{6}/i);
  });

  it('passa em WCAG AA em cada par de texto e fundo usado', () => {
    const fundo = token('fundo');
    const superficie = token('superficie');
    const pares: Array<[string, string]> = [
      [token('texto'), fundo],
      [token('texto'), superficie],
      [token('secundario'), fundo],
      [token('secundario'), superficie],
      [token('ciano'), fundo],
      [token('ciano'), superficie],
      [token('sobre-ciano'), token('ciano')],
      [token('verde'), fundo],
      [token('verde'), superficie],
      [token('vermelho'), fundo],
      [token('vermelho'), superficie],
    ];
    for (const [texto, base] of pares) {
      expect(contraste(texto, base), `${texto} sobre ${base}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('usa verde só para entregue ou ativo e vermelho só para fora do ar', () => {
    const regras = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    for (const [, seletor, corpo] of regras) {
      if (corpo.includes('var(--verde)')) expect(seletor).toMatch(/no-ativo|entregues|estado-ativo/);
      if (corpo.includes('var(--vermelho)')) expect(seletor).toMatch(/no-fora/);
    }
    expect(css.match(/var\(--verde\)/g)?.length).toBeGreaterThan(0);
  });

  it('define foco visível e considera reduzir movimento', () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline/);
    expect(css).toMatch(/prefers-reduced-motion:\s*no-preference/);
  });

  it('carrega as fontes pelo next/font', () => {
    expect(layout).toMatch(/from 'next\/font\/google'/);
    expect(layout).toMatch(/Space_Grotesk\(/);
    expect(layout).toMatch(/JetBrains_Mono\(/);
    expect(css).toMatch(/--fonte-texto:[^;]*Space Grotesk/);
    expect(css).toMatch(/--fonte-codigo:[^;]*JetBrains Mono/);
    expect(css).toMatch(/\.etiqueta\s*\{[^}]*var\(--fonte-codigo\)/);
    expect(css).toMatch(/body\s*\{[^}]*var\(--fonte-texto\)/);
  });
});
