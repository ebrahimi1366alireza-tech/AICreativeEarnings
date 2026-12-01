"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";

function Wallet() {
  return <group scale={1.12}>
    <mesh castShadow><boxGeometry args={[0.9,0.62,0.22]}/><meshStandardMaterial color="#d99b28" metalness={0.72} roughness={0.24}/></mesh>
    <mesh position={[0,0.08,0.14]} castShadow><boxGeometry args={[0.94,0.32,0.12]}/><meshStandardMaterial color="#f1bd4e" metalness={0.68} roughness={0.2}/></mesh>
    <mesh position={[0.27,0.04,0.22]}><cylinderGeometry args={[0.105,0.105,0.08,32]}/><meshStandardMaterial color="#fff0b5" metalness={0.8} roughness={0.18}/></mesh>
    <mesh position={[-0.16,0.5,0.03]} rotation={[0.18,0.1,-0.22]}><cylinderGeometry args={[0.19,0.19,0.055,32]}/><meshStandardMaterial color="#f6c85f" metalness={0.82} roughness={0.18}/></mesh>
    <mesh position={[0.14,0.68,-0.02]} rotation={[0.1,0.2,0.28]}><cylinderGeometry args={[0.14,0.14,0.05,32]}/><meshStandardMaterial color="#fff0ad" metalness={0.85} roughness={0.16}/></mesh>
    <mesh position={[-0.4,0.82,-0.1]}><octahedronGeometry args={[0.11]}/><meshStandardMaterial color="#ffe68a" emissive="#9b6818" emissiveIntensity={0.25} metalness={0.7}/></mesh>
  </group>;
}
function OpportunityBag() {
  return <group scale={0.72}>
    <mesh position={[0,-0.08,0]} castShadow><boxGeometry args={[0.58,0.62,0.3]}/><meshStandardMaterial color="#9868e9" metalness={0.42} roughness={0.28}/></mesh>
    <mesh position={[0,0.34,-0.02]} rotation={[0,0,Math.PI/2]}><torusGeometry args={[0.19,0.055,12,32,Math.PI]}/><meshStandardMaterial color="#d6bdff" metalness={0.68}/></mesh>
    <mesh position={[0,-0.02,0.17]}><boxGeometry args={[0.2,0.16,0.035]}/><meshStandardMaterial color="#f2d6ff" metalness={0.72}/></mesh>
  </group>;
}
function ShoppingCart() {
  return <group scale={0.68} rotation={[0.08,-0.18,-0.08]}>
    <mesh position={[0,0.08,0]} rotation={[0,0,-0.12]} castShadow><boxGeometry args={[0.72,0.42,0.34]}/><meshStandardMaterial color="#42c9c1" metalness={0.55} roughness={0.24}/></mesh>
    <mesh position={[-0.45,0.31,0]} rotation={[0,0,-0.25]}><boxGeometry args={[0.09,0.7,0.09]}/><meshStandardMaterial color="#d7e9f4" metalness={0.8}/></mesh>
    <mesh position={[0.05,-0.25,0.2]}><torusGeometry args={[0.13,0.055,12,28]}/><meshStandardMaterial color="#dce9f5" metalness={0.85}/></mesh>
    <mesh position={[0.48,-0.25,0.2]}><torusGeometry args={[0.13,0.055,12,28]}/><meshStandardMaterial color="#dce9f5" metalness={0.85}/></mesh>
  </group>;
}
function Gear() {
  return <group scale={0.68}>
    <mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[0.38,0.38,0.18,12]}/><meshStandardMaterial color="#f0a64d" metalness={0.78} roughness={0.22}/></mesh>
    {Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return <mesh key={i} position={[Math.cos(a)*0.4,Math.sin(a)*0.4,0]} rotation={[0,0,a]}><boxGeometry args={[0.18,0.17,0.2]}/><meshStandardMaterial color="#ffc46d" metalness={0.72}/></mesh>;})}
    <mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[0.16,0.16,0.22,32]}/><meshStandardMaterial color="#382d55" metalness={0.62}/></mesh>
  </group>;
}
function MessageBubble() {
  return <group scale={0.68}>
    <mesh><boxGeometry args={[0.68,0.48,0.2]}/><meshStandardMaterial color="#5b9ff2" metalness={0.48} roughness={0.25}/></mesh>
    <mesh position={[-0.19,-0.27,0.02]} rotation={[0,0,-0.48]}><coneGeometry args={[0.16,0.22,3]}/><meshStandardMaterial color="#5b9ff2" metalness={0.48}/></mesh>
    {[-0.18,0,0.18].map(x=><mesh key={x} position={[x,0.02,0.115]}><sphereGeometry args={[0.045,16,16]}/><meshStandardMaterial color="#e9f5ff" emissive="#a7d4ff" emissiveIntensity={0.25}/></mesh>)}
  </group>;
}
function Bell() {
  return <group scale={0.62}>
    <mesh position={[0,0.03,0]}><sphereGeometry args={[0.32,32,24,0,Math.PI*2,0,Math.PI*0.78]}/><meshStandardMaterial color="#f18db3" metalness={0.62} roughness={0.22}/></mesh>
    <mesh position={[0,-0.19,0]}><cylinderGeometry args={[0.31,0.31,0.08,32]}/><meshStandardMaterial color="#ffd0df" metalness={0.72}/></mesh>
    <mesh position={[0,-0.34,0]}><sphereGeometry args={[0.085,20,20]}/><meshStandardMaterial color="#ffca73" metalness={0.78}/></mesh>
    <mesh position={[0,0.37,0]}><sphereGeometry args={[0.075,20,20]}/><meshStandardMaterial color="#ffe1ec" metalness={0.75}/></mesh>
  </group>;
}
function SceneObjects() {
  const scene=useRef<Group>(null);
  useFrame((state,delta)=>{if(!scene.current)return;scene.current.rotation.y+=delta*0.075;scene.current.position.y=Math.sin(state.clock.elapsedTime*0.65)*0.035;});
  return <group ref={scene}>
    <group position={[-2.05,0.12,-0.2]} rotation={[0.1,0.28,-0.08]}><OpportunityBag/></group>
    <group position={[-1.12,-0.48,0.15]} rotation={[0.1,-0.2,0.08]}><ShoppingCart/></group>
    <group position={[0,-0.08,0.32]}><Wallet/></group>
    <group position={[1.22,0.24,-0.12]} rotation={[0.08,0.2,0.08]}><Gear/></group>
    <group position={[2.12,0.14,-0.12]} rotation={[0.05,-0.18,-0.1]}><MessageBubble/></group>
    <group position={[1.95,-0.72,0.1]} rotation={[0.05,0.18,0.1]}><Bell/></group>
  </group>;
}
export default function Dashboard3DScene() {
  return <div className="dashboard-3d-scene" role="img" aria-label="مدل‌های سه‌بعدی کیف پول، کیف فرصت‌ها، سبد خرید، تنظیمات، پیام‌ها و اعلان‌ها">
    <Canvas camera={{position:[0,0,8.4],fov:42}} dpr={[1,1.25]} gl={{alpha:true,antialias:true,powerPreference:"low-power"}} fallback={<div className="scene-fallback">نمای سه‌بعدی در این دستگاه پشتیبانی نمی‌شود</div>}>
      <ambientLight intensity={1.25}/>
      <directionalLight position={[3,5,5]} intensity={2.2}/>
      <pointLight position={[-4,1,3]} color="#8b5cf6" intensity={16} distance={9}/>
      <pointLight position={[4,-2,2]} color="#36cfc4" intensity={12} distance={8}/>
      <SceneObjects/>
    </Canvas>
  </div>;
}
