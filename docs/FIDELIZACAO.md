# Fidelização — pontos, cashback, níveis, avaliações e clube

Guia único do módulo de fidelização: o que existe, onde mora, por que foi
decidido assim e o que ficou de fora. Decisões estruturais estão em
[`adr/0003-fidelizacao-razao-e-empilhamento.md`](adr/0003-fidelizacao-razao-e-empilhamento.md).

---

## 1. Em uma frase

Cada compra entregue devolve **cashback** (dinheiro na carteira da loja) e
**pontos**; a variedade e o volume acumulados definem um **nível** com desconto
automático; avaliações de compra verificada rendem pontos; réguas automáticas
emitem **cupons pessoais** em três momentos; e o **Clube das Flores** transforma
compra esporádica em receita recorrente.

Tudo nasce **desligado**. Nenhuma loja existente teve o preço de um pedido
alterado pela introdução do módulo.

---

## 2. Mapa de arquivos

| Camada | Onde | O que faz |
|---|---|---|
| Regra de desconto (pura) | `api/src/modules/loyalty/loyalty-policy.ts` | Empilhamento, teto, rateio, acúmulo |
| Níveis (puro) | `api/src/modules/loyalty/loyalty-tiers.ts` | Nível alcançado e progresso |
| Razão | `api/src/modules/loyalty/loyalty-ledger.service.ts` | Crédito, débito FIFO, expiração, estorno, reconciliação |
| Contas | `api/src/modules/loyalty/loyalty-accounts.service.ts` | Identidade, totais, opt-in/out, nível |
| Configuração | `api/src/modules/loyalty/loyalty-program.service.ts` | Singleton por loja |
| Fachada | `api/src/modules/loyalty/loyalty.service.ts` | Orquestra os três acima |
| Ponte com pedido | `api/src/modules/orders/order-loyalty.service.ts` | Checkout, acúmulo na entrega, estorno |
| Expiração | `api/src/modules/loyalty/loyalty-expiry.service.ts` | Crons de vencimento e aviso |
| Avaliações | `api/src/modules/reviews/` | Compra verificada, pontos, ocasião, moderação |
| Convite p/ avaliar | `api/src/modules/reviews/review-invite.service.ts` | Cron D+7 da entrega |
| Cupons | `api/src/modules/coupons/` | Cupom pessoal, limite por cliente, métricas |
| Réguas | `api/src/modules/outreach/outreach.service.ts` | Ocasião e reativação |
| Clube | `api/src/modules/commercial/flower-club.service.ts` | Ciclos, MRR, churn |
| Vitrine | `components/loyalty/`, `components/reviews/`, `app/(site)/avaliar/` | Jardim, nível, carteira, avaliação |

Migração: `api/src/database/migrations/0007-loyalty-foundation.ts`.

---

## 3. Ordem de aplicação dos benefícios

Fixa, não configurável. Implementada em `resolveDiscounts()`.

```
1. preço do item          promoções de produto já embutidas
2. desconto de MERCADORIA nível e cupom, combinados por couponStackingMode
                          e limitados por maxTotalDiscountPercent
3. frete                  zerado se o nível OU o cupom derem frete grátis
4. cashback               sobre o valor a pagar já descontado,
                          limitado por maxCashbackPercentOfOrder
```

O passo 4 é separado porque **cashback é meio de pagamento, não desconto**: é
saldo que o cliente conquistou e que a loja já reconheceu como passivo.

### Configuração (painel → programa de fidelidade)

| Campo | Padrão | Efeito |
|---|---|---|
| `enabled` | `false` | Nada acontece enquanto desligado |
| `requireOptIn` | `true` | Sem aceite, a conta existe mas não acumula |
| `pointsPerBrl` | 1 | Pontos por real de mercadoria líquida |
| `pointCentsValue` | 1 | 100 pontos = R$ 1,00 |
| `cashbackPercent` | 5 | Percentual padrão, com override por categoria |
| `cashbackExpiryDays` | 90 | 0 = não expira |
| `couponStackingMode` | `best_of` | Vale o maior entre cupom e nível |
| `maxTotalDiscountPercent` | 30 | Teto de desconto sobre a mercadoria |
| `maxCashbackPercentOfOrder` | 50 | Teto de quitação com saldo |
| `allowCashbackWithCoupon` | `true` | Cashback junto de cupom |

---

## 4. Ciclo de vida do saldo

```
compra entregue ──► claimLoyaltyAccrual (escrita condicional no pedido)
                    └─► credit(cashback) + credit(points)   [dedupeKey por pedido]
                        └─► registerOrder (totais) ──► refreshTier
                                                       └─► e-mail se promoveu

checkout ──► resolveDiscounts ──► debit(cashback) DENTRO da transação do pedido

cancelamento ──► claimLoyaltyReversal
                 ├─► revoga o que RESTA dos lotes daquele pedido
                 └─► devolve o saldo que o pedido consumiu

diariamente ──► 03h expireDue()      lotes vencidos viram entrada negativa
                09h warnExpiring()   avisa 7 dias antes, uma vez só
```

**Assimetria deliberada no estorno:** o crédito só é retirado no que ainda resta
do lote. Se o cliente já gastou aquele cashback numa segunda compra, cobrar de
volta produziria saldo negativo e uma cobrança surpresa. O prejuízo fica com a
loja, que é quem controla o cancelamento.

### Idempotência em duas camadas

1. **Guardião no agregado**: `Order.loyaltyAccruedAt` numa escrita condicional
   — só um chamador acumula por pedido, mesmo com duas réplicas drenando a
   outbox.
2. **`dedupeKey` no razão**: única por loja, derivada do fato
   (`cashback:earn:<orderId>`), nunca de um UUID novo.

Se o crédito falhar no meio, `releaseLoyaltyAccrual` devolve o direito de
acumular — senão uma indisponibilidade momentânea queimaria o pedido para
sempre.

---

## 5. Níveis

Requisitos **conjuntivos**: pedidos **e** categorias distintas **e** valor gasto.

| Nível | Pedidos | Categorias | Gasto | Benefício |
|---|---|---|---|---|
| Semente | 1 | — | — | — |
| Broto | 3 | — | — | 5% |
| Jardineiro Aprendiz | 5 | 3 | R$ 500 | 8% + frete grátis |
| Florista VIP | 8 | 4 | R$ 1.000 | 12% + frete grátis |
| Jardim Eterno | 15 | 6 | R$ 3.000 | 15% + frete grátis |

A proposta original pedia "20 flores diferentes". Nenhuma floricultura tem 20
categorias — um nível que ninguém atinge não fideliza, frustra. O topo pede 6,
que é o teto realista do catálogo, e usa o valor gasto como alavanca contínua.

O progresso exibido é o do **requisito mais atrasado**, nunca a média: mostrar
"90%" quando falta metade do valor gasto é a forma mais rápida de perder a
confiança do cliente.

---

## 6. Avaliações

Toda avaliação nova exige **compra verificada**: `orderId` + `accessToken` (a
mesma capability do link de acompanhamento, então quem comprou sem conta também
avalia), pedido `entregue`, e o produto tem que estar naquele pedido. O índice
único `(orderId, productId)` impede reenviar a mesma avaliação para ganhar
pontos de novo.

Os pontos são creditados **na aprovação**, não no envio: pagar por conteúdo
antes de olhar abre uma torneira de avaliação lixo, e o valor da avaliação para
a loja está em ser confiável.

| Esforço | Pontos (padrão) |
|---|---|
| Só estrelas | 0 |
| + texto curto | 50 |
| + texto longo (≥100 caracteres) | 100 |
| + foto | 150 |
| + foto e texto longo | 200 |

A **ocasião** confirmada pelo cliente vira filtro na página do produto — quem
procura flores para um velório não se convence lendo elogios de quem comprou
para um pedido de namoro.

Fluxo do cliente: e-mail em D+7 da entrega → `/avaliar/{pedido}?token=…` →
moderação no painel → pontos creditados.

---

## 7. Cupons contextuais

Três gatilhos, **todos desligados por padrão** (percentual 0):

| Regra | Quando | Config |
|---|---|---|
| `abandoned_cart` | Pedido não pago há 3h | `automation.abandonedCartPercent` |
| `occasion` | 7 dias antes de uma data do CRM | `automation.occasionPercent` |
| `win_back` | 60 dias sem comprar | `automation.winBackPercent` |

Todo cupom automático é **pessoal** (`targetEmail`) e de **uso único**
(`perCustomerLimit: 1`) — um código automático que vaza e vira desconto público
é o jeito mais rápido de perder margem sem perceber. O percentual é limitado
pelo mesmo `maxTotalDiscountPercent` do resto do programa.

Cada uso grava um `CouponRedemption` na transação do pedido, o que sustenta o
limite por cliente e a métrica `GET /coupons/:id/performance` (usos, receita
atribuída, desconto concedido, clientes únicos).

**O que o prompt original chamava de "cupom gerado por IA" é regra
determinística.** Carrinho parado, data chegando, cliente sumido — nenhuma
dessas decisões melhora com um modelo, e todas pioram com não-determinismo:
desconto que aparece e some sem explicação vira reclamação. O que ganha com um
LLM é o *texto*, e isso já é resolvido pelo tom da marca nos templates.

---

## 8. Tom da marca na comunicação

Os cinco e-mails de fidelização (`mail-loyalty.templates.ts`) recebem o
`brandTone` da loja. No tom `sobrio` — floricultura que atende funerais — some
emoji, exclamação e vocabulário de celebração; na vitrine, o painel de
fidelidade esconde o jardim e a gamificação inteira.

Não é enfeite: "Parabéns! 🎉 Você subiu de nível" para quem acabou de enterrar
alguém é o tipo de detalhe que custa o cliente para sempre — e é exatamente
esse cliente que volta, todo ano, na mesma data.

---

## 9. LGPD

- **Opt-in explícito** (`requireOptIn: true`). O programa registra histórico de
  ocasião, incluindo luto — dado pessoal sensível. Participar precisa ser um
  ato do titular, nunca efeito colateral de ter comprado.
- **Opt-out zera o saldo** e limpa o jardim. O razão permanece: é registro
  contábil de um passivo que existiu.
- **Réguas de marketing só para quem aderiu.** Quem não deu opt-in não entra em
  lembrete de ocasião nem em reativação.
- **Leitura de saldo exige sessão.** Não existe rota que devolva carteira por
  e-mail.

---

## 10. Clube das Flores

O que foi implementado:

- Preço **congelado na adesão** (`priceCents`) — reajuste do plano não retroage
  a quem já assinou.
- **Motor de ciclos** (`FlowerClubService`, cron diário às 6h): reivindica o
  ciclo com escrita condicional na data, gera o recebível daquele ciclo no
  módulo financeiro e avança a próxima entrega. Falha do financeiro devolve o
  ciclo — senão a loja entregaria de graça.
- Chave do ciclo por **data**, não por competência mensal: planos semanais e
  quinzenais colapsariam quatro entregas num recebível só.
- **Métricas** em `GET /commercial/admin/club-metrics`: MRR (com frequência
  normalizada para 30 dias), churn de 30 dias, ciclos médios.

### O que NÃO foi implementado, e por quê

**Cobrança automática recorrente.** Exige a API de assinaturas do gateway
(pre-approval do Mercado Pago), que este sistema não integra. Hoje o ciclo vira
um recebível "agendado" e a loja cobra pelo trilho que já usa — que é como uma
floricultura pequena opera. O desenho da integração é um trabalho próprio:
tokenização do cartão, webhook de renovação, tratamento de falha de cobrança e
régua de dunning do assinante (a régua de dunning da *plataforma* já existe em
`billing-dunning.service.ts` e serve de modelo).

---

## 11. O que foi cortado da proposta original

| Item | Motivo |
|---|---|
| Cupom climático | Integração externa paga, o menor retorno do conjunto |
| "IA" de sugestão de uso | É regra de data; não-determinismo aqui só prejudica |
| WhatsApp nas réguas | O serviço não existe (ver `WHATSAPP_SERVICE_ROADMAP.md`); os seis fluxos saem por e-mail |
| Tabela de níveis original | "20 flores diferentes" é inalcançável com 6 categorias |
| Economia de pontos original | Review com foto valia mais que a compra — vetor de farm |

---

## 12. Operação

### Ligar o programa numa loja

1. Plano `pro` ou `complete` (`allowLoyalty`).
2. `PUT /loyalty/program` com `enabled: true` e os percentuais desejados.
3. Conferir `GET /loyalty/liability` depois de algumas semanas: é o passivo em
   aberto, e é o número que deve ser olhado **antes** de aumentar o cashback.

### Crons

| Horário | O quê |
|---|---|
| 03:00 | Expira lotes vencidos |
| 06:00 | Ciclos do Clube das Flores |
| 08:00 | Lembrete de ocasião (D-7) |
| 09:00 | Aviso de saldo a vencer (D-7) |
| 10:00 | Convite para avaliar (D+7 da entrega) |
| 11:00 | Reativação (60 dias sem comprar) |
| de hora em hora | Recuperação de pedido não pago |

Todos usam `CronLockService`, então múltiplas réplicas não duplicam envio.

### Divergência de saldo

`LoyaltyLedgerService.reconcile(accountId)` recalcula o cache pelo razão, grava
só se divergir e loga quando grava. O razão é sempre a autoridade.

---

## 13. Testes

| Arquivo | Cobre |
|---|---|
| `loyalty-policy.spec.ts` | Empilhamento, tetos, rateio, acúmulo |
| `loyalty-tiers.spec.ts` | Progressão, requisitos conjuntivos, topo alcançável |
| `order-loyalty.service.spec.ts` | Guardião do acúmulo, estorno, promoção de nível |
| `checkout.service.spec.ts` | Benefícios gravados, débito na transação, cupom descartado |
| `flower-club.service.spec.ts` | Ciclo reivindicado, rollback, MRR normalizado |
