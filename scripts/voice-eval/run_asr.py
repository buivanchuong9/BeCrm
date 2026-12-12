#!/usr/bin/env python3
"""Read-only latency / resource probe of the Qwen3-ASR service. Run ON the server.

Sends each synthetic WAV once, one at a time, to http://127.0.0.1:8010 and records, per clip:
wall time, the service's own processing time, and GPU temperature / utilisation / memory /
power sampled every second. Changes nothing on the server: it only POSTs audio and writes
files under --out. Synthetic audio only; never point it at real patient recordings.

  python3 run_asr.py --audio ./audio --token-file /workspace/ai-services/qwen-asr/.env --out ./results

The token (line API_TOKEN=...) is read from the file and never printed or saved.
Stops by itself when the GPU reaches --max-temp (default 93 C) and keeps what it has.
"""
import argparse, glob, json, os, subprocess, sys, threading, time, urllib.error, urllib.request, uuid

URL = "http://127.0.0.1:8010"


def token_from(path):
    for line in open(path, encoding="utf-8"):
        if line.startswith("API_TOKEN="):
            return line.split("=", 1)[1].strip()
    sys.exit("API_TOKEN not found in " + path)


def smi(fields):
    try:
        out = subprocess.run(["nvidia-smi", f"--query-gpu={fields}", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=5).stdout.strip().splitlines()[0]
        return [float(x) if x.replace('.', '', 1).isdigit() else x.strip() for x in out.split(",")]
    except Exception:
        return None


def gpu_header():
    try:
        return subprocess.run(["nvidia-smi", "-L"], capture_output=True, text=True, timeout=5).stdout.strip()
    except Exception:
        return None


def gpu_sample():
    v = smi("temperature.gpu,utilization.gpu,memory.used,power.draw")
    return None if not v or any(isinstance(x, str) for x in v) else dict(temp=v[0], util=v[1], mem_mib=v[2], power_w=v[3])


class Sampler(threading.Thread):
    def __init__(self):
        super().__init__(daemon=True)
        self.samples, self.stop = [], threading.Event()

    def run(self):
        while not self.stop.is_set():
            s = gpu_sample()
            if s:
                self.samples.append(s)
            self.stop.wait(1.0)


def summarise(samples):
    if not samples:
        return None
    n = len(samples)
    return dict(n=n, temp_max=max(s["temp"] for s in samples), temp_mean=sum(s["temp"] for s in samples) / n,
                util_mean=sum(s["util"] for s in samples) / n, util_max=max(s["util"] for s in samples),
                mem_mib_max=max(s["mem_mib"] for s in samples), power_w_mean=sum(s["power_w"] for s in samples) / n,
                power_w_max=max(s["power_w"] for s in samples))


def post(path, token, timeout=180):
    boundary = uuid.uuid4().hex
    data = open(path, "rb").read()
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.wav\"\r\n"
            f"Content-Type: audio/wav\r\n\r\n").encode() + data + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(URL + "/v1/audio/transcriptions", data=body, method="POST", headers={
        "Authorization": "Bearer " + token, "Content-Type": "multipart/form-data; boundary=" + boundary})
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            status, payload = r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        status, payload = e.code, json.loads(e.read() or b"{}")
    except Exception as e:  # connection refused, timeout
        status, payload = 0, {"error": type(e).__name__}
    return status, payload, (time.perf_counter() - started) * 1000


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--audio", required=True)
    ap.add_argument("--token-file", required=True)
    ap.add_argument("--out", default="./results")
    ap.add_argument("--max-temp", type=float, default=93.0)
    ap.add_argument("--cooldown", type=float, default=2.0, help="seconds between clips")
    a = ap.parse_args()
    token = token_from(a.token_file)
    os.makedirs(a.out, exist_ok=True)
    files = sorted(glob.glob(os.path.join(a.audio, "*.wav")))
    if not files:
        sys.exit("no .wav files in " + a.audio)

    health = urllib.request.Request(URL + "/health/model", headers={"Authorization": "Bearer " + token})
    env = dict(started=time.strftime("%Y-%m-%dT%H:%M:%S%z"), clips=len(files),
               model=json.loads(urllib.request.urlopen(health, timeout=10).read()),
               gpu_header=gpu_header(), gpu_idle=None)
    idle = Sampler(); idle.start(); time.sleep(10); idle.stop.set(); idle.join()
    env["gpu_idle"] = summarise(idle.samples)
    json.dump(env, open(os.path.join(a.out, "env.json"), "w"), indent=1)

    print("warm-up (not counted) ...", flush=True)
    post(files[0], token)
    stopped = None
    with open(os.path.join(a.out, "results.jsonl"), "w", encoding="utf-8") as out:
        for i, path in enumerate(files, 1):
            s = Sampler(); s.start()
            status, payload, wall = post(path, token)
            s.stop.set(); s.join()
            row = dict(file=os.path.basename(path), status=status, wall_ms=round(wall, 1), gpu=summarise(s.samples),
                       text=payload.get("text"), error=payload.get("error"), audio_ms=payload.get("audio_duration_ms"),
                       proc_ms=payload.get("processing_time_ms"))
            out.write(json.dumps(row, ensure_ascii=False) + "\n"); out.flush()
            print(f"[{i}/{len(files)}] {row['file']:<14} {status} wall={wall:7.0f} ms  gpu_temp_max={row['gpu'] and row['gpu']['temp_max']}", flush=True)
            if row["gpu"] and row["gpu"]["temp_max"] >= a.max_temp:
                stopped = f"stopped at {row['file']}: GPU reached {row['gpu']['temp_max']} C"
                break
            time.sleep(a.cooldown)
    if stopped:
        print(stopped)
        json.dump(dict(stopped=stopped), open(os.path.join(a.out, "stopped.json"), "w"))
    print("done ->", a.out)


main()
