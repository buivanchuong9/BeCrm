# syntax=docker/dockerfile:1
# Official Python image; packages only from PyPI and download.pytorch.org.
FROM python:3.12-slim-trixie

# cpu for a laptop; cu126 for the A30 server.
ARG TORCH_VARIANT=cpu
ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1 PYTHONDONTWRITEBYTECODE=1

# sox: required by a qwen-asr dependency. Debian's own package.
RUN apt-get update && apt-get install -y --no-install-recommends sox && rm -rf /var/lib/apt/lists/*

RUN pip install torch==2.9.1 torchaudio==2.9.1 --index-url https://download.pytorch.org/whl/${TORCH_VARIANT}

WORKDIR /srv
COPY requirements.txt requirements-dev.txt ./
# The constraint keeps a dependency from swapping torch for another build.
RUN printf 'torch==2.9.1\ntorchaudio==2.9.1\ntorchvision==0.24.1\n' > constraints.txt \
 && pip install -r requirements.txt -r requirements-dev.txt -c constraints.txt \
      --extra-index-url https://download.pytorch.org/whl/${TORCH_VARIANT}

COPY app ./app
COPY scripts ./scripts
COPY tests ./tests

RUN useradd --system --uid 10001 asr
USER asr
ENV HOME=/tmp NUMBA_CACHE_DIR=/tmp MPLCONFIGDIR=/tmp
EXPOSE 8000
CMD ["uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--no-access-log"]
