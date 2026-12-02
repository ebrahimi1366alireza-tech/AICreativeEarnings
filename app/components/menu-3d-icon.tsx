"use client";

import { useEffect, useRef } from "react";
import type { BufferGeometry, Material } from "three";

type IconName = "home" | "search" | "production" | "assistant" | "account";

export default function Menu3DIcon({ name }: { name: IconName }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let disposed = false;
    let renderer: import("three").WebGLRenderer | undefined;
    let frame = 0;
    let resizeObserver: ResizeObserver | undefined;
    let scene: import("three").Scene | undefined;
    let onVisibility: (() => void) | undefined;

    void import("three").then((THREE) => {
      if (disposed || !canvasRef.current) return;

      const canvas = canvasRef.current;
      scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
      camera.position.set(0, 0, 4.4);

      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      const initialSize = Math.max(52, Math.round(Math.min(canvas.clientWidth || 68, canvas.clientHeight || 68)));
      renderer.setSize(initialSize, initialSize, false);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;

      scene.add(new THREE.AmbientLight(0xffffff, 1.45));
      const key = new THREE.DirectionalLight(0xffffff, 3.2);
      key.position.set(-2.5, 3.5, 5);
      scene.add(key);
      const cyan = new THREE.PointLight(0x31eaff, 3.5, 9);
      cyan.position.set(2, 1, 2);
      scene.add(cyan);
      const violet = new THREE.PointLight(0x9b65ff, 3, 8);
      violet.position.set(-2, -1.5, 1);
      scene.add(violet);

      const group = new THREE.Group();
      scene.add(group);
      const metal = new THREE.MeshStandardMaterial({ color: 0x72eaff, metalness: 0.82, roughness: 0.2 });
      const blue = new THREE.MeshStandardMaterial({ color: 0x347dff, metalness: 0.72, roughness: 0.23 });
      const purple = new THREE.MeshStandardMaterial({ color: 0x9562ff, metalness: 0.7, roughness: 0.22 });
      const pink = new THREE.MeshStandardMaterial({ color: 0xff79c8, metalness: 0.62, roughness: 0.24 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x172b55, metalness: 0.72, roughness: 0.25 });
      const white = new THREE.MeshStandardMaterial({ color: 0xe9fbff, metalness: 0.42, roughness: 0.18 });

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

      if (name === "home") {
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
      } else {
        sphere(metal, [0, 0.38, 0.08], [0.52, 0.56, 0.48]);
        sphere(purple, [0, -0.36, -0.02], [0.94, 0.62, 0.55]);
        sphere(white, [-0.18, 0.4, 0.49], [0.075, 0.075, 0.04]);
        sphere(white, [0.18, 0.4, 0.49], [0.075, 0.075, 0.04]);
      }

      group.rotation.x = -0.12;
      group.rotation.y = -0.28;
      const render = () => { if (!disposed && renderer) renderer.render(scene!, camera); };
      const animate = () => {
        if (disposed || !renderer) return;
        group.rotation.y += 0.004;
        group.rotation.x = -0.12 + Math.sin(performance.now() * 0.0008) * 0.025;
        render();
        if (document.visibilityState === "visible") frame = window.requestAnimationFrame(animate);
      };
      onVisibility = () => {
        window.cancelAnimationFrame(frame);
        if (document.visibilityState === "visible") frame = window.requestAnimationFrame(animate);
        else render();
      };
      document.addEventListener("visibilitychange", onVisibility);
      if (document.visibilityState === "visible") frame = window.requestAnimationFrame(animate);
      else render();

      resizeObserver = new ResizeObserver(() => {
        if (!renderer || !canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();
        const size = Math.max(52, Math.round(Math.min(rect.width, rect.height)));
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(size, size, false);
        camera.aspect = 1;
        camera.updateProjectionMatrix();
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

  return <span className="menu-3d-icon" aria-hidden="true"><canvas ref={canvasRef} width={68} height={68} /></span>;
}
