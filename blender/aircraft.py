"""
Airliners: A320, B737-800, B777-300ER, B787-9 and A380-800.

Nose along +x, port wing along +y, wheels on z = 0 and the origin under the
main gear, so ground turns pivot where a real aircraft's do.

Objects the app looks up by name:
  Airframe      fuselage, wings, tail, engines
  Decals        windows and cheatline (open surfaces, oriented by hand)
  Gear          landing gear, hidden in flight
  NavPort, NavStarboard, Beacon   navigation lights
Materials the app swaps by name: Body, Livery_Tail, Livery_Stripe.
"""
import math

from mathutils import Vector

from lib import Part, cylinder, lathe, loft, material, sphere, wing_section

SPECS = {
    "A320": dict(
        length=37.6, span=35.8, radius=1.98, clearance=1.75,
        nose=0.17, nose_power=2.0, tail=0.27,
        wing_s=0.37, root_chord=6.6, tip_chord=1.5, kink=0.36, sweep=27, dihedral=5.5, wing_z=-0.55,
        winglet="sharklet",
        stab_s=0.855, stab_span=12.45, stab_root=3.8, stab_tip=1.4, stab_sweep=32,
        fin_s=0.80, fin_height=5.9, fin_root=5.8, fin_tip=1.8, fin_sweep=36, dorsal=0.0,
        engine=dict(y=5.75, length=4.4, radius=1.05, forward=2.3, drop=0.25, flatten=1.0),
        gear=dict(nose_s=0.135, main_s=0.47, track=7.6, wheel=0.57, nose_wheel=0.38, bogie=False),
        windows=dict(start=0.2, end=0.8, pitch=0.53),
    ),
    "B737": dict(
        length=39.5, span=35.8, radius=1.88, clearance=1.25,
        nose=0.19, nose_power=1.7, tail=0.27,
        wing_s=0.40, root_chord=6.3, tip_chord=1.3, kink=0.35, sweep=27, dihedral=6.0, wing_z=-0.55,
        winglet="blended",
        stab_s=0.86, stab_span=14.4, stab_root=3.9, stab_tip=1.3, stab_sweep=33,
        fin_s=0.81, fin_height=5.6, fin_root=5.6, fin_tip=1.7, fin_sweep=38, dorsal=3.5,
        engine=dict(y=4.9, length=4.2, radius=1.0, forward=2.6, drop=0.0, flatten=0.8),
        gear=dict(nose_s=0.115, main_s=0.51, track=5.72, wheel=0.56, nose_wheel=0.36, bogie=False),
        windows=dict(start=0.19, end=0.82, pitch=0.51),
    ),
    "B777": dict(
        length=73.9, span=64.8, radius=3.1, clearance=2.4,
        nose=0.14, nose_power=2.1, tail=0.22,
        wing_s=0.40, root_chord=13.0, tip_chord=2.6, kink=0.33, sweep=31.6, dihedral=6.0, wing_z=-0.55,
        winglet="raked",
        stab_s=0.875, stab_span=21.5, stab_root=6.6, stab_tip=2.1, stab_sweep=34,
        fin_s=0.83, fin_height=9.2, fin_root=9.6, fin_tip=3.0, fin_sweep=40, dorsal=0.0,
        engine=dict(y=9.65, length=7.3, radius=1.75, forward=3.6, drop=0.3, flatten=1.0),
        gear=dict(nose_s=0.075, main_s=0.497, track=10.97, wheel=0.66, nose_wheel=0.6, bogie=True),
        windows=dict(start=0.13, end=0.86, pitch=0.62),
    ),
    "B787": dict(
        length=62.8, span=60.1, radius=2.88, clearance=2.1,
        nose=0.14, nose_power=2.3, tail=0.23,
        wing_s=0.41, root_chord=11.2, tip_chord=1.9, kink=0.3, sweep=32.2, dihedral=7.5, wing_z=-0.55,
        winglet="raked",
        stab_s=0.875, stab_span=19.8, stab_root=5.9, stab_tip=1.8, stab_sweep=35,
        fin_s=0.83, fin_height=8.6, fin_root=8.8, fin_tip=2.7, fin_sweep=40, dorsal=0.0,
        engine=dict(y=9.9, length=7.0, radius=1.62, forward=3.4, drop=0.35, flatten=1.0),
        gear=dict(nose_s=0.085, main_s=0.5, track=9.8, wheel=0.64, nose_wheel=0.55, bogie=True, axles=2),
        windows=dict(start=0.14, end=0.85, pitch=0.66),
    ),
    # Double deck: an oval section 8.4 m tall, two rows of windows, four engines,
    # wing gear plus a six-wheel body gear.
    "A380": dict(
        length=72.7, span=79.8, radius=3.57, height=1.18, clearance=1.9,
        nose=0.12, nose_power=2.4, tail=0.22,
        wing_s=0.38, root_chord=17.6, tip_chord=4.0, kink=0.34, sweep=33.5, dihedral=5.6, wing_z=-0.62,
        winglet="fence",
        stab_s=0.86, stab_span=30.4, stab_root=10.2, stab_tip=3.0, stab_sweep=36,
        fin_s=0.80, fin_height=12.8, fin_root=13.2, fin_tip=4.4, fin_sweep=41, dorsal=0.0,
        engine=dict(y=(14.4, 25.6), length=6.4, radius=1.62, forward=3.6, drop=0.25, flatten=1.0),
        gear=dict(nose_s=0.08, main_s=0.5, track=12.5, wheel=0.7, nose_wheel=0.6, bogie=True, axles=2,
                  body=dict(dx=-2.6, track=6.4, axles=3)),
        windows=dict(start=0.11, end=0.86, pitch=0.6, rows=(-0.2, 0.56), upper=(0.2, 0.84), cockpit=36),
    ),
}

RING = 32


def build(code):
    spec = SPECS[code]
    mats = dict(
        body=material("Body", "#f4f5f6", 0.15, 0.35),
        tail=material("Livery_Tail", "#1f8a8f", 0.1, 0.4),
        stripe=material("Livery_Stripe", "#1f8a8f", 0.1, 0.4),
        wing=material("Wing", "#c9cdd2", 0.3, 0.4),
        engine=material("Engine", "#e3e5e8", 0.3, 0.35),
        dark=material("EngineDark", "#1a1c1f", 0.2, 0.6),
        metal=material("Metal", "#9a9ea3", 0.8, 0.3),
        window=material("Window", "#1b2530", 0.3, 0.15),
        gear=material("Gear", "#4a4d52", 0.5, 0.5),
        tire=material("Tire", "#141414", 0.0, 0.9),
        light=material("NavLight", "#ff2020", 0.0, 0.5),
    )
    a = Airliner(spec, mats)
    airframe = Part("Airframe")
    decals = Part("Decals")
    gear = Part("Gear")
    a.fuselage(airframe)
    a.wings(airframe)
    a.tail(airframe)
    a.engines(airframe)
    a.windows(decals)
    a.gear(gear)
    airframe.build(smooth_angle=40)
    decals.build(fix_normals=False)
    gear.build()
    a.lights()


class Airliner:
    def __init__(self, spec, mats):
        self.s = spec
        self.m = mats
        self.L = spec["length"]
        self.R = spec["radius"]
        self.H = spec.get("height", 1.0)
        self.zc = self.R * self.H + spec["clearance"]
        self.b = spec["span"] / 2

    # Stations are measured from the nose tip; x = 0 is the main gear.
    def x_at(self, station):
        return self.s["gear"]["main_s"] * self.L - station

    # ------------------------------------------------------------ fuselage

    def section(self, st):
        """(half width, top z, bottom z) of the fuselage at station `st`."""
        s, R, zc, L = self.s, self.R, self.zc, self.L
        nose_len, tail_len = s["nose"] * L, s["tail"] * L
        if st < nose_len:
            u = st / nose_len
            p = s["nose_power"]
            k = (1 - (1 - u) ** p) ** (1 / p)
            centre = zc - 0.32 * R * (1 - u) ** 2
            return R * k, centre + R * k, centre - R * k
        if st > L - tail_len:
            u = (st - (L - tail_len)) / tail_len
            return (
                R - 0.86 * R * u ** 1.25,
                zc + R - 0.32 * R * u ** 1.8,
                zc - R + 1.38 * R * u ** 1.3,
            )
        return R, zc + R, zc - R

    def surface(self, st, theta, offset=0.0):
        w, top, bottom = self.section(st)
        if self.H != 1.0:
            mid = (top + bottom) / 2
            top, bottom = self.zc + (top - mid) * self.H + (mid - self.zc), self.zc + (bottom - mid) * self.H + (mid - self.zc)
        cz, hh = (top + bottom) / 2, (top - bottom) / 2
        y, z = w * math.cos(theta), cz + hh * math.sin(theta)
        n = Vector((0, math.cos(theta) / max(w, 1e-3), math.sin(theta) / max(hh, 1e-3))).normalized()
        return Vector((self.x_at(st), y, z)) + n * offset, n

    def fuselage(self, part):
        L, s = self.L, self.s
        nose_len, tail_len = s["nose"] * L, s["tail"] * L
        stations = [nose_len * u for u in (0.012, 0.03, 0.06, 0.1, 0.15, 0.22, 0.3, 0.4, 0.5, 0.62, 0.75, 0.88)]
        stations += [nose_len + (L - nose_len - tail_len) * u for u in (0, 0.25, 0.5, 0.75, 1)]
        stations += [L - tail_len + tail_len * u for u in (0.1, 0.2, 0.3, 0.42, 0.55, 0.68, 0.8, 0.9, 0.97)]
        rings = [[self.surface(st, 2 * math.pi * k / RING)[0] for k in range(RING)] for st in stations]
        loft(part, rings, self.m["body"], cap_start=False, cap_end=False)
        _apex(part, rings[0], Vector((self.x_at(0), 0, self.section(0)[1])), self.m["body"])
        w, top, bottom = self.section(L * 0.985)
        _apex(part, rings[-1], Vector((self.x_at(L), 0, (top + bottom) / 2)), self.m["metal"])
        # Wing-to-body fairing.
        root = self.x_at(s["wing_s"] * L)
        sphere(
            part,
            (root - s["root_chord"] * 0.45, 0, self.zc - 0.62 * self.R * self.H),
            1.0,
            self.m["body"],
            segments=20,
            rings=10,
            scale=(s["root_chord"] * 0.78, self.R * 0.93, self.R * 0.48 * self.H),
        )

    # --------------------------------------------------------------- wings

    def wing_le(self, y):
        s = self.s
        x = self.x_at(s["wing_s"] * self.L) - y * math.tan(math.radians(s["sweep"]))
        z = self.zc + s["wing_z"] * self.R + y * math.tan(math.radians(s["dihedral"]))
        return Vector((x, y, z))

    def wing_sections(self):
        s, b, R = self.s, self.b, self.R
        sweep = math.tan(math.radians(s["sweep"]))
        tip_y = b - (0.65 if s["winglet"] in ("sharklet", "blended") else 3.6 if s["winglet"] == "raked" else 0)
        y_k = s["kink"] * b
        chord_k = s["root_chord"] - y_k * sweep * 0.92

        def chord(y):
            if y <= y_k:
                return s["root_chord"] - y * sweep * 0.92
            t = (y - y_k) / (tip_y - y_k)
            return chord_k + (s["tip_chord"] - chord_k) * t

        def thick(y):
            return 0.15 - 0.06 * min(1, y / tip_y)

        out = [wing_section(self.wing_le(y), chord(y), thick(y), 0) for y in (0, R * 0.95, y_k, (y_k + tip_y) / 2, tip_y)]
        le, c = self.wing_le(tip_y), s["tip_chord"]
        if s["winglet"] == "sharklet":
            for dx, dy, dz, ch, tilt in ((-0.25, 0.3, 0.3, 1.25, 45), (-1.0, 0.55, 1.25, 0.95, 78), (-1.9, 0.65, 2.4, 0.55, 84)):
                out.append(wing_section(le + Vector((dx, dy, dz)), ch, 0.09, tilt))
        elif s["winglet"] == "blended":
            for dx, dy, dz, ch, tilt in ((-0.35, 0.28, 0.45, 1.15, 50), (-1.25, 0.52, 1.4, 0.9, 78), (-2.3, 0.62, 2.45, 0.5, 83)):
                out.append(wing_section(le + Vector((dx, dy, dz)), ch, 0.09, tilt))
        elif s["winglet"] == "raked":
            tip = self.wing_le(b) + Vector((-3.2, 0, 0))
            out.append(wing_section(tip, 0.9, 0.08, 0))
        elif s["winglet"] == "fence":
            for dx, dz, ch in ((0.1, 0.9, 3.4), (-0.9, 2.0, 1.6)):
                out.append(wing_section(le + Vector((dx, 0.12, dz)), ch, 0.07, 88))
        self.tip = out[4][len(out[4]) // 2]  # leading edge of the main tip section
        return out

    def wings(self, part):
        rings = self.wing_sections()
        loft(part, rings, self.m["wing"])
        loft(part, _mirror(rings), self.m["wing"])

    # ---------------------------------------------------------------- tail

    def tail(self, part):
        s, L, R, zc = self.s, self.L, self.R, self.zc
        # Horizontal stabiliser.
        semi = s["stab_span"] / 2
        root = Vector((self.x_at(s["stab_s"] * L), 0, zc + 0.28 * R))
        sweep, dihedral = math.tan(math.radians(s["stab_sweep"])), math.tan(math.radians(6.5))
        rings = []
        for y in (0, R * 0.5, semi):
            t = y / semi
            le = root + Vector((-y * sweep, y, y * dihedral))
            rings.append(wing_section(le, s["stab_root"] + (s["stab_tip"] - s["stab_root"]) * t, 0.1, 0, camber=0))
        loft(part, rings, self.m["wing"])
        loft(part, _mirror(rings), self.m["wing"])

        # Fin, thickness across y.
        fin_le = self.x_at(s["fin_s"] * L)
        z0, z1 = zc + 0.5 * R, zc + R * self.H + s["fin_height"]
        fsweep = math.tan(math.radians(s["fin_sweep"]))
        rings = []
        if s["dorsal"]:
            d = s["dorsal"]
            rings.append(wing_section((fin_le + d, 0, z0), s["fin_root"] + d, 0.1, 90, camber=0))
            rings.append(wing_section((fin_le + d - 0.3, 0, zc + R + 0.15), s["fin_root"] + d - 0.3, 0.1, 90, camber=0))
            rings.append(wing_section((fin_le - 0.9 * fsweep, 0, zc + R + 0.9), s["fin_root"] * 0.94, 0.11, 90, camber=0))
        else:
            rings.append(wing_section((fin_le, 0, z0), s["fin_root"], 0.11, 90, camber=0))
        for z in ((z0 + z1) / 2, z1):
            t = (z - z0) / (z1 - z0)
            le = Vector((fin_le - (z - z0) * fsweep, 0, z))
            rings.append(wing_section(le, s["fin_root"] + (s["fin_tip"] - s["fin_root"]) * t, 0.11 - 0.02 * t, 90, camber=0))
        loft(part, rings, self.m["tail"])

    # ------------------------------------------------------------- engines

    def engines(self, part):
        e = self.s["engine"]
        for y in (e["y"] if isinstance(e["y"], tuple) else (e["y"],)):
            self.engine_pair(part, e, y)

    def engine_pair(self, part, e, y):
        Le, Re = e["length"], e["radius"]
        le = self.wing_le(y)
        front = le.x + e["forward"]
        axis_z = le.z - 0.3 - e["drop"] - Re
        profile = [(0.09, 0), (0.09, 0.74), (0.01, 0.8), (0, 0.86), (0.02, 0.95), (0.1, 1.0), (0.45, 1.0), (0.78, 0.86),
                   (0.9, 0.62), (0.89, 0.46), (1.08, 0)]
        m = self.m
        band_mats = [m["dark"], m["engine"], m["metal"], m["engine"], m["engine"], m["engine"], m["engine"], m["engine"],
                     m["dark"], m["metal"]]
        for side in (1, -1):
            centre = (front, side * y, axis_z)
            lathe(part, [(a * Le, r * Re) for a, r in profile], centre, segments=28, z_scale_below=e["flatten"],
                  mats=band_mats)
            # Pylon from the nacelle top to the wing.
            bottom = wing_section((front - 0.25 * Le, side * y, axis_z + 0.75 * Re), 0.85 * Le, 0.1, 90, camber=0)
            top_le = self.wing_le(y)
            chord = min(0.35 * self.s["root_chord"], 0.75 * Le)
            top = wing_section((top_le.x + 0.3, side * y, top_le.z), chord, 0.1, 90, camber=0)
            loft(part, [bottom, top], m["engine"])

    # ------------------------------------------------------------- decals

    def windows(self, part):
        s, L, R = self.s, self.L, self.R
        nose_len = s["nose"] * L
        w = s["windows"]
        half_h = math.radians(6.5) * (1.98 / R) ** 0.3 / self.H
        rows = w.get("rows", (0.3,))
        for k, row in enumerate(rows):
            theta = math.asin(row)
            # The upper deck of a double-decker runs a shorter stretch of the fuselage.
            start, end = w.get("upper", (w["start"], w["end"])) if k > 0 else (w["start"], w["end"])
            st = start * L
            while st < end * L:
                for th in (theta, math.pi - theta):
                    self.patch(part, st - 0.13, st + 0.13, th - half_h, th + half_h, self.m["window"], 1, 1)
                st += w["pitch"]
        # Flight deck: windscreen across the top, side windows aft of it.
        a = w.get("cockpit", 48)
        self.patch(part, nose_len * 0.56, nose_len * 0.72, math.radians(a), math.radians(180 - a), self.m["window"], 3,
                   max(6, round((180 - 2 * a) / 8)), offset=0.02 * self.H ** 4)
        for a, b in ((a - 16, a - 3), (183 - a, 196 - a)):
            self.patch(part, nose_len * 0.71, nose_len * 0.81, math.radians(a), math.radians(b), self.m["window"], 2, 2)
        # Cheatline below the (lowest) windows, nose to tail.
        lo = math.degrees(math.asin(min(rows)))
        for a, b in ((lo - 30.5, lo - 22.5), (202.5 - lo, 210.5 - lo)):
            self.patch(part, nose_len * 0.75, L * (1 - s["tail"] * 0.45), math.radians(a), math.radians(b),
                       self.m["stripe"], 40, 1)

    def patch(self, part, s0, s1, t0, t1, mat, ns, nt, offset=0.02):
        grid = [[self.surface(s0 + (s1 - s0) * i / ns, t0 + (t1 - t0) * j / nt, offset) for j in range(nt + 1)]
                for i in range(ns + 1)]
        verts, faces = [], []
        for i in range(ns + 1):
            for j in range(nt + 1):
                verts.append(grid[i][j][0])
        for i in range(ns):
            for j in range(nt):
                a, b = i * (nt + 1) + j, (i + 1) * (nt + 1) + j
                f = [a, b, b + 1, a + 1]
                pa, pb, pd = verts[f[0]], verts[f[1]], verts[f[3]]
                if (pb - pa).cross(pd - pa).dot(grid[i][j][1]) < 0:
                    f.reverse()
                faces.append(f)
        part.add(verts, faces, mat)

    # ---------------------------------------------------------------- gear

    def gear(self, part):
        g, R, zc = self.s["gear"], self.R, self.zc
        m = self.m
        # Nose gear.
        nx = self.x_at(g["nose_s"] * self.L)
        rn = g["nose_wheel"]
        cylinder(part, (nx, 0, zc - 0.55 * R), (nx, 0, rn), 0.12 if rn < 0.5 else 0.18, m["gear"], 8)
        for y in (-0.32, 0.32):
            cylinder(part, (nx, y - 0.13 * math.copysign(1, y), rn), (nx, y + 0.13 * math.copysign(1, y), rn), rn,
                     m["tire"], 14)
        # Main gear.
        rw = g["wheel"]
        self.main_gear(part, 0.0, g["track"], g["bogie"], g.get("axles", 3), rw, lambda y: self.wing_le(abs(y)).z - 0.2)
        if "body" in g:
            b = g["body"]
            self.main_gear(part, b["dx"], b["track"], True, b["axles"], rw, lambda y: self.zc - 0.7 * self.R * self.H)

    def main_gear(self, part, x0, track, bogie, n_axles, rw, top_at):
        m = self.m
        for side in (1, -1):
            y = side * track / 2
            top = top_at(y)
            cylinder(part, (x0, y, top), (x0, y, rw), 0.22 if not bogie else 0.32, m["gear"], 10)
            if bogie:
                half = 0.725 * (n_axles - 1)
                cylinder(part, (x0 + half + 0.45, y, rw), (x0 - half - 0.45, y, rw), 0.2, m["gear"], 8)
                axles = [x0 - half + 1.45 * i for i in range(n_axles)]
                offsets = (-0.72, 0.72)
            else:
                axles = (x0,)
                offsets = (-0.46, 0.46)
            for ax in axles:
                for oy in offsets:
                    cylinder(part, (ax, y + oy - 0.2, rw), (ax, y + oy + 0.2, rw), rw, m["tire"], 16)

    # -------------------------------------------------------------- lights

    def lights(self):
        light = self.m["light"]
        tip = self.tip
        for name, side in (("NavPort", 1), ("NavStarboard", -1)):
            p = Part(name)
            sphere(p, (tip.x - 0.3, side * (tip.y + 0.05), tip.z), 0.35, light, segments=8, rings=6)
            p.build()
        beacon = Part("Beacon")
        sphere(beacon, (0, 0, self.zc + self.R * self.H + 0.1), 0.3, light, segments=8, rings=6)
        sphere(beacon, (0, 0, self.zc - self.R * self.H - 0.08), 0.3, light, segments=8, rings=6)
        beacon.build()


def _apex(part, ring, apex, mat):
    n = len(ring)
    part.add([apex] + list(ring), [[0, 1 + j, 1 + (j + 1) % n] for j in range(n)], mat)


def _mirror(rings):
    return [[Vector((p.x, -p.y, p.z)) for p in ring] for ring in rings]
