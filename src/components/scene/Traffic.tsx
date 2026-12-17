"use client";
import { Line } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, memo, useRef } from "react";
import * as THREE from "three";
import { useShallow } from "zustand/react/shallow";
import { interpolatedPose } from "@/client/interpolate";
import { useGame } from "@/client/store";
import { useTokens } from "@/client/tokens";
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
  // The selection ring is the console's mark in the field: the colour the selected strip,
  // tag and radar return carry. A theme change sets the material's colour and rebuilds nothing.
  const { marker } = useTokens();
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
          {/* Not fogged: the mark has to show where the aircraft is when the weather hides it. */}
          <meshBasicMaterial color={marker} transparent opacity={0.9} side={THREE.DoubleSide} fog={false} />
        </mesh>
      )}
    </group>
  );
});

function SelectedRoute() {
  const route = useGame((s) => s.snapshot?.aircraft.find((a) => a.id === s.selectedId)?.route ?? null);
  const { marker } = useTokens();
  if (!route || route.length < 2) return null;
  return (
    <Line
      points={route.map(([x, y]) => [x, 0.6, -y] as [number, number, number])}
      color={marker}
      fog={false}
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

/** Pixels kept clear between two tags. */
const TAG_GAP = 3;
type TagBox = { id: string; el: HTMLElement; x: number; y: number; w: number; h: number; first: boolean; top: number; bottom: number };
/** Reused every frame, so placing the tags allocates nothing. */
const boxes: TagBox[] = [];
const tagSizes = new WeakMap<HTMLElement, { w: number; h: number }>();
/** Aircraft id → how far (px) its tag is raised to clear another, eased so it does not jump. */
const raised = new Map<string, number>();
const byPlace = (a: TagBox, b: TagBox) => Number(b.first) - Number(a.first) || b.y - a.y || (a.id < b.id ? -1 : 1);

/**
 * Moves the DOM tags (see AircraftTags) to each aircraft's screen position. Tags that would
 * cover one another are raised clear: the selected aircraft's keeps its place, then those
 * lower on the screen, and each one above steps up over what is already placed.
 */
export function LabelProjector() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const frame = useRef(0);
  useFrame(() => {
    const measure = frame.current++ % 30 === 0;
    let n = 0;
    for (const [id, el] of labelElements) {
      const pose = interpolatedPose(id);
      if (!pose) continue;
      const lift = pose.alt < 2 ? 26 : 40;
      projected.set(pose.x, pose.alt + lift, -pose.y).project(camera);
      if (projected.z > 1 || Math.abs(projected.x) > 1.2 || Math.abs(projected.y) > 1.2) {
        el.style.visibility = "hidden";
        raised.delete(id);
        continue;
      }
      let dim = tagSizes.get(el);
      if (!dim || measure) {
        dim = { w: el.offsetWidth, h: el.offsetHeight };
        tagSizes.set(el, dim);
      }
      const box = (boxes[n] ??= { id, el, x: 0, y: 0, w: 0, h: 0, first: false, top: 0, bottom: 0 });
      n++;
      box.id = id;
      box.el = el;
      box.x = ((projected.x + 1) / 2) * size.width;
      box.y = ((1 - projected.y) / 2) * size.height;
      box.w = dim.w;
      box.h = dim.h;
      box.first = el.classList.contains("tag-selected");
    }
    boxes.length = n;
    boxes.sort(byPlace);
    for (let i = 0; i < n; i++) {
      const b = boxes[i]!;
      let bottom = b.y;
      // A step up can land on another tag, so look again until it is clear (or give up: a rare pile).
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (let j = 0; j < i; j++) {
          const o = boxes[j]!;
          if (Math.abs(b.x - o.x) >= (b.w + o.w) / 2 + TAG_GAP) continue;
          if (bottom > o.top - TAG_GAP && bottom - b.h < o.bottom + TAG_GAP) {
            bottom = o.top - TAG_GAP;
            moved = true;
          }
        }
        if (!moved) break;
      }
      const want = b.y - bottom;
      const now = raised.get(b.id) ?? 0;
      const up = Math.abs(want - now) < 0.5 ? want : now + (want - now) * 0.25;
      raised.set(b.id, up);
      b.bottom = b.y - up;
      b.top = b.bottom - b.h;
      b.el.style.visibility = "visible";
      b.el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.bottom.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
    if (raised.size > labelElements.size) for (const id of raised.keys()) if (!labelElements.has(id)) raised.delete(id);
  });
  return null;
}
