# Matriz de risco e invariantes de engenharia

Esta matriz operacionaliza o roadmap de excelência. O autor classifica a
mudança no PR; o reviewer confirma a classe e as evidências.

Dados C0 devem partir de `api/test/support/test-data.factory.ts`; seed e clock
fazem parte da evidência para permitir reprodução exata de falhas.

| Classe | Escopo | Evidência mínima |
| --- | --- | --- |
| C0 | identidade privilegiada, checkout, pagamento/webhook, reembolso, estoque, caixa/PDV, privacidade, tenant isolation e outbox | sucesso, recusa, idempotência/retry e concorrência real quando aplicável |
| C1 | pedidos não financeiros, catálogo, plano, domínio, upload, integrações e migrations | sucesso, recusa, autorização/tenant e integração relevante |
| C2 | administração sem dado sensível, campanhas, aparência e métricas | unidade/componente e E2E somente para jornada de alto valor |
| C3 | conteúdo estático e mudança cosmética isolada | lint/type-check, acessibilidade e inspeção visual proporcional |

## Invariantes C0 e estado

| Domínio | Invariante | Suíte atual | Próxima evidência |
| --- | --- | --- | --- |
| Tenant | outro tenant não lê, agrega, altera, insere ou remove dados; invalidação de cache não cruza canais | resolver HTTP com 84,61%, plugin com 75% branches/100% lines contra Mongo real, cache bus com 100%, escrita fail-closed e E2E | ampliar matriz negativa por endpoint |
| Checkout | preços, desconto, frete e itens são recalculados no servidor | CheckoutService com 80% branches e 100% statements/lines + E2E concorrente sobre replica set | ampliar falhas do provedor |
| Estoque | concorrência não vende acima da disponibilidade; FEFO reconcilia com ledger | StockService com 87,5% branches/100% statements + concorrência e FEFO sobre replica set | concorrência direta do último item |
| Pagamento | webhook N vezes produz um efeito; inicialização concorrente não duplica cobrança; Pix offline é válido | webhook e Pix com 100%, inicialização com 79,54% e contrato MP com 77,94% branches; inbox E2E | ampliar matriz de status do gateway |
| Pedido | transição inválida falha; válida audita | máquina de estados com 81,63% branches e política de transições 100%; E2E transacional | ampliar falhas de recuperação |
| Reembolso | total não supera captura; retry não duplica | saga integral com 100% e resolução parcial/substituição com 95% branches, incluindo reserva atômica | concorrência da reserva parcial sobre replica set |
| Caixa/PDV | venda, movimento e estoque são atômicos | PDV com 89,47% branches e caixa com 86,66%, ambos com 100% lines; rollback e compensação testados | concorrência direta com replica set |
| Auth | OTP, reset e impersonação são atômicos e de uso único; rota protegida exige identidade e papel/plano compatíveis | lockout com 93,75% branches, storage distribuído de rate limit e guards com 100%, além de corrida/replay dos três tokens; consumo por compare-and-swap | integração com replica set e falha parcial da troca de senha |
| Privacidade | exportação respeita titular e exclusão aplica retenção sem estado parcial | PrivacyService com 77,08% branches/100% lines, exclusão transacional e `privacy.e2e-spec.ts` | revisão jurídica da retenção |
| Outbox | crash/retry/concorrência não repetem efeito observável | unidade + E2E com dois workers sobre replica set e retomada após falha | ampliar matriz de falhas por etapa |

## Execução externa obrigatória

As metas abaixo não podem ser declaradas concluídas por código local:

- p75 de Core Web Vitals por 28 dias e flaky rate por 30 dias;
- `explain("executionStats")`, carga, soak e capacidade em staging representativo;
- CSP enforce após observação dos relatórios;
- MFA forte para contas privilegiadas já cadastradas;
- RPO/RTO comprovados por restore drill isolado;
- dashboards, alertas, game days e smoke pós-deploy com owners reais.

Cada execução deve anexar data, ambiente, release, owner, baseline, resultado e
link da evidência ao ticket operacional correspondente.
