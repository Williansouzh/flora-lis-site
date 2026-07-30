# Plano competitivo — superar fraquezas, ampliar forças

Baseado na análise de concorrentes (iFlores = catálogo+WhatsApp leve; NeXT /
eFlorista = ERP de floricultura com PDV+fiscal; genéricos com "capa" de flor).
O nosso lugar defensável: **vitrine de e-commerce moderna + operação de balcão**
— mais completo que os catálogos, mais bonito/atual que os ERPs. Este documento
prioriza como fechar os gaps e distanciar as forças.

## Princípio de priorização
Ordem = **alavancagem competitiva × esforço**. Os dois movimentos que mais mudam
o jogo agora: **(1) fechar o fiscal** e **(2) canal de venda por WhatsApp**. O
resto vem em ondas.

## Eixo 1 — Fiscal (fraqueza #1, decisivo) → [`FISCAL_ROADMAP.md`](FISCAL_ROADMAP.md)
Enquanto for só plano, perdemos toda floricultura formalizada para NeXT/eFlorista.
Executar **Fase 1–2** (config pro + emissão NFC-e no PDV e online dirigida por
pagamento). É a fronteira competitiva mais cara de ignorar.

## Eixo 2 — Canal WhatsApp (fraqueza "simplicidade/iFlores") → microserviço
Ver [`WHATSAPP_SERVICE_ROADMAP.md`](WHATSAPP_SERVICE_ROADMAP.md). Vender pelo
WhatsApp (catálogo → carrinho → link de pagamento → pedido no core), como
**serviço separado**, sem duplicar regra de negócio. Neutraliza a maior
vantagem do iFlores e abre o canal onde a floricultura realmente vende.

## Eixo 3 — Prova social & entrada (fraqueza: histórico/confiança)
Parte é produto, parte é GTM:
- **Galeria pública de templates** e "X lojas no ar" (contador real) na landing.
- **Depoimentos/cases** e selo **"loja verificada"** (domínio + pagamento ativos).
- **Programa de indicação** (loja indica loja) e **trial guiado** com checklist
  de go-live (já existe o gate) até a primeira venda.

## Eixo 4 — Maturidade de produção (fraqueza: confiabilidade) → [`escalabilidade-roadmap`]
- **Resolver Mongo local × Atlas** e **backup testado + off-host** (pendências
  conhecidas).
- **Alertas externos** (uptime, SLO de checkout/readiness) e observabilidade
  além de log local.
- **HA**: Mongo gerenciado/réplica, caminho para múltiplos hosts (a API já tem
  os gates de horizontalização mapeados).

## Eixo 5 — Balcão físico "pesado" (fraqueza vs ERP)
- **Impressora térmica ESC/POS** + gaveta; **leitor de código de barras** (campo
  `sku` já previsto no PDV).
- **SAT/impressora fiscal** onde o estado exige; **TEF/Point** (pinpad) — depois
  do fiscal. Ver [`PDV_ROADMAP.md`](PDV_ROADMAP.md) fases 3–4.

## Eixo 6 — Integrações & ecossistema (fraqueza)
- **Exportação contábil** (XML das notas + relatórios) — tira o atrito com o
  contador do lojista.
- **API pública + webhooks** (o contrato OpenAPI já existe) para terceiros.
- **Feeds de venda**: Google Merchant/Shopping e **catálogo Meta** (alimenta o
  WhatsApp/Instagram).
- Frete (transportadoras/correios), marketplaces — fase posterior.

## Eixo 7 — Suporte & sucesso do cliente (fraqueza vs ERP)
- **Central de ajuda** in-app + dicas contextuais; **impersonation de suporte**
  já existe. SLA por plano (o pro já promete suporte prioritário).

## Ampliar as FORÇAS (não só tapar buracos)
- **Vitrine que converte**: upsell/cross-sell no checkout (já há upsell base),
  A/B de tema, mais presets, otimização contínua de Core Web Vitals.
- **Assinatura de flores** (receita recorrente) — grande alavanca de LTV e um
  diferencial que quase nenhum concorrente tem bem-feito.
- **Módulo Eventos/Casamentos** (propostas com lista floral + COGS congelado, que
  já existe) — ticket alto, fideliza. Ver [`PACKAGING_ROADMAP.md`](PACKAGING_ROADMAP.md).
- **CRM leve de floricultura**: contas de cliente, histórico, **lembretes de
  datas** (aniversários, Dia das Mães) → recompra. Encaixa perfeitamente no nicho.
- **Pagamento**: parcelamento no cartão, carteiras, split.

## Sequência recomendada (ondas)

| Onda | Foco | Itens |
|---|---|---|
| **1 — Competir (agora)** | Fechar os dois gaps que mais doem + não cair | Fiscal F1–2 · WhatsApp MVP · backup testado + alertas (mín. de maturidade) |
| **2 — Diferenciar** | Distanciar as forças + prova social | Assinatura de flores · prova social/indicação · balcão pesado (ESC/POS, código de barras) |
| **3 — Escalar** | Ecossistema + robustez | Integrações (contábil, feeds, frete) · Eventos · CRM/lembretes · horizontalização |

**Regra de ouro:** cada onda mantém os gates de qualidade que já existem (lint 0,
testes, budget de bundle, contrato OpenAPI, e2e). Crescer sem afrouxar o CI.

## Estado de implementação (2026-07-30)

O Eixo 2 permanece deliberadamente fora deste repositório. Nos demais eixos, a
fundação executável está incorporada ao produto:

- Fiscal F1–2, exportação contábil mensal e ponte fiscal no PDV.
- Galeria pública de templates, contador real de lojas, selo verificado,
  indicação atribuída e trial/checklist de publicação.
- Backup/restore testável, health/readiness, métricas operacionais, Sentry e
  arquitetura multi-instância com Redis/leases.
- SKU e código de barras no cadastro, CSV e busca do PDV; ticket térmico 80 mm,
  caixa, split registrado e reenvio idempotente.
- Feeds Google Merchant e Meta, API OpenAPI e webhooks HMAC com seleção de
  eventos, segredo rotacionável e retentativa pela outbox.
- Central de ajuda contextual e suporte por impersonation/SLA.
- CRM por histórico/LTV e lembretes anuais; planos de assinatura de flores e
  gestão de assinantes; propostas de eventos com receita, custo congelado e
  margem.

Dependências físicas ou contratuais continuam como adaptadores externos:
SAT/TEF/Point, comando ESC/POS direto da gaveta, transportadoras, marketplaces,
wallets/split financeiro, storage off-host e HA do banco exigem a escolha e as
credenciais do fornecedor. O sistema mantém navegador 80 mm, exportações,
contratos e pontos de integração para essas ativações sem acoplar um vendor.
