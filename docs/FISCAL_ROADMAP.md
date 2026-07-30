# Roadmap fiscal (NFC-e / NF-e)

Hoje o sistema emite apenas um **recibo interno NÃO fiscal** ("notinha") — a
página `/admin/pedidos/[id]/recibo`, para o lojista imprimir e enviar com o
arranjo. Este documento planeja a emissão **fiscal** de verdade, quando for a
hora. Nada aqui está implementado; é a sequência recomendada.

> ⚠️ **Nota fiscal exige contador.** Regime tributário, obrigatoriedade,
> alíquotas e códigos (NCM/CFOP/CSOSN) variam por empresa, estado e produto.
> Nenhuma linha abaixo substitui a orientação de um contador da loja.

## O que é preciso emitir (contexto BR)

Para floricultura vendendo a consumidor final, o documento típico é a **NFC-e**
(Nota Fiscal de Consumidor Eletrônica, modelo 65). Venda para empresa/CNPJ usa
**NF-e** (modelo 55). MEI em geral **não é obrigado** a emitir para pessoa
física, mas muitos querem — e o limite/enquadramento é decisão contábil.

Pré-requisitos por loja (cada tenant é um CNPJ diferente):

- **Certificado digital A1** (arquivo `.pfx` + senha) — renovação anual.
- **CSC / Token** (Código de Segurança do Contribuinte) para NFC-e, emitido pela
  SEFAZ do estado.
- **Inscrição Estadual** e **regime tributário** (Simples Nacional/MEI/normal).
- Por **produto**: NCM, CEST (quando aplicável), origem, CFOP e CST/CSOSN.

## Decisão-chave: provedor vs. SEFAZ direto

Integrar direto com a SEFAZ (assinatura XML, schemas por estado, contingência)
é caro e frágil. **Recomendação: usar um provedor** que abstrai isso via API —
ex.: PlugNotas, Focus NFe, NFe.io, eNotas. O sistema fala com UMA API; o
provedor cuida de SEFAZ, contingência e atualização de layout.

## Fases

### Fase 0 — Recibo não fiscal ✅ (feito)
`/admin/pedidos/[id]/recibo` — "notinha" com itens, valores, entrega e mensagem
do cartão. Botão "Imprimir recibo" no detalhe do pedido. Marca clara: *"não é
documento fiscal"*.

### Fase 1 — Cadastro fiscal por loja (sem emitir ainda)
- **Perfil fiscal do tenant**: CNPJ, razão social, IE, regime tributário,
  certificado **A1 criptografado** (reusar o `SecretEncryptionService` /
  `SETTINGS_ENCRYPTION_KEY`, mesmo tratamento do token do Mercado Pago), CSC.
- **Campos fiscais no produto**: NCM, CEST, origem, CFOP, CSOSN/CST.
- Validação e "modo rascunho" (calcula a nota mas não transmite) para conferir
  com o contador antes de ligar a emissão real.

### Fase 2 — Emissão via provedor
- `FiscalService` (API NestJS) abstraindo o provedor escolhido.
- Emitir NFC-e **quando o pedido é pago** (gateway aprovado ou Pix confirmado),
  a partir do snapshot de itens/valores que o pedido já congela.
- Persistir no pedido: `chaveNFe`, número/série, status (autorizada/rejeitada/
  cancelada), URL do DANFE/XML. Reaproveitar o padrão de **outbox + retry** já
  existente (emissão é assíncrona e precisa ser resiliente, como os webhooks).
- Anexar o DANFE ao acompanhamento do pedido e ao e-mail de confirmação.

### Fase 3 — Operação fiscal completa
- **Cancelamento** (NFC-e: janela curta, ~30 min), **carta de correção**,
  **inutilização** de numeração, **contingência** (offline).
- Relatórios mensais e exportação de XML para a contabilidade.
- Conciliação com o módulo de **devolução/substituição** já existente
  (`order.resolutions`): devolução deve refletir em nota de crédito/estorno.

## Implicações multi-tenant

Cada loja tem CNPJ, certificado, IE e regime próprios → **configuração fiscal por
tenant**, criptografada, exatamente como as credenciais de pagamento hoje. É
também candidato natural a **recurso de plano pago** (emissão fiscal só no pro).

## Custos a considerar

- Certificado A1: custo anual por CNPJ.
- Provedor: custo por nota emitida (ou mensalidade por faixa).
- Suporte contábil para o enquadramento inicial de cada loja.
