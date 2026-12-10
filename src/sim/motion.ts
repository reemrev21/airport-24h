/** Kinematic helpers for the simplified flight and ground models. */
import { AIR_ACCEL, GROUND_TURN_RATE, TURN_RATE } from "./constants";

export interface Kinematic {
  x: number;
  y: number;
  alt: number;
  heading: number;
  speed: number;
  verticalSpeed: number;
}

export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function approach(current: number, target: number, maxDelta: number): number {
  return current + clamp(target - current, -maxDelta, maxDelta);
}

export function turnToward(k: Kinematic, desired: number, dt: number, rate = TURN_RATE): void {
  k.heading = wrapAngle(k.heading + clamp(wrapAngle(desired - k.heading), -rate * dt, rate * dt));
}

export function steerTo(k: Kinematic, tx: number, ty: number, dt: number): void {
  turnToward(k, Math.atan2(ty - k.y, tx - k.x), dt);
}

export function speedTo(k: Kinematic, target: number, dt: number, accel = AIR_ACCEL): void {
  k.speed = approach(k.speed, target, accel * dt);
}

export function altitudeTo(k: Kinematic, target: number, dt: number, maxRate: number): void {
  // Ease into the target altitude instead of snapping.
  const desiredVs = clamp((target - k.alt) / 6, -maxRate, maxRate);
  k.verticalSpeed = approach(k.verticalSpeed, desiredVs, 3 * dt);
  k.alt = Math.max(0, k.alt + k.verticalSpeed * dt);
}

/** Moves forward along the current heading. */
export function advance(k: Kinematic, dt: number): void {
  k.x += Math.cos(k.heading) * k.speed * dt;
  k.y += Math.sin(k.heading) * k.speed * dt;
}

/** Ground heading smoothing toward a direction of travel. */
export function groundTurnToward(k: Kinematic, desired: number, dt: number): void {
  turnToward(k, desired, dt, GROUND_TURN_RATE);
}

export function dist2d(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}
