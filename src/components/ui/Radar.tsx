"use client";
import { useEffect, useRef, useState } from "react";
import { MS_TO_KT, M_TO_FT } from "@/client/format";
import { interpolatedPose } from "@/client/interpolate";
import { useT } from "@/client/lang";
import { useGame } from "@/client/store";
import { edgesFor, layoutFor } from "@/client/layout";
import { type Tokens, useTokens } from "@/client/tokens";
import { APPROACH, RUNWAY } from "@/sim/airport";

/** Range rings every 2 km out to here, m. */
const RING_STEP = 2000;
const RING_MAX = 12000;
/** The scope shows about this much across its short side, m. */
const SPAN = 17000;

/** A colour at a lower strength; `color` is any CSS colour. */
function alpha(color: string, a: number): string {
  return `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`;
}

/**
 * Top-down scope centred between the approach fixes and the field. Everything on it is
 * the simulation's own: the field's taxiways and runway, the approach in use and its
 * fixes, the holding pattern, and each aircraft where it is with the minute ahead of it.
 * North is up; the edge is marked in bearings from the field.
 */
/** A target's label waiting to be placed: its target, its lines, its size, then where it went. */
type Plate = {
  id: string;
  x: number;
  y: number;
  name: string;
  data: string | null;
  w: number;
  h: number;
  sel: boolean;
  urgent: boolean;
  color: string;
  left?: number;
  top?: number;
};

export function Radar() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const expanded = useGame((s) => s.radarExpanded);
  const toggle = useGame((s) => s.toggleRadar);
  const select = useGame((s) => s.select);
  const [hidden, setHidden] = useState(false);
  const t = useT();
  const view = useRef({ cx: -3500, cy: -500, scale: 1 });
  /** Aircraft id → which place round its target its label took last. */
  const spots = useRef(new Map<string, number>());
  const tokens = useTokens();
  const ink = useRef<Tokens>(tokens);
  useEffect(() => {
    ink.current = tokens;
  }, [tokens]);
  const shown = expanded || !hidden;

  useEffect(() => {
    const el = canvas.current;
    if (!el || !shown) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    // The page's numeric face; a canvas cannot read a CSS variable for itself.
    const face = getComputedStyle(el).fontFamily || "monospace";

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = ink.current;
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w === 0 || h === 0) return;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      const { snapshot, selectedId } = useGame.getState();
      const scale = Math.min(w, h) / SPAN;
      view.current.scale = scale;
      // Centred between the field and the approach in use.
      const dir = snapshot?.runway === "27" ? -1 : 1;
      view.current.cx = -dir * 3500;
      const { cx, cy } = view.current;
      const sx = (x: number) => w / 2 + (x - cx) * scale;
      const sy = (y: number) => h / 2 - (y - cy) * scale;
      const big = Math.min(w, h) > 420;
      const small = big ? 11 : 9.5;
      const label = big ? 12 : 10.5;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = c.background;
      ctx.fillRect(0, 0, w, h);

      // Range rings around the field, every 2 km; the 4 km steps carry their distance.
      ctx.lineWidth = 1;
      ctx.font = `${small}px ${face}`;
      ctx.textBaseline = "middle";
      for (let r = RING_STEP; r <= RING_MAX; r += RING_STEP) {
        const major = r % (RING_STEP * 2) === 0;
        ctx.strokeStyle = alpha(c.textSecondary, major ? 0.22 : 0.11);
        ctx.beginPath();
        ctx.arc(sx(0), sy(0), r * scale, 0, Math.PI * 2);
        ctx.stroke();
        if (major) {
          ctx.textAlign = "center";
          // Read off to the north of the field, clear of the approach to either side.
          const ly = sy(0) - r * scale;
          if (ly > 12) {
            ctx.fillStyle = c.background;
            ctx.fillRect(sx(0) - 13, ly - 6, 26, 12);
            ctx.fillStyle = alpha(c.textSecondary, 0.75);
            ctx.fillText(`${r / 1000}km`, sx(0), ly);
          }
        }
      }

      // Bearings from the field, ticked where each one leaves the scope.
      const ox = sx(0);
      const oy = sy(0);
      const pad = 4;
      ctx.textAlign = "center";
      for (let b = 0; b < 360; b += 30) {
        const rad = (b * Math.PI) / 180;
        const dx = Math.sin(rad);
        const dy = -Math.cos(rad);
        // Distance along the ray to the scope's frame.
        const tx = dx > 1e-6 ? (w - pad - ox) / dx : dx < -1e-6 ? (pad - ox) / dx : Infinity;
        const ty = dy > 1e-6 ? (h - pad - oy) / dy : dy < -1e-6 ? (pad - oy) / dy : Infinity;
        const d = Math.min(tx, ty);
        if (!Number.isFinite(d) || d <= 0) continue;
        const ex = ox + dx * d;
        const ey = oy + dy * d;
        const cardinal = b % 90 === 0;
        ctx.strokeStyle = alpha(c.textSecondary, cardinal ? 0.7 : 0.4);
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - dx * (cardinal ? 8 : 5), ey - dy * (cardinal ? 8 : 5));
        ctx.stroke();
        ctx.fillStyle = alpha(c.textSecondary, cardinal ? 0.85 : 0.55);
        const lx = Math.min(w - 14, Math.max(14, ex - dx * 18));
        const ly = Math.min(h - 9, Math.max(9, ey - dy * 15));
        ctx.fillText(String(b === 0 ? 360 : b).padStart(3, "0"), lx, ly);
      }

      // The approach in use: extended centreline, its fixes, and the hold.
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = alpha(c.info, 0.6);
      ctx.beginPath();
      ctx.moveTo(sx(dir * APPROACH.ifX), sy(0));
      ctx.lineTo(sx(dir * RUNWAY.thresholdX), sy(0));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = alpha(c.info, 0.4);
      ctx.beginPath();
      ctx.arc(sx(dir * APPROACH.hold.x), sy(APPROACH.hold.y), APPROACH.hold.radius * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = alpha(c.info, 0.9);
      ctx.textAlign = "left";
      for (const [name, x, y] of [
        ["IF", dir * APPROACH.ifX, 0],
        ["FAF", dir * APPROACH.fafX, 0],
        ["HOLD", dir * APPROACH.hold.x, APPROACH.hold.y],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(sx(x), sy(y) - 4);
        ctx.lineTo(sx(x) + 4, sy(y) + 3);
        ctx.lineTo(sx(x) - 4, sy(y) + 3);
        ctx.closePath();
        ctx.fill();
        ctx.fillText(name, sx(x) + 7, sy(y) + 10);
      }

      // The field: taxiways, then the runway. A runway in use is drawn in the danger ink
      // and heavier; a closed one is broken.
      ctx.strokeStyle = alpha(c.textSecondary, 0.45);
      ctx.lineWidth = 1;
      for (const [[ax, ay], [bx, by]] of edgesFor(layoutFor(snapshot?.facilities))) {
        ctx.beginPath();
        ctx.moveTo(sx(ax), sy(ay));
        ctx.lineTo(sx(bx), sy(by));
        ctx.stroke();
      }
      const busy = (snapshot?.runwayOccupiedBy.length ?? 0) > 0;
      const closed = (snapshot?.runwayClosure ?? null) !== null;
      ctx.strokeStyle = busy || closed ? c.danger : c.textPrimary;
      ctx.lineWidth = Math.max(busy ? 3.5 : 2.5, RUNWAY.width * scale);
      if (closed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(sx(RUNWAY.thresholdX), sy(0));
      ctx.lineTo(sx(RUNWAY.endX), sy(0));
      ctx.stroke();
      ctx.setLineDash([]);

      // Traffic.
      ctx.font = `${label}px ${face}`;
      ctx.textBaseline = "alphabetic";
      const plates: Plate[] = [];
      const marks: Array<[number, number]> = [];
      for (const a of snapshot?.aircraft ?? []) {
        const p = interpolatedPose(a.id) ?? a;
        const x = sx(p.x);
        const y = sy(p.y);
        marks.push([x, y]);
        const sel = a.id === selectedId;
        const crashed = a.phase === "CRASHED";
        const urgent = crashed || a.emergency !== null;
        const color = urgent ? c.danger : sel ? c.accent : a.onGround ? c.textSecondary : c.textPrimary;
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1.3;
        if (a.onGround) {
          ctx.fillRect(x - 2, y - 2, 4, 4);
        } else {
          // Heading vector: where it will be in a minute.
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(p.heading) * a.speed * 60 * scale, y - Math.sin(p.heading) * a.speed * 60 * scale);
          ctx.stroke();
          ctx.fillStyle = c.background;
          ctx.fillRect(x - 3.5, y - 3.5, 7, 7);
          ctx.strokeRect(x - 3.5, y - 3.5, 7, 7);
          ctx.fillStyle = color;
        }
        if (urgent) {
          // An emergency is a diamond round the target: a shape, not only a colour.
          ctx.beginPath();
          ctx.moveTo(x, y - 8);
          ctx.lineTo(x + 8, y);
          ctx.lineTo(x, y + 8);
          ctx.lineTo(x - 8, y);
          ctx.closePath();
          ctx.stroke();
        }
        if (sel) {
          // Brackets at the corners of the selected target.
          const r = 9;
          const k = 4;
          ctx.strokeStyle = c.accent;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (const [qx, qy] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ] as const) {
            ctx.moveTo(x + qx * r, y + qy * (r - k));
            ctx.lineTo(x + qx * r, y + qy * r);
            ctx.lineTo(x + qx * (r - k), y + qy * r);
          }
          ctx.stroke();
        }
        if (!a.onGround || sel || urgent) {
          const name = a.emergency ? `${a.callsign} MAYDAY` : a.callsign;
          const data = a.onGround
            ? null
            : `${String(Math.round((a.alt * M_TO_FT) / 100)).padStart(3, "0")} ${String(Math.round(a.speed * MS_TO_KT)).padStart(3, "0")}`;
          const tw = Math.max(ctx.measureText(name).width, data ? ctx.measureText(data).width : 0);
          plates.push({ id: a.id, x, y, name, data, w: tw + 6, h: (data ? label * 2 + 3 : label) + 5, sel, urgent, color });
        }
      }

      // Labels, after every target is down: the selected one first, then emergencies, each set
      // in the first place round its target that covers no other label and no target. A label
      // keeps the place it had while that place stays clear, so a stack in the hold does not flicker.
      plates.sort((p, q) => Number(q.sel) - Number(p.sel) || Number(q.urgent) - Number(p.urgent) || (p.id < q.id ? -1 : 1));
      const placed: Plate[] = [];
      const kept = spots.current;
      for (const p of plates) {
        const places: Array<[number, number]> = [
          [9, -5 - label],
          [9, 8],
          [-9 - p.w, -5 - label],
          [-9 - p.w, 8],
          [-p.w / 2, -12 - p.h],
          [-p.w / 2, 12],
          [24, -12 - p.h],
          [-24 - p.w, -12 - p.h],
          [24, 16],
          [-24 - p.w, 16],
        ];
        const first = kept.get(p.id) ?? 0;
        let best = first;
        let bestCover = Infinity;
        for (let n = 0; n < places.length && bestCover > 0; n++) {
          const i = n === 0 ? first : n <= first ? n - 1 : n;
          const [dx, dy] = places[i]!;
          const left = Math.max(1, Math.min(p.x + dx, w - p.w - 1));
          const top = Math.max(1, Math.min(p.y + dy, h - p.h - 1));
          let cover = 0;
          for (const o of placed) {
            cover +=
              Math.max(0, Math.min(left + p.w, o.left! + o.w) - Math.max(left, o.left!) + 2) *
              Math.max(0, Math.min(top + p.h, o.top! + o.h) - Math.max(top, o.top!) + 2);
          }
          for (const [mx, my] of marks) {
            if (mx > left - 6 && mx < left + p.w + 6 && my > top - 6 && my < top + p.h + 6) cover += 150;
          }
          if (cover < bestCover) {
            bestCover = cover;
            best = i;
            p.left = left;
            p.top = top;
          }
        }
        kept.set(p.id, best);
        placed.push(p);
        const left = p.left!;
        const top = p.top!;
        // A label set away from its target is tied back to it.
        const nx = Math.max(left, Math.min(p.x, left + p.w));
        const ny = Math.max(top, Math.min(p.y, top + p.h));
        if (Math.hypot(nx - p.x, ny - p.y) > 11) {
          ctx.strokeStyle = c.borderStrong;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(nx, ny);
          ctx.stroke();
        }
        if (p.sel) {
          // The selected target's label is set on the accent, like its strip.
          ctx.fillStyle = c.accent;
          ctx.fillRect(left, top, p.w, p.h);
          ctx.fillStyle = c.onAccent;
        } else {
          ctx.fillStyle = p.color;
        }
        ctx.fillText(p.name, left + 3, top + label);
        if (p.data) ctx.fillText(p.data, left + 3, top + label * 2 + 2);
      }
      if (kept.size > plates.length + 16) {
        for (const id of kept.keys()) if (!plates.some((p) => p.id === id)) kept.delete(id);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [shown]);

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = canvas.current;
    const snap = useGame.getState().snapshot;
    if (!el || !snap) return;
    const rect = el.getBoundingClientRect();
    const { cx, cy, scale } = view.current;
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    let best: string | null = null;
    let bestD = 14;
    for (const a of snap.aircraft) {
      const d = Math.hypot(rect.width / 2 + (a.x - cx) * scale - px, rect.height / 2 - (a.y - cy) * scale - py);
      if (d < bestD) {
        bestD = d;
        best = a.id;
      }
    }
    if (best) select(best);
  };

  return (
    <section className={`radar${expanded ? " radar-expanded" : ""}${shown ? "" : " radar-hidden"}`} aria-label={t("ui.radar.label")}>
      <header className="panel-head radar-head">
        <h2>{t("ui.radar.label")}</h2>
        {!expanded && (
          <button type="button" className="panel-tool radar-toggle" aria-expanded={!hidden} onClick={() => setHidden((v) => !v)}>
            {hidden ? t("ui.radar.show") : t("ui.radar.hide")}
          </button>
        )}
        <button type="button" className="panel-tool radar-toggle" aria-pressed={expanded} onClick={toggle}>
          {expanded ? t("ui.radar.shrink") : t("ui.radar.expand")}
        </button>
      </header>
      {shown && <canvas ref={canvas} onClick={onClick} aria-hidden="true" />}
    </section>
  );
}
