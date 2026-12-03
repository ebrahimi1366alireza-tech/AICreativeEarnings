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

function material(color: number, emissive?: number): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.62,
    roughness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    reflectivity: 0.9,
    emissive: emissive ?? 0x000000,
    emissiveIntensity: 0.28
  });
}

function basicMaterial(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color });
}

function buildGroup(kind: string): THREE.Group {
  const g = new THREE.Group();
  if (kind === "logo") {
    const core = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.72, 1),
      new THREE.MeshPhysicalMaterial({
        color: 0x55e7f2,
        metalness: 0.28,
        roughness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        transmission: 0.16,
        thickness: 0.7,
        emissive: 0x07566b,
        emissiveIntensity: 0.3
      })
    );
    g.add(core);
    const orbitA = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.055, 18, 80), material(0x8b5cf6, 0x392078));
    orbitA.rotation.set(0.55, 0.25, 0.3);
    g.add(orbitA);
    const orbitB = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.035, 16, 80), material(0x67e8f9, 0x155e75));
    orbitB.rotation.set(-0.45, 0.75, -0.35);
    g.add(orbitB);
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 24), material(0xc4b5fd, 0x7c3aed));
    jewel.position.set(0.9, 0.38, 0.1);
    g.add(jewel);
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
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 36, 28),
      new THREE.MeshPhysicalMaterial({
        color: 0xa5e8f7,
        metalness: 0.48,
        roughness: 0.16,
        clearcoat: 1,
        clearcoatRoughness: 0.06
      })
    );
    head.scale.set(1, 0.82, 0.72);
    g.add(head);
    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.53, 32, 24),
      new THREE.MeshPhysicalMaterial({
        color: 0x101b42,
        metalness: 0.72,
        roughness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.04
      })
    );
    visor.scale.set(1, 0.36, 0.22);
    visor.position.set(0, 0.02, 0.47);
    g.add(visor);
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x55f3ff });
    const eye1 = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 20), eyeMaterial);
    eye1.position.set(-0.22, 0.04, 0.58);
    g.add(eye1);
    const eye2 = eye1.clone();
    eye2.position.x = 0.22;
    g.add(eye2);
    const earMaterial = material(0x8b5cf6, 0x392078);
    const ear1 = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 20), earMaterial);
    ear1.scale.set(0.55, 1, 0.8);
    ear1.position.set(-0.69, -0.02, 0);
    g.add(ear1);
    const ear2 = ear1.clone();
    ear2.position.x = 0.69;
    g.add(ear2);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.3, 16), material(0x8b5cf6));
    antenna.position.y = 0.72;
    g.add(antenna);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 20), new THREE.MeshBasicMaterial({ color: 0x8b5cf6 }));
    beacon.position.y = 0.9;
    g.add(beacon);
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
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    scene.add(new THREE.AmbientLight(0x8899ff, 0.62));
    const key = new THREE.DirectionalLight(0x9af6ff, 2.2);
    key.position.set(2.5, 3.5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xb18cff, 1.7);
    rim.position.set(-3, -2, -2);
    scene.add(rim);
    const fill = new THREE.PointLight(0x22d3ee, 0.9, 8);
    fill.position.set(-2, 1, 3);
    scene.add(fill);

    const group = buildGroup(kind);
    scene.add(group);

    let raf = 0;
    let visible = true;

    if (animated) {
      let t = 0;
      const animate = () => {
        raf = requestAnimationFrame(animate);
        if (!visible) return;
        t += 0.015;
        group.rotation.y = Math.sin(t) * 0.5 + (kind === "logo" ? t * 0.3 : 0);
        group.rotation.x = Math.sin(t * 0.7) * 0.12;
        renderer.render(scene, cam);
      };
      animate();
    } else {
      try {
        renderer.render(scene, cam);
      } catch (e) {
        setError("رندر سه‌بعدی ناموفق بود: " + (e instanceof Error ? e.message : String(e)));
        return () => { renderer.dispose(); };
      }
    }

    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((entries) => { visible = entries.some(e => e.isIntersecting); }) : null;
    if (io && animated) io.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      if (io) io.disconnect();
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

export function Logo3D({ className, style, animated = true }: { className?: string; style?: React.CSSProperties; animated?: boolean }) {
  return <Model3D kind="logo" className={className} style={style} animated={animated} />;
}

export function AssistantRobot3D({ className, style, animated = true }: { className?: string; style?: React.CSSProperties; animated?: boolean }) {
  return <Model3D kind="robot" className={className} style={style} animated={animated} />;
}

export function Icon3D({ kind, className, style, animated = true }: { kind: Model3DKind; className?: string; style?: React.CSSProperties; animated?: boolean }) {
  if (!ICON_KINDS.includes(kind)) {
    return (
      <span role="alert" style={{ fontSize: 10, color: "#fca5a5" }}>
        نوع آیکون سه‌بعدی نامعتبر است: {kind}
      </span>
    );
  }
  return <Model3D kind={kind} className={className} style={style} animated={animated} />;
}
