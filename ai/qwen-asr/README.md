# Qwen3-ASR-1.7B service

Vietnamese speech-to-text over an internal HTTP API. It runs on its own and does not share the Python environment of `be/ai`. Its one caller is the backend module `src/modules/dictation`, which sends the transcript on to Gemini; the browser never calls this service or holds its token.

- Model: [`Qwen/Qwen3-ASR-1.7B`](https://huggingface.co/Qwen/Qwen3-ASR-1.7B), revision `7278e1e70fe206f11671096ffdd38061171dd6e5`, Apache-2.0.
- Inference: the official [`qwen-asr`](https://github.com/QwenLM/Qwen3-ASR) package 0.0.6, transformers backend, bfloat16.
- Sources: Docker's `python` image, Debian `sox`, PyPI and `download.pytorch.org`. Weights are safetensors only and their SHA-256 is checked after download.

## Run with Docker

```bash
cd be/ai/qwen-asr
cp .env.example .env            # skip if .env exists
# set API_TOKEN in .env:  openssl rand -hex 32
docker compose build
docker compose run --rm download   # once, about 4.7 GB
docker compose up -d asr
docker compose logs -f asr
docker compose restart asr
docker compose down
```

The service listens on `127.0.0.1:8010` only. Loading the model takes a while; `/health/model` answers 200 when it is ready.

On a Mac, Docker cannot use the GPU, so inference runs on the CPU and is slow. Docker needs at least 8 GB of memory.

## API

Every route except `/health` needs `Authorization: Bearer <API_TOKEN>`.

| Route | Answer |
| --- | --- |
| `GET /health` | The process is up |
| `GET /health/model` | `loading`, `ready` or `failed`, model, revision, load time |
| `GET /health/gpu` | GPU availability and memory |
| `POST /v1/audio/transcriptions` | Multipart field `file`, WAV only |

```bash
TOKEN=$(grep '^API_TOKEN=' .env | cut -d= -f2)
curl -H "Authorization: Bearer $TOKEN" -F file=@tests/fixtures/short.wav \
  http://127.0.0.1:8010/v1/audio/transcriptions
```

```json
{"success": true, "model": "Qwen3-ASR-1.7B", "text": "…", "audio_duration_ms": 5460, "processing_time_ms": 1200}
```

Errors are `{"success": false, "error": "<code>", "message": "…"}`:

| Status | Codes |
| --- | --- |
| 400 | `invalid_audio`, `invalid_request` |
| 401 | `unauthorized` |
| 411 | `length_required` |
| 413 | `file_too_large`, `audio_too_long` |
| 415 | `unsupported_format` |
| 422 | `empty_audio` (no samples, or silence) |
| 500 | `inference_failed` |
| 503 | `model_loading`, `model_failed` (includes "no usable GPU"), `busy`, `gpu_out_of_memory` |
| 504 | `inference_timeout` |

Limits are set in `.env`; see `.env.example`.

## Tests

```bash
docker compose run --rm --no-deps asr python -m pytest -q -p no:cacheprovider tests
```

These use a stand-in model. They check the HTTP contract, not recognition.

## Security

- Published on loopback only, with a service token of at least 32 characters.
- Audio and transcripts are not logged. Large uploads are spooled to `/tmp`, a memory filesystem, and removed after the request.
- The container runs as a non-root user with a read-only filesystem and no capabilities.
- The running service is set offline (`HF_HUB_OFFLINE`).

## Production (A30 server, no Docker there)

The server's container has no root and no Docker, so use a separate micromamba environment:

```bash
cd /workspace/ai-services/qwen-asr        # a copy of this folder, without models/ and .env
micromamba create -p ./env -c conda-forge python=3.12 sox -y
./env/bin/pip install torch==2.9.1 torchaudio==2.9.1 --index-url https://download.pytorch.org/whl/cu126
printf 'torch==2.9.1\ntorchaudio==2.9.1\ntorchvision==0.24.1\n' > constraints.txt
./env/bin/pip install -r requirements.txt -c constraints.txt --extra-index-url https://download.pytorch.org/whl/cu126
./env/bin/python scripts/download_model.py ./models/Qwen3-ASR-1.7B
cp .env.example .env && chmod 600 .env
```

In `.env` set a new `API_TOKEN`, `DEVICE=cuda`, `REQUEST_TIMEOUT_SECONDS=120`, `GPU_MEMORY_FRACTION=0.27` and add `MODEL_PATH=/workspace/ai-services/qwen-asr/models/Qwen3-ASR-1.7B`.

Run it under its own PM2 home, so the existing PM2 applications are not touched:

```bash
export PM2_HOME=/workspace/ai-services/qwen-asr/.pm2
pm2 start bash --name qwen-asr -- -c 'set -a; . ./.env; set +a; export PATH="$PWD/env/bin:$PATH" HF_HUB_OFFLINE=1; exec uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8010 --workers 1 --no-access-log'
pm2 logs qwen-asr
pm2 restart qwen-asr
pm2 delete qwen-asr
```

On the server it now runs under the main PM2 (`PM2_HOME=/workspace/.pm2`) as `qwen-asr`, started from a `start.sh` holding the command above. `RESTART_ASR=1 ./scripts/deploy-prod.sh` in the backend updates its code. Check GPU free memory and temperature with `nvidia-smi` before starting it.
