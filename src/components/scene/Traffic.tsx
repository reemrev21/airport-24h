"use client";
import { Line } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, memo, useRef } from "react";
import * as THREE from "three";
import { useShallow } from "zustand/react/shallow";
import { interpolatedPose } from "@/client/interpolate";
import { useGame } from "@/client/store";
import type { AircraftTypeCode } from "@/sim/types";
import { AircraftModel, GEAR } from "./AircraftModel";
import { labelElements } from "./labels";

/** Altitude (m) under which the landing gear is extended. */
const GEAR_DOWN_BELOW = 300;

const AircraftObject = memo(function AircraftObject({
  id,
  type,
  airline,
}: {
  id: string;
  type: AircraftTypeCode;
  airline: string;
}) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const fire = useRef<THREE.Mesh>(null);
  const select = useGame((s) => s.select);
  const selected = useGame((s) => s.selectedId === id);
  const info = useGame(
    useShallow((s) => {
      const a = s.snapshot?.aircraft.find((x) => x.id === id);
      return a
        ? { onGround: a.onGround, crashed: a.phase === "CRASHED" }
        : null;
    }),
  );

  useFrame(({ clock }) => {
    const pose = interpolatedPose(id);
    if (!pose || !group.current || !body.current) return;
    group.current.position.set(pose.x, pose.alt, -pose.y);
    body.current.rotation.set(0, pose.heading, pose.pitch, "YZX");
    // Gear goes down on final and comes up after the climb-out (in both LOD levels).
    const down = pose.alt < GEAR_DOWN_BELOW;
    body.current.traverse((o) => {
      if (o.name === GEAR) o.visible = down;
    });
    if (fire.current) {
      const f = 1 + Math.sin(clock.elapsedTime * 13) * 0.15 + Math.sin(clock.elapsedTime * 7.3) * 0.1;
      fire.current.scale.setScalar(f);
    }
  });

  if (!info) return null;
  return (
    <group ref={group}>
      <group
        ref={body}
        onClick={(e) => {
          e.stopPropagation();
          select(id);
        }}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <Suspense fallback={null}>
          <AircraftModel type={type} airline={airline} crashed={info.crashed} />
        </Suspense>
      </group>
      {info.crashed && (
        <mesh ref={fire} position={[0, 6, 0]}>
          <sphereGeometry args={[9, 12, 10]} />
          <meshBasicMaterial color="#ff6a1a" transparent opacity={0.75} />
        </mesh>
      )}
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, info.onGround ? 0.4 : 0, 0]}>
          <ringGeometry args={[48, 52, 48]} />
          <meshBasicMaterial color="#f3c623" transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
});

function SelectedRoute() {
  const route = useGame((s) => s.snapshot?.aircraft.find((a) => a.id === s.selectedId)?.route ?? null);
  if (!route || route.length < 2) return null;
  return (
    <Line
      points={route.map(([x, y]) => [x, 0.6, -y] as [number, number, number])}
      color="#f3c623"
      lineWidth={4}
      dashed
      dashSize={12}
      gapSize={8}
    />
  );
}

export function Traffic() {
  const list = useGame(
    useShallow((s) => (s.snapshot?.aircraft ?? []).map((a) => `${a.id}|${a.type}|${a.callsign.slice(0, 3)}`)),
  );
  return (
    <group>
      {list.map((key) => {
        const [id, type, airline] = key.split("|") as [string, AircraftTypeCode, string];
        return <AircraftObject key={id} id={id} type={type} airline={airline} />;
      })}
      <SelectedRoute />
    </group>
  );
}

const projected = new THREE.Vector3();

/** Moves the DOM tags (see AircraftTags) to each aircraft's screen position. */
export function LabelProjector() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useFrame(() => {
    for (const [id, el] of labelElements) {
      const pose = interpolatedPose(id);
      if (!pose) continue;
      const lift = pose.alt < 2 ? 26 : 40;
      projected.set(pose.x, pose.alt + lift, -pose.y).project(camera);
      if (projected.z > 1 || Math.abs(projected.x) > 1.2 || Math.abs(projected.y) > 1.2) {
        el.style.visibility = "hidden";
        continue;
      }
      const px = ((projected.x + 1) / 2) * size.width;
      const py = ((1 - projected.y) / 2) * size.height;
      el.style.visibility = "visible";
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  });
  return null;
}
