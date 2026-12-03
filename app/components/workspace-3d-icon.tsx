"use client";

import { useEffect, useRef } from "react";

type IconName = "home" | "search" | "production" | "assistant" | "account";

export default function Menu3DIcon({ name }: { name: IconName }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let disposed = false;
    let renderer: import("three").WebGLRenderer | undefined;
    let frame = 0;
    let resizeObserver: ResizeObserver | undefined;
    let scene: import("three").Scene | undefined;
    let animatedPart: import("three").Object3D | undefined;
    let onVisibility: (() => void) | undefined;

    void import("three").then(async (THREE) => {
      const { RoundedBoxGeometry } = await import("three/examples/jsm/geometries/RoundedBoxGeometry.js");
      if (disposed || !canvasRef.current) return;
      const canvas = canvasRef.current;
      scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
      camera.position.set(0, 0, 3.75);
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(120, 120, false);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;

      scene.add(new THREE.AmbientLight(0xffffff, 1.4));
      const key = new THREE.DirectionalLight(0xffffff, 3.5);
      key.position.set(-2.5, 3.5, 5);
      scene.add(key);
      const cyan = new THREE.PointLight(0x31eaff, 3.8, 9);
      cyan.position.set(2, 1, 2);
      scene.add(cyan);
      const violet = new THREE.PointLight(0x9b65ff, 3.2, 8);
      violet.position.set(-2, -1.5, 1);
      scene.add(violet);

      const group = new THREE.Group();
      group.rotation.set(-0.16, -0.24, 0);
      group.scale.setScalar(1.08);
      scene.add(group);
      animatedPart = group;
      const metal = new THREE.MeshPhysicalMaterial({ color: 0x9af7ff, metalness: 0.72, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x06384d, emissiveIntensity: 0.18 });
      const blue = new THREE.MeshPhysicalMaterial({ color: 0x287dff, metalness: 0.68, roughness: 0.13, clearcoat: 0.9, clearcoatRoughness: 0.1, emissive: 0x061b66, emissiveIntensity: 0.22 });
      const purple = new THREE.MeshPhysicalMaterial({ color: 0x9460ff, metalness: 0.68, roughness: 0.13, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x2b0a6b, emissiveIntensity: 0.2 });
      const pink = new THREE.MeshPhysicalMaterial({ color: 0xff8bd5, metalness: 0.62, roughness: 0.13, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x4a0d4b, emissiveIntensity: 0.25 });
      const dark = new THREE.MeshPhysicalMaterial({ color: 0x12264e, metalness: 0.68, roughness: 0.16, clearcoat: 0.8 });
      const white = new THREE.MeshPhysicalMaterial({ color: 0xe9fbff, metalness: 0.42, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.06 });
      const glow = new THREE.MeshPhysicalMaterial({ color: 0x48f5ff, metalness: 0.35, roughness: 0.12, emissive: 0x00cfff, emissiveIntensity: 1.35, clearcoat: 1 });

      const add = (geometry: import("three").BufferGeometry, material: import("three").Material, position: [number, number, number], scale?: [number, number, number]) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...position);
        if (scale) mesh.scale.set(...scale);
        group.add(mesh);
        return mesh;
      };
      const box = (material: import("three").Material, position: [number, number, number], size: [number, number, number]) => {
        const radius = Math.max(0.012, Math.min(0.075, size[0] * 0.22, size[1] * 0.22, size[2] * 0.32));
        return add(new RoundedBoxGeometry(...size, 5, radius), material, position);
      };
      const sphere = (material: import("three").Material, position: [number, number, number], scale: [number, number, number]) =>
        add(new THREE.SphereGeometry(0.5, 24, 18), material, position, scale);
      const cylinder = (material: import("three").Material, position: [number, number, number], radiusTop: number, radiusBottom: number, height: number) =>
        add(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 24), material, position);

      if (name === "home") {
        // A dimensional miniature building with a pitched metallic roof and lit windows.
        box(dark, [0, -0.12, 0], [1.28, 0.92, 0.9]);
        box(blue, [0, -0.08, 0.12], [1.12, 0.78, 0.82]);
        box(metal, [0, -0.56, 0.08], [1.42, 0.1, 0.96]);
        const roof = add(new THREE.ConeGeometry(0.96, 0.72, 4), purple, [0, 0.62, 0.04]);
        roof.rotation.y = Math.PI / 4;
        box(dark, [0, -0.31, 0.57], [0.25, 0.48, 0.08]);
        box(metal, [-0.35, -0.02, 0.56], [0.22, 0.23, 0.07]);
        box(metal, [0.35, -0.02, 0.56], [0.22, 0.23, 0.07]);
        box(pink, [0, 0.05, 0.6], [0.1, 0.1, 0.06]);
      } else if (name === "search") {
        // A solid magnifier with a thick glass rim and a faceted handle.
        const lens = add(new THREE.TorusGeometry(0.42, 0.12, 20, 48), metal, [-0.15, 0.18, 0]);
        lens.rotation.z = -0.12;
        add(new THREE.CircleGeometry(0.31, 48), blue, [-0.15, 0.18, -0.04]);
        const handle = cylinder(purple, [0.43, -0.44, 0], 0.105, 0.13, 0.78);
        handle.rotation.z = -Math.PI / 4;
        sphere(white, [-0.28, 0.34, 0.11], [0.09, 0.09, 0.05]);
      } else if (name === "production") {
        // A compact metallic briefcase with a raised handle and gold latch.
        box(dark, [0, -0.12, 0], [1.38, 0.92, 0.62]);
        box(blue, [0, -0.12, 0.18], [1.26, 0.78, 0.58]);
        box(metal, [-0.55, -0.12, 0.49], [0.08, 0.56, 0.08]);
        box(metal, [0.55, -0.12, 0.49], [0.08, 0.56, 0.08]);
        box(metal, [0, 0.43, 0.12], [0.54, 0.13, 0.14]);
        box(dark, [-0.29, 0.58, 0.12], [0.1, 0.34, 0.14]);
        box(dark, [0.29, 0.58, 0.12], [0.1, 0.34, 0.14]);
        box(metal, [0, 0.75, 0.12], [0.66, 0.11, 0.16]);
        box(pink, [0, -0.13, 0.51], [0.28, 0.24, 0.07]);
        box(white, [0, -0.13, 0.56], [0.12, 0.12, 0.045]);
      } else if (name === "assistant") {
        // A compact robot head built from separate solid parts, not a sphere.
        box(dark, [0, -0.02, 0], [1.18, 0.94, 0.72]);
        box(purple, [0, 0.02, 0.17], [1.02, 0.78, 0.68]);
        box(dark, [0, 0.02, 0.54], [0.88, 0.58, 0.1]);
        const earL = cylinder(blue, [-0.68, 0.02, 0.02], 0.14, 0.14, 0.28);
        earL.rotation.z = Math.PI / 2;
        const earR = cylinder(blue, [0.68, 0.02, 0.02], 0.14, 0.14, 0.28);
        earR.rotation.z = Math.PI / 2;
        sphere(glow, [-0.23, 0.12, 0.62], [0.13, 0.15, 0.08]);
        sphere(glow, [0.23, 0.12, 0.62], [0.13, 0.15, 0.08]);
        box(metal, [0, -0.22, 0.61], [0.34, 0.07, 0.06]);
        cylinder(metal, [0, 0.62, 0], 0.035, 0.035, 0.3);
        sphere(glow, [0, 0.79, 0], [0.13, 0.13, 0.13]);
      } else {
        // A dimensional digital wallet with a card peeking from the top and a metallic clasp.
        box(dark, [0, -0.1, 0], [1.35, 0.9, 0.66]);
        box(blue, [0, -0.08, 0.2], [1.24, 0.78, 0.62]);
        box(purple, [0.05, 0.3, 0.42], [1.05, 0.2, 0.08]);
        box(metal, [0.12, -0.18, 0.56], [0.9, 0.36, 0.12]);
        box(blue, [0.12, -0.18, 0.64], [0.82, 0.28, 0.08]);
        const clasp = cylinder(pink, [0.5, -0.08, 0.72], 0.12, 0.12, 0.12);
        clasp.rotation.x = Math.PI / 2;
        sphere(white, [0.5, -0.08, 0.79], [0.055, 0.055, 0.035]);
      }

      const render = () => { if (!disposed && renderer && scene) renderer.render(scene, camera); };
      const animate = () => {
        if (disposed || !renderer) return;
        if (animatedPart && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) animatedPart.rotation.y += 0.0035;
        render();
        if (document.visibilityState === "visible") frame = window.requestAnimationFrame(animate);
      };
      onVisibility = () => {
        window.cancelAnimationFrame(frame);
        if (document.visibilityState === "visible") frame = window.requestAnimationFrame(animate);
        else render();
      };
      document.addEventListener("visibilitychange", onVisibility);
      render();
      resizeObserver = new ResizeObserver(() => {
        if (!renderer || !canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();
        const size = Math.max(52, Math.round(Math.min(rect.width, rect.height)));
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
        renderer.setSize(size, size, false);
        camera.aspect = 1;
        camera.updateProjectionMatrix();
        render();
      });
      resizeObserver.observe(canvas);
    }).catch(() => {
      if (canvasRef.current) canvasRef.current.dataset.fallback = "true";
    });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      if (onVisibility) document.removeEventListener("visibilitychange", onVisibility);
      resizeObserver?.disconnect();
      scene?.traverse((object) => {
        const mesh = object as import("three").Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        materials.forEach((material) => material.dispose());
      });
      renderer?.dispose();
    };
  }, [name]);

  return <span className="menu-3d-icon" aria-hidden="true"><canvas ref={canvasRef} width={120} height={120} /></span>;
}
