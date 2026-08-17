# AVOID — decisões que o Floralist deve rejeitar

## Decisões

| Tema | RECOMMENDATION — AVOID | Por quê |
|---|---|---|
| Estratégia | virar “e-commerce para qualquer varejo” | dilui o diferencial de perecibilidade, composição e data |
| Arquitetura | reescrever em Medusa, Vendure, Saleor ou ERPNext | perde capacidades atuais e importa trade-offs não relacionados ao produto |
| Estado | um único status para order/payment/production/delivery | produz combinações implícitas e transições inseguras |
| Produto | variant identificada apenas por label | impede SKU, estoque, preço e histórico confiáveis por opção |
| Estoque | manter permanentemente `Product.stock` e lotes como duas verdades | drift transforma FEFO e margem em relatórios não confiáveis |
| FEFO | baixa “best-effort” como semântica final | pode vender saldo que nenhum lote utilizável sustenta |
| Cart | reservar estoque perecível ao adicionar ao carrinho | aumenta bloqueio artificial e desperdício; hold deve começar perto do pagamento |
| Entrega | tratar `deliveryDate`/turno como texto sem capacidade | aceita promessa inexequível em picos comemorativos |
| Substituição | trocar flor automaticamente sem consentimento/política | aparência, simbolismo e expectativa fazem parte do produto |
| Promotion | motor genérico de regras arbitrárias | difícil de explicar, testar, auditar margem e resolver empilhamento |
| Payment | considerar QR/código PIX como confirmação | iniciação não comprova liquidação; confirmação deve vir de provider ou operador auditado |
| WhatsApp | manter catálogo, preço ou pedido como verdade no bot | cria canal divergente; conversa deve usar APIs do core |
| Multi-tenancy | usar channel, company ou branch como tenant | segmentação comercial não substitui isolamento de segurança |
| Extensão | plugins runtime e overrides globais | ordem e efeitos ficam imprevisíveis; providers tipados bastam |
| API | migrar tudo para GraphQL | adiciona governança e risco sem problema comprovado |
| ERP | construir contabilidade, folha e manufatura genérica | amplia escopo sem reforçar o wedge de floriculturas |
| Analytics | enviar PII, mensagem de cartão ou conversa para eventos | risco de privacidade e pouca utilidade analítica |

## Risco atual que precisa de migração, não de ruptura

**FACT:** o Floralist declara `Product.stock` como verdade atômica e lotes como camada contábil em sincronização `best-effort`; variants são subdocumentos com `label` e `price`, e o estoque é compartilhado no Product.

**INFERENCE:** esse desenho foi adequado para o estágio inicial, mas não sustenta ingrediente, reserva por data, produção nem disponibilidade por variant sem aumentar inconsistências.

**RECOMMENDATION:** introduzir IDs estáveis e um `StockBalance` derivado/reconciliável; migrar por dual-read controlado e remover gradualmente decisões de disponibilidade baseadas em `Product.stock`.

## Evidências de código

**Project:** Floralist  
**Path:** `api/src/modules/products/schemas/product.schema.ts`  
**Concept:** variant e saldo atuais  
**Evidence:** variant embutida não possui ID/SKU e o comentário define estoque compartilhado no produto.

**Project:** Floralist  
**Path:** `api/src/modules/stock/schemas/stock-lot.schema.ts`; `api/src/modules/stock/stock.service.ts`  
**Concept:** dualidade de estoque  
**Evidence:** schema chama `Product.stock` de verdade atômica e consumo de lote de best-effort.

**Project:** Saleor; Vendure; Medusa  
**Path:** `saleor/product/models.py`; `vendure/packages/core/src/entity/stock-level`; `medusa/packages/modules/inventory/src/models`  
**Concept:** variant/estoque separados  
**Evidence:** os três associam identidade vendável a estruturas próprias de preço/inventário.

**Project:** ERPNext  
**Path:** `erpnext/hooks.py`; acessos `frappe.db` distribuídos  
**Concept:** hooks e persistência implícita  
**Evidence:** extensões globais e ORM direto mostram o custo que não deve ser importado.
