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
    let group: import("three").Group | undefined;
    let visibilityHandler: (() => void) | undefined;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    void import("three").then((THREE) => {
      if (disposed || !canvasRef.current) return;
      const canvas = canvasRef.current;
      scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
      camera.position.set(0, 0, 7.2);
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(300, 260, false);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      scene.add(new THREE.AmbientLight(0xffffff, 1.25));
      const key = new THREE.DirectionalLight(0xffffff, 3.2);
      key.position.set(-3, 4, 6);
      scene.add(key);
      const cyan = new THREE.PointLight(0x28eaff, 5, 12);
      cyan.position.set(2.5, 1.5, 3);
      scene.add(cyan);
      const violet = new THREE.PointLight(0x9b58ff, 4, 12);
      violet.position.set(-3, -2, 2);
      scene.add(violet);

      group = new THREE.Group();
      scene.add(group);
      const metal = new THREE.MeshStandardMaterial({ color: 0x72edff, metalness: 0.82, roughness: 0.18 });
      const violetMat = new THREE.MeshStandardMaterial({ color: 0x875cff, metalness: 0.76, roughness: 0.2 });
      const blue = new THREE.MeshStandardMaterial({ color: 0x247be9, metalness: 0.78, roughness: 0.22 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xffd27c, metalness: 0.86, roughness: 0.2 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x142b59, metalness: 0.7, roughness: 0.23 });
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.78, 2), metal);
      group.add(core);
      const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.48, 1), violetMat);
      group.add(inner);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.035, 12, 100), metal);
      ring.rotation.set(1.08, 0.3, -0.2);
      group.add(ring);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.018, 8, 100), violetMat);
      ring2.rotation.set(0.4, 1.12, 0.3);
      group.add(ring2);

      const bars = new THREE.Group();
      [-1.9, -1.35, -0.8].forEach((x, i) => {
        const height = 0.48 + i * 0.32;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, height, 0.28), i === 2 ? metal : blue);
        bar.position.set(x, -1.55 + height / 2, 0.1);
        bars.add(bar);
      });
      group.add(bars);
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.13, 48), gold);
      coin.rotation.x = Math.PI / 2;
      coin.position.set(1.82, 1.05, 0.15);
      group.add(coin);
      const coinMark = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 10, 32), dark);
      coinMark.position.set(1.82, 1.05, 0.23);
      group.add(coinMark);
      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), gold);
      spark.position.set(-1.95, 1.15, 0.4);
      group.add(spark);

      const render = () => {
        if (disposed || !renderer || !scene) return;
        renderer.render(scene, camera);
      };
      const animate = () => {
        if (disposed || !renderer || !group) return;
        group.rotation.y += 0.0035;
        group.rotation.x = -0.08 + Math.sin(performance.now() * 0.0007) * 0.025;
        coin.rotation.z += 0.008;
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
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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

  return <div className="dashboard-3d-scene" aria-hidden="true"><canvas ref={canvasRef} width={300} height={260} /><span className="scene-glow" /></div>;
}
