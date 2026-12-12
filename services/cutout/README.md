# Serviço de recorte de fundo

Remove o fundo da foto de um produto e devolve um PNG transparente. É o que
alimenta o botão **Enviar e tirar o fundo** no cadastro de produto e, adiante, o
hero "em flor" da vitrine.

Roda como contêiner separado do Next porque o modelo (rembg/isnet, ~170 MB) e o
runtime Python não cabem na imagem da aplicação.

## Contrato

| Rota | Entrada | Saída |
|---|---|---|
| `POST /cutout` | bytes da imagem no corpo | `200 image/png` com alpha |
| `GET /healthz` | — | `200 {"status":"ok"}` |

Erros: `400` corpo vazio, `401` token inválido, `413` grande demais, `415` imagem
inválida.

## Variáveis

| Nome | Padrão | Para quê |
|---|---|---|
| `CUTOUT_SERVICE_TOKEN` | vazio | Se definido, exige o mesmo valor em `x-cutout-token`. |
| `CUTOUT_MODEL` | `isnet-general-use` | Modelo do rembg. |
| `CUTOUT_MAX_BYTES` | 6 MB | Teto do corpo. |
| `CUTOUT_MAX_SIDE` | 1600 | Lado maior enviado ao modelo. |

No Next, ligue o recurso com `CUTOUT_SERVICE_URL` (e `CUTOUT_SERVICE_TOKEN`, se
usar). Sem `CUTOUT_SERVICE_URL` o botão nem aparece.

## Rodar localmente

```bash
cd services/cutout
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --port 8090
curl -s --data-binary @foto.jpg localhost:8090/cutout -o recorte.png
```

## Segurança e capacidade

- **Não expor na internet.** Só o servidor do Next chama; use rede interna do
  Docker e o token.
- Uma inferência por vez. Medido em contêiner: ~0,5 GB ocioso e pico de ~1,1 GB
  com uma foto de 1100 px. Em produção o compose limita a 1,8 GB (`mem_limit`) e
  1 CPU, para que um estouro derrube só este contêiner e não os vizinhos.
- Em produção entra pelo `docker-compose.prod.yml` (serviço `cutout`) e é
  construído pelo CI (`Docker — Cutout`). O `web` o alcança em `http://cutout:8090`
  e o token é `CUTOUT_SERVICE_TOKEN`, o mesmo valor nos dois lados.
- O cache do `numba` fica em `/models/numba`: o contêiner roda como usuário
  não-root e, sem um diretório gravável para o cache, cai no boot.
