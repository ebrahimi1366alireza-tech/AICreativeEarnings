"use client";

import { useEffect, useRef } from "react";

export default function Dashboard3DScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let disposed = false;
    let renderer: import("three").WebGLRenderer | undefined;
    let frame = 0;
    let observer: ResizeObserver | undefined;
    let scene: import("three").Scene | undefined;
    let orbit: import("three").Group | undefined;
    let coin: import("three").Mesh | undefined;
    let bars: import("three").Mesh[] = [];
    let visibilityHandler: (() => void) | undefined;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    void import("three").then((THREE) => {
      if (disposed || !canvasRef.current) return;
      const canvas = canvasRef.current;
      scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
      camera.position.set(0, 0, 8.4);
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
      renderer.setSize(320, 260, false);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.2;

      scene.add(new THREE.AmbientLight(0xffffff, 1.35));
      const key = new THREE.DirectionalLight(0xffffff, 3.8);
      key.position.set(-3, 4, 7);
      scene.add(key);
      const cyan = new THREE.PointLight(0x28eaff, 5, 14);
      cyan.position.set(3, 2, 4);
      scene.add(cyan);
      const violet = new THREE.PointLight(0x9b58ff, 4.5, 13);
      violet.position.set(-3, -2, 3);
      scene.add(violet);
      const goldLight = new THREE.PointLight(0xffc96e, 2.2, 8);
      goldLight.position.set(2.5, 2.5, 2);
      scene.add(goldLight);

      const metal = new THREE.MeshStandardMaterial({ color: 0x82f2ff, metalness: 0.86, roughness: 0.16 });
      const violetMat = new THREE.MeshStandardMaterial({ color: 0x875cff, metalness: 0.78, roughness: 0.2 });
      const blue = new THREE.MeshStandardMaterial({ color: 0x247be9, metalness: 0.8, roughness: 0.2 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xffd27c, metalness: 0.9, roughness: 0.17 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x142b59, metalness: 0.75, roughness: 0.22 });
      const glass = new THREE.MeshPhysicalMaterial({ color: 0x43c9ed, metalness: 0.25, roughness: 0.12, transmission: 0.12, transparent: true, opacity: 0.88 });

      const add = (geometry: import("three").BufferGeometry, material: import("three").Material, parent: import("three").Object3D, position: [number, number, number], scale?: [number, number, number]) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...position);
        if (scale) mesh.scale.set(...scale);
        parent.add(mesh);
        return mesh;
      };

      // Central processor: a faceted crystal mounted in a layered metallic chassis.
      const processor = new THREE.Group();
      processor.position.set(0, 0.05, 0.15);
      scene.add(processor);
      add(new THREE.BoxGeometry(1.65, 1.35, 0.22), dark, processor, [0, 0, -0.3]);
      add(new THREE.BoxGeometry(1.48, 1.18, 0.16), blue, processor, [0, 0, -0.12]);
      const core = add(new THREE.OctahedronGeometry(0.72, 1), metal, processor, [0, 0.02, 0.3]);
      core.rotation.set(0.2, 0.25, 0.1);
      const inner = add(new THREE.IcosahedronGeometry(0.39, 1), violetMat, processor, [0, 0.02, 0.68]);
      inner.rotation.set(0.35, 0.2, 0.1);
      add(new THREE.TorusGeometry(0.94, 0.035, 12, 72), glass, processor, [0, 0.02, 0.18]).rotation.set(0.8, 0.25, 0.2);

      // Circuit pins and illuminated traces make the center read as hardware, not a lone sphere.
      for (let i = 0; i < 4; i++) {
        const y = -0.48 + i * 0.32;
        add(new THREE.BoxGeometry(0.34, 0.045, 0.07), metal, processor, [-0.98, y, -0.12]);
        add(new THREE.BoxGeometry(0.34, 0.045, 0.07), metal, processor, [0.98, y, -0.12]);
      }
      for (let i = 0; i < 3; i++) {
        const x = -0.38 + i * 0.38;
        add(new THREE.BoxGeometry(0.045, 0.28, 0.06), glass, processor, [x, 0.77, -0.1]);
        add(new THREE.BoxGeometry(0.045, 0.28, 0.06), glass, processor, [x, -0.77, -0.1]);
      }

      // Independent orbit rings; the processor itself remains steady and readable.
      orbit = new THREE.Group();
      orbit.position.set(0, 0.05, 0);
      scene.add(orbit);
      const orbitA = add(new THREE.TorusGeometry(1.72, 0.025, 10, 100), metal, orbit, [0, 0, 0]);
      orbitA.rotation.set(1.12, 0.25, -0.18);
      const orbitB = add(new THREE.TorusGeometry(2.02, 0.018, 8, 100), violetMat, orbit, [0, 0, 0]);
      orbitB.rotation.set(0.32, 1.15, 0.22);

      // Floating earnings chart on the left.
      const chart = new THREE.Group();
      chart.position.set(-2.05, -0.78, 0.2);
      scene.add(chart);
      [-0.34, 0, 0.34].forEach((x, i) => {
        const height = [0.58, 0.92, 1.28][i];
        const bar = add(new THREE.BoxGeometry(0.23, height, 0.24), i === 2 ? metal : blue, chart, [x, height / 2, 0]);
        bars.push(bar);
        add(new THREE.BoxGeometry(0.27, 0.045, 0.27), violetMat, chart, [x, height + 0.025, 0]);
      });
      add(new THREE.BoxGeometry(1.25, 0.07, 0.3), dark, chart, [0, -0.06, 0]);

      // Coin and upward arrow on the right.
      const finance = new THREE.Group();
      finance.position.set(2.0, 0.95, 0.15);
      scene.add(finance);
      coin = add(new THREE.CylinderGeometry(0.48, 0.48, 0.16, 56), gold, finance, [0, 0, 0]);
      coin.rotation.x = Math.PI / 2;
      const coinRing = add(new THREE.TorusGeometry(0.34, 0.035, 10, 40), dark, finance, [0, 0, 0.1]);
      const coinStem = add(new THREE.BoxGeometry(0.09, 0.38, 0.08), dark, finance, [0, 0, 0.16]);
      const coinTop = add(new THREE.ConeGeometry(0.16, 0.2, 4), dark, finance, [0, 0.24, 0.16]);
      coinTop.rotation.z = Math.PI;
      coinStem.rotation.z = -0.2;
      add(new THREE.OctahedronGeometry(0.16, 0), gold, scene, [-2.18, 1.35, 0.35]);

      const render = () => { if (!disposed && renderer && scene) renderer.render(scene, camera); };
      const animate = () => {
        if (disposed || !renderer) return;
        if (orbit) orbit.rotation.y += 0.002;
        if (coin) coin.rotation.z += 0.006;
        bars.forEach((bar, i) => { bar.scale.y = 0.96 + Math.sin(performance.now() * 0.0012 + i) * 0.035; });
        render();
        if (!reduceMotion && document.visibilityState === "visible") frame = window.requestAnimationFrame(animate);
      };
      const start = () => {
        window.cancelAnimationFrame(frame);
        if (document.visibilityState === "visible" && !reduceMotion) frame = window.requestAnimationFrame(animate);
        else render();
      };
      observer = new ResizeObserver(() => {
        if (!renderer || !canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();
        const width = Math.max(180, Math.round(rect.width));
        const height = Math.max(160, Math.round(rect.height));
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        render();
      });
      observer.observe(canvas);
      visibilityHandler = start;
      document.addEventListener("visibilitychange", start);
      start();
    }).catch(() => {
      if (canvasRef.current) canvasRef.current.dataset.fallback = "true";
    });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      if (visibilityHandler) document.removeEventListener("visibilitychange", visibilityHandler);
      if (scene) scene.traverse((object) => {
        const mesh = object as import("three").Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        materials.forEach((material) => material.dispose());
      });
      renderer?.dispose();
    };
  }, []);

  return <div className="dashboard-3d-scene" aria-hidden="true"><canvas ref={canvasRef} width={320} height={260} /><span className="scene-glow" /></div>;
}
