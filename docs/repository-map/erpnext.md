# ERPNext

## Identidade e stack

- **Nome:** ERPNext
- **Path:** `/home/willian/Projects/open source stack/erpnext`
- **Linguagem:** Python no backend; JavaScript/CSS e assets web em partes do projeto.
- **Framework:** Frappe Framework; a dependência é declarada em `pyproject.toml` (`tool.bench.frappe-dependencies`).
- **Banco:** MariaDB é indicado no `README.md`; o acesso é fornecido pelo Frappe.
- **Arquitetura aparente:** aplicação ERP modular, organizada por domínio, com doctypes, controllers, reports, pages, hooks e jobs do Frappe.

## Entry points

- `erpnext/hooks.py`: registro de hooks, eventos de documentos, tarefas agendadas e configurações da aplicação.
- `erpnext/__init__.py`: pacote principal.
- `erpnext/www/`: páginas/rotas web.
- `banking/`: aplicação/asset frontend separado dentro do checkout.
- A inicialização de servidor é feita pelo ecossistema Bench/Frappe, não por um `main.py` central no repositório.

## Diretórios e módulos principais

- `erpnext/accounts/`: contas e financeiro.
- `erpnext/selling/`: vendas.
- `erpnext/buying/`: compras.
- `erpnext/stock/`: estoque.
- `erpnext/manufacturing/`: manufatura.
- `erpnext/assets/`: ativos.
- `erpnext/crm/`: CRM.
- `erpnext/projects/`: projetos.
- `erpnext/setup/`: configuração e cadastros de base.
- `erpnext/controllers/`: controllers compartilhados.
- `erpnext/patches/`: patches/migrações por versão.
- `erpnext/portal/`, `erpnext/www/`, `erpnext/public/`: portal, páginas e assets.

## Localização por preocupação

| Preocupação | Localização estrutural |
|---|---|
| Entidades | `erpnext/<domínio>/doctype/<doctype>/`; definição em `.json`, implementação em `.py` |
| Serviços | `erpnext/**/services/` e alguns serviços junto aos doctypes |
| Workflows | Não há pasta central `workflows` identificada; estados e transições ficam distribuídos em doctypes/controllers/hooks |
| Testes | `erpnext/tests/`, `erpnext/**/test/`, `erpnext/**/tests/`, além de `test_*.py` junto aos doctypes |
| Migrations | `erpnext/patches/v*_*/`; patches versionados |
| Eventos | `erpnext/hooks.py` (`doc_events`, `scheduler_events`) e métodos de ciclo de vida dos doctypes (`validate`, `on_submit`, `on_cancel`) |
| APIs | `erpnext/crm/frappe_crm_api.py`, métodos whitelisted do Frappe e rotas/webforms em `erpnext/www/`/`erpnext/portal/` |
| Documentação | `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `banking/README.md`, `transaction-deletion-import-logic-summary.md`; documentação principal externa do Frappe/ERPNext |

## Partes prioritárias para estudo posterior

1. `erpnext/hooks.py` para o mapa transversal de eventos e jobs.
2. `erpnext/selling/doctype/`, `erpnext/stock/doctype/` e `erpnext/accounts/doctype/` para documentos centrais.
3. `erpnext/controllers/` para comportamento compartilhado.
4. `erpnext/patches/` para evolução de schema/dados.
5. `erpnext/**/services/` para serviços extraídos dos doctypes.
