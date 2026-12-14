"use client";
/**
 * Post-processing, by graphics quality:
 * - high: N8AO ambient occlusion → engine heat haze → bloom → ACES tone mapping → SMAA → vignette
 * - medium: heat haze → bloom → tone mapping → vignette, with MSAA
 * - low: none (the renderer tone-maps on its own)
 *
 * Bloom only catches HDR light: lamps and nav lights are brighter than 1, and
 * its strength follows the night so daylit surfaces never glow.
 */
import { PerformanceMonitor } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { type BloomEffect, ToneMappingMode } from "postprocessing";
import { useEffect, useRef } from "react";
import { HalfFloatType } from "three";
import { effectiveQuality, type Quality, useGraphics } from "@/client/graphics";
import { useReducedMotion } from "@/client/motion";
import { HeatHaze } from "./HeatHaze";
import { sceneLight } from "./materials";

const DPR: Record<Quality, number | [number, number]> = { high: [1, 2], medium: [1, 1.5], low: 1 };

function useNightBloom() {
  const bloom = useRef<BloomEffect>(null);
  useFrame(() => {
    if (bloom.current) bloom.current.intensity = 0.25 + 0.65 * sceneLight.night + 0.6 * sceneLight.flash;
  });
  return bloom;
}

function HighEffects() {
  const calm = useReducedMotion();
  const bloom = useNightBloom();
  // n8ao ships no types; only this setting is touched.
  const ao = useRef<{ configuration: { transparencyAware: boolean } }>(null);
  useEffect(() => {
    // The sky veil and rain are transparent and need no AO of their own;
    // skipping N8AO's second transparent pass saves a full-screen draw.
    if (ao.current) ao.current.configuration.transparencyAware = false;
  }, []);
  return (
    <EffectComposer multisampling={0} frameBufferType={HalfFloatType}>
      {/* Screen-space radius: the camera ranges from a stand close-up to the whole field. */}
      <N8AO ref={ao} halfRes quality="medium" screenSpaceRadius aoRadius={64} distanceFalloff={0.4} intensity={4} />
      {!calm && <HeatHaze />}
      <Bloom ref={bloom} mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.3} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <SMAA />
      <Vignette offset={0.32} darkness={0.4} />
    </EffectComposer>
  );
}

function MediumEffects() {
  const calm = useReducedMotion();
  const bloom = useNightBloom();
  return (
    <EffectComposer multisampling={4} frameBufferType={HalfFloatType}>
      {!calm && <HeatHaze />}
      <Bloom ref={bloom} mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.3} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.32} darkness={0.4} />
    </EffectComposer>
  );
}

export function Effects() {
  const quality = useGraphics(effectiveQuality);
  const auto = useGraphics((s) => s.choice === "auto");
  const adapt = useGraphics((s) => s.adapt);
  const setDpr = useThree((s) => s.setDpr);

  useEffect(() => setDpr(DPR[quality]), [quality, setDpr]);
  useEffect(() => {
    sceneLight.hdr = quality !== "low";
  }, [quality]);

  return (
    <>
      {auto && (
        <PerformanceMonitor
          // Below ~38 fps on a 60 Hz screen, drop a level; above ~56, try one up.
          bounds={(hz) => (hz > 90 ? [50, 85] : [38, 56])}
          flipflops={3}
          onDecline={() => adapt(-1)}
          onIncline={() => adapt(1)}
        />
      )}
      {quality === "high" && <HighEffects />}
      {quality === "medium" && <MediumEffects />}
    </>
  );
}
