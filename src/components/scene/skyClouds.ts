/**
 * Cloud layer and moon for the sky. The clouds are noise drawn on a dome
 * around the camera as if on a flat sheet high overhead, so they thin out
 * and bunch up towards the horizon the way a real cloud deck does.
 */
import * as THREE from "three";

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uCover;
uniform float uAlpha;
uniform float uFlash;
uniform vec3 uSun;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uHaze;
uniform vec3 uGlow;
uniform vec3 uBlue;
uniform float uBlueAmount;
varying vec3 vDir;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < OCTAVES; i++) {
    v += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    a *= 0.5;
  }
  return v / (1.0 - a * 2.0);
}

void main() {
  vec3 d = normalize(vDir);
  if (d.y <= 0.0) discard;
  // Where the view ray meets a flat sheet overhead.
  vec2 p = d.xz / (d.y + 0.07);
  vec2 q = p * 1.3 + uTime * vec2(0.006, 0.0025);
  float n = fbm(q);
  float lo = mix(0.66, 0.2, uCover);
  float dens = smoothstep(lo, lo + 0.26, n);

  // High, thin streaks on fair days.
  float streak = fbm(p * vec2(0.45, 2.2) + 31.0 + uTime * vec2(0.003, 0.0));
  float cirrus = smoothstep(0.55, 0.95, streak) * 0.4 * (1.0 - uCover);

  // Lit on the side facing the sun, darker where the cloud is thick.
  float lit = 0.6 + 0.4 * smoothstep(lo + 0.3, lo, n);
  #ifdef CLOUD_LIGHT
  lit = clamp(0.72 + (n - fbm(q + uSun.xz * 0.14)) * 3.0, 0.0, 1.0);
  #endif
  vec3 col = mix(uShade, uLit, lit) * mix(1.0, 0.72, dens * uCover);
  col = mix(col, uLit, cirrus * (1.0 - dens));
  // Thin edges glow when the sun is behind them.
  float toSun = pow(max(dot(d, uSun), 0.0), 10.0);
  col += uGlow * toSun * (1.0 - dens * 0.8);
  col += vec3(0.55, 0.6, 0.75) * uFlash * (0.4 + 0.6 * n);
  col = mix(col, uHaze, smoothstep(0.3, 0.0, d.y));

  float alpha = max(dens, cirrus) * smoothstep(0.0, 0.13, d.y) * uAlpha;
  // Deepen the blue overhead on clear days, away from the sun.
  float blue = uBlueAmount * smoothstep(0.0, 0.4, d.y) * (1.0 - 0.7 * toSun);
  float a = alpha + blue * (1.0 - alpha);
  if (a < 0.004) discard;
  gl_FragColor = vec4((col * alpha + uBlue * blue * (1.0 - alpha)) / a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export type CloudMaterial = THREE.ShaderMaterial & {
  uniforms: {
    uTime: { value: number };
    uCover: { value: number };
    uAlpha: { value: number };
    uFlash: { value: number };
    uSun: { value: THREE.Vector3 };
    uLit: { value: THREE.Color };
    uShade: { value: THREE.Color };
    uHaze: { value: THREE.Color };
    uGlow: { value: THREE.Color };
    uBlue: { value: THREE.Color };
    uBlueAmount: { value: number };
  };
};

/** `low` drops the finest noise and the sun-side shading. */
export function cloudMaterial(low: boolean): CloudMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    defines: low ? { OCTAVES: 3 } : { OCTAVES: 5, CLOUD_LIGHT: "" },
    uniforms: {
      uTime: { value: 0 },
      uCover: { value: 0 },
      uAlpha: { value: 1 },
      uFlash: { value: 0 },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uLit: { value: new THREE.Color("#ffffff") },
      uShade: { value: new THREE.Color("#8e9aa8") },
      uHaze: { value: new THREE.Color("#c4d1d8") },
      uGlow: { value: new THREE.Color("#000000") },
      uBlue: { value: new THREE.Color("#2a66c4") },
      uBlueAmount: { value: 0 },
    },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
  }) as CloudMaterial;
}

/** A full moon with a few dark seas and a soft halo, drawn once. */
export function moonTexture(): THREE.Texture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  const c = size / 2;
  const r = size * 0.2;
  const halo = g.createRadialGradient(c, c, r * 0.9, c, c, c);
  halo.addColorStop(0, "rgba(170,190,230,0.35)");
  halo.addColorStop(0.35, "rgba(150,170,215,0.1)");
  halo.addColorStop(1, "rgba(150,170,215,0)");
  g.fillStyle = halo;
  g.fillRect(0, 0, size, size);
  const disc = g.createRadialGradient(c - r * 0.25, c - r * 0.25, r * 0.1, c, c, r);
  disc.addColorStop(0, "#f6f4ea");
  disc.addColorStop(1, "#d6d8d4");
  g.fillStyle = disc;
  g.beginPath();
  g.arc(c, c, r, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = "rgba(120,128,138,0.4)";
  for (const [x, y, s] of [
    [-0.35, -0.3, 0.32],
    [0.1, -0.4, 0.26],
    [0.38, -0.05, 0.22],
    [-0.15, 0.2, 0.3],
    [0.25, 0.45, 0.16],
    [-0.5, 0.35, 0.14],
  ] as const) {
    g.beginPath();
    g.ellipse(c + x * r, c + y * r, s * r, s * r * 0.8, x * 2, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
