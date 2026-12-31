# Landing do Pedro

Landing page pessoal e profissional do Pedro, página única em português. Também é o modelo do serviço de landing pages para clientes. Next.js (App Router) com export estático, Tailwind CSS importado e CSS próprio em `app/globals.css`. Sem dependências além das da base.

- `pnpm --filter @fabrica/landing dev`: servidor local.
- `pnpm --filter @fabrica/landing build`: gera o site estático em `out/`. As fontes (Space Grotesk e JetBrains Mono, via `next/font/google`) são baixadas no build, então ele precisa de rede.
- `pnpm --filter @fabrica/landing test`: testes com Vitest (página, tema, simulação da fila, mapa, hero e laço de animação).
- `pnpm --filter @fabrica/landing lint`: checagem de tipos.

## Como usar como modelo

- **Todo o texto** está em `src/conteudo.ts`, inclusive os ids das seções e os links que apontam para eles. Trocar um texto ali muda a página sem editar componentes. Um teste confere que os componentes não escrevem texto de conteúdo.
- **Tema**: tokens de cor e fontes em `app/globals.css` (`:root`) e `app/layout.tsx`. Tema escuro único. Um teste confere as cores e calcula o contraste WCAG de cada par de texto e fundo.
- **Layout**: `src/Pagina.tsx` monta as seções na ordem: topo, hero, O que entrego, Serviços, Integrações, Projetos, Sobre, Contato e rodapé.

## Animações

Cada animação é independente e opcional. `Pagina` aceita `semAnimacaoA` e `semAnimacaoC`; sem elas a página continua completa (há teste de renderização para isso).

- **A, hero** (`src/hero/`): três planos SYS, API e DATA de 0 e 1 em Canvas, com pacotes que acendem os bits, parallax na rolagem e reação leve ao mouse. A lógica está em `planos.ts` (pura) e o desenho em `HeroCanvas.tsx`. Para retirar, remova `<HeroCanvas />` do hero.
- **C, mapa de integrações** (`src/mapa/`): simulação em que Portal, Pagamentos e WhatsApp enviam pacotes pela API e pela fila ao ERP, CRM e BI. Derrubar um destino acumula os pacotes na fila e restaurar entrega todos, em ordem, sem perda nem duplicação. A lógica está em `simulacao.ts` (pura, com tempo e sorteio injetáveis, e testes da invariante enviados = entregues + em fila + em trânsito). `QuadroMapa.tsx` é o quadro (também usado fixo, sem a animação) e `MapaIntegracoes.tsx` liga a simulação ao canvas, aos botões e à região `aria-live`. O mapa se identifica como simulação, com dados sintéticos.
- Ambas pausam fora da tela e com a aba oculta (`src/animacao.ts`), usam menos elementos e 30 quadros por segundo em telas de até 640 px e ficam estáticas com `prefers-reduced-motion`. Nesse caso, clicar num sistema do mapa ainda atualiza o estado e a fila em texto.

## Fora de escopo desta entrega

Animações B (painel de código), D (binário no fundo de Projetos) e E (palavra PEDRO no Contato) ficam para outra issue.

## Não verificado pelo implementador

O implementador não tem navegador nem Lighthouse. Estes critérios continuam valendo e precisam ser verificados no PR, antes do merge:

- Lighthouse no celular: desempenho 90+ e acessibilidade 95+. O desempenho do Canvas contínuo no hero e no mapa não foi medido. Se não fechar, a animação A (ou C) pode ser retirada ou simplificada sem quebrar a página.
- Layout real a partir de 360 px: ausência de rolagem lateral, legibilidade dos rótulos do mapa (fonte de 11 px nos nós) e mapa operável.
- Navegação real por teclado: ordem do foco e foco visível (há regra `:focus-visible`, só conferida no CSS).
- Aparência real: legibilidade do texto do hero sobre os bits do canvas, proporções do mapa, movimento e fluidez.
- Anúncio da região `aria-live` por leitor de tela de verdade.
- Build com rede: as fontes do `next/font/google` são baixadas em tempo de build; o build foi executado com sucesso no ambiente da fábrica.

Foram cobertos por teste: ids e âncoras, botões e links reais, `aria-pressed` e `aria-live`, reduzir movimento, pausa fora da tela e com a aba oculta, contraste calculado das cores, ausência dos termos proibidos e a invariante da fila.
