"use client";

import { Canvas } from "@react-three/fiber";

function Wallet() {
  return (
    <group rotation={[-0.18, 0.28, -0.12]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.25, 0.82, 0.28]} />
        <meshStandardMaterial color="#b97816" metalness={0.82} roughness={0.24} />
      </mesh>
      <mesh position={[0.18, -0.02, 0.2]} castShadow>
        <boxGeometry args={[0.82, 0.34, 0.12]} />
        <meshStandardMaterial color="#f4c34f" metalness={0.78} roughness={0.2} />
      </mesh>
      <mesh position={[0.48, -0.02, 0.28]}>
        <sphereGeometry args={[0.07, 20, 20]} />
        <meshStandardMaterial color="#fff0a6" metalness={0.9} />
      </mesh>
      {[[-0.3, 0.54, 0.2], [0.02, 0.62, 0.22], [0.34, 0.52, 0.24]].map((p, i) => (
        <mesh key={i} position={p as [number, number, number]} rotation={[Math.PI / 2, 0.15, 0.2]} castShadow>
          <cylinderGeometry args={[0.19, 0.19, 0.09, 32]} />
          <meshStandardMaterial color={i === 1 ? "#ffe78a" : "#d99a27"} metalness={0.95} roughness={0.16} />
        </mesh>
      ))}
      <mesh position={[-0.58, 0.55, 0.3]} scale={0.18}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#fff5b8" emissive="#ffcb55" emissiveIntensity={0.35} metalness={0.7} />
      </mesh>
    </group>
  );
}

function Handbag() {
  return (
    <group rotation={[0.08, -0.28, 0.08]}>
      <mesh castShadow>
        <boxGeometry args={[0.92, 0.78, 0.38]} />
        <meshStandardMaterial color="#d83f91" metalness={0.42} roughness={0.26} />
      </mesh>
      <mesh position={[0, 0.47, 0.02]} rotation={[0, 0, 0]}>
        <torusGeometry args={[0.29, 0.065, 14, 36, Math.PI]} />
        <meshStandardMaterial color="#ffd27b" metalness={0.88} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.05, 0.22]}>
        <boxGeometry args={[0.24, 0.17, 0.045]} />
        <meshStandardMaterial color="#ffd27b" metalness={0.9} roughness={0.18} />
      </mesh>
    </group>
  );
}

function ShoppingCart() {
  return (
    <group rotation={[0.12, -0.25, -0.08]}>
      <mesh position={[0, 0.02, 0]} castShadow>
        <boxGeometry args={[1.02, 0.48, 0.42]} />
        <meshStandardMaterial color="#52d9e8" metalness={0.72} roughness={0.22} wireframe />
      </mesh>
      <mesh position={[-0.55, 0.38, 0]} rotation={[0, 0, -0.38]}>
        <boxGeometry args={[0.75, 0.075, 0.075]} />
        <meshStandardMaterial color="#b9d8ff" metalness={0.85} />
      </mesh>
      <mesh position={[0.05, -0.34, 0]}>
        <boxGeometry args={[0.78, 0.07, 0.08]} />
        <meshStandardMaterial color="#a9c7ff" metalness={0.85} />
      </mesh>
      {[-0.32, 0.34].map((x) => (
        <mesh key={x} position={[x, -0.48, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.14, 0.14, 0.12, 24]} />
          <meshStandardMaterial color="#f4bd59" metalness={0.88} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

function Gear() {
  return (
    <group rotation={[0.25, 0.25, 0.12]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.48, 0.48, 0.2, 48]} />
        <meshStandardMaterial color="#8e78ff" metalness={0.82} roughness={0.22} />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} position={[Math.cos(i * Math.PI / 5) * 0.52, Math.sin(i * Math.PI / 5) * 0.52, 0]} rotation={[0, 0, i * Math.PI / 5]}>
          <boxGeometry args={[0.22, 0.2, 0.24]} />
          <meshStandardMaterial color="#b9a6ff" metalness={0.8} roughness={0.2} />
        </mesh>
      ))}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.19, 0.19, 0.24, 32]} />
        <meshStandardMaterial color="#27366d" metalness={0.75} roughness={0.2} />
      </mesh>
    </group>
  );
}

function MessageBubble() {
  return (
    <group rotation={[0.08, -0.22, -0.08]}>
      <mesh castShadow>
        <boxGeometry args={[1.1, 0.72, 0.28]} />
        <meshStandardMaterial color="#20cbb5" metalness={0.55} roughness={0.22} />
      </mesh>
      <mesh position={[-0.34, -0.43, 0.02]} rotation={[0, 0, -0.38]}>
        <coneGeometry args={[0.23, 0.35, 3]} />
        <meshStandardMaterial color="#20cbb5" metalness={0.55} roughness={0.22} />
      </mesh>
      {[-0.28, 0, 0.28].map((x) => (
        <mesh key={x} position={[x, 0.02, 0.17]}>
          <sphereGeometry args={[0.055, 16, 16]} />
          <meshStandardMaterial color="#eaffff" emissive="#8ffff0" emissiveIntensity={0.25} />
        </mesh>
      ))}
    </group>
  );
}

function Bell() {
  return (
    <group rotation={[0.08, -0.25, -0.08]}>
      <mesh position={[0, 0.05, 0]} scale={[0.58, 0.64, 0.38]} castShadow>
        <sphereGeometry args={[0.72, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.72]} />
        <meshStandardMaterial color="#ffbd54" metalness={0.84} roughness={0.2} />
      </mesh>
      <mesh position={[0, -0.37, 0]}>
        <cylinderGeometry args={[0.48, 0.48, 0.12, 32]} />
        <meshStandardMaterial color="#ffe39a" metalness={0.9} roughness={0.16} />
      </mesh>
      <mesh position={[0, -0.55, 0]}>
        <sphereGeometry args={[0.13, 20, 20]} />
        <meshStandardMaterial color="#d98b27" metalness={0.88} roughness={0.18} />
      </mesh>
    </group>
  );
}

export default function Dashboard3DIcons() {
  return (
    <section className="dashboard-3d-icons" aria-label="نمادهای سه‌بعدی بخش‌های برنامه">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 12], fov: 35 }}
        gl={{ alpha: true, antialias: true }}
        style={{ width: "100%", height: "118px" }}
      >
        <ambientLight intensity={1.35} />
        <directionalLight position={[-4, 6, 8]} intensity={2.2} />
        <pointLight position={[5, -3, 5]} intensity={1.2} color="#7bdfff" />
        <group position={[3.35, 0.15, 0]} scale={0.78}><Wallet /></group>
        <group position={[2.02, 0.15, 0]} scale={0.78}><Handbag /></group>
        <group position={[0.68, 0.15, 0]} scale={0.78}><ShoppingCart /></group>
        <group position={[-0.68, 0.15, 0]} scale={0.78}><Gear /></group>
        <group position={[-2.02, 0.15, 0]} scale={0.78}><MessageBubble /></group>
        <group position={[-3.35, 0.15, 0]} scale={0.78}><Bell /></group>
      </Canvas>
      <div className="dashboard-3d-icon-labels" dir="rtl">
        <span>کیف پول</span><span>فرصت‌ها</span><span>مارکت</span><span>تنظیمات</span><span>پیام‌ها</span><span>اعلان‌ها</span>
      </div>
    </section>
  );
}
