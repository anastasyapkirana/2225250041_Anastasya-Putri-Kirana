# Metika di Hugging Face Spaces (SDK: Docker). Salin file ini ke Space Anda.
# Kode diambil langsung dari GitHub saat build, jadi Space cukup berisi Dockerfile + README.md.
FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends git     && rm -rf /var/lib/apt/lists/*

ARG REPO=anastasyapkirana/2225250041_Anastasya-Putri-Kirana
# Isi file ini berubah setiap ada commit baru di main -> build ulang selalu mengambil kode terbaru.
ADD https://api.github.com/repos/${REPO}/commits/main /tmp/latest-commit.json
RUN git clone --depth 1 https://github.com/${REPO}.git /app

WORKDIR /app
RUN pip install --no-cache-dir -r requirements.txt

# Space gratis tidak punya disk permanen: database di /tmp (hilang saat restart, ekspor rutin).
ENV DATABASE_PATH=/tmp/metika.db     FRAME_ANCESTORS=https://huggingface.co     PYTHONUNBUFFERED=1

EXPOSE 7860
CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "7860", "--proxy-headers", "--forwarded-allow-ips=*"]
