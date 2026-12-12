# Voice dictation – server measurement

Read-only probe of the Qwen3-ASR service. Changes nothing on the server; prints no token.
It runs inference on the shared GPU, so run it only with administrator approval.

```bash
cd <repo>/be/scripts/voice-eval
python3 run_asr.py --audio ./audio --token-file /workspace/ai-services/qwen-asr/.env --out ./results
```

Stops by itself above 93 °C (`--max-temp`), 2 s between requests (`--cooldown`).
Output: `results/results.jsonl` and `results/env.json`. Do not commit `results/` if you prefer; send it back for analysis.
