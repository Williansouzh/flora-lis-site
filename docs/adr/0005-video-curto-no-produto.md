# ADR 0005 — Vídeo curto no produto

- Status: aceito
- Data: 2026-12-11

## Contexto

A primeira cliente (VerdeFlora) divulga o trabalho em vídeos verticais curtos
do Instagram (~25 s, 720x1280). O produto só tinha `images: string[]`, e o
upload só aceitava imagem (5 MB, cota por loja, gravação no S3).

## Decisão

1. **Campo novo, `images` intacto.** O produto ganha
   `videos: [{ url, posterUrl, durationSec }]` (opcional, até 3). Quem lê
   `images` (cards, carrinho, feeds, CSV, PDV, .NET antigo) continua igual. O
   pôster é sempre uma imagem normalizada pelo mesmo pipeline das fotos.
2. **O servidor não converte vídeo.** As imagens Docker (web e API, node:alpine)
   não têm ffmpeg e não vamos pagar ~70 MB de imagem + CPU por upload. Então o
   upload aceita só arquivo **já dentro dos limites** e confere sem decodificar:
   contêiner MP4 (H.264) ou WebM, **até 30 s** (lido do `mvhd` / `Info.Duration`)
   e **até 8 MB**. Fora disso, erro claro em português. A conversão fica com
   quem envia (script de importação com ffmpeg; no painel, o próprio arquivo).
3. **Pôster vem do navegador.** O painel lê a duração e tira um quadro com
   `<video>` + canvas e envia junto (`poster`). O servidor reconfere tudo.
4. **Mesma cota, mesmo storage.** Vídeo e pôster gravam em
   `uploads/<loja>/<uuid>.(mp4|webm|webp)` e reservam bytes no contador atômico
   da loja (`/storage/reserve`), como as fotos.
5. **Vitrine leve.** O card da listagem mostra só a foto (e um selo de play);
   o vídeo só existe na página do produto, mudo, em laço, `preload="none"` com
   pôster, toca só quando visível e **não** toca sozinho com
   `prefers-reduced-motion` (aparece com controles).
6. **CSP.** `/uploads/...` redireciona para o CDN; a CSP vale no destino, então
   `media-src` inclui a origem de `S3_BASE_URL`.
7. **Paridade .NET.** O produto do `floruna-dotnet` ganha o mesmo campo
   (coluna `videos` em jsonb) e o ETL leva os vídeos; senão o corte da loja os
   perderia.

## Consequências

- Subir vídeo de celular sem editar costuma passar de 30 s/8 MB e será
  recusado com a mensagem do limite. É o preço de não ter ffmpeg no servidor;
  se virar dor, a saída é um serviço de transcodificação assíncrono (fora do
  escopo).
- WebM gravado ao vivo não tem duração no cabeçalho e é recusado.
- Vídeos não são apagados do storage ao remover do produto (igual às fotos).
