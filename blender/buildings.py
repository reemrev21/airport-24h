"""
Terminal, control tower and jet bridge, modelled in simulation metres
(x east, y north, z up) around a local origin the app places:

  terminal   sim (0, 520); airside facade on y = -38, facing the apron
  tower      sim (650, 520); controller eye height 62 m (TOWER_CAB)
  jetbridge  terminal facade beside a gate, at sim (gate.x - 8, 480); runs south
             to the port door of the parked aircraft (cab at y = 421)
  jetbridge_upper  second bridge of the code F stand, at sim (gate.x - 22, 480);
             angles east and up to the A380's upper-deck door (cab at y = 418)

Materials the app swaps by name: TerminalGlass, TowerGlass. The tower's
mast-top light is the object ObstructionLight.
"""
import math

from mathutils import Vector

from lib import Part, box, cylinder, extrude_x, loft, material, sphere


def _mats():
    return dict(
        concrete=material("Concrete", "#bdb8ad", 0.0, 0.85),
        light_concrete=material("TowerConcrete", "#dcd8cf", 0.0, 0.7),
        roof=material("Roof", "#e4e1da", 0.1, 0.6),
        steel=material("Steel", "#d9d9d6", 0.6, 0.4),
        mullion=material("Mullion", "#3b4148", 0.6, 0.4),
        plant=material("Plant", "#8c9196", 0.3, 0.6),
        shadow=material("Recess", "#2a2d30", 0.0, 0.9),
        terminal_glass=material("TerminalGlass", "#5f7d8f", 0.6, 0.15),
        tower_glass=material("TowerGlass", "#29485a", 0.7, 0.1),
        bridge=material("BridgeGray", "#d8d6d0", 0.3, 0.5),
        window=material("Window", "#1b2530", 0.3, 0.15),
        gear=material("Gear", "#4a4d52", 0.5, 0.5),
        tire=material("Tire", "#141414", 0.0, 0.9),
        light=material("NavLight", "#ff2020", 0.0, 0.5),
    )


# ------------------------------------------------------------------ terminal

ROOF_FRONT, ROOF_BACK = -58.0, 50.0


def _roof_top(y):
    return 20.5 + 4.5 * math.sin(math.pi * (y - ROOF_FRONT) / (ROOF_BACK - ROOF_FRONT))


def terminal():
    m = _mats()
    p = Part("Terminal")
    glass = Part("TerminalGlass")

    # Apron-level podium with service doors.
    box(p, (0, 0, 3), (980, 80, 6), m["concrete"])
    for x in range(-465, 466, 30):
        box(p, (x, -40.05, 2.2), (12, 0.3, 4.4), m["shadow"])

    # Departure hall: one glass volume (it glows after dusk) and its frame.
    box(glass, (0, 0, 13), (960, 76, 14), m["terminal_glass"])
    for y in (-38.2, 38.2):
        for x in range(-480, 481, 8):
            box(p, (x, y, 13), (0.5, 0.6, 14), m["mullion"])
        box(p, (0, y, 13.5), (960, 0.6, 0.4), m["mullion"])
    for x in (-480.2, 480.2):
        for y in range(-36, 37, 8):
            box(p, (x, y, 13), (0.6, 0.5, 14), m["mullion"])

    # Wave roof, overhanging the airside.
    n = 28
    top = [(ROOF_FRONT + (ROOF_BACK - ROOF_FRONT) * i / n) for i in range(n + 1)]
    profile = [(y, _roof_top(y)) for y in top] + [(y, _roof_top(y) - 1.4) for y in reversed(top)]
    extrude_x(p, profile, -505, 505, m["roof"])
    # Skylight ribbons along the crown.
    for y in (-24, -4, 16):
        box(glass, (0, y, _roof_top(y) + 0.15), (930, 3.2, 0.3), m["terminal_glass"])
    # Rooftop plant.
    for x in (-360, -180, 0, 180, 360):
        box(p, (x, 34, _roof_top(34) + 1.4), (14, 7, 3), m["plant"])

    # Steel columns under the airside overhang.
    for x in range(-480, 481, 40):
        cylinder(p, (x, -52, 0), (x, -52, _roof_top(-52) - 1.4), 0.7, m["steel"], 10)

    # Landside drop-off canopy.
    box(p, (0, 56, 8.6), (700, 30, 0.8), m["roof"])
    for x in range(-340, 341, 34):
        cylinder(p, (x, 68, 0), (x, 68, 8.2), 0.4, m["steel"], 8)

    p.build(smooth_angle=20)
    glass.build(smooth_angle=20)


# --------------------------------------------------------------------- tower

def tower():
    m = _mats()
    p = Part("Tower")
    glass = Part("TowerGlass")

    box(p, (0, 0, 3), (30, 22, 6), m["concrete"])
    box(p, (0, -11.5, 2), (8, 1.5, 4), m["window"])

    # Tapering shaft with three structural fins.
    cylinder(p, (0, 0, 6), (0, 0, 50), 6.0, m["light_concrete"], 24, r2=4.4)
    for a in (90, 210, 330):
        t = math.radians(a)
        u, w = Vector((math.cos(t), math.sin(t), 0)), Vector((-math.sin(t), math.cos(t), 0))

        def ring(z, r_in, r_out, half=0.6):
            return [u * r_in + w * -half + Vector((0, 0, z)), u * r_out + w * -half + Vector((0, 0, z)),
                    u * r_out + w * half + Vector((0, 0, z)), u * r_in + w * half + Vector((0, 0, z))]

        loft(p, [ring(0, 5.5, 8.5), ring(6, 5.5, 8.0), ring(52, 4.0, 5.2)], m["light_concrete"])

    # Flared support, catwalk, cab, roof.
    cylinder(p, (0, 0, 50), (0, 0, 57.4), 4.4, m["light_concrete"], 24, r2=9.6)
    cylinder(p, (0, 0, 56.9), (0, 0, 57.3), 11.0, m["steel"], 24)
    sides = 12
    lower = [Vector((9.2 * math.cos(2 * math.pi * k / sides), 9.2 * math.sin(2 * math.pi * k / sides), 57.4))
             for k in range(sides)]
    upper = [Vector((10.6 * math.cos(2 * math.pi * k / sides), 10.6 * math.sin(2 * math.pi * k / sides), 65.0))
             for k in range(sides)]
    # Glass faces outward only, so the controller's view from inside is clear.
    glass.add(lower + upper, [[k, (k + 1) % sides, sides + (k + 1) % sides, sides + k] for k in range(sides)],
              m["tower_glass"])
    for lo, up in zip(lower, upper):
        cylinder(p, lo, up, 0.12, m["mullion"], 6)
    cylinder(p, (0, 0, 65.0), (0, 0, 66.6), 11.8, m["roof"], 24, r2=11.2)

    # Radome and mast.
    cylinder(p, (3.5, 0, 66.6), (3.5, 0, 67.6), 0.5, m["steel"], 8)
    sphere(p, (3.5, 0, 68.9), 1.6, m["roof"], 16, 10)
    cylinder(p, (-3, 0, 66.6), (-3, 0, 76), 0.25, m["steel"], 8, r2=0.15)

    p.build(smooth_angle=30)
    glass.build(smooth_angle=1, fix_normals=False)
    light = Part("ObstructionLight")
    sphere(light, (-3, 0, 76.3), 0.45, m["light"], 8, 6)
    light.build()


# ---------------------------------------------------------------- jet bridge

def _rect_ring(y, z, w, h):
    return [Vector((-w / 2, y, z - h / 2)), Vector((w / 2, y, z - h / 2)),
            Vector((w / 2, y, z + h / 2)), Vector((-w / 2, y, z + h / 2))]


def jet_bridge():
    m = _mats()
    p = Part("JetBridge")
    # Rotunda against the terminal.
    cylinder(p, (0, -3, 0), (0, -3, 7.4), 1.4, m["bridge"], 12)
    box(p, (0, -3, 5.6), (5.4, 5.4, 3.8), m["bridge"])
    # Three telescoping tunnels sloping down to the aircraft door.
    loft(p, [_rect_ring(-5.7, 5.7, 3.8, 3.5), _rect_ring(-25, 5.25, 3.8, 3.5)], m["bridge"])
    loft(p, [_rect_ring(-24, 5.2, 3.5, 3.2), _rect_ring(-43, 4.8, 3.5, 3.2)], m["bridge"])
    loft(p, [_rect_ring(-42, 4.75, 3.2, 2.9), _rect_ring(-57.5, 4.45, 3.2, 2.9)], m["bridge"])
    for x in (-1.93, 1.93):
        box(p, (x, -15, 5.9), (0.06, 17, 0.7), m["window"])
    # Cab turned toward the aircraft, with its canopy.
    box(p, (0.8, -59.2, 4.4), (5.0, 3.8, 3.4), m["bridge"])
    box(p, (3.35, -59.2, 4.3), (0.3, 3.2, 2.8), m["window"])
    # Drive column and wheel bogie under the outer tunnel.
    for x in (-1.0, 1.0):
        box(p, (x, -52, 1.8), (0.5, 0.5, 3.4), m["gear"])
    box(p, (0, -52, 0.75), (3.6, 1.4, 0.7), m["gear"])
    for x in (-1.5, 1.5):
        cylinder(p, (x - 0.25 * (1 if x > 0 else -1), -52, 0.5), (x + 0.25 * (1 if x > 0 else -1), -52, 0.5), 0.5,
                 m["tire"], 12)
    p.build(smooth_angle=30)


def _ring_at(x, y, z, w, h):
    return [Vector((x - w / 2, y, z - h / 2)), Vector((x + w / 2, y, z - h / 2)),
            Vector((x + w / 2, y, z + h / 2)), Vector((x - w / 2, y, z + h / 2))]


def jet_bridge_upper():
    """Upper-deck bridge of the code F stand: a taller rotunda west of the
    gate and tunnels angled back east to the A380's upper deck door."""
    m = _mats()
    p = Part("JetBridgeUpper")
    cylinder(p, (0, -3, 0), (0, -3, 11.2), 1.6, m["bridge"], 12)
    box(p, (0, -3, 9.4), (5.6, 5.6, 3.8), m["bridge"])
    # Tunnel centre line: (x, y, z) at each end, telescoping like the low bridge.
    segments = [((0.0, -5.7, 9.5), (4.9, -25, 9.3), 3.8, 3.5),
                ((4.7, -24, 9.25), (9.4, -43, 9.0), 3.5, 3.2),
                ((9.2, -42, 8.95), (13.0, -57.5, 8.7), 3.2, 2.9)]
    for (x0, y0, z0), (x1, y1, z1), w, h in segments:
        loft(p, [_ring_at(x0, y0, z0, w, h), _ring_at(x1, y1, z1, w, h)], m["bridge"])
    box(p, (2.4, -15, 10.15), (0.06, 17, 0.7), m["window"])
    box(p, (-1.5, -15, 10.15), (0.06, 17, 0.7), m["window"])
    box(p, (14.0, -59.2, 8.6), (5.0, 3.8, 3.4), m["bridge"])
    box(p, (16.55, -59.2, 8.5), (0.3, 3.2, 2.8), m["window"])
    # Tall drive column and bogie under the outer tunnel.
    for x in (10.6, 12.6):
        box(p, (x, -52, 3.7), (0.5, 0.5, 7.4), m["gear"])
    box(p, (11.6, -52, 0.75), (3.6, 1.4, 0.7), m["gear"])
    for x in (10.1, 13.1):
        d = 0.25 if x > 11.6 else -0.25
        cylinder(p, (x - d, -52, 0.5), (x + d, -52, 0.5), 0.5, m["tire"], 12)
    p.build(smooth_angle=30)
