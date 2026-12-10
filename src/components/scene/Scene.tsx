"use client";
import { Sky } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { AirportModel } from "./AirportModel";
import { CameraRig } from "./CameraRig";
import { LabelProjector, Traffic } from "./Traffic";

/** Mid-morning sun from the south-east. */
const SUN: [number, number, number] = [3000, 2400, 2600];

export default function Scene() {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ position: [-260, 420, 700], fov: 45, near: 2, far: 90000 }}
      gl={{ antialias: true, logarithmicDepthBuffer: true }}
    >
      <color attach="background" args={["#b9cad6"]} />
      <fog attach="fog" args={["#c4d1d8", 9000, 60000]} />
      <Sky sunPosition={SUN} turbidity={6} rayleigh={1.2} mieCoefficient={0.004} mieDirectionalG={0.85} distance={80000} />
      <hemisphereLight args={["#dfe9f2", "#59603f", 0.9]} />
      <directionalLight
        position={SUN}
        intensity={2.6}
        color="#fff3e0"
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-1700}
        shadow-camera-right={1700}
        shadow-camera-top={1100}
        shadow-camera-bottom={-1100}
        shadow-camera-near={100}
        shadow-camera-far={9000}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
      />
      <AirportModel />
      <Traffic />
      <CameraRig />
      <LabelProjector />
    </Canvas>
  );
}
