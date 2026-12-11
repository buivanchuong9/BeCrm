# Qwen3-ASR-1.7B: deployment report

Date: 2026-12-11. Tried first in Docker on a developer laptop, then installed on the A30 server. **Not shown to be production ready.**

## Environment

| Item | Value |
| --- | --- |
| Machine | Apple M1, 8 cores, 16 GB |
| Docker | 29.9.3, linux/arm64, 7.7 GB for containers |
| GPU | none (Docker on macOS cannot use it) |
| Image | `qwen-asr:local`, 2.43 GB, `python:3.12-slim-trixie` |

Server, read-only check the same day: Debian 13 container without root or Docker, 40 CPU threads, 16 GB memory limit, NVIDIA A30 24 GB (driver 620.70, CUDA 13.5) with 8.5 GB free, 89 to 90 °C and thermally throttled, shared with a process outside the container.

## Model and software

- `Qwen/Qwen3-ASR-1.7B`, revision `7278e1e70fe206f11671096ffdd38061171dd6e5`, Apache-2.0, 4.4 GB on disk, both weight files verified by SHA-256.
- qwen-asr 0.0.6 (transformers backend), torch 2.9.1 CPU, transformers 4.57.6, FastAPI 0.128.6, uvicorn 0.40.0. All installed versions: `requirements.lock`.
- dtype bfloat16, one request at a time, no quantisation, no fine-tuning.

Installation, API, commands and the server procedure: `README.md`.

## Results

12 contract tests pass with a stand-in model.

Real model, one synthetic Vietnamese sentence (macOS voice "Linh", 5.46 s, 16 kHz mono):

| Run | Processing | Real-time factor | Text |
| --- | --- | --- | --- |
| 1 | 153.5 s | 28 | exact |
| 2 | 128.9 s | 24 | exact |
| 3 | 127.8 s | 23 | exact |

- Model load: 5.9 s (weights are memory-mapped, so the first request also reads them in).
- Memory: 0.7 GB after load, 4.55 GB peak during inference.
- CPU: all cores busy. GPU memory and utilisation: not measured, no GPU.
- Errors: none in the three runs; no restarts, no out-of-memory.

Likely cause of the slowness: the M1 has no native bfloat16 arithmetic. This was not isolated by a benchmark.

## Server (A30)

Installed in `/workspace/ai-services/qwen-asr` with micromamba (Python 3.12, torch 2.9.1+cu126), run by PM2 as `qwen-asr` beside the other applications, on `127.0.0.1:8010`.

| Item | Value |
| --- | --- |
| Model load | 20 s |
| The same 5.46 s sentence, one run | 3.74 s, real-time factor 0.68, text exact |
| GPU memory of this service | 4,710 MiB |
| GPU memory in use, all processes | 20,521 of 24,576 MiB |
| GPU temperature and power | 89 to 90 °C; up to 192 W against a 165 W limit |

GPU utilisation attributable to this service was not measured: the card is shared. The card was already near 90 °C before the service started.

## Not tested

- Recognition of real human speech, noise, accents, medical terms. A synthetic voice reading one sentence says nothing about accuracy; no word error rate was computed.
- Long audio on the real model (the 300 s limit is only tested with the stand-in).
- Repeated, long or concurrent requests on the GPU.
- Concurrent load.

## Security

Loopback only, service token, no logging of audio or transcripts, offline at run time. The non-root, read-only container applies to the Docker run only; on the server it is an ordinary process of the deploy user. No TLS: keep it on the same host as its caller. Packages are pinned by version at the top level, not by hash.

## Known limitations

- WAV only. Browser recordings (webm, m4a) need conversion first.
- On this laptop it is far too slow for use.
- A request that times out keeps running until the model finishes; later requests wait behind it.

## Next steps

1. Get the GPU cooling checked, then measure repeated and longer requests.
2. Evaluate on consented or acted recordings with reference text, including dermatology terms.
3. Only then connect it to the backend, which would pass the transcript to Gemini; the browser must never hold this service's token.
