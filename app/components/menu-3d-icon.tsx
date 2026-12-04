"use client";

import { useEffect, useRef } from "react";
import type { BufferGeometry, Material } from "three";

type IconName = "home" | "search" | "production" | "assistant" | "account" | "wallet" | "messages" | "notifications" | "settings" | "help" | "logout";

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
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const clear = () => ctx.clearRect(0, 0, 68, 68);
  const gradient = (x1: number, y1: number, x2: number, y2: number, stops: [number, string][]) => {
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    stops.forEach(([at, color]) => g.addColorStop(at, color));
    return g;
  };
  const rounded = (x: number, y: number, w: number, h: number, r: number, fill: CanvasGradient | string) => {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
  };
  const sphere = (x: number, y: number, radius: number, colors: [number, string][]) => {
    const g = ctx.createRadialGradient(x - radius * .38, y - radius * .48, 1, x, y, radius * 1.2);
    colors.forEach(([at, color]) => g.addColorStop(at, color));
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1.3; ctx.stroke();
  };
  const face = gradient(10, 8, 58, 60, [[0,"#e9ffff"],[.2,"#72eaff"],[.58,"#347dff"],[1,"#6542c9"]]);
  const violet = gradient(12, 8, 58, 60, [[0,"#f0c4ff"],[.35,"#b17bff"],[1,"#5535bd"]]);
  const gold = gradient(12, 8, 56, 60, [[0,"#fff3ad"],[.35,"#ffc84a"],[1,"#d97816"]]);
  ctx.save();
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.shadowColor = "rgba(20,220,255,.5)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  if (name === "home") {
    ctx.beginPath(); ctx.moveTo(9,31); ctx.lineTo(34,9); ctx.lineTo(59,31); ctx.lineTo(54,36); ctx.lineTo(34,19); ctx.lineTo(14,36); ctx.closePath(); ctx.fillStyle = violet; ctx.fill();
    rounded(16,29,36,29,6,face); rounded(29,39,11,19,2,"#17315f");
    rounded(20,35,7,8,2,"#c7fbff"); rounded(42,35,7,8,2,"#c7fbff");
  } else if (name === "search") {
    ctx.beginPath(); ctx.arc(28,27,15,0,Math.PI*2); ctx.lineWidth=7; ctx.strokeStyle=face; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(39,39); ctx.lineTo(56,56); ctx.lineWidth=9; ctx.strokeStyle=violet; ctx.stroke();
    ctx.beginPath(); ctx.arc(23,21,5,0,Math.PI*2); ctx.fillStyle="rgba(255,255,255,.75)"; ctx.fill();
  } else if (name === "production") {
    rounded(11,22,46,35,7,face); rounded(9,17,50,12,5,gold);
    rounded(28,28,13,10,3,violet); rounded(30,30,9,6,2,"#e9ffff");
    ctx.beginPath(); ctx.arc(34,17,8,Math.PI,0); ctx.lineWidth=5; ctx.strokeStyle=violet; ctx.stroke();
  } else if (name === "assistant") {
    rounded(13,20,42,37,12,violet); sphere(14,36,7,[[0,"#fff"],[.3,"#7cecff"],[1,"#2366c9"]]); sphere(54,36,7,[[0,"#fff"],[.3,"#7cecff"],[1,"#2366c9"]]);
    rounded(21,31,26,16,6,"#162a58"); sphere(28,38,3,[[0,"#fff"],[1,"#42e8ff"]]); sphere(40,38,3,[[0,"#fff"],[1,"#42e8ff"]]);
    ctx.beginPath(); ctx.moveTo(34,20); ctx.lineTo(34,12); ctx.lineWidth=4; ctx.strokeStyle=gold; ctx.stroke(); sphere(34,10,4,[[0,"#fff"],[.4,"#ff8fd1"],[1,"#a33ca5"]]);
  } else if (name === "account") {
    sphere(34,23,12,[[0,"#fff"],[.3,"#9ceeff"],[1,"#3774db"]]);
    ctx.beginPath(); ctx.moveTo(12,58); ctx.quadraticCurveTo(13,37,34,37); ctx.quadraticCurveTo(55,37,56,58); ctx.closePath(); ctx.fillStyle=violet; ctx.fill(); ctx.strokeStyle="rgba(255,255,255,.6)"; ctx.stroke();
  } else if (name === "wallet") {
    rounded(9,18,50,39,8,face); rounded(27,29,32,19,5,violet); rounded(37,34,17,10,4,gold); sphere(42,39,2.5,[[0,"#fff"],[1,"#e3a42d"]]);
    rounded(14,14,38,8,4,"rgba(255,255,255,.7)");
  } else if (name === "messages") {
    rounded(9,17,50,37,7,face);
    ctx.beginPath(); ctx.moveTo(11,22); ctx.lineTo(34,40); ctx.lineTo(57,22); ctx.lineWidth=5; ctx.strokeStyle=violet; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12,51); ctx.lineTo(27,37); ctx.moveTo(56,51); ctx.lineTo(41,37); ctx.lineWidth=4; ctx.strokeStyle="#e9ffff"; ctx.stroke();
  } else if (name === "notifications") {
    ctx.beginPath(); ctx.moveTo(17,47); ctx.quadraticCurveTo(23,40,22,27); ctx.quadraticCurveTo(23,13,34,13); ctx.quadraticCurveTo(46,13,46,27); ctx.quadraticCurveTo(45,40,51,47); ctx.closePath(); ctx.fillStyle=gold; ctx.fill(); ctx.strokeStyle="rgba(255,255,255,.75)"; ctx.lineWidth=2; ctx.stroke();
    rounded(14,46,40,7,4,violet); sphere(34,57,5,[[0,"#fff"],[1,"#ed78c8"]]); sphere(34,9,3,[[0,"#fff"],[1,"#50eaff"]]);
  } else if (name === "settings") {
    ctx.save(); ctx.translate(34,34); ctx.beginPath();
    for(let i=0;i<16;i++){const a=i*Math.PI/8,r=i%2===0?24:18;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}
    ctx.closePath(); ctx.fillStyle=face; ctx.fill(); ctx.strokeStyle="rgba(255,255,255,.65)"; ctx.lineWidth=2; ctx.stroke(); ctx.beginPath(); ctx.arc(0,0,9,0,Math.PI*2); ctx.fillStyle=violet; ctx.fill(); ctx.restore();
  } else if (name === "help") {
    sphere(34,34,24,[[0,"#fff"],[.2,"#8cecff"],[.6,"#397df0"],[1,"#4a319e"]]);
    ctx.shadowBlur=0; ctx.fillStyle="#fff"; ctx.font="bold 34px sans-serif"; ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText("?",34,35);
  } else if (name === "logout") {
    rounded(10,11,29,47,5,face); rounded(17,17,16,35,2,"#142d59");
    ctx.beginPath(); ctx.moveTo(29,34); ctx.lineTo(55,34); ctx.moveTo(45,24); ctx.lineTo(56,34); ctx.lineTo(45,44); ctx.lineWidth=6; ctx.strokeStyle=gold; ctx.stroke();
  }
  ctx.restore();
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
      // Some mobile browsers and restricted preview environments expose the
      // WebGL API but cannot create a GPU context. Detect that before Three.js
      // logs a renderer error; the dimensional 2D canvas fallback is reliable.
      const probe = document.createElement("canvas");
      const webgl = probe.getContext("webgl2") || probe.getContext("webgl");
      if (!webgl) {
        canvas.dataset.fallback = "true";
        drawFallback(canvas, name);
        initializing = false;
        return;
      }
      webgl.getExtension("WEBGL_lose_context")?.loseContext();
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
      } else if (name === "wallet") {
        add(new THREE.BoxGeometry(1.3, 0.82, 0.82), blue, [0, -0.06, 0]);
        add(new THREE.BoxGeometry(1.22, 0.2, 0.78), metal, [0, 0.36, 0.03]);
        add(new THREE.BoxGeometry(0.64, 0.4, 0.14), purple, [0.38, -0.05, 0.46]);
        sphere(white, [0.34, -0.05, 0.55], [0.07, 0.07, 0.045]);
        add(new THREE.BoxGeometry(0.18, 0.12, 0.12), pink, [-0.42, 0.48, 0.12]);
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
