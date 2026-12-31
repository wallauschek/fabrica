// Limites de largura e medidas do hero num lugar só. O CSS não importa TypeScript, então
// app/globals.css repete estes valores e um teste confere que os dois batem.

// Até aqui o topo vai em duas linhas e o hero usa a versão leve (menos elementos, 30 quadros/s).
export const CELULAR_MAX = 640;
// Abaixo disto a animação fica em faixa própria, abaixo dos botões.
export const COMPUTADOR_MIN = 1024;
export const FAIXA_MAX = COMPUTADOR_MIN - 1;

export const CONSULTA_CELULAR = `(max-width: ${CELULAR_MAX}px)`;
export const CONSULTA_FAIXA = `(max-width: ${FAIXA_MAX}px)`;

export const ALTURA_FAIXA_PX = 260;

// A partir de COMPUTADOR_MIN o título tem no máximo esta largura, e os planos ficam à direita dele.
export const LARGURA_TITULO_PX = 650;
const LARGURA_CONTORNO_PX = 1152; // 72rem
const RECUO_CONTORNO_PX = 20; // 1.25rem

// Borda direita do título numa tela de `largura` px (medida em 1024 px: 669, em 1440 px: 813).
export function limiteTitulo(largura: number): number {
  const margem = Math.max(0, (largura - LARGURA_CONTORNO_PX) / 2);
  return margem + RECUO_CONTORNO_PX + LARGURA_TITULO_PX;
}
