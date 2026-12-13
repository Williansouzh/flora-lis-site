# 003 — Banners e fundo de modal com tokens
**Regra:** B-2. `conta/page.tsx` e `product-reviews.tsx` (verde→`border-musgo/30 bg-musgo/10 text-musgo`), `order-confirmation.tsx` (âmbar→`border-dourado/40 bg-dourado/10 text-tinta`), `store-signup-form.tsx` (`text-green-600`→`text-musgo`), `modal.tsx` (`bg-slate-950/45`→`bg-tinta/45`), `checkout-form.tsx` (`text-white`→`text-primary-foreground`).
Escopo: não criar token novo de sucesso/alerta; as cores da marca já cobrem. Fora: `global-error.tsx` (renderiza sem tema).
Verificação: contraste ≥ 4,5:1 do texto sobre o banner (musgo #2d4a3e sobre musgo a 10%).
