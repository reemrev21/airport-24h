"use client";
import { useEffect, useRef } from "react";
import { interpolatedPose } from "@/client/interpolate";
import { useT } from "@/client/lang";
import { useGame } from "@/client/store";
import { edgesFor, layoutFor } from "@/client/layout";
import { APPROACH, RUNWAY } from "@/sim/airport";


/** Top-down scope centred between the approach fixes and the field. */
export function Radar() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const expanded = useGame((s) => s.radarExpanded);
  const toggle = useGame((s) => s.toggleRadar);
  const select = useGame((s) => s.select);
  const t = useT();
  const view = useRef({ cx: -3500, cy: -500, scale: 1 });

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    let raf = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== w * dpr || el.height !== h * dpr) {
        el.width = w * dpr;
        el.height = h * dpr;
      }
      // Range: about 17 km across.
      const scale = Math.min(w, h) / 17000;
      view.current.scale = scale;
      // Centred between the field and the approach in use.
      view.current.cx = useGame.getState().snapshot?.runway === "27" ? 3500 : -3500;
      const { cx, cy } = view.current;
      const sx = (x: number) => w / 2 + (x - cx) * scale;
      const sy = (y: number) => h / 2 - (y - cy) * scale;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#08131c";
      ctx.fillRect(0, 0, w, h);

      // Range rings around the field (2 km).
      ctx.strokeStyle = "rgba(120, 190, 200, 0.14)";
      ctx.lineWidth = 1;
      for (let r = 2000; r <= 12000; r += 2000) {
        ctx.beginPath();
        ctx.arc(sx(0), sy(0), r * scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Extended centreline and fixes of the runway in use.
      const dir = useGame.getState().snapshot?.runway === "27" ? -1 : 1;
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = "rgba(143, 184, 222, 0.35)";
      ctx.beginPath();
      ctx.moveTo(sx(dir * APPROACH.ifX), sy(0));
      ctx.lineTo(sx(dir * RUNWAY.thresholdX), sy(0));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(143, 184, 222, 0.25)";
      ctx.beginPath();
      ctx.arc(sx(dir * APPROACH.hold.x), sy(APPROACH.hold.y), APPROACH.hold.radius * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(143, 184, 222, 0.7)";
      ctx.font = "10px var(--font-mono), monospace";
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
        ctx.fillText(name, sx(x) + 6, sy(y) - 4);
      }

      const { snapshot, selectedId } = useGame.getState();
      // Field.
      ctx.strokeStyle = "rgba(232, 217, 168, 0.35)";
      ctx.lineWidth = 1;
      for (const [[ax, ay], [bx, by]] of edgesFor(layoutFor(snapshot?.facilities))) {
        ctx.beginPath();
        ctx.moveTo(sx(ax), sy(ay));
        ctx.lineTo(sx(bx), sy(by));
        ctx.stroke();
      }
      const busy = (snapshot?.runwayOccupiedBy.length ?? 0) > 0;
      ctx.strokeStyle = busy ? "#e2545b" : "#e8eef2";
      ctx.lineWidth = Math.max(2, RUNWAY.width * scale);
      ctx.beginPath();
      ctx.moveTo(sx(RUNWAY.thresholdX), sy(0));
      ctx.lineTo(sx(RUNWAY.endX), sy(0));
      ctx.stroke();

      // Traffic.
      ctx.font = "11px var(--font-mono), monospace";
      for (const a of snapshot?.aircraft ?? []) {
        const p = interpolatedPose(a.id) ?? a;
        const x = sx(p.x);
        const y = sy(p.y);
        const sel = a.id === selectedId;
        const color =
          a.phase === "CRASHED" ? "#ff6a1a" : a.emergency ? "#ff4a52" : sel ? "#f3c623" : a.onGround ? "#9fb3c0" : a.phase === "CLIMB" ? "#e8d9a8" : "#8fd3d8";
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1.2;
        if (a.onGround) {
          ctx.fillRect(x - 2, y - 2, 4, 4);
        } else {
          ctx.strokeRect(x - 3.5, y - 3.5, 7, 7);
          // Velocity leader: one minute of flight.
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(p.heading) * a.speed * 60 * scale, y - Math.sin(p.heading) * a.speed * 60 * scale);
          ctx.stroke();
        }
        if (!a.onGround || sel) {
          ctx.fillText(a.callsign, x + 7, y - 6);
          if (!a.onGround) {
            ctx.fillText(`${String(Math.round((a.alt * 3.28084) / 100)).padStart(3, "0")} ${Math.round(a.speed * 1.94384)}`, x + 7, y + 7);
          }
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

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
    <section className={`radar${expanded ? " radar-expanded" : ""}`} aria-label={t("ui.radar.label")}>
      <canvas ref={canvas} onClick={onClick} aria-hidden="true" />
      <button type="button" className="radar-toggle" onClick={toggle}>
        {expanded ? t("ui.radar.shrink") : t("ui.radar.expand")}
      </button>
    </section>
  );
}
