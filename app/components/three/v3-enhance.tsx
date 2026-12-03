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

function contextResult(kind: string): string {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext(kind);
    return gl ? "✓" : "✗";
  } catch {
    return "ERR";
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

function tryWebGLContext(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const contexts = ["webgl2", "webgl", "experimental-webgl"];
    for (const kind of contexts) {
      try {
        const gl = canvas.getContext(kind);
        if (gl) return true;
      } catch {
        // try next context type
      }
    }
    return false;
  } catch {
    return false;
  }
}

export default function V3Enhance() {
  const [logoSlot, setLogoSlot] = useState<HTMLElement | null>(null);
  const [robotSlot, setRobotSlot] = useState<HTMLElement | null>(null);
  const [navSlots, setNavSlots] = useState<NavSlot[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [staticMode, setStaticMode] = useState(false);
  const [diag, setDiag] = useState("V3: mounting…");

  useEffect(() => {
    let cancelled = false;
    const created: HTMLElement[] = [];
    let counter = 0;
    let timer = 0;
    let retryTimer = 0;
    let observer: MutationObserver | null = null;

    const webglLine = () =>
      `WebGL2:${contextResult("webgl2")} WebGL:${contextResult("webgl")} Exp:${contextResult("experimental-webgl")}`;

    const enhance = () => {
      if (!document.querySelector(".shell")) {
        setDiag(`V3 DIAG | shell:✗ | ${webglLine()} | weak:${deviceTooWeak() ? "y" : "n"}`);
        return;
      }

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

      setDiag(
        `V3 DIAG | JS:✓ | ${webglLine()} | icons:${counter} | weak:${deviceTooWeak() ? "y" : "n"} | rm:${
          window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "y" : "n"
        }`
      );
    };

    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(enhance, 150);
    };

    const activate = () => {
      if (cancelled) return;
      setStaticMode(
        window.matchMedia("(prefers-reduced-motion: reduce)").matches || deviceTooWeak()
      );
      setEnabled(true);
      enhance();
      observer = new MutationObserver(schedule);
      const main = document.querySelector("section.main");
      if (main) observer.observe(main, { attributes: true, attributeFilter: ["hidden", "class"], childList: true, subtree: true });
    };

    setDiag(`V3 DIAG | JS:✓ | ${webglLine()} | checking…`);
    if (tryWebGLContext()) {
      activate();
    } else {
      setDiag(`V3 DIAG | JS:✓ | ${webglLine()} | retry in 800ms…`);
      retryTimer = window.setTimeout(() => {
        if (!cancelled && tryWebGLContext()) {
          activate();
        } else if (!cancelled) {
          setDiag(`V3 DIAG | JS:✓ | ${webglLine()} | retry failed — tap page for final try`);
        }
      }, 800);
      const onVisible = () => {
        if (!cancelled && tryWebGLContext()) {
          window.clearTimeout(retryTimer);
          activate();
        }
      };
      document.addEventListener("visibilitychange", onVisible);
      const onTap = () => {
        if (!cancelled && tryWebGLContext()) activate();
      };
      document.addEventListener("click", onTap, { once: true });
      (window as Window & { __v3RetryCleanup?: () => void }).__v3RetryCleanup = () => {
        document.removeEventListener("visibilitychange", onVisible);
        document.removeEventListener("click", onTap);
      };
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(retryTimer);
      const cleanup = (window as Window & { __v3RetryCleanup?: () => void }).__v3RetryCleanup;
      if (cleanup) cleanup();
      observer?.disconnect();
      created.forEach((el) => el.remove());
    };
  }, []);

  return (
    <>
      <div
        role="status"
        style={{
          position: "fixed",
          bottom: 4,
          left: 4,
          zIndex: 9999,
          fontSize: 9,
          fontFamily: "monospace",
          color: "#93c5fd",
          background: "rgba(15,23,42,.85)",
          padding: "2px 6px",
          borderRadius: 6,
          pointerEvents: "none",
          maxWidth: "94vw",
          overflow: "hidden",
          whiteSpace: "nowrap"
        }}
      >
        {diag}
      </div>
      {enabled && (
        <>
          {logoSlot && createPortal(<Logo3D className="v3-logo-canvas" animated={!staticMode} />, logoSlot)}
          {robotSlot && createPortal(<AssistantRobot3D className="v3-robot-canvas" animated={!staticMode} />, robotSlot)}
          {navSlots.map((slot) => createPortal(<Icon3D key={slot.id} kind={slot.kind} className="v3-nav-canvas" animated={!staticMode} />, slot.el))}
        </>
      )}
    </>
  );
}
