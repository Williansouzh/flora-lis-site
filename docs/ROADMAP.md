# Flora & Lis — Roadmap de Melhorias

Documento técnico das funcionalidades implementadas e planejadas para tornar a plataforma mais completa operacionalmente.

---

## ✅ Implementado nesta versão

### 1. Configurações de pagamento via painel admin
Seção "Pagamento" nas configurações do super-admin:
- **Gateway ativo**: `nenhum` (fluxo WhatsApp) ou `Mercado Pago`
- **Access Token do Mercado Pago**: armazenado criptografado, nunca exposto ao frontend
- **Número do WhatsApp**: exibido no botão flutuante e nos links de confirmação
- **Corte para entrega no mesmo dia**: hora limite (ex.: 16h); após o corte, datas do dia atual ficam desabilitadas no checkout

### 2. Janelas de horário de entrega
Campo opcional no checkout: **Manhã (8h–12h)**, **Tarde (12h–18h)**, **Noite (18h–22h)**.  
Exibido nos detalhes do pedido no admin e na página de acompanhamento.

### 3. Auto-preenchimento de CEP (ViaCEP)
Ao sair do campo CEP no checkout, o sistema consulta a API pública [ViaCEP](https://viacep.com.br/) e preenche automaticamente rua, bairro, cidade e UF — reduzindo abandono e erros.

### 4. Página de acompanhamento de pedido (`/meu-pedido/[id]`)
Página pública (autenticada por `accessToken`) com:
- Timeline de status: Pendente → Confirmado → Em preparo → Em entrega → Entregue
- Detalhes do pedido (itens, endereço, data de entrega, janela de horário)
- Link para o WhatsApp da loja
- Sem necessidade de login

### 5. Botão flutuante do WhatsApp
Exibido em todas as páginas do site público. Número configurado pelo admin no painel de configurações.

### 6. Integração Mercado Pago (Pix + Cartão)
Quando o gateway está configurado:
- **Pix**: gera QR Code e "copia e cola" via API do MP
- **Cartão de crédito/débito**: renderiza o formulário de pagamento do MP (Checkout Bricks)
- **Webhook**: confirma o pagamento automaticamente → pedido muda para `confirmado` + e-mail disparado
- **Fallback**: gateway desativado = fluxo WhatsApp manual continua funcionando sem nenhuma alteração

### 7. Sistema de avaliações com foto
- Cliente avalia o produto após a entrega (1–5 estrelas + texto + foto opcional)
- Avaliações ficam pendentes de aprovação pelo admin
- Exibidas na página do produto e na listagem
- Média de estrelas calculada em tempo real

### 8. Banner de consentimento LGPD
- Exibido na primeira visita
- Aceite salvo em `localStorage`
- Links para Política de Privacidade

### 9. SEO
- `sitemap.xml` dinâmico (produtos e eventos ativos)
- `robots.txt` (bloqueia admin/api/checkout)
- Dados estruturados (JSON-LD) `Product` e `LocalBusiness` nas páginas de produto

---

## 🔮 Planejado (próximas versões)

### Lembretes de datas
> "Cadastre aniversários de quem você ama e a gente te avisa 1 semana antes."
- Módulo `reminders` no cliente: nome, relação, data
- Cron job semanal envia e-mail com sugestão de produto
- Alta retenção com custo marginal zero

### Assinatura de flores (entrega recorrente)
> Receita previsível; raramente encontrado em floriculturas pequenas.
- Planos: semanal, quinzenal, mensal
- Integração com MP Subscriptions
- Dashboard admin para gestão das assinaturas ativas

### Recuperação de carrinho abandonado
- Salvar carrinho no servidor quando cliente tem e-mail (login opcional)
- Cron 24h envia e-mail com link de retorno
- Taxa de conversão típica: 5–15% dos abandonos

### Frete por CEP/bairro
- Tabela de frete no admin: bairro/região → valor
- Substituir o frete fixo global por valor dinâmico calculado no checkout

### Rota de entrega do dia / impressão
- Tela admin "Entregas de hoje": pedidos `em_entrega` do dia
- Ordenados por bairro para otimizar rota
- Botão "Imprimir etiquetas" (PDF)

### Variações de produto (P/M/G, cor)
- Schema de variações: `{ label: string, priceDelta: number }`
- Seletor na página do produto
- Pedido registra qual variação foi escolhida

### Recibo do pedido ✅ / Nota fiscal (planejado)
- **Feito:** recibo interno **não fiscal** — `/admin/pedidos/[id]/recibo`
  (itens, valores, entrega, mensagem do cartão), com botão "Imprimir recibo" no
  detalhe do pedido.
- **Planejado:** emissão fiscal (NFC-e/NF-e) via provedor, com perfil fiscal por
  loja. Plano detalhado em [`FISCAL_ROADMAP.md`](FISCAL_ROADMAP.md).

### PDV — Ponto de Venda de balcão (planejado)
- PDV **não fiscal** para venda presencial: comanda rápida, pagamento em
  **dinheiro/Pix/cartão** (com troco e split), baixa de estoque e impressão do
  recibo — reusando o pedido e o estoque que já existem. Controle de **caixa**
  (abertura/sangria/fechamento) na fase 2. Plano completo em
  [`PDV_ROADMAP.md`](PDV_ROADMAP.md).

### Estratégia competitiva & canais (planejado)
- **Plano competitivo** (superar fraquezas vs iFlores/NeXT/eFlorista, ampliar
  forças, sequenciado em ondas): [`COMPETITIVE_ROADMAP.md`](COMPETITIVE_ROADMAP.md).
- **Venda por WhatsApp** como **microserviço** separado (conversa no serviço;
  produto/pedido/pagamento/fiscal no core): [`WHATSAPP_SERVICE_ROADMAP.md`](WHATSAPP_SERVICE_ROADMAP.md).

### Fidelização (implementado, desligado por padrão)
- Pontos, cashback com razão append-only, níveis, avaliações de compra
  verificada, cupons contextuais e o motor de ciclos do Clube das Flores.
  Guia completo em [`FIDELIZACAO.md`](FIDELIZACAO.md); as decisões estruturais
  (razão vs. saldo, teto de empilhamento, identidade do comprador) estão na
  [ADR 0003](adr/0003-fidelizacao-razao-e-empilhamento.md).
- Pendência conhecida: **cobrança automática** da assinatura depende da API de
  pre-approval do gateway, ainda não integrada — hoje o ciclo gera recebível e
  a loja cobra pelo trilho atual.

### Financeiro operacional (planejado)
- Fornecedores, compras, contas a pagar/receber, baixas e fluxo de caixa
  projetado, sem transformar o produto em contabilidade completa:
  [`FINANCIAL_ROADMAP.md`](FINANCIAL_ROADMAP.md).

---

## Guia de operação: como ativar o Mercado Pago

1. Crie uma conta em [mercadopago.com.br](https://www.mercadopago.com.br/)
2. Acesse Desenvolvedor → Credenciais → **Access Token de Produção**
3. No painel admin Flora & Lis → **Configurações** → seção "Pagamento":
   - Selecione "Mercado Pago" como gateway
   - Cole o Access Token
   - Salve
4. Configure o webhook no MP → URL: `https://SEU_DOMINIO/api/payments/webhook`
   - Eventos: `payment`

Sem essas configurações, o sistema opera normalmente no modo WhatsApp.
