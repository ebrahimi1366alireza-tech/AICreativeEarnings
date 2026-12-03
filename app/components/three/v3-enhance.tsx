"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AssistantRobot3D, Icon3D, Logo3D, type Model3DKind } from "./model-3d";

const NAV_ICONS: Record<string, Model3DKind> = {
  "⌂": "home",
  "⌕": "target",
  "▧": "wrench",
  "✳": "robotmini",
  "◎": "shield"
};

type NavSlot = { id: number; el: HTMLElement; kind: Model3DKind };

function webglSupported(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (canvas.getContext("webgl") || canvas.getContext("experimental-webgl")));
  } catch {
    return false;
  }
}

function deviceTooWeak(): boolean {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) return true;
    if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) return true;
    return false;
  } catch {
    return false;
  }
}

export default function V3Enhance() {
  const [logoSlot, setLogoSlot] = useState<HTMLElement | null>(null);
  const [robotSlot, setRobotSlot] = useState<HTMLElement | null>(null);
  const [navSlots, setNavSlots] = useState<NavSlot[]>([]);
  const [enabled, setEnabled] = useState(true);
  const [staticMode, setStaticMode] = useState(false);

  useEffect(() => {
    if (!webglSupported()) {
      setEnabled(false);
      return;
    }
    if (deviceTooWeak() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStaticMode(true);
    }
    const created: HTMLElement[] = [];
    let counter = 0;
    let timer = 0;

    const enhance = () => {
      if (!document.querySelector(".shell")) return;

      const topbar = document.querySelector<HTMLElement>(".topbar");
      if (topbar && !topbar.querySelector(".v3-logo-slot")) {
        const slot = document.createElement("span");
        slot.className = "v3-logo-slot";
        topbar.insertBefore(slot, topbar.firstChild);
        created.push(slot);
        setLogoSlot(slot);
      }

      document.querySelectorAll<HTMLElement>(".nav-item > span").forEach((glyph) => {
        const kind = NAV_ICONS[(glyph.textContent || "").trim()];
        if (!kind || glyph.dataset.v3icon === "1") return;
        const parent = glyph.parentElement;
        if (!parent) return;
        const slot = document.createElement("span");
        slot.className = "v3-nav-icon-slot";
        glyph.dataset.v3icon = "1";
        parent.insertBefore(slot, glyph.nextSibling);
        created.push(slot);
        counter += 1;
        const entry = { id: counter, el: slot, kind };
        setNavSlots((current) => [...current, entry]);
      });

      const auditor = document.querySelector<HTMLElement>(
        "section.main > div:not([hidden]) > section.earnings-auditor"
      );
      const panel = auditor?.parentElement ?? null;
      if (panel && !panel.querySelector(".v3-robot-slot")) {
        const slot = document.createElement("div");
        slot.className = "v3-robot-slot";
        panel.insertBefore(slot, panel.firstChild);
        created.push(slot);
        setRobotSlot(slot);
      }
    };

    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(enhance, 150);
    };

    enhance();
    const observer = new MutationObserver(schedule);
    const main = document.querySelector("section.main");
    if (main) observer.observe(main, { attributes: true, attributeFilter: ["hidden", "class"], childList: true, subtree: true });

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      created.forEach((el) => el.remove());
    };
  }, []);

  if (!enabled) return null;

  return (
    <>
      {logoSlot && createPortal(<Logo3D className="v3-logo-canvas" animated={!staticMode} />, logoSlot)}
      {robotSlot && createPortal(<AssistantRobot3D className="v3-robot-canvas" animated={!staticMode} />, robotSlot)}
      {navSlots.map((slot) => createPortal(<Icon3D key={slot.id} kind={slot.kind} className="v3-nav-canvas" animated={!staticMode} />, slot.el))}
    </>
  );
}
