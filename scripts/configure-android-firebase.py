#!/usr/bin/env python3
"""Validate Firebase Android config and enable the Google Services Gradle plugin."""
import argparse
import base64
import json
import os
import re
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--verify-only", action="store_true", help="Validate Firebase configuration without writing files.")
args = parser.parse_args()

raw = os.environ.get("GOOGLE_SERVICES_JSON_BASE64", "").strip()
if not raw:
    raise SystemExit("Missing GOOGLE_SERVICES_JSON_BASE64.")
compact = "".join(raw.split())
config = decoded = None
for candidate in (compact, compact + "=" * ((4 - len(compact) % 4) % 4)):
    try:
        payload = base64.b64decode(candidate, altchars=b"-_", validate=True)
        parsed = json.loads(payload.decode("utf-8-sig"))
        if isinstance(parsed, dict) and "client" in parsed:
            config, decoded = parsed, payload
            break
    except Exception:
        pass
if config is None:
    try:
        config = json.loads(raw.lstrip("\ufeff"))
        decoded = raw.encode("utf-8")
    except Exception as exc:
        raise SystemExit("Firebase config is neither valid Base64 nor raw JSON.") from exc

packages = [
    client.get("client_info", {}).get("android_client_info", {}).get("package_name")
    for client in config.get("client", [])
]
if "com.aicreativeearnings.app" not in packages:
    raise SystemExit("Firebase config does not match com.aicreativeearnings.app.")

if args.verify_only:
    print("Firebase Android config validated (verify-only; no files changed).")
    raise SystemExit(0)

app_dir = Path("android/app")
app_dir.mkdir(parents=True, exist_ok=True)
(app_dir / "google-services.json").write_bytes(decoded)
plugin = "com.google.gms.google-services"
root_gradle = Path("android/build.gradle")
app_gradle = app_dir / "build.gradle"
root_text, app_text = root_gradle.read_text(), app_gradle.read_text()

if plugin not in root_text:
    if re.search(r"(?m)^\s*plugins\s*\{", root_text):
        root_text = re.sub(r"(?m)^(\s*plugins\s*\{)", r"\1\n    id '" + plugin + "' version '4.4.4' apply false", root_text, count=1)
    elif re.search(r"(?m)^\s*buildscript\s*\{", root_text):
        match = re.search(r"(?ms)(^\s*buildscript\s*\{.*?^\s*dependencies\s*\{)", root_text)
        if not match:
            raise SystemExit("Could not locate root Gradle buildscript dependencies.")
        root_text = root_text[:match.end()] + "\n        classpath 'com.google.gms:google-services:4.4.4'" + root_text[match.end():]
    else:
        raise SystemExit("Unsupported root Gradle format.")
    root_gradle.write_text(root_text)

if plugin not in app_text:
    if re.search(r"(?m)^\s*plugins\s*\{", app_text):
        app_text = re.sub(r"(?m)^(\s*plugins\s*\{)", r"\1\n    id '" + plugin + "'", app_text, count=1)
    elif re.search(r"(?m)^\s*apply plugin:", app_text):
        app_text = re.sub(r"(?m)^(\s*apply plugin:.*)$", r"\1\napply plugin: '" + plugin + "'", app_text, count=1)
    else:
        raise SystemExit("Unsupported app Gradle format.")
    app_gradle.write_text(app_text)

print("Firebase Android config validated and Google Services plugin configured.")
