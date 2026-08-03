# ADR 0002 — Fronteiras arquiteturais

- Status: aceito
- Data: 2026-08-01

## Decisão

- `app` valida/orquestra HTTP e composição de páginas; não contém regra de negócio.
- `components` pode depender de hooks, stores e `lib`, mas não da API NestJS.
- serviços de domínio expressam invariantes; casos de uso controlam transações;
  repositories persistem e não escolhem política de negócio;
- integrações de pagamento, e-mail, storage, fiscal e IA ficam atrás de contratos
  tipados e são mockadas somente nessa fronteira;
- Server Component é o padrão; `use client` fica no menor nó interativo possível.

O grafo de imports de produção é validado por `pnpm architecture:check`. O
gate bloqueia ciclos, dependências entre frontend e API Nest, dependência de
UI a partir de `lib`, DTO/schema acoplado a controller/repository/service e
imports de controllers fora de módulos. Testes e arquivos declarativos não
participam do grafo de produção.

Refatorações de hotspots serão verticais e cobertas por comportamento público.
Controllers de tenants serão separados por lifecycle, domínio, plano,
plataforma, privacidade e impersonação; o repository de pedidos por escrita,
consulta, resolução e reconciliação. Esta decisão não autoriza uma reescrita
horizontal nem mudança de contrato sem versionamento.
