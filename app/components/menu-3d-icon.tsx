"use client";

import { useEffect, useRef } from "react";
import type { BufferGeometry, Material } from "three";

type IconName = "home" | "star" | "fire" | "graph" | "briefcase" | "cart" | "search" | "production" | "assistant" | "account" | "wallet" | "messages" | "notifications" | "settings" | "help" | "logout";

let sharedRenderer: import("three").WebGLRenderer | undefined;
let sharedRendererPromise: Promise<import("three").WebGLRenderer> | undefined;

function getSharedRenderer(THREE: typeof import("three")) {
  if (!sharedRendererPromise) {
    sharedRendererPromise = Promise.resolve().then(() => {
      const renderer = new THREE.WebGLRenderer({ canvas: document.createElement("canvas"), alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.setSize(68, 68, false);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;
      sharedRenderer = renderer;
      return renderer;
    });
  }
  return sharedRendererPromise;
}

function drawFallback(canvas: HTMLCanvasElement, name: IconName) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const gradient = context.createLinearGradient(8, 8, 60, 60);
  gradient.addColorStop(0, "#a6f5ff");
  gradient.addColorStop(0.48, "#347dff");
  gradient.addColorStop(1, "#9562ff");
  context.clearRect(0, 0, 68, 68);
  context.shadowColor = "rgba(49, 234, 255, .55)";
  context.shadowBlur = 12;
  context.fillStyle = gradient;
  context.beginPath();
  context.roundRect(10, 10, 48, 48, 13);
  context.fill();
  context.shadowBlur = 0;
  context.strokeStyle = "rgba(255,255,255,.7)";
  context.lineWidth = 1.5;
  context.stroke();
  const symbols: Record<IconName, string> = { home: "⌂", star: "★", fire: "♨", graph: "▥", briefcase: "▣", cart: "🛒", search: "⌕", production: "▣", assistant: "✦", account: "●", wallet: "▰", messages: "✉", notifications: "♢", settings: "⚙", help: "?", logout: "↗" };
  context.fillStyle = "#f4fdff";
  context.font = "bold 30px sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(symbols[name], 34, 35);
}

export default function Menu3DIcon({ name }: { name: IconName }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let disposed = false;
    let scene: import("three").Scene | undefined;
    let resizeObserver: ResizeObserver | undefined;
    let intersectionObserver: IntersectionObserver | undefined;
    let initializing = false;

    const initialize = () => {
      if (disposed || initializing || !canvasRef.current) return;
      initializing = true;
      void import("three").then(async (THREE) => {
      if (disposed || !canvasRef.current) return;

      const canvas = canvasRef.current;
      const activeRenderer = await getSharedRenderer(THREE);
      if (disposed || !canvasRef.current) return;
      const activeScene = new THREE.Scene();
      scene = activeScene;
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
      camera.position.set(0, 0, 4.4);

      activeScene.add(new THREE.AmbientLight(0xffffff, 1.45));
      const key = new THREE.DirectionalLight(0xffffff, 3.2);
      key.position.set(-2.5, 3.5, 5);
      activeScene.add(key);
      const cyan = new THREE.PointLight(0x31eaff, 3.5, 9);
      cyan.position.set(2, 1, 2);
      activeScene.add(cyan);
      const violet = new THREE.PointLight(0x9b65ff, 3, 8);
      violet.position.set(-2, -1.5, 1);
      activeScene.add(violet);

      const group = new THREE.Group();
      activeScene.add(group);
      const metal = new THREE.MeshStandardMaterial({ color: 0x72eaff, metalness: 0.82, roughness: 0.2 });
      const blue = new THREE.MeshStandardMaterial({ color: 0x347dff, metalness: 0.72, roughness: 0.23 });
      const purple = new THREE.MeshStandardMaterial({ color: 0x9562ff, metalness: 0.7, roughness: 0.22 });
      const pink = new THREE.MeshStandardMaterial({ color: 0xff79c8, metalness: 0.62, roughness: 0.24 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x172b55, metalness: 0.72, roughness: 0.25 });
      const white = new THREE.MeshStandardMaterial({ color: 0xe9fbff, metalness: 0.42, roughness: 0.18 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xffc34d, metalness: 0.82, roughness: 0.18 });
      const orange = new THREE.MeshStandardMaterial({ color: 0xff7a32, metalness: 0.58, roughness: 0.24 });

      const add = (geometry: BufferGeometry, material: Material, position: [number, number, number], scale?: [number, number, number]) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...position);
        if (scale) mesh.scale.set(...scale);
        group.add(mesh);
        return mesh;
      };
      const sphere = (material: Material, position: [number, number, number], scale: [number, number, number]) =>
        add(new THREE.SphereGeometry(0.5, 28, 20), material, position, scale);
      const cylinder = (material: Material, position: [number, number, number], radiusTop: number, radiusBottom: number, height: number) =>
        add(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 24), material, position);

      if (name === "star") {
        const shape = new THREE.Shape();
        for (let i = 0; i < 10; i++) {
          const angle = Math.PI / 2 + (i * Math.PI) / 5;
          const radius = i % 2 === 0 ? 0.72 : 0.34;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
        }
        shape.closePath();
        add(new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.06, bevelThickness: 0.06 }), gold, [0, 0, 0]);
        sphere(white, [-0.2, 0.28, 0.25], [0.12, 0.12, 0.05]);
      } else if (name === "fire") {
        sphere(orange, [0, -0.1, 0], [0.92, 1.1, 0.56]);
        const flame = add(new THREE.ConeGeometry(0.42, 1.0, 7), orange, [0, 0.42, 0]); flame.rotation.z = 0.05;
        const inner = add(new THREE.ConeGeometry(0.22, 0.62, 7), gold, [0, -0.05, 0.34]); inner.rotation.z = -0.04;
        sphere(gold, [0, -0.48, 0.22], [0.32, 0.38, 0.18]);
      } else if (name === "graph") {
        add(new THREE.BoxGeometry(1.28, 0.1, 0.12), dark, [0, -0.62, 0]);
        add(new THREE.BoxGeometry(0.1, 1.25, 0.12), dark, [-0.62, 0, 0]);
        add(new THREE.BoxGeometry(0.22, 0.52, 0.28), metal, [-0.34, -0.31, 0.12]);
        add(new THREE.BoxGeometry(0.22, 0.82, 0.28), blue, [0, -0.16, 0.12]);
        add(new THREE.BoxGeometry(0.22, 1.12, 0.28), purple, [0.34, -0.01, 0.12]);
        const trend = add(new THREE.TorusGeometry(0.46, 0.045, 10, 30, Math.PI * 0.55), gold, [0.05, 0.2, 0.3]); trend.rotation.z = -0.5;
      } else if (name === "briefcase") {
        add(new THREE.BoxGeometry(1.34, 0.86, 0.3), blue, [0, -0.12, 0]);
        add(new THREE.BoxGeometry(0.5, 0.22, 0.2), gold, [0, 0.48, 0]);
        add(new THREE.BoxGeometry(0.18, 0.92, 0.08), metal, [0, -0.12, 0.18]);
        add(new THREE.BoxGeometry(0.22, 0.12, 0.08), gold, [0, -0.12, 0.24]);
      } else if (name === "cart") {
        const basket = add(new THREE.BoxGeometry(1.0, 0.52, 0.3), metal, [0.02, 0.08, 0]); basket.rotation.z = -0.12;
        add(new THREE.BoxGeometry(0.14, 0.85, 0.14), blue, [-0.65, 0.12, 0]);
        add(new THREE.BoxGeometry(0.48, 0.12, 0.14), blue, [-0.46, 0.55, 0]);
        const wheel1 = add(new THREE.TorusGeometry(0.16, 0.07, 12, 24), gold, [-0.28, -0.48, 0.16]);
        const wheel2 = add(new THREE.TorusGeometry(0.16, 0.07, 12, 24), gold, [0.46, -0.48, 0.16]);
        sphere(orange, [0.08, 0.24, 0.2], [0.18, 0.18, 0.12]);
      } else if (name === "home") {
        add(new THREE.BoxGeometry(1.05, 0.72, 0.72), blue, [0, -0.16, 0]);
        const roof = add(new THREE.ConeGeometry(0.78, 0.58, 4), purple, [0, 0.43, 0]);
        roof.rotation.y = Math.PI / 4;
        add(new THREE.BoxGeometry(0.22, 0.42, 0.06), dark, [0, -0.28, 0.39]);
        add(new THREE.BoxGeometry(0.2, 0.2, 0.05), metal, [-0.31, -0.05, 0.39]);
        add(new THREE.BoxGeometry(0.2, 0.2, 0.05), metal, [0.31, -0.05, 0.39]);
      } else if (name === "search") {
        const lens = add(new THREE.TorusGeometry(0.36, 0.095, 18, 40), metal, [-0.13, 0.13, 0]);
        lens.rotation.z = -0.08;
        const handle = cylinder(purple, [0.42, -0.42, 0], 0.085, 0.105, 0.66);
        handle.rotation.z = -Math.PI / 4;
        sphere(white, [-0.24, 0.31, 0.04], [0.11, 0.11, 0.07]);
      } else if (name === "production") {
        add(new THREE.BoxGeometry(1.12, 0.76, 0.82), blue, [0, -0.08, 0]);
        add(new THREE.BoxGeometry(1.18, 0.17, 0.88), metal, [0, 0.39, 0]);
        const latch = add(new THREE.BoxGeometry(0.25, 0.22, 0.09), pink, [0, 0.12, 0.47]);
        latch.rotation.z = -0.08;
        const handle = add(new THREE.TorusGeometry(0.2, 0.055, 12, 28, Math.PI), purple, [0, 0.58, 0]);
        handle.rotation.x = Math.PI / 2;
      } else if (name === "assistant") {
        sphere(purple, [0, 0.02, 0], [1.12, 0.96, 0.82]);
        add(new THREE.BoxGeometry(0.72, 0.42, 0.16), dark, [0, -0.04, 0.39]);
        sphere(metal, [-0.19, -0.02, 0.5], [0.13, 0.13, 0.08]);
        sphere(metal, [0.19, -0.02, 0.5], [0.13, 0.13, 0.08]);
        cylinder(white, [0, 0.62, 0], 0.035, 0.035, 0.28);
        sphere(pink, [0, 0.78, 0], [0.12, 0.12, 0.12]);
        const earL = sphere(blue, [-0.57, 0.05, 0], [0.2, 0.38, 0.23]);
        earL.rotation.z = -0.18;
        const earR = sphere(blue, [0.57, 0.05, 0], [0.2, 0.38, 0.23]);
        earR.rotation.z = 0.18;
      } else if (name === "wallet") {
        add(new THREE.BoxGeometry(1.3, 0.82, 0.82), blue, [0, -0.06, 0]);
        add(new THREE.BoxGeometry(1.22, 0.2, 0.78), metal, [0, 0.36, 0.03]);
        add(new THREE.BoxGeometry(0.64, 0.4, 0.14), purple, [0.38, -0.05, 0.46]);
        sphere(white, [0.34, -0.05, 0.55], [0.07, 0.07, 0.045]);
        add(new THREE.BoxGeometry(0.18, 0.12, 0.12), pink, [-0.42, 0.48, 0.12]);
        const coin = (y: number, z: number) => add(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 28), gold, [-0.58, y, z]);
        coin(-0.35, 0.42); coin(-0.16, 0.42); coin(0.03, 0.42);
        sphere(gold, [0.62, 0.48, 0.2], [0.17, 0.17, 0.08]);
      } else if (name === "messages") {
        add(new THREE.BoxGeometry(1.28, 0.86, 0.22), blue, [0, 0, 0]);
        const flap = add(new THREE.ConeGeometry(0.88, 0.55, 4), metal, [0, 0.08, 0.16]);
        flap.rotation.z = Math.PI;
        for (const x of [-0.3, 0, 0.3]) sphere(pink, [x, -0.12, 0.22], [0.07, 0.07, 0.045]);
      } else if (name === "notifications") {
        sphere(blue, [0, 0.06, 0], [0.78, 0.82, 0.62]);
        add(new THREE.CylinderGeometry(0.48, 0.62, 0.2, 28), metal, [0, -0.46, 0]);
        sphere(pink, [0, -0.68, 0.03], [0.17, 0.17, 0.17]);
        sphere(white, [0, 0.62, 0], [0.11, 0.11, 0.11]);
      } else if (name === "settings") {
        add(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 32), blue, [0, 0, 0]);
        for (let i = 0; i < 8; i++) {
          const angle = (Math.PI * 2 * i) / 8;
          const tooth = add(new THREE.BoxGeometry(0.24, 0.22, 0.2), metal, [Math.cos(angle) * 0.55, Math.sin(angle) * 0.55, 0]);
          tooth.rotation.z = angle;
        }
        add(new THREE.TorusGeometry(0.25, 0.08, 14, 32), purple, [0, 0, 0.16]);
        sphere(dark, [0, 0, 0.18], [0.16, 0.16, 0.1]);
      } else if (name === "help") {
        sphere(blue, [0, 0, 0], [0.92, 0.92, 0.72]);
        const question = add(new THREE.TorusGeometry(0.24, 0.085, 16, 32, Math.PI * 1.55), white, [0, 0.12, 0.43]);
        question.rotation.z = -Math.PI / 2;
        sphere(pink, [0.03, -0.43, 0.48], [0.1, 0.1, 0.08]);
      } else if (name === "logout") {
        add(new THREE.BoxGeometry(0.72, 1.3, 0.22), blue, [-0.28, 0, 0]);
        add(new THREE.BoxGeometry(0.1, 0.12, 0.12), pink, [-0.38, -0.02, 0.16]);
        const shaft = add(new THREE.CylinderGeometry(0.075, 0.075, 0.86, 20), metal, [0.34, 0, 0.1]);
        shaft.rotation.z = Math.PI / 2;
        const arrow = add(new THREE.ConeGeometry(0.22, 0.42, 4), purple, [0.78, 0, 0.1]);
        arrow.rotation.z = -Math.PI / 2;
      } else {
        sphere(metal, [0, 0.38, 0.08], [0.52, 0.56, 0.48]);
        sphere(purple, [0, -0.36, -0.02], [0.94, 0.62, 0.55]);
        sphere(white, [-0.18, 0.4, 0.49], [0.075, 0.075, 0.04]);
        sphere(white, [0.18, 0.4, 0.49], [0.075, 0.075, 0.04]);
      }

      group.rotation.x = -0.12;
      group.rotation.y = -0.28;
      // Render the dimensional object once. The drawer uses CSS interaction
      // states for feedback instead of running eleven perpetual WebGL loops.
      // This keeps the metallic 3D finish while protecting Android battery/GPU.
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        group.rotation.y = -0.28;
        group.rotation.x = -0.12;
      }
      const paint = () => {
        if (disposed || !canvasRef.current) return;
        activeRenderer.render(activeScene, camera);
        const context = canvas.getContext("2d");
        if (context) {
          context.clearRect(0, 0, 68, 68);
          context.drawImage(activeRenderer.domElement, 0, 0, 68, 68);
        }
      };
      paint();

      resizeObserver = new ResizeObserver(() => {
        if (!canvasRef.current) return;
        camera.aspect = 1;
        camera.updateProjectionMatrix();
        paint();
      });
      resizeObserver.observe(canvas);
      }).catch(() => {
        if (canvasRef.current) {
          canvasRef.current.dataset.fallback = "true";
          drawFallback(canvasRef.current, name);
        }
      });
    };

    const canvas = canvasRef.current;
    if (canvas && typeof IntersectionObserver !== "undefined") {
      intersectionObserver = new IntersectionObserver((entries) => {
        if (entries.some(entry => entry.isIntersecting)) {
          intersectionObserver?.disconnect();
          initialize();
        }
      }, { rootMargin: "48px" });
      intersectionObserver.observe(canvas);
    } else initialize();

    return () => {
      disposed = true;
      intersectionObserver?.disconnect();
      resizeObserver?.disconnect();
      scene?.traverse((object) => {
        const mesh = object as import("three").Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          materials.forEach((material: import("three").Material) => material.dispose());
        }
      });
    };
  }, [name]);

  return <span className="menu-3d-icon" aria-hidden="true"><canvas ref={canvasRef} width={68} height={68} /></span>;
}
