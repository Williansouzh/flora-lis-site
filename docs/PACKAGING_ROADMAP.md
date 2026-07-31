# Empacotamento e roadmap de módulos

Atualizado em 2026-07-31.

## Implementação vigente

A grade de quatro planos foi implementada no produto e substitui a proposta
histórica de dois planos descrita abaixo. O identificador interno `pro` foi
preservado para o Profissional, mantendo compatibilidade com assinaturas e
lojas existentes.

| | Grátis | Essencial | Profissional | Completo |
|---|---:|---:|---:|---:|
| Preço mensal | R$ 0 | R$ 79 | R$ 149 | R$ 249 |
| Produtos | 25 | 150 | 1.000 | 5.000 |
| Pedidos/mês (fair-use) | 30 | 300 | 1.500 | 5.000 |
| Usuários | 1 | 2 | 5 | 15 |
| Storage | 250 MB | 1 GB | 5 GB | 20 GB |
| Gateway + domínio | — | sim | sim | sim |
| PDV, financeiro, CRM e comercial | — | — | sim | sim |
| Fiscal, API e webhooks | — | — | — | sim |

Os limites de produto, imagens, armazenamento e usuários são bloqueios duros.
Pedidos continuam como fair-use medido para nunca interromper o checkout do
cliente final. Downgrades preservam histórico, desativam apenas o excesso de
catálogo e desligam gateway, domínio, fiscal e webhooks quando o plano de
destino não os permite.

Diagnóstico da auditoria: **plano pro flat com uso ilimitado** (receita descolada
de custo), **só dois planos**, e empacotamento pouco diferenciado. Este documento
separa dois eixos que costumam ser confundidos — **empacotamento por uso** (tiers)
e **empacotamento por módulo** (produtos) — e define quando cada um faz sentido
para o Flora & Lis.

## Estado atual

- **Um produto:** a vitrine white-label + e-commerce (o equivalente ao "Florist
  Website" dos concorrentes). Catálogo, checkout, Pix/Mercado Pago, estoque
  FEFO, zonas de entrega, retirada, eventos, campanhas sazonais, domínio
  próprio, tema por loja, equipe.
- **Empacotamento por USO:** `free` (25 produtos, 3 fotos, sem gateway/domínio,
  250 MB) e `pro` (ilimitado, 8 fotos, gateway, domínio, 5 GB). Ver
  `api/src/modules/tenants/plans.ts`.

## Referência do concorrente (empacotamento por MÓDULO)

Concorrentes de floricultura (ex.: FloristWare) vendem **3 produtos** distintos,
todos "start for free", mais um bundle:

| Módulo | Do que trata |
|---|---|
| **Florist Website** | Vitrine, e-commerce, SEO, entrega, e-mail marketing |
| **Florist POS** | Balcão/telefone, cartão presencial, impressão de ticket, roteirização de entrega, contas de cliente (house accounts) |
| **Wedding/Event Manager** | Propostas de eventos, lista de compras floral, custo/margem, sinal e pagamentos |
| **All in One** | Bundle dos três |

O empacotamento por módulo deles reflete **três produtos**. O Flora & Lis tem
**um** — então copiar esse modelo agora não encaixa: não há o que desagrupar.

## Mapa de features: o que temos vs. os módulos

| Capacidade | Flora & Lis | Observação |
|---|---|---|
| Vitrine + e-commerce + SEO | ✅ | É o produto atual |
| Entrega (zonas, retirada) | ✅ | |
| Campanhas sazonais | ✅ | Recém-adicionado |
| E-mail transacional + dunning | ✅ | E-mail **marketing** (broadcast) ❌ |
| POS (pedido balcão/telefone) | ❌ | Nada hoje |
| Cartão presencial | ❌ | Só online (MP/Pix) |
| Impressão de etiqueta/ticket | ❌ | No roadmap ("rota de entrega do dia / impressão") |
| Roteirização de entrega | ❌ | No roadmap |
| Contas de cliente (crédito) | ❌ | |
| Propostas de evento/casamento | ❌ | |
| Custo/margem de proposta | ⚠️ | Há COGS congelado no pedido, não em proposta |

Ou seja: Flora & Lis ≈ **Florist Website**. POS e Eventos são produtos **futuros**.

## Eixo recomendado AGORA: por uso

Enquanto há um produto, o eixo natural é **tier por uso/capacidade** — que é o
que o código já suporta e o que a auditoria pede (medir pedidos/storage,
fair-use, um tier de maior volume).

**Limites em vigor hoje** (`api/src/modules/tenants/plans.ts`):

| | Grátis | Profissional | Avançado (futuro) |
|---|---|---|---|
| Produtos | 25 | **5000** (fair-use) | ilimitado |
| Storage | 250 MB | 5 GB | 20 GB |
| Pedidos/mês | 100 (fair-use) | **5000** (fair-use) | alto/ilimitado |
| Gateway + domínio | ❌ | ✅ | ✅ |
| Suporte | comunidade | padrão | prioritário |

**Política de enforcement (importante):**
- **Produtos e storage** têm teto *duro* — negados na criação/upload
  (`products.service.ts`, guard de storage). Bounded por construção.
- **Pedidos/mês** é um teto de *fair-use medido*: contado e exposto em
  `/tenants/me` (`usage.ordersThisMonth`) e no `/admin/plataforma`, mas **não
  bloqueia o checkout do comprador** — barrar um buyer por causa do plano da
  loja seria pior que o problema. Serve de sinal para conversa comercial /
  tier maior. O `pro` deixou de ser "ilimitado" (custo sem teto): 5000 é folga
  enorme para uma floricultura real, mas fecha o vetor de custo aberto que a
  auditoria apontou.
- `null` = sem teto, reservado para um futuro tier "Avançado" de alto volume.

**Medição já implementada (pré-requisito):** pedidos/mês por loja e no total da
plataforma estão visíveis para o superadmin em `/admin/plataforma` (cards
"Pedidos (mês)" e coluna por loja) e no payload de `/tenants/me`
(`usage.ordersThisMonth`). Dimensões completas em `METRICS_TAXONOMY.md`.

## Eixo FUTURO: por módulo (só quando houver ≥2 produtos)

Se e quando POS e/ou Gestão de Eventos forem construídos, o empacotamento por
módulo (como o concorrente) passa a fazer sentido, com um bundle "Tudo em um":

- **Módulo POS** (candidato mais próximo — parte já no roadmap): pedido por
  telefone/balcão, impressão de etiqueta, rota de entrega do dia, contas de
  cliente. Público: floricultura com loja física, não só online.
- **Módulo Eventos/Casamentos:** propostas com lista floral, custo/margem,
  sinal e cronograma de pagamento. Reaproveita o COGS congelado que já existe.

## Portões de decisão (o que a auditoria alerta)

> "Valide disposição a pagar antes de adicionar tiers; evite complexidade
> prematura de embalagem."

1. **Não** criar o 3º tier nem módulos especulativamente.
2. Com a medição de pedidos/mês (feita), observar por 30–60 dias: existem lojas
   de alto volume no pro flat? Onde estaria um limite de fair-use justo?
3. Só então: (a) introduzir fair-use no pro + tier "Avançado", e (b) validar
   interesse em POS/Eventos com lojistas antes de construir.

## Próximos passos

- [x] Medir pedidos/mês por loja (superadmin + payload da loja). **Feito.**
- [x] Fechar o vetor de custo aberto: teto de fair-use em `plans.ts` (pro
  passou de ilimitado → 5000 produtos / 5000 pedidos-mês). **Feito.**
- [ ] Observar volume real por 30–60 dias; ajustar o teto de fair-use se lojas
  reais chegarem perto (hoje folga grande de propósito).
- [ ] Só se aparecer loja de alto volume: introduzir tier "Avançado"
  (`maxOrdersPerMonth: null`) e cobrar por ele.
- [ ] Descoberta de produto (entrevistas) para POS/Eventos antes de qualquer
      linha de código desses módulos.
