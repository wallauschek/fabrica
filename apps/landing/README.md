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

## Topo, hero e favicon

- **Limites de largura** em `src/pontos.ts` (640 e 1024 px, altura da faixa de 260 px, largura do título). O CSS repete os valores e um teste confere que batem.
- **Topo até 640 px**: duas linhas (nome, depois os quatro links sem quebra), letra de 15 px, links de 28 px de altura, até 64 px no total e sem menu escondido. "Disponível para projetos selecionados" sai do topo e aparece no hero; o texto vem de `conteudo.topo.disponibilidade` e o CSS deixa só uma ocorrência visível por largura.
- **Âncoras**: `scroll-padding-top` do `html` é a altura do topo (`--altura-topo`) mais 0.5rem.
- **Hero a partir de 1024 px**: título com no máximo 3.5rem e 650 px de largura; os planos ocupam só o espaço à direita do título (`limiteTitulo` em `src/pontos.ts` e `projetar` em `src/hero/planos.ts`, com teste em 1024, 1280 e 1440 px, com rolagem e mouse nos extremos).
- **Hero abaixo de 1024 px**: a animação fica em faixa própria de 260 px abaixo dos botões, sem texto por cima. A versão leve (menos elementos e 30 quadros por segundo) vale só até 640 px.
- **Visibilidade**: bits apagados em 0.45 de opacidade, contornos em 0.4 e rastro ciano mais longo (meia-vida de 900 ms e raio de 5 células), em todas as larguras.
- **Favicon**: `app/icon.svg` (convenção do Next), com PW em ciano sobre grafite, nas cores do tema.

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

Itens do topo, do hero e do favicon que exigem navegador (a fábrica só testa regras de CSS e lógica pura):

- Altura do topo em 360 px: até 64 px, duas linhas, quatro links sem quebra, letra de 15 px e links de pelo menos 28 px.
- Ao tocar em cada link do menu (celular e computador), o rótulo e o título da seção ficam inteiros abaixo do topo. Em 641 a 1023 px o topo pode quebrar em mais linhas: conferir se cabe em 7.5rem.
- "Disponível para projetos selecionados" só no hero até 640 px e só no topo acima disso.
- Título e planos em 1024, 1280 e 1440 px: título termina perto de 669 px em 1024 e 813 px em 1440, e nenhum plano fica atrás do título nem do texto de apoio.
- Faixa de 260 px em 768 px e em 360 px: abaixo dos botões, sem texto por cima, planos cabendo na faixa.
- Visibilidade dos bits e contornos, rastro ciano, e ausência de aparência neon ou Matrix.
- Favicon visível na aba do navegador.
- Lighthouse no celular depois da mudança.

Foram cobertos por teste: ids e âncoras, botões e links reais, `aria-pressed` e `aria-live`, reduzir movimento, pausa fora da tela e com a aba oculta, contraste calculado das cores, ausência dos termos proibidos e a invariante da fila.
