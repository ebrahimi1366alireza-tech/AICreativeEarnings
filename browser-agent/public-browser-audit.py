#!/usr/bin/env python3
"""Read-only public health check using the installed Browser Use local Chromium."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

# Keep this uptime check strictly read-only: do not call opportunity discovery,
# task execution, registration, or any endpoint that scans external listings.
TARGETS = [
    "https://ai-creative-earnings.vercel.app/",
]

results = []
for url in TARGETS:
    # Browser Use CLI helpers are intentionally used instead of a hosted browser
    # or model API. Each target is a fixed, public project URL.
    code = (
        f'new_tab({url!r})\n'
        'print(page_info())\n'
        'print(js("document.title"))\n'
        'print(js("document.body.innerText.slice(0, 1800)"))\n'
    )
    proc = subprocess.run(
        ["browser-use"],
        input=code,
        text=True,
        capture_output=True,
        timeout=120,
        check=False,
        env=os.environ.copy(),
    )
    output = (proc.stdout + "\n" + proc.stderr)[-12000:]
    passed = proc.returncode == 0 and "ai-creative-earnings.vercel.app" in output and "Traceback" not in output
    results.append({
        "url": url,
        "ok": passed,
        "exit_code": proc.returncode,
        "output": output,
    })

report = {
    "checked_at": datetime.now(timezone.utc).isoformat(),
    "mode": "read_only_public_browser_check",
    "browser": "Browser Use 1.0.9 local Chromium",
    "paid_services_used": False,
    "external_model_calls": 0,
    "results": results,
}
Path("browser-audit-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({
    "checked_at": report["checked_at"],
    "mode": report["mode"],
    "passed": sum(1 for item in results if item["ok"]),
    "total": len(results),
    "report": "browser-audit-report.json",
}, ensure_ascii=False))
if not all(item["ok"] for item in results):
    sys.exit(1)
