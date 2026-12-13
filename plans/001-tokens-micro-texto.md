# 001 — Tokens de micro-texto e tracking  (TOUCHES-DS)
**Regras:** B-3, C-4, US-004. **Canon:** public-2026.11.06-1.
## Problema
`text-[0.6875rem]` (33×), `text-[0.625rem]` (22×), `leading-[1.8]` (28×) e cinco valores de tracking (`0.12/0.15/0.16/0.2/0.3em`) repetidos em ~48 arquivos: é o rótulo em caixa-alta do sistema, escrito à mão em cada lugar. Falta o token.
## Alvo
Em `app/globals.css`, dentro de `@theme inline`:
`--text-micro: 0.6875rem; --text-nano: 0.625rem; --leading-prose: 1.8; --tracking-caps-tight: 0.12em; --tracking-caps: 0.16em; --tracking-caps-wide: 0.2em; --tracking-caps-xwide: 0.3em;`
Em `lib/utils.ts`, `cn` usa `extendTailwindMerge` registrando `text: ['micro','nano']`, `leading: ['prose']`, `tracking: ['caps-tight','caps','caps-wide','caps-xwide']`, senão o twMerge lê `text-micro` como cor e apaga a cor vizinha.
Substituições exatas em `app/**/*.tsx` e `components/**/*.tsx`: `text-[0.6875rem]`→`text-micro`, `text-[0.625rem]`→`text-nano`, `leading-[1.8]`→`leading-prose`, `tracking-[0.12em]`→`tracking-caps-tight`, `tracking-[0.15em]` e `[0.16em]`→`tracking-caps`, `tracking-[0.2em]`→`tracking-caps-wide`, `tracking-[0.3em]`→`tracking-caps-xwide`.
## Escopo
Não tocar em `api/`, `*.test.*`, nem em valores com outras medidas. 0.15em→0.16em é a única mudança visual (0.01em).
## Verificação
`tsc`, eslint, vitest (teste novo de `cn` mantém `text-micro` e `text-creme` juntos), `grep` sem sobras dos padrões antigos, screenshot da home e do checkout.
