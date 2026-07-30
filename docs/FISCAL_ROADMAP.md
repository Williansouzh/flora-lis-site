# Integração fiscal — plano de implementação

Como integrar emissão fiscal (NFC-e / NF-e) em **todo o sistema** (vitrine +
PDV), **configurável por loja**, **exclusiva do plano Profissional**, com o
pagamento (Pix + cartão via **Mercado Pago**) como gatilho. Hoje só existe um
**recibo não fiscal** ("notinha" — `/admin/pedidos/[id]/recibo`); nada abaixo
está implementado — é a sequência recomendada.

> ⚠️ **Nota fiscal exige contador.** Regime tributário, obrigatoriedade,
> alíquotas e códigos (NCM/CFOP/CSOSN) variam por empresa, estado e produto.
> Nada aqui substitui a orientação do contador de cada loja.

## Princípios de arquitetura

1. **Provedor, não SEFAZ direto.** Assinar XML, acompanhar schema por estado e
   contingência é caro e frágil. Usar um provedor (PlugNotas, Focus NFe, NFe.io,
   eNotas) por trás de um `FiscalService` — o sistema fala com UMA API.
2. **Emissão dirigida por PAGAMENTO CONFIRMADO.** A nota sai depois que o
   dinheiro é confirmado (webhook do Mercado Pago ou baixa manual no PDV), nunca
   antes. Reusa o padrão **outbox + retry + reconciliação** que o pagamento já
   usa — emissão é assíncrona e resiliente e **jamais bloqueia a venda**.
3. **Configurável em 3 níveis:** plano (só pro), loja (liga/desliga + credenciais
   + ambiente) e **venda** (no PDV, fiscal ou não, caso a caso).
4. **Segredos por loja cifrados.** Certificado A1 e CSC guardados com o mesmo
   `SecretEncryptionService` que já cifra o token do Mercado Pago.

## O que VOCÊ precisa providenciar (pré-requisitos, fora do código)

Por **loja** (cada tenant é um CNPJ):

- **CNPJ ativo + Inscrição Estadual + regime tributário** (Simples/MEI/normal) —
  definidos com o contador.
- **Certificado digital A1** (`.pfx` + senha) — renovação anual.
- **CSC / Token** (Código de Segurança do Contribuinte) para NFC-e, emitido pela
  SEFAZ do estado.
- Por **produto**: NCM, CEST (quando aplicável), origem, CFOP e CSOSN/CST +
  unidade comercial.

Da plataforma (uma vez):

- **Conta no provedor fiscal** escolhido (chave de API).
- **Homologação**: emitir contra o ambiente de testes da SEFAZ antes de ligar
  produção — é obrigatório e leva tempo.

## Plano de dados

### 1. Gate de plano (`plans.ts`)
Novo flag `allowFiscal: boolean` na `PlanLimits` (junto de `allowPaymentGateway`
e `allowCustomDomain`): `false` no `free`, `true` no `pro`. O guard consulta o
`effectivePlan` (já resolve trial/graça), então trial pro também libera.

### 2. Configuração fiscal por loja (nova coleção `fiscalprofiles`, tenant-scoped)
`{ tenantId, enabled, environment: 'homologacao'|'producao', cnpj, razaoSocial,
inscricaoEstadual, regime, certificateA1 (cifrado), certificatePassword
(cifrado), csc (cifrado), cscId, providerRef, docTypeDefault: 'nfce'|'nfe',
pdvFiscalDefault: boolean, ...endereço fiscal }`.
Guardar separado do `settings` porque é sensível e específico — mesmo tratamento
cifrado do `mercadoPagoAccessToken`.

### 3. Campos fiscais no produto
`ncm`, `cest`, `origem`, `cfop`, `csosn`/`cst`, `unidade`. "Modo rascunho": o
sistema calcula a nota e valida os campos, mas **não transmite** até o lojista
(e o contador) conferirem.

### 4. Estado fiscal no pedido (`order.schema.ts`)
`fiscal: { docType, status: 'nao_fiscal'|'pendente'|'autorizada'|'rejeitada'|
'cancelada', chave, numero, serie, protocolo, danfeUrl, xmlUrl, providerId,
lastError, requestedAt, authorizedAt }`. Reaproveita o snapshot de itens/valores
que o pedido **já congela** — a base de cálculo é o próprio pedido.

## Pagamento (Mercado Pago) — Pix + crédito

Estado atual: a vitrine já tem **Pix direto** (`createPixPayment`, com QR/BR
code) e **cartão via Checkout Pro** (`createCheckoutProPreference`, redirect); há
webhook, consulta (`getPaymentInfo`) e reembolso. O que falta para o fiscal:

- **Confirmação de pagamento vira o gatilho da emissão.** No online isso já
  existe (webhook `approved` → status). Basta, ao confirmar, enfileirar a
  emissão fiscal.
- **PDV com Mercado Pago:** hoje o PDV só REGISTRA a forma (dinheiro/Pix/cartão
  na maquininha). Para fiscal com cartão/Pix MP no balcão, adicionar:
  - **Pix dinâmico** — gera QR na tela do PDV (reusa `createPixPayment`) e
    confirma por webhook/consulta antes de emitir.
  - **Cartão** — inicialmente por **Checkout Pro** (link/QR que o cliente paga no
    celular) ou o próprio maquininha registrado; integração **Point/TEF**
    (pinpad conectado) fica para uma fase posterior.
- **Dinheiro** continua confirmando na hora (não passa pelo MP) e pode emitir
  NFC-e igual.

## Fluxo de emissão (integrado em todo o sistema)

**Vitrine (online):** pedido pago (webhook `approved`) → se a loja tem fiscal
ligado → enfileira `fiscal.emit` na outbox → `FiscalService` chama o provedor →
grava chave/número/DANFE/XML no pedido → anexa o DANFE ao acompanhamento
(`/meu-pedido/[id]`) e ao e-mail de confirmação.

**PDV (balcão):** ao finalizar a venda, se ela é fiscal (ver configurabilidade)
e o pagamento está confirmado → emite **NFC-e** e imprime o **DANFE** (na mesma
bobina 80mm do recibo). Se **não fiscal**, segue com o recibo atual. O
`PosSaleService` ganha o passo de emissão logo após criar o pedido pago.

Ambos reusam **outbox + lease + backoff** (como o webhook/pagamento) e marcam
`fiscal.status = 'rejeitada'` com o erro do provedor para revisão — nunca perdem
a venda por falha de SEFAZ.

## Configurabilidade (o ponto central do pedido)

- **Plano:** fiscal só aparece/liga no **pro** (`allowFiscal`). No free, o painel
  mostra o recurso como "disponível no Profissional".
- **Loja (pro):** liga o fiscal, escolhe **ambiente** (homologação → produção),
  sobe o certificado A1, informa regime/IE/CSC e o **tipo padrão** (NFC-e).
- **PDV — fiscal OU não fiscal:** a loja define um **padrão** (`pdvFiscalDefault`)
  e o operador pode **alternar por venda** ("emitir nota fiscal?"). Com **CNPJ do
  comprador** informado → **NF-e**; sem CNPJ → **NFC-e**.
- **Sem fiscal** (free, ou pro que não ligou): tudo segue como hoje, com o
  **recibo não fiscal**. O recibo continua sendo o fallback universal.

## Ciclo fiscal completo (fase de maturidade)

- **Cancelamento** (NFC-e: janela curta, ~30 min), **carta de correção**,
  **inutilização** de numeração, **contingência** (SEFAZ offline).
- **Devolução/substituição** (`order.resolutions`, já existe) reflete em nota de
  crédito/estorno fiscal.
- **Exportação de XML** e relatório mensal para a contabilidade.

## Fases

### Fase 1 — Configuração + gate (sem emitir)
`allowFiscal` no plano; coleção `fiscalprofiles` (certificado/CSC cifrados);
campos fiscais no produto; tela **Configurações → Fiscal** (pro-only) com
ambiente de homologação. Valida tudo em "modo rascunho".

### Fase 2 — Emissão NFC-e dirigida por pagamento
`FiscalService` sobre o provedor; emitir no **PDV** (dinheiro/Pix) e no **online**
ao confirmar o pagamento; gravar chave/DANFE; imprimir DANFE 80mm; outbox/retry.

### Fase 3 — Cobertura e robustez
**NF-e** (comprador com CNPJ); **cartão/Pix Mercado Pago no PDV** como gatilho;
cancelamento/correção/contingência; DANFE no e-mail e no acompanhamento.

### Fase 4 — Operação fiscal madura
Point/TEF (pinpad), exportação XML/relatórios ao contador, conciliação com
devoluções.

## Decisões a tomar

1. **Qual provedor?** → recomendação: um que cubra NFC-e + NF-e por API única
   (PlugNotas/Focus). Evita SEFAZ direto.
2. **Cartão no PDV: Checkout Pro (link/QR) ou Point (pinpad)?** → começar com
   Checkout Pro (sem hardware); Point na Fase 4.
3. **Certificado por loja:** upload no painel (cifrado) — cada CNPJ o seu.
4. **Empacotamento:** fiscal é recurso **pro** (add-on natural — ver
   [`PACKAGING_ROADMAP.md`](PACKAGING_ROADMAP.md)); o PDV que consome isso está
   em [`PDV_ROADMAP.md`](PDV_ROADMAP.md).

## Riscos / fora de escopo inicial

- **Homologação é obrigatória** e não é instantânea — reserve tempo antes de
  prometer emissão a lojistas.
- **Custo:** certificado A1/ano por CNPJ + custo por nota do provedor.
- **Point/TEF** (pinpad físico) e **contingência offline** completa são fases
  posteriores.
- **Sem contador, não liga produção.** O enquadramento inicial de cada loja é
  responsabilidade do lojista/contador.
