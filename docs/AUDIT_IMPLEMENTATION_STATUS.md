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

1. Adicionar migrations versionadas e jobs LGPD de exportação,
   anonimização/exclusão e cascata de tenant.
2. Refatorar `OrdersService` e componentes administrativos grandes; zerar as
   sete advertências atuais do lint e então usar `--max-warnings=0`.
3. Adicionar métricas de funil/coorte/ativação, medição de uso e budgets de
   Core Web Vitals/bundle.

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
