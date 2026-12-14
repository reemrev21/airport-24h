"use client";
import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";
import { AircraftLights } from "./AircraftLights";
import { AirportModel } from "./AirportModel";
import { CameraRig } from "./CameraRig";
import { Effects } from "./Effects";
import { Environment } from "./Environment";
import { GroundVehicles } from "./GroundVehicles";
import { SoundStage } from "./SoundStage";
import { TireSmoke } from "./TireSmoke";
import { LabelProjector, Traffic } from "./Traffic";

export default function Scene() {
  return (
    <Canvas
      aria-hidden="true"
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ position: [-260, 420, 700], fov: 45, near: 2, far: 90000 }}
      gl={{ antialias: true, logarithmicDepthBuffer: true }}
    >
      <Environment />
      <AirportModel />
      <Traffic />
      <AircraftLights />
      <TireSmoke />
      <Suspense fallback={null}>
        <GroundVehicles />
      </Suspense>
      <CameraRig />
      <LabelProjector />
      <SoundStage />
      <Effects />
    </Canvas>
  );
}
