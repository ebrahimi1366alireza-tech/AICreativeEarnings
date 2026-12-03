"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export type Model3DKind =
  | "logo"
  | "robot"
  | "coin"
  | "hourglass"
  | "target"
  | "gem"
  | "home"
  | "target2"
  | "wrench"
  | "robotmini"
  | "wallet"
  | "gear"
  | "shield";

const ICON_KINDS: readonly Model3DKind[] = [
  "coin",
  "hourglass",
  "target",
  "target2",
  "gem",
  "home",
  "wrench",
  "robotmini",
  "wallet",
  "gear",
  "shield"
];

function material(color: number, emissive?: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 0.55,
    roughness: 0.25,
    emissive: emissive ?? 0x000000,
    emissiveIntensity: 0.35
  });
}

function basicMaterial(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color });
}

function buildGroup(kind: string): THREE.Group {
  const g = new THREE.Group();
  if (kind === "logo") {
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.9), material(0x22d3ee, 0x155e75)));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.09, 16, 60), material(0x8b5cf6, 0x4c1d95)));
  } else if (kind === "coin") {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.18, 40), material(0xfacc15, 0x713f12));
    c.rotation.x = Math.PI / 2.4;
    g.add(c);
    const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 40), material(0xfde68a));
    c2.position.set(0.25, -0.35, 0.15);
    c2.rotation.x = Math.PI / 2.6;
    g.add(c2);
  } else if (kind === "hourglass") {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.15, 32), material(0x3b82f6, 0x1e3a8a));
    t.position.y = 0.55;
    g.add(t);
    const b = t.clone();
    b.position.y = -0.55;
    g.add(b);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 20), material(0x22d3ee, 0x155e75)));
  } else if (kind === "target" || kind === "target2") {
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.1, 16, 50), material(0x22d3ee, 0x155e75)));
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.09, 16, 50), material(0x3b82f6, 0x1e3a8a));
    r2.position.z = 0.05;
    g.add(r2);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 20), material(0x8b5cf6, 0x4c1d95));
    dot.position.z = 0.15;
    g.add(dot);
  } else if (kind === "gem") {
    const gm = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), material(0x8b5cf6, 0x4c1d95));
    gm.scale.y = 1.3;
    g.add(gm);
  } else if (kind === "robot" || kind === "robotmini") {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.8, 0.8), material(0x93c5fd, 0x1e3a8a)));
    const eye1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 16), basicMaterial(0x22d3ee));
    eye1.position.set(-0.25, 0.05, 0.42);
    g.add(eye1);
    const eye2 = eye1.clone();
    eye2.position.x = 0.25;
    g.add(eye2);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 12), material(0x8b5cf6));
    ant.position.y = 0.6;
    g.add(ant);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), basicMaterial(0x8b5cf6));
    bulb.position.y = 0.85;
    g.add(bulb);
  } else if (kind === "home") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1, 0.7, 0.7), material(0x3b82f6, 0x1e3a8a));
    body.position.y = -0.25;
    g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.6, 4), material(0x22d3ee, 0x155e75));
    roof.position.y = 0.4;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
  } else if (kind === "wrench") {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.5, 16), material(0x94a3b8));
    bar.rotation.z = Math.PI / 4;
    g.add(bar);
    const head = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.12, 12, 24, Math.PI), material(0x67e8f9, 0x155e75));
    head.position.set(0.5, 0.5, 0);
    g.add(head);
  } else if (kind === "wallet") {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.35), material(0x8b5cf6, 0x4c1d95)));
    const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), basicMaterial(0x22d3ee));
    clasp.position.set(0.35, 0, 0.2);
    g.add(clasp);
  } else if (kind === "gear") {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.25, 8), material(0x94a3b8));
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.3, 20), basicMaterial(0x0a1230));
    hole.rotation.x = Math.PI / 2;
    hole.position.z = 0.01;
    g.add(hole);
  } else if (kind === "shield") {
    const s = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.3, 3), material(0x22d3ee, 0x155e75));
    s.rotation.x = Math.PI;
    g.add(s);
    const check = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 10, 24), basicMaterial(0xe6edff));
    check.position.z = 0.3;
    g.add(check);
  }
  return g;
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (c.getContext("webgl") || c.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

function Model3D({
  kind,
  className,
  style,
  animated = true
}: {
  kind: Model3DKind;
  className?: string;
  style?: React.CSSProperties;
  animated?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!webglAvailable()) {
      setError("WebGL در این مرورگر در دسترس نیست؛ مدل سه‌بعدی رندر نشد.");
      return;
    }
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    } catch (e) {
      setError("ایجاد WebGL Renderer ناموفق بود: " + (e instanceof Error ? e.message : String(e)));
      return;
    }
    const w = canvas.clientWidth || 48;
    const h = canvas.clientHeight || 48;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(35, w / h, 0.1, 50);
    cam.position.set(0, 0, 4.2);
    scene.add(new THREE.AmbientLight(0x8899ff, 0.7));
    const key = new THREE.DirectionalLight(0x67e8f9, 1.6);
    key.position.set(2, 3, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8b5cf6, 1.1);
    rim.position.set(-3, -2, -2);
    scene.add(rim);

    const group = buildGroup(kind);
    scene.add(group);

    let raf = 0;
    let io: IntersectionObserver | null = null;
    let disposed = false;
    if (animated) {
      let t = 0;
      let visible = true;
      const animateFrame = () => {
        if (disposed) return;
        raf = requestAnimationFrame(animateFrame);
        if (!visible) return;
        t += 0.015;
        group.rotation.y = Math.sin(t) * 0.5 + (kind === "logo" ? t * 0.3 : 0);
        group.rotation.x = Math.sin(t * 0.7) * 0.12;
        renderer.render(scene, cam);
      };
      animateFrame();
      io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((entries) => { visible = entries.some(e => e.isIntersecting); }) : null;
      if (io) io.observe(canvas);
    } else {
      try {
        renderer.render(scene, cam);
      } catch (e) {
        setError("رندر ثابت مدل سه‌بعدی ناموفق بود: " + (e instanceof Error ? e.message : String(e)));
      }
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      if (io) io.disconnect();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) mesh.material.forEach((item) => item.dispose());
        else if (mesh.material) mesh.material.dispose();
      });
      renderer.dispose();
    };
  }, [kind, animated]);

  if (error) {
    return (
      <span role="alert" style={{ fontSize: 10, color: "#fca5a5", display: "block", lineHeight: 1.6 }}>
        {error}
      </span>
    );
  }
  return <canvas ref={canvasRef} className={className} style={style} aria-hidden="true" />;
}

export function Logo3D({ className, style, animated }: { className?: string; style?: React.CSSProperties; animated?: boolean }) {
  return <Model3D kind="logo" className={className} style={style} animated={animated} />;
}

export function AssistantRobot3D({ className, style, animated }: { className?: string; style?: React.CSSProperties; animated?: boolean }) {
  return <Model3D kind="robot" className={className} style={style} animated={animated} />;
}

export function Icon3D({ kind, className, style, animated }: { kind: Model3DKind; className?: string; style?: React.CSSProperties; animated?: boolean }) {
  if (!ICON_KINDS.includes(kind)) {
    return (
      <span role="alert" style={{ fontSize: 10, color: "#fca5a5" }}>
        نوع آیکون سه‌بعدی نامعتبر است: {kind}
      </span>
    );
  }
  return <Model3D kind={kind} className={className} style={style} animated={animated} />;
}
