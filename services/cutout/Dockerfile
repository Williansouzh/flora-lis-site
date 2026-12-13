FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    U2NET_HOME=/models \
    NUMBA_CACHE_DIR=/models/numba

# Aplica as correções de segurança que o Debian já publicou para a imagem base
# (libc, openssl, zstd...). O Trivy do CI reprova HIGH/CRITICAL com correção disponível.
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

# NUMBA_CACHE_DIR: o numba (dependência do rembg) grava cache ao importar e o usuário
# não-root não escreve em site-packages; sem isso o contêiner cai no boot. Fica dentro
# de /models de propósito: o build importa o rembg como root, e é o `chown -R` de
# /models, no fim, que entrega esse cache (já aquecido) ao usuário do serviço.

# Baixa o modelo na construção da imagem: o contêiner sobe sem depender de
# internet e o primeiro pedido não espera download.
RUN python -c "from rembg import new_session; new_session('isnet-general-use')"

COPY app.py .
RUN useradd -r -u 10001 cutout && chown -R cutout /app /models
USER cutout

EXPOSE 8090
# Um worker só: o modelo ocupa a memória e o semáforo já serializa a inferência.
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8090", "--workers", "1"]
