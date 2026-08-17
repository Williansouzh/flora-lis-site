# Open Source Stack — análise de engenharia

Esta pasta contém pesquisa sobre projetos open source usados como fontes de conhecimento para o Floralist. Os repositórios analisados não são dependências do Floralist e não devem ser tratados como código a copiar.

## Convenções

- **FACT**: comportamento ou estrutura observável no código.
- **INFERENCE**: conclusão razoável derivada de um ou mais FACTS.
- **RECOMMENDATION**: proposta para o Floralist; não é comportamento existente nos projetos.

Cada conclusão relevante mantém o formato `Project / Path / Concept / Evidence`, com linhas aproximadas quando úteis para auditoria.

## Fontes

| Projeto | Path | Papel na análise |
|---|---|---|
| Medusa | `/home/willian/Projects/open source stack/medusa` | Modularização de commerce e workflows com compensação |
| Saleor | `/home/willian/Projects/open source stack/saleor` | Checkout, pagamentos, GraphQL e webhooks |
| Vendure | `/home/willian/Projects/open source stack/vendure` | Máquina de estados, canais e extensibilidade |
| ERPNext | `/home/willian/Projects/open source stack/erpnext` | ERP, documentos transacionais, estoque, fiscal e rotinas |

## Documentos

- [Síntese comparativa](./00-sintese-comparativa.md)
- [Medusa](./01-medusa.md)
- [Saleor](./02-saleor.md)
- [Vendure](./03-vendure.md)
- [ERPNext](./04-erpnext.md)

Levantamento realizado em 2026-08-17. O escopo desta primeira versão é domínio, regras de negócio, workflows, arquitetura e oportunidades diretamente observáveis no código.
