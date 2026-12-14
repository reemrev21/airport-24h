/**
 * Aircraft placement shared by the effects that sit on the model (lights,
 * smoke, exhaust): the same transform Traffic gives each aircraft group.
 */
import * as THREE from "three";
import type { Local } from "@/client/airframe";
import type { Pose } from "@/client/interpolate";

const euler = new THREE.Euler();
const position = new THREE.Vector3();
const unit = new THREE.Vector3(1, 1, 1);

/** World transform of an aircraft model at `pose`; also fills `q` with its rotation. */
export function poseMatrix(pose: Pose, out: THREE.Matrix4, q: THREE.Quaternion): THREE.Matrix4 {
  position.set(pose.x, pose.alt, -pose.y);
  euler.set(0, pose.heading, pose.pitch, "YZX");
  q.setFromEuler(euler);
  return out.compose(position, q, unit);
}

/** A point in model axes to world space. */
export function toWorldPoint(m: THREE.Matrix4, p: Local, out: THREE.Vector3): THREE.Vector3 {
  return out.set(p[0], p[1], p[2]).applyMatrix4(m);
}

/** Model forward (+x) in world space. */
export function forwardOf(q: THREE.Quaternion, out: THREE.Vector3): THREE.Vector3 {
  return out.set(1, 0, 0).applyQuaternion(q);
}

/** World metres one screen pixel covers at `distance` from a perspective camera. */
export function metresPerPixel(camera: THREE.Camera, distance: number, heightPx: number): number {
  const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 45;
  return (2 * distance * Math.tan((fov * Math.PI) / 360)) / Math.max(1, heightPx);
}
