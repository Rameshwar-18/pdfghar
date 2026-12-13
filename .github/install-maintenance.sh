#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
python3 - <<'PY'
import runpy
limits = runpy.run_path("pdfghar-watch.py")["limits"]
counts = {}
for i in range(3):
    counts, alerts = limits(counts, {"CPU": 92, "RAM": 88, "disk": 90})
    assert len(alerts) == (3 if i == 2 else 0)
assert not limits(counts, {"CPU": 1, "RAM": 10, "disk": 30})[1]
PY
sudo install -m 0644 pdfghar-watch.py /usr/local/bin/pdfghar-watch.py
sudo tee /etc/systemd/system/pdfghar-watch.service >/dev/null <<'UNIT'
[Unit]
Description=Check PDF Ghar resources and worker processes
After=docker.service pdfghar-setup.service
[Service]
Type=oneshot
User=ubuntu
StateDirectory=pdfghar-watch
StateDirectoryMode=0700
ExecStart=/usr/bin/python3 -I /usr/local/bin/pdfghar-watch.py
TimeoutStartSec=50
UNIT
sudo tee /etc/systemd/system/pdfghar-watch.timer >/dev/null <<'UNIT'
[Unit]
Description=Sample PDF Ghar every minute
[Timer]
OnBootSec=2min
OnUnitActiveSec=60s
AccuracySec=2s
[Install]
WantedBy=timers.target
UNIT
sudo tee /etc/systemd/system/pdfghar-clean.service >/dev/null <<'UNIT'
[Unit]
Description=Remove only unused untagged PDF Ghar images older than seven days
After=docker.service
[Service]
Type=oneshot
User=ubuntu
ExecStart=/usr/bin/flock -n -E 0 /home/ubuntu/pdfghar/.pdfghar-deploy.lock /usr/bin/docker image prune -f --filter label=com.docker.compose.project=pdfghar --filter until=168h
UNIT
sudo tee /etc/systemd/system/pdfghar-clean.timer >/dev/null <<'UNIT'
[Unit]
Description=Weekly PDF Ghar image cleanup
[Timer]
OnCalendar=Sun *-*-* 22:45:00 UTC
Persistent=true
[Install]
WantedBy=timers.target
UNIT
sudo systemd-analyze verify /etc/systemd/system/pdfghar-{watch,clean}.{service,timer}
sudo systemctl daemon-reload
sudo systemctl enable --now pdfghar-{watch,clean}.timer
sudo systemctl start pdfghar-{watch,clean}.service
python3 -I /usr/local/bin/pdfghar-watch.py --status
systemctl list-timers 'pdfghar-*' --no-pager
