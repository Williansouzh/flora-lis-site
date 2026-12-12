FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    U2NET_HOME=/models

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

# Baixa o modelo na construção da imagem: o contêiner sobe sem depender de
# internet e o primeiro pedido não espera download.
RUN python -c "from rembg import new_session; new_session('isnet-general-use')"

COPY app.py .
RUN useradd -r -u 10001 cutout && chown -R cutout /app /models
USER cutout

EXPOSE 8090
# Um worker só: o modelo ocupa a memória e o semáforo já serializa a inferência.
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8090", "--workers", "1"]
