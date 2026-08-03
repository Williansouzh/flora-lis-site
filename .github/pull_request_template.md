## Contexto e risco

- Domínio/owner:
- Criticidade: C0 / C1 / C2 / C3
- Contrato ou comportamento público alterado:

## Evidências

- [ ] Testes protegem sucesso e recusa; concorrência/retry quando aplicáveis.
- [ ] Tenant e identidade vêm do contexto autenticado, não do payload.
- [ ] Autorização por papel/capacidade foi revisada com caso negativo.
- [ ] Fronteira transacional e idempotência estão explícitas.
- [ ] Logs/métricas não expõem token, segredo ou PII desnecessária.
- [ ] OpenAPI, migrations, rollback e runbook foram atualizados quando aplicável.
- [ ] Performance/bundle foram medidos quando aplicável.
- [ ] Loading, erro, vazio, retry, teclado e leitor de tela foram verificados na UI.

## Rollout e recuperação

- Métrica/alerta de sucesso:
- Sinal e procedimento de rollback/forward-fix:
