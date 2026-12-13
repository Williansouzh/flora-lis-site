# 002 — `transition-all` com propriedades explícitas
**Regra:** G-4. Arquivos: `components/site/whatsapp-button.tsx` (2), `components/home/collections.tsx` (2), `components/products/quick-view.tsx` (1), `components/layout/site-header.tsx` (1).
## Alvo
Rótulos que deslizam: `transition-[opacity,translate]`. Botão que cresce: `transition-[scale,box-shadow]`. Imagem com zoom e filtro: `transition-[scale,filter]`. Cabeçalho: `transition-[background-color,border-color,padding,backdrop-filter]`. Mantém duração e easing atuais.
## Verificação
Hover no card de coleção e no botão do WhatsApp continua igual; nada de layout animado sem querer.
