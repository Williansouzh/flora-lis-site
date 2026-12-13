# Plans — auditoria unslop (13/12/2026)

Canon `public-2026.11.06-1` (checksum `2ff9cedd…ab78f`, remoto, tópicos `process`, `interface`, `copy`).
Detector: 1082 achados brutos (1501 arquivos, incluindo o legado `api/` e o admin).

| # | Plano | Regras | Flags | Status |
|---|-------|--------|-------|--------|
| 001 | Tokens de micro-texto e tracking | B-3, C-4, US-004 | TOUCHES-DS | executado |
| 002 | `transition-all` com propriedades explícitas | G-4 | — | executado |
| 003 | Banners e fundo de modal com tokens, não paleta crua | B-2 | — | executado |
| 004 | Cabeçalho fixo acompanha a faixa de avisos | ST-3, ST-4 | — | executado |
| 005 | Textos fixos em pt-BR na página de vendas | KR-20 | — | aberto (aguarda i18n da plataforma) |

## Descartados na verificação (com motivo)
- **B-1 / DS-2a (hex)**: definições dos próprios tokens em `globals.css`, bandeiras (`locale-flag.tsx`), cena 3D (`bouquet-3d/scene.ts`) e `global-error.tsx`/`error-page.tsx` (renderizam fora do tema; o hex é o fallback de propósito).
- **B-4 (ícone direto do lucide)**: convenção do repo é importar `lucide-react` direto; não existe adaptador `<Icon>`. Seguir a convenção (US-008).
- **B-8a (div com onClick)**: fundo de `modal.tsx` e `cart-drawer.tsx`; ambos já têm Escape e botão Fechar. Atalho de ponteiro, não o único caminho.
- **G-5 (>300 ms)**: movimento editorial deliberado (`ease-editorial`, revelações do hero, hover de cartão). Decisão de marca, não acidente.
- **G-6 (largura/altura animada)**: barras de progresso (`loyalty-badge`, `order-tracker`, `bouquet-approval-card`). Aceito; trocar por `scaleX` fica como melhoria futura.
- **H-1 (travessões)**: comentários de código, não texto de tela.
- **B-6a (fetch sem estado)**: os formulários têm carregando e erro (`serverError`, `isSubmitting`).
- **E-3 / E-8 (borda + sombra)**: popovers e modais são camadas reais (DEC-4 permite sombra).
- **B-7**: gradientes por dados do tema (`bloom-hero`, `bouquet-preview`) não têm token possível.
