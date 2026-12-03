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
    let arrow: import("three").Group | undefined;
    let floatingCoin: import("three").Group | undefined;
    let bars: import("three").Mesh[] = [];
    let visibilityHandler: (() => void) | undefined;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    void import("three").then(async (THREE) => {
      const { RoundedBoxGeometry } = await import("three/examples/jsm/geometries/RoundedBoxGeometry.js");
      if (disposed || !canvasRef.current) return;
      const canvas = canvasRef.current;
      scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 60);
      camera.position.set(0, 0.12, 7.4);
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(420, 320, false);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.3;

      scene.add(new THREE.AmbientLight(0xffffff, 1.45));
      const key = new THREE.DirectionalLight(0xffffff, 4.2);
      key.position.set(-3, 4, 7);
      scene.add(key);
      const cyan = new THREE.PointLight(0x24eaff, 5, 14);
      cyan.position.set(1.5, 2.2, 4);
      scene.add(cyan);
      const violet = new THREE.PointLight(0x925aff, 3.2, 12);
      violet.position.set(-3, -1.4, 2);
      scene.add(violet);
      const goldLight = new THREE.PointLight(0xffc45e, 3.2, 10);
      goldLight.position.set(2.5, 1, 3);
      scene.add(goldLight);

      const metal = new THREE.MeshPhysicalMaterial({ color: 0xa8faff, metalness: 0.94, roughness: 0.11, clearcoat: 1, clearcoatRoughness: 0.06, emissive: 0x063d54, emissiveIntensity: 0.18 });
      const blue = new THREE.MeshPhysicalMaterial({ color: 0x2479f2, metalness: 0.9, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.07, emissive: 0x071d70, emissiveIntensity: 0.2 });
      const violetMat = new THREE.MeshPhysicalMaterial({ color: 0x875bff, metalness: 0.88, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.07, emissive: 0x2d0b76, emissiveIntensity: 0.2 });
      const gold = new THREE.MeshPhysicalMaterial({ color: 0xffd06c, metalness: 0.98, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x6a3300, emissiveIntensity: 0.1 });
      const goldDark = new THREE.MeshPhysicalMaterial({ color: 0x9c5d16, metalness: 0.94, roughness: 0.18, clearcoat: 0.8 });
      const dark = new THREE.MeshPhysicalMaterial({ color: 0x102653, metalness: 0.84, roughness: 0.18, clearcoat: 0.9 });

      const add = (geometry: import("three").BufferGeometry, material: import("three").Material, parent: import("three").Object3D, position: [number, number, number], scale?: [number, number, number]) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...position);
        if (scale) mesh.scale.set(...scale);
        parent.add(mesh);
        return mesh;
      };
      const roundedBox = (material: import("three").Material, parent: import("three").Object3D, position: [number, number, number], size: [number, number, number]) => {
        const radius = Math.max(0.012, Math.min(0.065, size[0] * 0.2, size[1] * 0.2, size[2] * 0.28));
        return add(new RoundedBoxGeometry(...size, 5, radius), material, parent, position);
      };

      // A wide metallic presentation plinth keeps the composition grounded.
      const plinth = new THREE.Group();
      plinth.position.set(0, -1.22, 0);
      scene.add(plinth);
      add(new THREE.CylinderGeometry(2.05, 2.12, 0.14, 64), dark, plinth, [0, 0, 0]);
      add(new THREE.TorusGeometry(1.98, 0.035, 12, 80), metal, plinth, [0, 0.08, 0]).rotation.x = Math.PI / 2;
      add(new THREE.CylinderGeometry(1.84, 1.9, 0.035, 64), violetMat, plinth, [0, 0.09, 0]);

      // Three rising, beveled-looking metallic bars with luminous top caps.
      const chart = new THREE.Group();
      scene.add(chart);
      const heights = [0.82, 1.24, 1.72];
      const positions = [-0.82, -0.08, 0.66];
      heights.forEach((height, index) => {
        const material = index === 2 ? metal : blue;
        const bar = roundedBox(material, chart, [positions[index], -1.12 + height / 2, 0.2], [0.48, height, 0.48]);
        bars.push(bar);
        roundedBox(violetMat, chart, [positions[index], -1.12 + height + 0.025, 0.2], [0.5, 0.055, 0.5]);
        roundedBox(metal, chart, [positions[index] - 0.16, -1.12 + height / 2, 0.455], [0.055, height - 0.12, 0.035]);
      });

      // A clear upward arrow, the dominant visual cue in the reference.
      arrow = new THREE.Group();
      scene.add(arrow);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.48, 0.02, 0.62),
        new THREE.Vector3(-0.92, 0.28, 0.62),
        new THREE.Vector3(-0.3, 0.52, 0.62),
        new THREE.Vector3(0.35, 0.78, 0.62),
        new THREE.Vector3(1.05, 1.36, 0.62)
      ]);
      add(new THREE.TubeGeometry(curve, 48, 0.055, 12, false), metal, arrow, [0, 0, 0]);
      const arrowHead = add(new THREE.ConeGeometry(0.2, 0.46, 5), metal, arrow, [1.12, 1.42, 0.62]);
      arrowHead.rotation.z = -Math.PI / 4;

      // Stacks of gold coins at both sides of the chart, with visible ridged rims.
      const makeStack = (x: number, count: number, scale: number) => {
        const stack = new THREE.Group();
        stack.position.set(x, -1.05, 0.5);
        scene!.add(stack);
        for (let i = 0; i < count; i++) {
          const y = i * 0.16;
          const coin = add(new THREE.CylinderGeometry(0.28 * scale, 0.28 * scale, 0.12 * scale, 40), gold, stack, [0, y, 0]);
          coin.rotation.x = Math.PI / 2;
          const rim = add(new THREE.TorusGeometry(0.235 * scale, 0.025 * scale, 8, 36), goldDark, stack, [0, y, 0.075 * scale]);
          rim.rotation.x = Math.PI / 2;
          add(new THREE.CircleGeometry(0.17 * scale, 32), goldDark, stack, [0, y, 0.078 * scale]);
        }
        return stack;
      };
      makeStack(-1.62, 3, 1);
      makeStack(1.55, 4, 0.9);
      makeStack(1.92, 2, 0.72);

      // One floating coin catches the warm key light above the right stack.
      floatingCoin = new THREE.Group();
      floatingCoin.position.set(1.52, 0.35, 0.82);
      scene.add(floatingCoin);
      const face = add(new THREE.CylinderGeometry(0.29, 0.29, 0.12, 48), gold, floatingCoin, [0, 0, 0]);
      face.rotation.x = Math.PI / 2;
      const rim = add(new THREE.TorusGeometry(0.23, 0.035, 10, 48), goldDark, floatingCoin, [0, 0, 0.075]);
      rim.rotation.x = Math.PI / 2;
      roundedBox(goldDark, floatingCoin, [0, 0, 0.09], [0.055, 0.2, 0.035]);
      roundedBox(goldDark, floatingCoin, [0, 0, 0.09], [0.16, 0.055, 0.035]);

      const render = () => { if (!disposed && renderer && scene) renderer.render(scene, camera); };
      const animate = () => {
        if (disposed || !renderer) return;
        if (floatingCoin) floatingCoin.rotation.y += 0.008;
        if (arrow) arrow.position.y = Math.sin(performance.now() * 0.001) * 0.025;
        bars.forEach((bar, index) => { bar.scale.y = 1 + Math.sin(performance.now() * 0.0011 + index) * 0.018; });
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
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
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
      scene?.traverse((object) => {
        const mesh = object as import("three").Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        materials.forEach((material) => material.dispose());
      });
      renderer?.dispose();
    };
  }, []);

  return <div className="dashboard-3d-scene" aria-hidden="true"><canvas ref={canvasRef} width={420} height={320} /><span className="scene-glow" /></div>;
}
