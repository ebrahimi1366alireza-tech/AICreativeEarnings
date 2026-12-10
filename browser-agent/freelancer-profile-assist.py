#!/usr/bin/env python3
"""Supervised Freelancer profile helper attached to the private cloud Chrome session.

After the owner signs in, it fills only clearly labelled, non-sensitive profile
fields (headline, summary, and a verified skills search control). It never saves,
submits, handles credentials, or touches payment/KYC data.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
PROFILE_PATH = ROOT / "profiles" / "freelancer-ai-content-creator.json"
CDP_URL = "http://127.0.0.1:9222"

HEADLINE_TERMS = ("professional headline", "headline", "tagline", "professional title")
SUMMARY_TERMS = ("profile summary", "summary", "about me", "overview", "description", "bio")
SKILL_TERMS = ("search skills", "search for skills", "add skill", "add skills", "skill search")


def is_freelancer_url(url: str) -> bool:
    from urllib.parse import urlparse
    host = (urlparse(url).hostname or "").lower()
    return host == "freelancer.com" or host.endswith(".freelancer.com")


def classify_field(meta: dict[str, str]) -> str | None:
    """Classify only visible fields with explicit, unambiguous semantic labels."""
    text = " ".join(str(meta.get(k, "")) for k in ("label", "aria", "placeholder", "name", "id"))
    text = re.sub(r"[_-]+", " ", text).lower()
    if any(term in text for term in HEADLINE_TERMS):
        return "headline"
    if any(term in text for term in SUMMARY_TERMS):
        return "summary"
    if any(term in text for term in SKILL_TERMS):
        return "skills"
    return None


def visible_freelancer_page(browser):
    for context in browser.contexts:
        for page in context.pages:
            if is_freelancer_url(page.url):
                return page
    return None


def field_metadata(page):
    return page.locator("input:not([type=password]):not([type=hidden]), textarea, [contenteditable=true]").evaluate_all(
        """els => els.map((el, index) => {
          const id = el.id || '';
          const label = id ? document.querySelector('label[for="' + CSS.escape(id) + '"]') : null;
          const parentLabel = el.closest('label');
          return {
            index,
            tag: el.tagName.toLowerCase(),
            type: el.getAttribute('type') || '',
            label: label?.innerText || parentLabel?.innerText || '',
            aria: el.getAttribute('aria-label') || '',
            placeholder: el.getAttribute('placeholder') || '',
            name: el.getAttribute('name') || '',
            id,
            visible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
            disabled: !!el.disabled,
            valueLength: (el.value || el.innerText || '').length
          };
        })"""
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Fill safe, explicitly labelled Freelancer profile fields.")
    parser.add_argument("--dry-run", action="store_true", help="show matched fields without filling them")
    args = parser.parse_args()

    if not PROFILE_PATH.is_file():
        print(f"Profile draft not found: {PROFILE_PATH}", file=sys.stderr)
        return 2
    profile = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))

    try:
        with urlopen(CDP_URL + "/json/version", timeout=3) as response:
            version = json.load(response)
    except Exception:
        print("Chrome debugging endpoint is unavailable. Start scripts/start-cloud-desktop.sh first.", file=sys.stderr)
        return 2

    print("Connected to the private Chrome session:", version.get("Browser", "Chrome"))
    print("Sign in yourself and open Freelancer's Edit Profile page in the desktop.")
    input("When the profile edit form is visible, press Enter here... ")

    with sync_playwright() as p:
        browser = p.chromium.connect_over_cdp(CDP_URL)
        page = visible_freelancer_page(browser)
        if page is None:
            print("No Freelancer tab found. Open https://www.freelancer.com in the desktop and retry.", file=sys.stderr)
            return 2

        print("Current page:", page.url)
        if not is_freelancer_url(page.url):
            print("Safety stop: current page is not on freelancer.com.", file=sys.stderr)
            return 2

        metadata = field_metadata(page)
        matches: dict[str, int] = {}
        for item in metadata:
            if not item["visible"] or item["disabled"]:
                continue
            kind = classify_field(item)
            if kind and kind not in matches:
                matches[kind] = item["index"]

        for kind in ("headline", "summary", "skills"):
            if kind in matches:
                item = metadata[matches[kind]]
                print(f"Matched {kind}: {item['tag']} label={item['label']!r} placeholder={item['placeholder']!r}")
            else:
                print(f"Not found: {kind}. It will not be guessed or filled.")

        if args.dry_run:
            return 0
        if not matches:
            print("No safe matching fields found. Nothing was changed.")
            return 1

        print("\nThe helper will fill only the matched headline, summary, and explicit skill-search fields.")
        print("It will NOT click Save, Submit, Apply, or any other button.")
        approval = input("Type FILL to proceed: ").strip()
        if approval != "FILL":
            print("Cancelled. No fields changed.")
            return 0

        controls = page.locator("input:not([type=password]):not([type=hidden]), textarea, [contenteditable=true]")
        for kind, value in (("headline", profile["headline"]), ("summary", profile["summary"])):
            if kind not in matches:
                continue
            controls.nth(matches[kind]).fill(value)
            print(f"Filled {kind}. Review it in the browser.")

        if "skills" in matches:
            skill_meta = metadata[matches["skills"]]
            skill_control = controls.nth(matches["skills"])
            # Only a clearly named search/add control is treated as a token picker.
            if any(term in " ".join(str(skill_meta.get(k, "")) for k in ("label", "aria", "placeholder", "name", "id")).lower().replace("_", " ").replace("-", " ") for term in SKILL_TERMS):
                for skill in profile.get("skills", []):
                    skill_control.fill(str(skill))
                    skill_control.press("Enter")
                print(f"Added {len(profile.get('skills', []))} skills through the explicitly labelled skill control.")
            else:
                print("Skills field matched, but its widget type is ambiguous. It was left unchanged.")

        print("\nDone. Review every field in Freelancer and save manually only after checking it.")
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
