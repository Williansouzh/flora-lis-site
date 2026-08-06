# Carregamento e transições
 
Como a loja se comporta **enquanto espera** — e por que quase nada disso é
JavaScript.

## 1. Viabilidade e ordem de implementação

Ordenado por impacto real, não pela ordem do pedido:

| # | Loader | Impacto | Custo | Situação |
| --- | --- | --- | --- | --- |
| 1 | **Skeleton da vitrine** | Alto — é a espera mais longa e mais frequente | Médio (exige fronteira de Suspense na rota) | ✅ feito em `/produtos` |
| 2 | **Loader de botão** | Alto — feedback no clique é o que evita duplo envio | Baixo | ✅ componente + 2 usos |
| 3 | **Loader de página** | Médio | Baixo | ✅ feito |
| 4 | **Imagem (blur-up)** | Médio | Zero — já existia | ✅ `SmartImage` |
| 5 | **Inline/seção** | Baixo | Baixo | ⬜ não feito |

Duas ressalvas honestas antes do resto:

- **Loader de página é o item de menor valor e o de maior risco de piorar a
  percepção.** Um overlay que cobre a viewport a cada clique faz um site rápido
  *parecer* lento. Foi implementado como pedido, mas com duas decisões que
  neutralizam o risco: só o miolo é trocado (cabeçalho e rodapé ficam), e o
  loader só se revela após 150ms — navegação rápida não mostra nada.
- **Skeleton só funciona onde existe fronteira de streaming.** Numa página que
  busca tudo antes de renderizar, não há o que mostrar: a rota inteira espera.
  Por isso `/produtos` foi refatorada; as outras rotas continuam sem esqueleto
  até receberem o mesmo tratamento (ver §5).

## 2. Schema

Onze campos novos em `StoreTheme` (`types/loading.ts`), todos string — todo o
tema trafega como string, e um booleano exigiria um caminho de validação
paralelo no sanitizador do BFF. Daí `'on' | 'off'` em vez de `boolean`.

```ts
loaderStyle:        'petala' | 'floral' | 'pulso' | 'linha' | 'ponto' | 'shimmer'
loaderColor:        'primary' | 'accent' | 'custom'
loaderColorCustom:  string   // hex, usado quando loaderColor === 'custom'
loaderText:         string   // ≤ 60 chars; vazio = texto padrão
loaderTextEnabled:  'on' | 'off'
loaderSpeed:        'slow' | 'normal' | 'fast'   // 1,5s / 1s / 0,6s
skeletonEnabled:    'on' | 'off'
skeletonTint:       'background' | 'primary' | 'custom'
skeletonColorCustom: string
buttonLoaderStyle:  'spinner' | 'dots' | 'text' | 'none'
pageLoaderEnabled:  'on' | 'off'
```

`buttonLoaderStyle` absorve o "toggle + estilo" do pedido num campo só: `'none'`
é o desligado. Menos superfície para manter alinhada nas quatro camadas.

**Defaults.** A regra do projeto é "campo novo cai no comportamento histórico".
`pageLoaderEnabled` e `skeletonEnabled` nascem `'on'` como exceção consciente:
não alteram nenhuma página já renderizada — aparecem só durante uma espera que
já existia (hoje, em branco). O atraso de 150ms garante que a loja rápida
continue sem nenhum piscar.

**Não entram em `THEME_STYLE_KEYS`.** Um tema salvo em "Meus temas" é um *look*;
reaplicá-lo não deve mudar em silêncio o comportamento de espera da loja.

## 3. Por que CSS puro

Nenhum loader é animado por JavaScript. O motivo é direto: um spinner animado
em JS disputa a thread principal exatamente no momento em que ela está ocupada —
que é o único momento em que o spinner existe. Além disso, a vitrine tem
orçamento de bundle próprio (`bundle-budget.json`), medido separado do painel.

Consequência prática: `<Loader>`, `<Skeleton>` e `<PageLoader>` são **server
components**. Zero bytes de JS na vitrine.

A configuração chega como custom properties emitidas por `StoreThemeStyle`
(`--loader-color`, `--loader-duration`, `--skeleton-base`, `--skeleton-sheen`) e
o desenho vem do markup escolhido por quem renderiza. As animações vivem em
`app/globals.css`, junto do resto do design system.

## 4. O loader de página não é um overlay

É o `fallback` de um `<Suspense>` no layout da vitrine
([app/(site)/layout.tsx](../app/(site)/layout.tsx)), não um estado controlado
por JS.

- Fica no **layout**, e não num `loading.tsx`, porque o fallback precisa das
  configurações da loja e `loading.tsx` não pode ser assíncrono.
- Loja com `pageLoaderEnabled: 'off'` não ganha fronteira nenhuma — a navegação
  volta exatamente ao comportamento anterior.
- A "duração mínima de 400ms" pedida virou o inverso, que resolve o mesmo
  problema melhor: um **atraso de 150ms para aparecer** (`--loader-delay`, puro
  CSS). Segurar a tela por 400ms numa conexão rápida adiciona 400ms de espera
  real para evitar um flash; atrasar o loader não adiciona nada.

## 5. Exemplo de uso

**Skeleton numa rota** — o padrão está em
[app/(site)/produtos/page.tsx](<../app/(site)/produtos/page.tsx>): a busca foi
empurrada para dentro de um componente async (`<ProductResults>`) para existir
uma fronteira de Suspense; o título e os filtros aparecem na hora e só a grade
espera. O `key={JSON.stringify(params)}` faz a fronteira reabrir a cada troca de
filtro — sem ele o React reaproveita a subárvore e o esqueleto nunca voltaria.

```tsx
<Suspense key={JSON.stringify(params)} fallback={<ProductsPending theme={theme} />}>
  <ProductResults {...} />
</Suspense>
```

`ProductGridSkeleton` reusa `.product-grid` e `.product-card__media` — as mesmas
classes do card real —, então acompanha sozinho a grade (2/3/4 colunas) e a
proporção de foto que a loja escolheu. Esqueleto com grade própria mente sobre o
layout e produz salto quando o conteúdo chega.

**Loader em botão:**

```tsx
<button type="submit" disabled={loading}>
  <ButtonContent loading={loading} style={buttonLoaderStyle} pendingLabel="Gerando o seu Pix…">
    Revisar e gerar Pix
  </ButtonContent>
</button>
```

O rótulo original continua no DOM com `visibility:hidden` — segura a largura
exata do botão (botão que encolhe no clique faz o ponteiro cair fora dele) e sai
da árvore de acessibilidade, então o nome acessível passa a ser o texto de
espera.

**Imagem:** nada novo a fazer. `SmartImage` já aplica `placeholder="blur"` com
`blurDataURL` por padrão.

## 6. Acessibilidade

- Todo loader é `role="status"` + `aria-live="polite"` — anuncia sem
  interromper a leitura em curso.
- O rótulo do leitor de tela é **separado** do texto visível: "Preparando seu
  arranjo…" é bonito na tela e vago no ouvido; o `aria-label` diz "Carregando".
- `Skeleton` é sempre `aria-hidden`; quem anuncia é o `SkeletonGroup` que o
  envolve. Sem isso o leitor de tela recitaria uma dúzia de caixas vazias.

## 7. Fallbacks

| Situação | O que acontece |
| --- | --- |
| **JS desabilitado / falhou** | Nada muda. Todos os loaders são markup + CSS; o de página é uma fronteira de streaming do servidor. |
| **`prefers-reduced-motion`** | As animações param, o loader **permanece visível** como marca estática. Uma espera sem sinal nenhum é pior que uma espera com sinal parado — e o `role="status"` continua anunciando. |
| **Loja com `motion: 'off'`** (tom Sóbrio) | Mesmo tratamento, via `[data-motion='off']`. |
| **Cor do loader = cor de fundo** | O campo avisa o contraste antes de salvar (`ColorField` com `contrastAgainst`). Não é bloqueado: a loja pode querer um loader quase invisível de propósito. |
| **Cor personalizada inválida** | `isHexColor` reprova e a var cai na cor principal — coberto por teste. |
| **Fundo escuro** | O brilho do esqueleto cai de 55% para 14% de branco, senão o shimmer sumiria. |

## 8. O que não foi feito

- **Loaders de seção/inline** (filtros do PDV, infinite scroll): o `<Loader>`
  já serve, falta plugá-lo nesses pontos.
- **Skeleton nas demais rotas** da vitrine: cada uma precisa da fronteira de
  Suspense como em `/produtos`.
- **Cancelar após 10s** (WCAG 2.2.1): a recomendação vale para espera com
  limite de tempo; aqui não há timeout imposto ao usuário. Se algum fluxo
  passar a ter, o botão de cancelar entra junto com ele.
