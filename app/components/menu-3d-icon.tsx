"use client";

import { Component, Suspense, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { Shape } from "three";

export type IconName =
  | "home" | "search" | "production" | "assistant" | "account" | "wallet"
  | "messages" | "notifications" | "settings" | "help" | "logout"
  | "star" | "fire" | "chart" | "briefcase" | "cart";

type WebGLErrorBoundaryProps = { fallback: ReactNode; children: ReactNode };
type WebGLErrorBoundaryState = { hasError: boolean };

// A failed WebGL context must never take down the entire application page.
// Browsers with disabled, unavailable, or exhausted GPU contexts use the glyph fallback.
class WebGLErrorBoundary extends Component<WebGLErrorBoundaryProps, WebGLErrorBoundaryState> {
  state: WebGLErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): WebGLErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

const starShape = new Shape();
for (let i = 0; i < 10; i += 1) {
  const angle = -Math.PI / 2 + (i * Math.PI) / 5;
  const radius = i % 2 === 0 ? 0.58 : 0.25;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius;
  if (i === 0) starShape.moveTo(x, y);
  else starShape.lineTo(x, y);
}
starShape.closePath();

function IconModel({ name }: { name: IconName }) {
  return (
    <group rotation={[-0.12, -0.28, 0]}>
      <ambientLight intensity={1.35} />
      <directionalLight position={[-3, 4, 5]} intensity={3.1} />
      <pointLight position={[2, 1, 2]} color="#FFB1C2" intensity={2.6} />
      <pointLight position={[-2, -1, 1]} color="#CCBEFF" intensity={2.2} />

      {name === "star" && (
        <mesh position={[0, 0, 0]}>
          <extrudeGeometry args={[starShape, { depth: 0.2, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.045, bevelThickness: 0.05 }]} />
          <meshStandardMaterial color="#FBBF24" metalness={0.78} roughness={0.2} />
        </mesh>
      )}

      {name === "fire" && (
        <group>
          <mesh position={[0, -0.08, 0]}><coneGeometry args={[0.48, 1.15, 7]} /><meshStandardMaterial color="#FB7185" metalness={0.35} roughness={0.24} /></mesh>
          <mesh position={[0, -0.18, 0.2]}><coneGeometry args={[0.29, 0.78, 7]} /><meshStandardMaterial color="#FFB1C2" emissive="#9a3a12" emissiveIntensity={0.22} /></mesh>
          <mesh position={[0.03, -0.32, 0.32]}><coneGeometry args={[0.14, 0.42, 7]} /><meshStandardMaterial color="#FFF2C7" /></mesh>
        </group>
      )}

      {(name === "wallet") && (
        <group>
          <mesh position={[0, -0.06, 0]}><boxGeometry args={[1.28, 0.78, 0.72]} /><meshStandardMaterial color="#C53C69" metalness={0.72} roughness={0.22} /></mesh>
          <mesh position={[0, 0.34, 0.02]}><boxGeometry args={[1.2, 0.18, 0.74]} /><meshStandardMaterial color="#E4B7F4" metalness={0.8} roughness={0.18} /></mesh>
          <mesh position={[0.36, -0.08, 0.42]}><boxGeometry args={[0.58, 0.34, 0.12]} /><meshStandardMaterial color="#886198" metalness={0.65} roughness={0.2} /></mesh>
          <mesh position={[0.34, -0.08, 0.5]}><cylinderGeometry args={[0.09, 0.09, 0.055, 32]} /><meshStandardMaterial color="#ffd36a" metalness={0.88} roughness={0.16} /></mesh>
          <mesh position={[-0.46, 0.48, 0.16]} rotation={[0, 0, -0.28]}><cylinderGeometry args={[0.22, 0.22, 0.12, 32]} /><meshStandardMaterial color="#FBBF24" metalness={0.9} roughness={0.16} /></mesh>
        </group>
      )}

      {(name === "chart") && (
        <group>
          <mesh position={[-0.38, -0.24, 0]}><boxGeometry args={[0.24, 0.58, 0.28]} /><meshStandardMaterial color="#34D399" metalness={0.7} roughness={0.2} /></mesh>
          <mesh position={[0, -0.08, 0]}><boxGeometry args={[0.24, 0.9, 0.28]} /><meshStandardMaterial color="#C53C69" metalness={0.7} roughness={0.2} /></mesh>
          <mesh position={[0.38, 0.12, 0]}><boxGeometry args={[0.24, 1.3, 0.28]} /><meshStandardMaterial color="#E4B7F4" metalness={0.7} roughness={0.2} /></mesh>
          <mesh position={[0.02, 0.53, 0.2]} rotation={[0, 0, -0.42]}><cylinderGeometry args={[0.045, 0.045, 0.82, 16]} /><meshStandardMaterial color="#fff0a6" metalness={0.7} /></mesh>
        </group>
      )}

      {(name === "briefcase" || name === "production") && (
        <group>
          <mesh position={[0, -0.1, 0]}><boxGeometry args={[1.28, 0.82, 0.7]} /><meshStandardMaterial color="#C53C69" metalness={0.68} roughness={0.22} /></mesh>
          <mesh position={[0, 0.43, 0]}><boxGeometry args={[0.52, 0.16, 0.18]} /><meshStandardMaterial color="#E4B7F4" metalness={0.8} /></mesh>
          <mesh position={[0, 0.55, 0]}><boxGeometry args={[0.18, 0.22, 0.16]} /><meshStandardMaterial color="#8f5bff" metalness={0.72} /></mesh>
          <mesh position={[0, -0.06, 0.37]}><boxGeometry args={[0.2, 0.22, 0.08]} /><meshStandardMaterial color="#ffd36a" metalness={0.85} /></mesh>
        </group>
      )}

      {name === "cart" && (
        <group>
          <mesh position={[0, 0.08, 0]}><boxGeometry args={[1.05, 0.55, 0.42]} /><meshStandardMaterial color="#2DD4BF" metalness={0.72} roughness={0.2} /></mesh>
          <mesh position={[0, 0.4, 0]}><boxGeometry args={[1.14, 0.1, 0.5]} /><meshStandardMaterial color="#FFB1C2" metalness={0.82} /></mesh>
          <mesh position={[-0.35, -0.38, 0.08]}><cylinderGeometry args={[0.14, 0.14, 0.16, 24]} /><meshStandardMaterial color="#ffc85c" metalness={0.9} /></mesh>
          <mesh position={[0.38, -0.38, 0.08]}><cylinderGeometry args={[0.14, 0.14, 0.16, 24]} /><meshStandardMaterial color="#ffc85c" metalness={0.9} /></mesh>
          <mesh position={[-0.66, 0.27, 0]} rotation={[0, 0, -0.24]}><cylinderGeometry args={[0.045, 0.045, 0.7, 16]} /><meshStandardMaterial color="#b8eaff" metalness={0.85} /></mesh>
        </group>
      )}

      {name === "home" && (
        <group>
          <mesh position={[0, -0.16, 0]}><boxGeometry args={[1.05, 0.78, 0.78]} /><meshStandardMaterial color="#C53C69" metalness={0.62} roughness={0.24} /></mesh>
          <mesh position={[0, 0.36, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.82, 0.62, 4]} /><meshStandardMaterial color="#E4B7F4" metalness={0.68} roughness={0.2} /></mesh>
          <mesh position={[0, -0.3, 0.42]}><boxGeometry args={[0.22, 0.42, 0.08]} /><meshStandardMaterial color="#342469" /></mesh>
        </group>
      )}

      {name === "search" && (
        <group>
          <mesh position={[-0.12, 0.14, 0]}><torusGeometry args={[0.36, 0.095, 18, 40]} /><meshStandardMaterial color="#CCBEFF" metalness={0.85} roughness={0.18} /></mesh>
          <mesh position={[0.38, -0.38, 0]} rotation={[0, 0, -Math.PI / 4]}><cylinderGeometry args={[0.085, 0.105, 0.68, 24]} /><meshStandardMaterial color="#E4B7F4" metalness={0.72} /></mesh>
        </group>
      )}

      {name === "assistant" && (
        <group>
          <mesh position={[0, 0, 0]}><sphereGeometry args={[0.58, 28, 22]} /><meshStandardMaterial color="#8d5cff" metalness={0.55} roughness={0.22} /></mesh>
          <mesh position={[0, -0.04, 0.42]}><boxGeometry args={[0.72, 0.4, 0.14]} /><meshStandardMaterial color="#342469" /></mesh>
          <mesh position={[-0.19, -0.02, 0.51]}><sphereGeometry args={[0.09, 20, 16]} /><meshStandardMaterial color="#FFB1C2" emissive="#C53C69" emissiveIntensity={0.5} /></mesh>
          <mesh position={[0.19, -0.02, 0.51]}><sphereGeometry args={[0.09, 20, 16]} /><meshStandardMaterial color="#FFB1C2" emissive="#C53C69" emissiveIntensity={0.5} /></mesh>
          <mesh position={[0, 0.72, 0]}><cylinderGeometry args={[0.035, 0.035, 0.25, 16]} /><meshStandardMaterial color="#CCBEFF" /></mesh>
          <mesh position={[0, 0.86, 0]}><sphereGeometry args={[0.1, 20, 16]} /><meshStandardMaterial color="#FFB1C2" metalness={0.6} /></mesh>
        </group>
      )}

      {name === "account" && (
        <group>
          <mesh position={[0, 0.34, 0]}><sphereGeometry args={[0.3, 28, 22]} /><meshStandardMaterial color="#E4B7F4" metalness={0.62} /></mesh>
          <mesh position={[0, -0.38, 0]}><sphereGeometry args={[0.58, 28, 22]} /><meshStandardMaterial color="#886198" metalness={0.65} /></mesh>
        </group>
      )}

      {name === "messages" && (
        <group>
          <mesh><boxGeometry args={[1.24, 0.82, 0.22]} /><meshStandardMaterial color="#C53C69" metalness={0.72} roughness={0.2} /></mesh>
          <mesh position={[0, 0.08, 0.15]} rotation={[0, 0, Math.PI]}><coneGeometry args={[0.72, 0.5, 4]} /><meshStandardMaterial color="#a9efff" metalness={0.75} /></mesh>
        </group>
      )}

      {name === "notifications" && (
        <group>
          <mesh position={[0, 0.08, 0]}><sphereGeometry args={[0.43, 28, 22]} /><meshStandardMaterial color="#C53C69" metalness={0.65} /></mesh>
          <mesh position={[0, -0.35, 0]}><cylinderGeometry args={[0.48, 0.6, 0.2, 28]} /><meshStandardMaterial color="#E4B7F4" metalness={0.8} /></mesh>
          <mesh position={[0, -0.62, 0.04]}><sphereGeometry args={[0.14, 20, 16]} /><meshStandardMaterial color="#FBBF24" metalness={0.82} /></mesh>
        </group>
      )}

      {name === "settings" && (
        <group>
          <mesh><cylinderGeometry args={[0.4, 0.4, 0.24, 32]} /><meshStandardMaterial color="#C53C69" metalness={0.78} roughness={0.2} /></mesh>
          {Array.from({ length: 8 }, (_, index) => {
            const angle = (Math.PI * 2 * index) / 8;
            return <mesh key={index} position={[Math.cos(angle) * 0.55, Math.sin(angle) * 0.55, 0]} rotation={[0, 0, angle]}><boxGeometry args={[0.22, 0.22, 0.2]} /><meshStandardMaterial color="#a9efff" metalness={0.8} /></mesh>;
          })}
          <mesh position={[0, 0, 0.18]}><torusGeometry args={[0.22, 0.08, 14, 32]} /><meshStandardMaterial color="#E4B7F4" metalness={0.75} /></mesh>
        </group>
      )}

      {name === "help" && (
        <group>
          <mesh><sphereGeometry args={[0.58, 28, 22]} /><meshStandardMaterial color="#C53C69" metalness={0.68} /></mesh>
          <mesh position={[0, 0.08, 0.47]}><torusGeometry args={[0.19, 0.075, 14, 28, Math.PI * 1.55]} /><meshStandardMaterial color="#fff" metalness={0.3} /></mesh>
          <mesh position={[0.02, -0.36, 0.48]}><sphereGeometry args={[0.07, 16, 12]} /><meshStandardMaterial color="#FFB1C2" /></mesh>
        </group>
      )}

      {name === "logout" && (
        <group>
          <mesh position={[-0.28, 0, 0]}><boxGeometry args={[0.68, 1.2, 0.2]} /><meshStandardMaterial color="#C53C69" metalness={0.7} /></mesh>
          <mesh position={[0.3, 0, 0.1]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.07, 0.07, 0.8, 18]} /><meshStandardMaterial color="#a9efff" metalness={0.8} /></mesh>
          <mesh position={[0.72, 0, 0.1]} rotation={[0, 0, -Math.PI / 2]}><coneGeometry args={[0.18, 0.35, 4]} /><meshStandardMaterial color="#E4B7F4" metalness={0.7} /></mesh>
        </group>
      )}
    </group>
  );
}

export default function Menu3DIcon({ name }: { name: IconName }) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [useFallback, setUseFallback] = useState(false);

  const fallbackGlyphs: Record<IconName, string> = {
    home: "⌂", search: "⌕", production: "▣", assistant: "✧", account: "●", wallet: "▰",
    messages: "▱", notifications: "♢", settings: "⚙", help: "?", logout: "↗",
    star: "✦", fire: "♨", chart: "▥", briefcase: "▣", cart: "🛒"
  };

  useEffect(() => {
    // Android WebViews can lose their limited WebGL context while rendering
    // multiple menu canvases. Prefer deterministic CSS glyphs on Android;
    // desktop browsers retain the full 3D icons.
    const isAndroid = /Android/i.test(window.navigator.userAgent);
    if (isAndroid) {
      setUseFallback(true);
      return;
    }

    const element = containerRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(Boolean(entry?.isIntersecting));
    }, { rootMargin: "24px", threshold: 0.01 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fallback = <span className={`menu-3d-fallback menu-3d-fallback-${name}`}>{fallbackGlyphs[name]}</span>;

  return (
    <span ref={containerRef} className="menu-3d-icon" aria-hidden="true">
      {useFallback ? fallback : visible && (
        <WebGLErrorBoundary fallback={fallback}>
          <Canvas
            camera={{ position: [0, 0, 4.1], fov: 36 }}
            dpr={[1, 1.25]}
            frameloop="demand"
            gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
            fallback={fallback}
          >
            <Suspense fallback={null}>
              <IconModel name={name} />
            </Suspense>
          </Canvas>
        </WebGLErrorBoundary>
      )}
    </span>
  );
}
