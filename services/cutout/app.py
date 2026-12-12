"""Serviço de recorte de fundo (remove o fundo da foto de um produto).

Contrato, deliberadamente mínimo:

  POST /cutout   corpo = bytes da imagem (qualquer formato que o Pillow leia)
                 -> 200 image/png com canal alpha (fundo transparente)
  GET  /healthz  -> 200 {"status": "ok"}

Quem chama é o servidor do Next (rota /api/admin/upload/cutout), nunca o
navegador. Por isso o serviço não tem CORS e, se CUTOUT_SERVICE_TOKEN estiver
definido, exige o mesmo valor no cabeçalho `x-cutout-token`. Ele NÃO deve ficar
exposto na internet.

Uma inferência por vez (semáforo): o modelo usa bastante memória e a máquina é
compartilhada. Pedidos extras esperam na fila em vez de estourar a RAM.
"""

import asyncio
import io
import os
import secrets

from fastapi import FastAPI, HTTPException, Request, Response
from PIL import Image, UnidentifiedImageError
from rembg import new_session, remove

MAX_BYTES = int(os.environ.get("CUTOUT_MAX_BYTES", 6 * 1024 * 1024))
# Lado maior que o modelo recebe. Mais que isso só gasta CPU: o Next já reduz a
# foto antes de mandar, e o recorte é redimensionado de qualquer forma na vitrine.
MAX_SIDE = int(os.environ.get("CUTOUT_MAX_SIDE", 1600))
MODEL = os.environ.get("CUTOUT_MODEL", "isnet-general-use")
TOKEN = os.environ.get("CUTOUT_SERVICE_TOKEN", "")

app = FastAPI(title="floruna-cutout", docs_url=None, redoc_url=None, openapi_url=None)
_session = None
_gate = asyncio.Semaphore(1)


@app.on_event("startup")
def _load_model() -> None:
    # Carrega no boot: o primeiro pedido não paga o download/inicialização.
    global _session
    _session = new_session(MODEL)


@app.get("/healthz")
def healthz() -> dict[str, str]:
    return {"status": "ok" if _session is not None else "loading"}


def _check_token(request: Request) -> None:
    if not TOKEN:
        return
    sent = request.headers.get("x-cutout-token", "")
    if not secrets.compare_digest(sent, TOKEN):
        raise HTTPException(status_code=401, detail="token inválido")


def _run(raw: bytes) -> bytes:
    try:
        image = Image.open(io.BytesIO(raw))
        image.load()
    except (UnidentifiedImageError, OSError) as err:
        raise HTTPException(status_code=415, detail="imagem inválida") from err
    image = image.convert("RGBA") if image.mode not in ("RGB", "RGBA") else image
    if max(image.size) > MAX_SIDE:
        image.thumbnail((MAX_SIDE, MAX_SIDE))
    out = remove(image, session=_session, alpha_matting=False)
    buf = io.BytesIO()
    out.save(buf, format="PNG")
    return buf.getvalue()


@app.post("/cutout")
async def cutout(request: Request) -> Response:
    _check_token(request)
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="imagem grande demais")
    raw = await request.body()
    if not raw:
        raise HTTPException(status_code=400, detail="corpo vazio")
    if len(raw) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="imagem grande demais")
    async with _gate:
        png = await asyncio.to_thread(_run, raw)
    return Response(content=png, media_type="image/png")
