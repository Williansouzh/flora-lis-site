# Personalização por segmento

Como uma mesma plataforma serve uma floricultura romântica de luxo e uma
funerária — e o que é preciso fazer para acrescentar o próximo segmento.

## 1. Arquitetura: três camadas, um mecanismo

O sistema **não** tem um "modo funerário" nem um `if (segmento === 'luto')` em
lugar nenhum. Ele tem três camadas de personalização que emitem **patches
parciais** sobre o mesmo `StoreTheme`, aplicadas na ordem:

| # | Camada | Onde vive | O que escreve |
| --- | --- | --- | --- |
| 1 | **Tema por nicho** | `lib/store-themes/*.json` | estilo + tom + textos + seções + campos do pedido |
| 2 | **Tom da marca** | `types/brand-tone.ts` | cores, tipografia, animações, densidade, textos |
| 3 | **Ajuste manual** | campos do painel | qualquer campo, individualmente |

As três passam pelo **mesmo** `patchTheme` do `use-appearance`. Isso é o que
torna o preset um ponto de partida e não uma prisão: aplicar um tom não "entra
num modo", só escreve valores que continuam editáveis um a um. E é o que torna
o sistema extensível — um segmento novo é **uma entrada de dados**, não um
caminho de código:

```
Novo tom      → uma entrada em BRAND_TONE_DEFINITIONS
Novo tema     → um .json em lib/store-themes/ + uma linha no índice
Novo campo    → uma entrada em ORDER_FIELD_GROUPS (checkout e PDV o herdam)
Novo texto    → uma chave em MESSAGE_TEMPLATE_DEFINITIONS + os pacotes por tom
```

Nenhum desses quatro exige tocar em componente de tela.

### Por que patch parcial, e não objeto completo

Um preset que devolvesse um `StoreTheme` inteiro apagaria logo, favicon, redes
e contato a cada troca de tom. Devolvendo só as chaves que ele governa, o
spread preserva o resto por construção — e o diálogo de aplicação pode
**omitir partes** (o lojista desmarca "Cores" e adota o tom só pelas animações
e textos) sem nenhuma lógica extra.

### Onde cada tipo de decisão mora

- **Visual** → `StoreTheme` (string, sempre). Chega à vitrine como
  `data-attribute` no contêiner de `app/(site)/layout.tsx`, com as regras em
  `app/globals.css`. Ver [`aparencia-alavancas-layout`](#) — campo novo no tema
  precisa de 5 lugares: `types/settings.ts`, `THEME_KEYS` do BFF, schema
  Mongoose, DTO da API, e depois regenerar o contrato.
- **Operacional** (o que o pedido pergunta) → `AppSettings.orderFields`.
- **Comunicação** (o que a loja escreve) → `AppSettings.messageTemplates`.

A separação importa: reaplicar um **tema salvo** ("Meus temas") troca só o
visual. Se o tom estivesse embutido ali, escolher um look reescreveria em
silêncio os textos de comunicação e as perguntas do checkout.

## 2. Schema

### `StoreTheme` (campos novos)

```ts
brandTone: BrandTone | ''   // '' = loja sem tom escolhido
motion: 'full' | 'subtle' | 'off'
```

Ambos strings, como todo o resto do tema — o sanitizador do BFF descarta
não-strings, e um campo de outro tipo exigiria um caminho de validação
paralelo. `motion` entra em `LAYOUT_DEFAULTS` com `'full'` (o comportamento
histórico) e em `THEME_STYLE_KEYS`; `brandTone` fica fora de `THEME_STYLE_KEYS`
pelo motivo da seção anterior.

### `AppSettings` (campos novos)

```ts
orderFields?: { key: OrderFieldKey; enabled: boolean; required: boolean }[]
messageTemplates?: { key: MessageTemplateKey; body: string }[]
```

Os dois são **substituídos por inteiro** no PUT, como `homeSections`: um merge
por chave deixaria a loja sem como desligar um campo, porque a ausência dele no
payload seria indistinguível de "não mexi nisso".

### `Order` (campo novo)

```ts
extraFields?: { key: string; label: string; value: string }[]
```

O **rótulo é copiado**, não referenciado — mesma regra do `unitCost` congelado
no item. A loja pode desligar o campo amanhã; o pedido de hoje precisa
continuar legível na tela de detalhe e no recibo.

### Ainda não implementado (desenho previsto)

Estes campos do escopo original **não** foram adicionados ao schema, para não
deixar campo morto no banco. Quando entrarem, seguem o mesmo padrão:

| Recurso | Campo previsto | Camada |
| --- | --- | --- |
| Organização do catálogo | `catalogOrganization: 'categoria' \| 'ocasiao' \| 'preco' \| 'cor'` | `StoreTheme` (afeta filtros e PDV) |
| Módulos de conteúdo | `contentModules: { key, enabled }[]` | `AppSettings` |
| Etapas do checkout | derivável de `orderFields` + uma ordem explícita | `AppSettings` |
| Restrições por ocasião | `productRestrictions` por produto | domínio `products` |

## 3. As três features implementadas

### 3.1 Tom da marca

`types/brand-tone.ts` + `components/admin/appearance/brand-tone-panel.tsx`.

Cinco tons (Romântico, Sóbrio, Corporativo, Botânico, Festivo), cada um com
cores, tipografia, nível de animação, layout, textos da home e **campos
sugeridos**. O diálogo de aplicação mostra os valores concretos e deixa
desmarcar partes.

Ligar os campos sugeridos é um **checkbox separado**, não um efeito colateral:
trocar de cor é reversível sem consequência; passar a exigir o nome do falecido
no checkout muda o formulário que o cliente final preenche.

O nível de animação também vive fora do preset, como alavanca própria. É a
única configuração do conjunto que uma floricultura funerária não pode errar.
Em CSS, `[data-motion='off']` duplica o bloco de `prefers-reduced-motion`: não
há como unir uma media query e um seletor num mesmo "ou", e extrair as regras
faria a preferência do **sistema** deixar de valer sozinha.

### 3.2 Campos extras do PDV e do checkout

`types/order-fields.ts` + `components/order-fields/dynamic-order-fields.tsx`.

Oito grupos (falecido, empresa, recorrência, restrições, cartão, instruções de
entrega, foto obrigatória, aprovação). Um único renderizador atende o checkout
e o PDV — uma segunda implementação divergiria no primeiro campo novo.

Regras que valem a pena conhecer:

- **Grupo novo nasce desligado.** Ligar um campo muda o formulário do cliente
  final; isso nunca pode acontecer por conta de um deploy.
- **Só a primeira pergunta de cada grupo é exigida.** Pedir CNPJ *e* inscrição
  estadual *e* nome fantasia travaria o checkout de metade das empresas.
- **A configuração vem do servidor no POST do pedido**, nunca do payload. O
  navegador não pode desativar uma exigência da loja nem inventar campos —
  `freezeOrderFields` só copia o que pertence a grupo ligado.
- **Grupo "operacional"** (foto da entrega) não coleta texto e nunca aparece no
  formulário do cliente.

### 3.3 Biblioteca de textos

`types/message-templates.ts` +
`components/admin/appearance/message-templates-panel.tsx`.

Quatro templates, com variáveis `{{cliente_nome}}`, `{{pedido_numero}}` etc.
A resolução é: **override da loja → pacote do tom → pacote neutro**.

Override em branco volta ao padrão em vez de virar mensagem vazia — é como o
lojista "desfaz". O painel valida os nomes de variável **antes** de salvar e
mostra a frase montada com valores de exemplo: ninguém revisa uma vírgula
olhando para `{{cliente_nome}}`.

## 4. Migração dos lojistas existentes

**Não há migração.** Por construção:

1. Todo campo novo tem default retrocompatível no schema Mongoose, e o app
   resolve o ausente/vazio via `layoutValue`/`withLayoutDefaults`
   (`motion → 'full'`, o comportamento que toda loja já tinha).
2. `brandTone` nasce `''` — nenhuma loja é reclassificada num segmento que não
   escolheu. Os textos padrão caem no pacote neutro, que é o texto de sistema
   atual.
3. `orderFields` nasce `[]` e `mergeOrderFields` o completa com tudo desligado:
   o checkout continua exatamente o de hoje até alguém ligar um campo.
4. `messageTemplates` nasce `[]` — nenhum texto sobrescrito.
5. `Order.extraFields` nasce `[]`; pedidos antigos simplesmente não têm a
   seção na tela de detalhe.

O que **é** preciso rodar ao subir:

```bash
cd api && npm run openapi:generate    # contrato
pnpm api:types:generate               # tipos do front
```

Backfill opcional: dá para inferir o tom de uma loja pelo `THEME_PRESETS` que
ela já usa (`romantico → romantico`, `botanico → botanico`, `vibrante →
festivo`). **Não foi feito de propósito** — inferir o tom mudaria os textos de
comunicação de lojas no ar sem que ninguém pedisse.

## 5. Temas por nicho em JSON

`lib/store-themes/serenidade.json` (funerário) e `carta-de-amor.json`
(romântico). São JSON, e não TypeScript, para que um tema novo entre sem tocar
em código e para que o mesmo arquivo possa ser exportado entre lojas no futuro.

Em troca, o JSON não carrega os tipos literais do `StoreTheme` — daí o
`parseNicheTheme`, que valida contra as listas canônicas e **falha no boot** com
o caminho exato do campo inválido. Um tema quebrado precisa derrubar o build,
não vestir a loja de um jeito silenciosamente errado.
