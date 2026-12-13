# 004 — Cabeçalho fixo acompanha a faixa de avisos
**Regras:** ST-3, ST-4. **Problema:** o cabeçalho é `fixed top-0` e a faixa de avisos fica no fluxo, no mesmo topo: o cabeçalho cobre a faixa.
**Alvo:** `AnnouncementBar` ganha `data-announcement-bar`; `SiteHeader` (modo fixo) ajusta o `top` para `max(0, alturaDaFaixa - scrollY)` direto no elemento (ref, sem setState), no scroll e no resize. Sem faixa, `top` é 0 e nada muda.
**Verificação:** com faixa, a faixa aparece inteira no topo e o cabeçalho fica logo abaixo; ao rolar, sobe até 0. Sem faixa, idêntico ao atual.
