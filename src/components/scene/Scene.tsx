"use client";
import { Canvas } from "@react-three/fiber";
import { AirportModel } from "./AirportModel";
import { CameraRig } from "./CameraRig";
import { Environment } from "./Environment";
import { LabelProjector, Traffic } from "./Traffic";

export default function Scene() {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ position: [-260, 420, 700], fov: 45, near: 2, far: 90000 }}
      gl={{ antialias: true, logarithmicDepthBuffer: true }}
    >
      <Environment />
      <AirportModel />
      <Traffic />
      <CameraRig />
      <LabelProjector />
    </Canvas>
  );
}
