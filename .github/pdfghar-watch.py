"""One-minute Ubuntu health samples. No request data or container environment."""
import fcntl
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

STATE = Path("/var/lib/pdfghar-watch/state.json")
WORKERS = ("libreoffice-api", "python-api")
# Keep recovered incidents visible for the hourly GitHub check plus its grace period.
RECOVERY_MINUTES = 65


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True, timeout=20).strip()


def state():
    return json.loads(STATE.read_text()) if STATE.exists() else {}


def check():
    saved = state()
    if not 0 <= time.time() - saved.get("timestamp", 0) < 240:
        sys.exit("Missing or stale PDF Ghar monitor")
    print(saved["summary"])
    if saved["alerts"]:
        sys.exit(", ".join(saved["alerts"]))
    if time.time() - saved.get("incident", 0) < RECOVERY_MINUTES * 60:
        sys.exit(f"Recovered within {RECOVERY_MINUTES} minutes: " + ", ".join(saved["last_alerts"]))


def limits(previous, usage):
    counts = {}
    for key, threshold in (("CPU", 90), ("RAM", 85), ("disk", 85)):
        counts[key] = previous.get(key, 0) + 1 if usage[key] >= threshold else 0
    return counts, [key + " high" for key, count in counts.items() if count >= 3]


def sample():
    now = int(time.time())
    boot = Path("/proc/sys/kernel/random/boot_id").read_text().strip()
    saved = state()
    if saved.get("boot") != boot or now - saved.get("timestamp", 0) > 180:
        saved = {}
    ticks = list(map(int, Path("/proc/stat").read_text().splitlines()[0].split()[1:9]))
    total, idle = sum(ticks), sum(ticks[3:5])
    elapsed = total - saved.get("total", total)
    cpu = 100 * (1 - (idle - saved["idle"]) / elapsed) if elapsed > 0 else 0
    mem = {line.split()[0]: int(line.split()[1]) for line in Path("/proc/meminfo").read_text().splitlines()}
    disk = shutil.disk_usage("/")
    usage = {"CPU": cpu, "RAM": 100 * (1 - mem["MemAvailable:"] / mem["MemTotal:"]),
             "disk": 100 * disk.used / disk.total}
    counts, alerts = limits(saved.get("counts", {}), usage)
    zombies = {}
    for name in (*WORKERS, "redis", "nginx-proxy"):
        status = docker("inspect", "-f", "{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}", name)
        if status not in ("healthy", "running"):
            alerts.append(name + " " + status)
    for name in WORKERS:
        for line in docker("top", name, "-eo", "pid,stat").splitlines()[1:]:
            pid, flag = line.split()
            if flag.startswith("Z"):
                tag = name + ":" + pid
                zombies[tag] = saved.get("zombies", {}).get(tag, 0) + 1
    persistent = {tag.split(":")[0] for tag, age in zombies.items() if age >= 5}
    summary = " ".join(f"{key}={value:.1f}%" for key, value in usage.items()) + f" zombies={len(zombies)}"
    last = saved.get("restart", 0)
    for name in sorted(persistent):
        alerts.append(name + " persistent zombie")
        if now - last < 3600:
            continue
        # Docker init reaps orphans. Only recycle a stuck parent during idle time.
        with open("/home/ubuntu/pdfghar/.pdfghar-deploy.lock", "a") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                break
            target = docker("inspect", "-f", '{{index .Config.Labels "com.docker.compose.project"}} {{.Id}}', name)
            if not target.startswith("pdfghar "):
                break
            if any(any(Path("/tmp", prefix + "-" + kind).iterdir())
                   for prefix in ("lo", "python") for kind in ("uploads", "outputs")):
                break
            if any(" 01 " in line for line in docker("exec", "libreoffice-api", "cat",
                   "/proc/net/tcp", "/proc/net/tcp6").splitlines() if ":0BB8 " in line):
                break
            print("Recycling idle worker", name, flush=True)
            docker("restart", "-t", "10", target.split()[1])
            last = now
            break
    temp = STATE.with_suffix(".tmp")
    temp.write_text(json.dumps(dict(timestamp=now, boot=boot, total=total, idle=idle,
                                    summary=summary, counts=counts, zombies=zombies,
                                    restart=last, alerts=alerts,
                                    incident=now if alerts else saved.get("incident", 0),
                                    last_alerts=alerts or saved.get("last_alerts", []))))
    os.replace(temp, STATE)
    if alerts or saved.get("alerts"):
        print(summary, alerts or "Recovered")


if __name__ == "__main__":
    check() if "--status" in sys.argv else sample()
