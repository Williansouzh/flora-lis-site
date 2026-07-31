# Roadmap — Financeiro operacional para floriculturas

Atualizado em 2026-07-30.

## Objetivo e posicionamento

Adicionar ao Flora & Lis o financeiro necessário para a operação diária de uma
floricultura:

- fornecedores e compras;
- contas a pagar;
- contas a receber;
- baixas parciais e totais;
- recorrências;
- fluxo de caixa realizado e projetado.

O objetivo **não** é construir contabilidade completa. O módulo deve responder,
com dados auditáveis:

- o que vence hoje, nesta semana e neste mês;
- quanto a loja tem a receber;
- quanto precisa pagar a fornecedores;
- quais compras já entraram no estoque;
- se haverá caixa suficiente nos próximos 30, 60 e 90 dias;
- qual foi o resultado operacional por canal e categoria.

Depois deste módulo, o produto pode se posicionar como **ERP vertical
operacional para floriculturas**, sem prometer escrituração contábil.

## Limites explícitos

Ficam fora deste roadmap inicial:

- escrituração fiscal, SPED e obrigações acessórias;
- plano de contas contábil completo;
- DRE contábil oficial;
- conciliação bancária automática/Open Finance;
- folha de pagamento;
- ativo imobilizado e depreciação;
- orçamento empresarial avançado;
- múltiplas empresas ou filiais no mesmo tenant;
- remessa/retorno bancário e cobrança registrada;
- substituir o contador.

Uma DRE **gerencial simplificada** pode ser derivada depois, mas deve ser
claramente identificada como gerencial.

## Princípios de domínio

### 1. Origem auditável

Todo título automático aponta para a entidade que o originou:

```text
Compra confirmada ───────────────→ conta a pagar
Pedido online/PDV ───────────────→ conta a receber
Proposta aprovada ───────────────→ sinal + parcelas a receber
Assinatura ativa ────────────────→ competência recorrente a receber
Despesa manual/recorrente ───────→ conta a pagar
```

Excluir ou editar a origem não pode apagar silenciosamente o histórico
financeiro. Cancelamentos geram transições/reversões auditáveis.

### 2. Título não é baixa

- `Order.paymentStatus` descreve o pagamento do pedido.
- `CashSession` confere o dinheiro físico de um turno.
- `FinancialEntry` representa a obrigação/direito.
- `FinancialSettlement` registra cada baixa efetiva.

Essas quatro responsabilidades não devem ser fundidas.

### 3. Valores em centavos

Todos os valores permanecem inteiros em centavos. Percentuais usados em
rateios devem ter regra explícita de arredondamento e a última parcela absorve
eventual diferença.

### 4. Imutabilidade financeira

Baixas e estornos não são sobrescritos. Correções criam movimentos inversos
com referência ao movimento original. O saldo do título é derivado das baixas
válidas.

### 5. Idempotência

Eventos automáticos recebem uma chave única, por exemplo:

```text
receivable:order:{orderId}
settlement:gateway:{provider}:{paymentId}
payable:purchase:{purchaseId}:installment:{n}
receivable:proposal:{proposalId}:installment:{n}
recurrence:{seriesId}:{competence}
```

Webhooks repetidos, retries da outbox e duplo clique não podem criar títulos ou
baixas duplicados.

### 6. Multi-tenant por construção

Todas as novas coleções, exceto catálogos globais inexistentes neste escopo,
usam `tenantScoped`. IDs enviados pelo navegador nunca definem o tenant.

## O que já existe e será reaproveitado

| Base atual | Uso no financeiro |
|---|---|
| `Order.paymentStatus` e webhooks | gerar/baixar contas a receber |
| `Order.payments[]` do PDV | registrar forma de recebimento e split |
| `CashSession` | reconciliar recebimentos/despesas em dinheiro no turno |
| Outbox com etapas e retry | integrações financeiras idempotentes |
| `StockMovement` imutável | padrão para o ledger de baixas |
| `StockLot` com custo e validade | recebimento de compras e custo real |
| `Product.cost` | sugestão de custo na compra |
| `EventProposal` com custo congelado | sinal, saldo e cronograma de parcelas |
| `FlowerSubscription` | geração recorrente por competência |
| `AuditService` | trilha de criação, alteração, baixa e estorno |
| Exportações CSV | exportação financeira e apoio ao contador |

## Modelo de dados

### `Supplier`

Cadastro de fornecedor por loja:

```ts
{
  tenantId,
  name,
  tradeName,
  document,          // CPF/CNPJ normalizado
  email,
  phone,
  contactName,
  address,
  paymentTerms,      // texto curto: "7/14/21 dias"
  notes,
  active,
  createdAt,
  updatedAt
}
```

Regras:

- documento é opcional, mas único por tenant quando preenchido;
- fornecedor usado em compra/título não é apagado: é inativado;
- dados históricos relevantes ficam também congelados na compra.

### `FinancialCategory`

Categorias gerenciais simples:

```ts
{
  tenantId,
  direction: "payable" | "receivable" | "both",
  name,
  color,
  active,
  systemKey?         // venda, fornecedor, aluguel, energia etc.
}
```

Categorias do sistema são semeadas por tenant e podem ser renomeadas, mas não
removidas enquanto estiverem em uso.

### `CashAccount`

Destino/origem operacional do dinheiro:

```ts
{
  tenantId,
  name,              // Caixa físico, Banco principal, Mercado Pago
  type: "cash" | "bank" | "gateway" | "other",
  openingBalance,
  active,
  includeInProjection
}
```

Não armazena credenciais bancárias. Na primeira versão, o saldo é gerencial:
saldo inicial + baixas − estornos.

### `FinancialEntry`

Título a pagar ou receber:

```ts
{
  tenantId,
  direction: "payable" | "receivable",
  description,
  counterpart: {
    type: "supplier" | "customer" | "other",
    id?,
    name,
    document?
  },
  categoryId,
  competenceDate,
  issueDate,
  dueDate,
  originalAmount,
  discountAmount,
  interestAmount,
  fineAmount,
  netAmount,
  settledAmount,
  openAmount,
  status: "scheduled" | "partial" | "settled" | "overdue" | "canceled",
  origin: {
    type: "manual" | "purchase" | "order" | "proposal" | "subscription",
    id?,
    installment?,
    sourceKey
  },
  recurrenceSeriesId?,
  notes,
  attachments[],
  canceledAt?,
  canceledBy?,
  cancellationReason?,
  createdBy,
  createdAt,
  updatedAt
}
```

Índices essenciais:

- `{ tenantId, direction, status, dueDate }`;
- `{ tenantId, categoryId, competenceDate }`;
- `{ tenantId, "origin.sourceKey" }` único;
- `{ tenantId, "counterpart.id", dueDate }`.

`openAmount` pode ser materializado para consulta rápida, mas só é alterado
junto da baixa em transação. Uma rotina de consistência deve conseguir
recalculá-lo a partir do ledger.

### `FinancialSettlement`

Ledger imutável de baixas:

```ts
{
  tenantId,
  entryId,
  type: "settlement" | "reversal",
  amount,
  occurredAt,
  cashAccountId,
  paymentMethod:
    "cash" | "pix" | "credit_card" | "debit_card" |
    "bank_transfer" | "boleto" | "other",
  provider?,
  providerReference?,
  cashSessionId?,
  sourceKey,
  reversedSettlementId?,
  note,
  createdBy,
  createdAt
}
```

Índices:

- `{ tenantId, sourceKey }` único;
- `{ tenantId, entryId, occurredAt }`;
- `{ tenantId, cashAccountId, occurredAt }`;
- `{ tenantId, cashSessionId }`.

### `RecurringFinancialRule`

Modelo para despesas/receitas recorrentes:

```ts
{
  tenantId,
  direction,
  description,
  categoryId,
  counterpart,
  amount,
  frequency: "weekly" | "monthly" | "yearly",
  dayOfMonth?,
  startsAt,
  endsAt?,
  nextGenerationAt,
  active,
  createdBy
}
```

A geração roda por cron com lease distribuído e `sourceKey` por competência.

### `PurchaseOrder`

Compra de flores, embalagens e insumos:

```ts
{
  tenantId,
  number,
  supplierId,
  supplierSnapshot,
  status:
    "draft" | "ordered" | "partially_received" |
    "received" | "canceled",
  orderedAt?,
  expectedAt?,
  items: [{
    productId,
    productName,
    orderedQuantity,
    receivedQuantity,
    unitCost,
    expiresAt?,
    note?
  }],
  freightAmount,
  discountAmount,
  total,
  paymentPlan: [{
    installment,
    dueDate,
    amount
  }],
  payableEntryIds[],
  notes,
  createdBy,
  createdAt,
  updatedAt
}
```

Recebimentos parciais ficam em `PurchaseReceipt`:

```ts
{
  tenantId,
  purchaseOrderId,
  receivedAt,
  items: [{
    productId,
    quantity,
    unitCost,
    expiresAt?,
    stockLotId,
    stockMovementId
  }],
  sourceKey,
  receivedBy
}
```

Confirmar um recebimento executa, na mesma transação quando o Mongo suportar:

1. valida saldo ainda não recebido;
2. incrementa `Product.stock`;
3. atualiza `Product.cost`;
4. cria `StockLot`;
5. cria `StockMovement(type: "entrada")`;
6. registra `PurchaseReceipt`;
7. atualiza o status da compra.

Se transações não estiverem disponíveis, o fluxo usa outbox, chaves
idempotentes e reconciliação, sem fingir atomicidade.

## Regras de integração

### Pedidos online

1. Ao criar o pedido, gerar conta a receber `scheduled`.
2. Gateway aprovado cria uma baixa idempotente e liquida o título.
3. Gateway rejeitado/cancelamento cancela o título quando não houve baixa.
4. Reembolso cria estorno da baixa; não apaga o recebimento original.
5. Divergência de valor gera alerta para conferência, nunca ajuste silencioso.

### PDV

- venda concluída gera título e baixa imediata;
- `payments[]` gera uma baixa por forma, preservando o split;
- dinheiro referencia `cashSessionId` e a conta “Caixa físico”;
- devolução em dinheiro gera estorno vinculado à mesma sessão quando aberta;
- o fechamento de caixa continua derivado das vendas/movimentos, sem depender
  da tela financeira para funcionar.

### Propostas de eventos

Ao aprovar a proposta:

- congelar total, custo e margem;
- permitir configurar sinal e parcelas;
- gerar uma conta a receber por parcela;
- pagamentos parciais não marcam a proposta como quitada;
- a proposta só fica financeiramente quitada quando todas as parcelas válidas
  estiverem liquidadas.

### Assinaturas de flores

- cada competência gera um recebível;
- pausar impede novas competências, sem apagar as anteriores;
- cancelar preserva histórico;
- gateway recorrente futuro baixa pelo mesmo `sourceKey` do provedor;
- falha de cobrança torna a competência vencida, sem cancelar automaticamente
  toda a assinatura.

### Compras e contas a pagar

- confirmar a compra gera as parcelas a pagar;
- receber mercadoria e pagar fornecedor são eventos independentes;
- compra pode estar recebida e ainda não paga;
- cancelar uma compra só cancela títulos ainda sem baixa;
- título parcialmente pago exige estorno/ajuste antes do cancelamento.

## Experiência no painel

### `/admin/financeiro`

Visão operacional:

- saldo gerencial por conta;
- receber e pagar hoje/7 dias/30 dias;
- vencidos;
- fluxo realizado no período;
- projeção de 30/60/90 dias;
- gráfico diário/semanal de entradas e saídas;
- filtros por direção, situação, categoria, origem e conta;
- ações de nova conta, baixa, estorno e exportação.

### `/admin/financeiro/pagar`

- lista e calendário de vencimentos;
- cadastro manual e recorrente;
- parcelas;
- baixa parcial/total;
- comprovantes;
- vínculo com fornecedor/compra.

### `/admin/financeiro/receber`

- pedidos, eventos, assinaturas e lançamentos manuais;
- parcelas e sinal;
- baixa manual quando não houver confirmação automática;
- destaque para divergências de gateway.

### `/admin/fornecedores`

- cadastro, edição e inativação;
- histórico de compras;
- total comprado, em aberto e vencido;
- produtos normalmente adquiridos.

### `/admin/compras`

- rascunho e envio da compra;
- itens, custos, validade e parcelas;
- recebimento parcial/total;
- criação dos lotes;
- impressão/exportação da ordem.

### PDV e caixa

O operador `caixa` não recebe acesso ao financeiro completo. Ele vê somente:

- recebimentos da venda atual;
- troco;
- movimentos permitidos da sessão;
- comprovante/recibo.

## API sugerida

```text
GET/POST       /suppliers
GET/PUT        /suppliers/:id
POST           /suppliers/:id/archive

GET/POST       /purchases
GET/PUT        /purchases/:id
POST           /purchases/:id/order
POST           /purchases/:id/receive
POST           /purchases/:id/cancel

GET/POST       /finance/categories
GET/POST       /finance/accounts
GET/POST       /finance/entries
GET/PUT        /finance/entries/:id
POST           /finance/entries/:id/settlements
POST           /finance/settlements/:id/reverse
POST           /finance/entries/:id/cancel
GET/POST       /finance/recurrences
GET            /finance/cash-flow
GET            /finance/dashboard
GET            /finance/exports
```

Rotas de escrita usam `ADMIN_ROLES`; baixa, estorno e cancelamento devem exigir
`master` ou uma futura permissão financeira explícita. Superadmin em
impersonation permanece auditado.

## Auditoria

Eventos mínimos:

```text
supplier.created
supplier.updated
supplier.archived
purchase.created
purchase.ordered
purchase.received
purchase.canceled
financial.entry.created
financial.entry.updated
financial.entry.canceled
financial.settlement.created
financial.settlement.reversed
financial.recurrence.created
financial.recurrence.paused
```

Os logs guardam IDs, valores e resumo; anexos e documentos pessoais não devem
ser copiados para logs.

## Exportações

CSV inicial:

- contas a pagar;
- contas a receber;
- baixas;
- fluxo de caixa;
- compras por fornecedor;
- títulos por categoria/origem.

Cada exportação inclui moeda, datas em ISO e identificadores de origem. XML
fiscal continua no módulo fiscal. Anexos devem usar o storage tenant-scoped e
contar na quota da loja.

## Fases de implementação

### Fase 0 — Invariantes e contrato

- definir enums e regras de arredondamento;
- criar schemas, índices e migração;
- criar `FinancialEntryService` e ledger de baixas;
- idempotência, transações e reconciliação;
- categorias e contas padrão por tenant;
- testes unitários das máquinas de estado.

**Saída:** núcleo financeiro sem UI, seguro para receber integrações.

### Fase 1 — Contas a pagar e fornecedores

- CRUD de fornecedores;
- categorias e contas financeiras;
- contas a pagar manuais;
- parcelas, recorrências e baixa/estorno;
- dashboard de vencimentos;
- CSV de contas a pagar.

**Saída:** a loja controla despesas e vencimentos sem planilha.

### Fase 2 — Compras integradas ao estoque

- ordem de compra;
- plano de pagamento;
- recebimento parcial;
- criação idempotente de lote e movimento;
- atualização de custo do produto;
- conta a pagar originada pela compra;
- relatório por fornecedor e perdas/margem.

**Saída:** compra, estoque, validade, custo e obrigação financeira conectados.

### Fase 3 — Contas a receber automáticas

- pedidos online e PDV;
- aprovação/cancelamento/reembolso do gateway;
- split do PDV;
- propostas com sinal e parcelas;
- competências de assinaturas;
- baixa manual controlada;
- alertas de divergência.

**Saída:** toda venda relevante possui recebível e liquidação rastreável.

### Fase 4 — Fluxo de caixa

- contas de caixa/banco/gateway;
- realizado por baixa;
- projetado por vencimento;
- visão 30/60/90 dias;
- filtros por canal, categoria e origem;
- exportação e visão gerencial de resultado.

**Saída:** decisão diária de caixa baseada em títulos e baixas reais.

### Fase 5 — Maturidade operacional

- anexos e comprovantes;
- fechamento de período gerencial;
- job de marcação de vencidos;
- reconciliação interna de saldos;
- alertas por e-mail/in-app;
- métricas RED dos workers;
- e2e dos fluxos críticos;
- documentação no RUNBOOK.

**Saída:** operação observável e recuperável em produção.

## Migração e compatibilidade

Sugestão: `0005-financial-foundation`.

A migração deve:

1. criar índices das novas coleções;
2. semear categorias e contas padrão por tenant;
3. não gerar retroativamente títulos de todos os pedidos antigos no primeiro
   deploy;
4. permitir um backfill administrativo por período, em dry-run;
5. registrar `sourceKey` para o backfill ser repetível;
6. iniciar automações apenas para eventos posteriores ao `financialEnabledAt`
   do tenant.

Esse marco evita duplicar recebimentos antigos já controlados fora do sistema.

O módulo nasce desativado por loja. Ativá-lo não interfere em pedido, PDV,
estoque ou fiscal caso a loja decida não usar o financeiro.

## Gates de qualidade

### Testes unitários

- cálculo de parcelas e arredondamento;
- transições de título;
- baixa parcial/total;
- estorno parcial/total;
- impedimento de saldo negativo;
- recorrência idempotente;
- cancelamento com e sem baixas;
- compra recebida parcialmente;
- geração de lote/ledger;
- webhook repetido.

### Integração

- pedido → recebível → gateway → baixa;
- PDV split → duas baixas → caixa;
- reembolso → estorno;
- compra → parcelas → recebimento → lotes;
- proposta → sinal/parcelas;
- isolamento entre tenants.

### E2E

- cadastrar fornecedor e compra;
- receber produtos e conferir estoque/lote;
- baixar conta a pagar;
- visualizar recebível de pedido;
- conferir projeção;
- exportar CSV;
- validar RBAC do papel `caixa`.

### Gates existentes

- ESLint sem warnings;
- TypeScript;
- testes Jest;
- contrato OpenAPI;
- tipos gerados sincronizados;
- build e budget do frontend;
- axe WCAG A/AA;
- migração idempotente;
- containers e readiness saudáveis.

## Critérios de aceite do MVP financeiro

O MVP está concluído quando:

1. uma compra gera parcelas a pagar sem duplicação;
2. receber a compra cria estoque, lote e ledger uma única vez;
3. um pedido pago possui recebível liquidado e ligado ao pagamento;
4. reembolso preserva baixa e registra estorno;
5. sinal e parcelas de evento aparecem na agenda financeira;
6. despesas recorrentes são geradas uma vez por competência;
7. fluxo projetado é calculado somente com títulos válidos em aberto;
8. caixa realizado é calculado somente com baixas válidas;
9. toda operação sensível tem auditoria;
10. uma loja pode ignorar/desativar o módulo sem afetar vendas e estoque.

## Ordem recomendada de entrega

```text
Fundação financeira
        ↓
Fornecedores + contas a pagar
        ↓
Compras + estoque/lotes
        ↓
Contas a receber automáticas
        ↓
Fluxo de caixa
        ↓
Alertas, anexos e maturidade
```

Não começar pelos gráficos. Primeiro devem existir títulos, baixas e origens
corretas; o dashboard é uma projeção desses dados, não uma fonte paralela.
