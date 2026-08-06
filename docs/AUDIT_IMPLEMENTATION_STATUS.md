# Status de implementação do audit SaaS

Atualizado em 2026-07-24. O
[`COMPREHENSIVE_SAAS_AUDIT.md`](./COMPREHENSIVE_SAAS_AUDIT.md) é o snapshot do
diagnóstico original; este arquivo registra o estado corrente.


## Resumo

- O núcleo transacional, financeiro e de concorrência do P0 está implementado
  e coberto por testes.
- Todos os sete eixos P1 têm implementação local. Restam três comprovações que
  só podem ser concluídas em staging/produção.
- Neste lote também foram fechados CSRF administrativo, exposição direta ao
  ViaCEP, seed de produção com credenciais demo e fallback silencioso do
  Mercado Pago, ingestão insegura de uploads e ausência de CSP/headers
  consistentes, rate limiting por processo, confiança implícita de proxy e
  ausência de lockout adaptativo.
- A API pública agora possui contrato `/api/v1`, envelopes estáveis, janela de
  compatibilidade explícita e tipos do consumidor verificados contra o OpenAPI.
- Toda a fila técnica LOCAL do P2 foi concluída: migrations versionadas com
  lock e etapa bloqueante no deploy; jobs LGPD (exportação e
  exclusão/anonimização de titular com e sem conta) com UI em `/conta` e
  `/admin/privacidade`; cascata de exclusão de tenant com UI e limpeza
  automática de uploads; refatoração do `OrdersService` e dos componentes admin
  grandes; lint zerado com `--max-warnings=0`; gate de bundle e RUM de Core Web
  Vitals; e a taxonomia de métricas de produto documentada. Ver
  [`P2_IMPLEMENTATION_PROGRESS.md`](./P2_IMPLEMENTATION_PROGRESS.md). Restam
  apenas frentes de infraestrutura, produto/negócio e a trilha enterprise P3.

## Bloqueios P0 externos

1. Habilitar autenticação/criptografia do MongoDB e comprovar backup externo
   criptografado com restore.
2. Obter revisão jurídica dos textos de privacidade/termos, retenção,
   operadores e bases legais.

## Aceite P1 fora do repositório

1. Rodar `explain("executionStats")` em staging e registrar planos/latências
   antes e depois dos índices.
2. Exportar métricas para armazenamento temporal, criar dashboards e alertas.
3. Medir e aprovar os SLOs do runbook com tráfego representativo.
4. Observar os relatórios de CSP em tráfego real, corrigir origens legítimas e
   promover `CSP_MODE=report-only` para `enforce`.

## Próxima fila técnica local

Em ordem de risco/retorno:

1. ~~Adicionar migrations versionadas e jobs LGPD de exportação,
   anonimização/exclusão e cascata de tenant.~~ Concluído em 2026-07-24
   (`P2_IMPLEMENTATION_PROGRESS.md`), incluindo a UI da cascata em
   `/admin/plataforma` e a remoção automática dos uploads (`uploads/<id>/`).
   Pendente fora do repositório: revisão jurídica dos fluxos de titular.
2. ~~Refatorar `OrdersService` e os componentes administrativos grandes do
   web.~~ Concluído em 2026-07-24: o `OrdersService` foi particionado por
   fronteira de workflow (checkout, saga de cobrança, reembolso, máquina de
   estados e leituras) e `orders-manager`, `appearance-manager`, `team-manager`
   e `checkout-form` foram divididos em container/estado/apresentação — ver
   `P2_IMPLEMENTATION_PROGRESS.md`. As sete advertências do lint foram zeradas
   e `--max-warnings=0` agora é política nos dois pacotes.
3. ~~Expor os fluxos LGPD na interface (conta do cliente e painel do
   lojista).~~ Concluído em 2026-07-24: self-service em `/conta` (exportar +
   excluir com confirmação de senha) e página `/admin/privacidade`
   (master/superadmin) para titulares sem conta — ver
   `P2_IMPLEMENTATION_PROGRESS.md`.
4. ~~Adicionar métricas de funil/coorte/ativação, medição de uso e budgets de
   Core Web Vitals/bundle.~~ Concluído em 2026-07-24: gate de bundle no CI
   (`bundle-budget.json` + `scripts/check-bundle-budget.mjs`), RUM próprio de
   Core Web Vitals (`/api/vitals` + `WebVitalsReporter`) e taxonomia de
   métricas de produto documentada (`docs/METRICS_TAXONOMY.md`). A pipeline de
   analytics + dashboard fica condicionada à escolha de coletor externo.

## Infraestrutura e escala

- Managed secrets/KMS com rotação e auditoria de acesso.
- Mongo HA/PITR, restore drills registrados e alertas de idade do backup.
- Redis/filas para descarregar contadores/jobs do Mongo quando o volume
  justificar, mantendo serviços stateless horizontalmente escaláveis.
- Object storage/CDN com quota e política de malware quando aplicável.

## Decisões de produto, negócio e jurídico

- Limites/fair-use, medição e nova embalagem de planos.
- Gate real de go-live/onboarding.
- Regras de devolução, substituição, falha de entrega, cancelamento parcial e
  fulfillment parcial.
- Trilha enterprise: permissões granulares, SSO/SAML/SCIM, aprovações,
  residência de dados, SLA e auditoria contratual.
