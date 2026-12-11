"""
Ground support vehicles, all in one GLB. Each vehicle is a root object named
after it (Tug, FuelTruck, BeltLoader, BaggageTractor, BaggageCart,
CateringTruck, FireTruck, SnowPlow, DeicingTruck, OpsCar) with the origin on the ground at its centre and the
front toward +X, like the aircraft. Roots are spread out along Y only so the
preview is readable; the app places every clone itself.

Light objects the app drives: Beacon_* (amber, rotating on service vehicles)
and StrobeRed_* / StrobeBlue_* (fire truck light bar).
"""
import math

from mathutils import Vector

from lib import Part, box, cylinder, empty, loft, material, sphere


def _mats():
    return dict(
        yellow=material("GSE_Yellow", "#e9b824", 0.1, 0.5),
        orange=material("GSE_Orange", "#e8671c", 0.1, 0.45),
        green=material("GSE_Green", "#2f7d4f", 0.1, 0.45),
        white=material("GSE_White", "#eeeeea", 0.1, 0.45),
        red=material("GSE_Red", "#c8231d", 0.15, 0.4),
        grey=material("GSE_Grey", "#5d6267", 0.3, 0.6),
        dark=material("GSE_Dark", "#2b2e31", 0.2, 0.7),
        steel=material("GSE_Steel", "#b9bcbf", 0.7, 0.35),
        glass=material("GSE_Glass", "#22323d", 0.3, 0.1),
        tire=material("Tire", "#141414", 0.0, 0.9),
        belt=material("GSE_Belt", "#1b1c1d", 0.0, 0.95),
        amber=material("GSE_Beacon", "#ffb020", 0.0, 0.5),
        strobe_red=material("GSE_StrobeRed", "#ff2a2a", 0.0, 0.5),
        strobe_blue=material("GSE_StrobeBlue", "#2a6bff", 0.0, 0.5),
    )


def _wheels(part, m, xs, track, r, width=0.35):
    for x in xs:
        for side in (-1, 1):
            y = side * track / 2
            cylinder(part, (x, y - width / 2, r), (x, y + width / 2, r), r, m["tire"], 14)


def _side_profile(part, pts_xz, y0, y1, mat):
    """Convex outline in the X-Z plane, extruded across Y."""
    loft(part, [[Vector((x, y0, z)) for x, z in pts_xz], [Vector((x, y1, z)) for x, z in pts_xz]], mat)


def _beacon(name, m, at, root, mat_key="amber", r=0.18):
    light = Part(name)
    sphere(light, at, r, m[mat_key], 10, 6)
    light.build(parent=root)


def _root(name, slot):
    return empty(name, location=(0, slot * 9.0, 0))


# --------------------------------------------------------------------------

def tug(m, slot):
    """Conventional pushback tractor: long, low and heavy, cab at the rear."""
    root = _root("Tug", slot)
    p = Part("Tug_Body")
    _side_profile(p, [(-3.1, 0.45), (3.1, 0.45), (3.25, 1.0), (2.9, 1.5), (-3.1, 1.5)], -1.35, 1.35, m["yellow"])
    box(p, (3.25, 0, 0.75), (0.25, 1.6, 0.5), m["dark"])  # tow bar bumper
    box(p, (-1.9, 0, 2.05), (1.4, 1.5, 1.1), m["yellow"])  # cab
    box(p, (-1.9, 0, 2.62), (1.55, 1.65, 0.08), m["dark"])
    box(p, (-1.17, 0, 2.05), (0.04, 1.3, 0.8), m["glass"])
    for y in (-0.76, 0.76):
        box(p, (-1.9, y, 2.1), (1.1, 0.04, 0.6), m["glass"])
    box(p, (0.6, 0, 1.52), (3.4, 2.3, 0.06), m["dark"])  # deck plate
    _wheels(p, m, (-2.0, 2.0), 2.3, 0.55, 0.45)
    p.build(smooth_angle=20, parent=root)
    _beacon("Beacon_Tug", m, (-1.9, 0, 2.82), root)


def fuel_truck(m, slot):
    root = _root("FuelTruck", slot)
    p = Part("FuelTruck_Body")
    box(p, (0, 0, 0.85), (8.6, 1.9, 0.4), m["dark"])  # chassis
    # Cab.
    _side_profile(p, [(2.6, 0.7), (4.3, 0.7), (4.4, 2.0), (4.1, 2.9), (2.6, 2.9)], -1.25, 1.25, m["white"])
    _side_profile(p, [(4.18, 1.95), (4.38, 2.02), (4.1, 2.82), (3.9, 2.82)], -1.1, 1.1, m["glass"])
    for y in (-1.26, 1.26):
        box(p, (3.25, y, 2.35), (1.0, 0.02, 0.7), m["glass"])
    # Tank with dished ends.
    cylinder(p, (-4.0, 0, 2.05), (2.3, 0, 2.05), 1.2, m["white"], 20)
    sphere(p, (2.3, 0, 2.05), 1.2, m["white"], 20, 8, scale=(0.25, 1, 1))
    sphere(p, (-4.0, 0, 2.05), 1.2, m["white"], 20, 8, scale=(0.25, 1, 1))
    for y in (-1.21, 1.21):
        box(p, (-0.9, y, 1.8), (6.0, 0.03, 0.28), m["red"])
    box(p, (-0.9, 0, 3.3), (5.0, 0.6, 0.1), m["steel"])  # walkway
    cylinder(p, (-4.5, -0.8, 1.4), (-4.5, 0.8, 1.4), 0.45, m["steel"], 14)  # hose reel
    _wheels(p, m, (3.4, -1.6, -2.9), 2.0, 0.52, 0.4)
    p.build(smooth_angle=30, parent=root)
    _beacon("Beacon_FuelTruck", m, (3.4, 0, 3.05), root)


def belt_loader(m, slot):
    """Belt loader: the conveyor rises toward the front, onto the hold sill."""
    root = _root("BeltLoader", slot)
    p = Part("BeltLoader_Body")
    box(p, (0, 0, 0.7), (6.4, 1.8, 0.6), m["white"])
    box(p, (-2.2, -0.35, 1.5), (1.2, 1.0, 1.0), m["white"])  # driver's seat housing
    box(p, (-2.2, -0.35, 2.1), (1.3, 1.1, 0.06), m["dark"])
    # Conveyor from the rear (0.9 m) up to the hold (3.1 m).
    a, b = Vector((-3.3, 0.35, 1.05)), Vector((3.6, 0.35, 3.1))
    d = (b - a).normalized()
    n = Vector((-d.z, 0, d.x))
    for off, w, mat in ((0.0, 0.9, m["belt"]), (-0.12, 1.05, m["yellow"])):
        lo, hi = a + n * off, b + n * off
        ring = lambda c: [c + Vector((0, -w / 2, 0)) - n * 0.06, c + Vector((0, w / 2, 0)) - n * 0.06,
                          c + Vector((0, w / 2, 0)) + n * 0.06, c + Vector((0, -w / 2, 0)) + n * 0.06]
        loft(p, [ring(lo), ring(hi)], mat)
    box(p, (1.4, 0.35, 1.55), (0.3, 0.3, 1.2), m["steel"])  # lift ram
    _wheels(p, m, (-2.0, 2.0), 1.8, 0.4, 0.3)
    p.build(smooth_angle=20, parent=root)
    _beacon("Beacon_BeltLoader", m, (-2.2, -0.35, 2.3), root)


def baggage_tractor(m, slot):
    root = _root("BaggageTractor", slot)
    p = Part("BaggageTractor_Body")
    box(p, (0, 0, 0.75), (3.0, 1.5, 0.7), m["white"])
    box(p, (-0.4, 0, 1.6), (1.4, 1.4, 0.06), m["dark"])  # canopy
    for x in (-1.05, 0.25):
        for y in (-0.62, 0.62):
            box(p, (x, y, 1.3), (0.06, 0.06, 0.6), m["dark"])
    box(p, (-0.5, 0, 1.25), (0.5, 0.8, 0.3), m["grey"])  # seat
    _wheels(p, m, (-0.9, 0.95), 1.4, 0.38, 0.3)
    p.build(smooth_angle=20, parent=root)
    _beacon("Beacon_BaggageTractor", m, (-0.4, 0, 1.75), root, r=0.14)


def baggage_cart(m, slot):
    root = _root("BaggageCart", slot)
    p = Part("BaggageCart_Body")
    box(p, (0, 0, 0.55), (3.0, 1.6, 0.15), m["grey"])
    box(p, (0, 0, 1.3), (2.8, 1.5, 1.35), m["steel"])  # cargo
    box(p, (0, 0, 2.05), (3.0, 1.65, 0.08), m["dark"])  # roof
    cylinder(p, (1.5, 0, 0.5), (2.2, 0, 0.45), 0.05, m["dark"], 6)  # tow bar
    _wheels(p, m, (-1.0, 1.0), 1.3, 0.25, 0.2)
    p.build(smooth_angle=20, parent=root)


def catering_truck(m, slot):
    """High-loader: cab in front, body raised on a scissor lift to the door."""
    root = _root("CateringTruck", slot)
    p = Part("CateringTruck_Body")
    box(p, (0, 0, 0.8), (7.6, 2.0, 0.4), m["dark"])
    _side_profile(p, [(2.4, 0.7), (3.8, 0.7), (3.9, 1.9), (3.6, 2.6), (2.4, 2.6)], -1.2, 1.2, m["white"])
    _side_profile(p, [(3.68, 1.85), (3.88, 1.92), (3.6, 2.52), (3.4, 2.52)], -1.05, 1.05, m["glass"])
    for z in (1.6, 2.6):  # scissor arms
        for y in (-0.9, 0.9):
            cylinder(p, (-3.0, y, z - 0.5), (1.6, y, z + 0.5), 0.07, m["steel"], 6)
            cylinder(p, (-3.0, y, z + 0.5), (1.6, y, z - 0.5), 0.07, m["steel"], 6)
    box(p, (-0.7, 0, 4.4), (5.2, 2.4, 2.6), m["white"])  # box body
    box(p, (-0.7, 0, 3.35), (5.25, 2.45, 0.35), m["red"])
    box(p, (2.05, 0, 3.15), (0.6, 2.0, 0.1), m["grey"])  # front platform
    _wheels(p, m, (3.0, -2.4), 2.0, 0.5, 0.4)
    p.build(smooth_angle=20, parent=root)
    _beacon("Beacon_CateringTruck", m, (3.0, 0, 2.75), root)


def fire_truck(m, slot):
    """Airport rescue and firefighting vehicle: three axles and a roof turret."""
    root = _root("FireTruck", slot)
    p = Part("FireTruck_Body")
    box(p, (0, 0, 0.95), (10.6, 2.2, 0.5), m["dark"])
    _side_profile(p, [(-5.3, 1.1), (5.2, 1.1), (5.45, 2.0), (5.1, 3.25), (-5.3, 3.25)], -1.3, 1.3, m["red"])
    _side_profile(p, [(5.22, 2.05), (5.42, 2.08), (5.08, 3.05), (4.88, 3.05)], -1.15, 1.15, m["glass"])
    for y in (-1.31, 1.31):
        box(p, (4.1, y, 2.6), (1.6, 0.02, 0.8), m["glass"])
        box(p, (-0.6, y, 1.6), (8.8, 0.03, 0.22), m["white"])
        for x in (-4.0, -2.4, -0.8, 0.8):
            box(p, (x, y, 2.35), (1.3, 0.03, 1.2), m["grey"])  # equipment lockers
    # Roof turret.
    cylinder(p, (3.4, 0, 3.25), (3.4, 0, 3.6), 0.35, m["steel"], 12)
    cylinder(p, (3.4, 0, 3.6), (5.2, 0, 3.75), 0.12, m["steel"], 8, r2=0.08)
    _wheels(p, m, (3.6, -1.6, -3.4), 2.1, 0.62, 0.5)
    p.build(smooth_angle=20, parent=root)
    for i, (y, key) in enumerate(((-0.5, "strobe_red"), (0.5, "strobe_blue"))):
        light = Part(f"{'StrobeRed' if i == 0 else 'StrobeBlue'}_FireTruck")
        box(light, (4.5, y, 3.35), (0.3, 0.8, 0.18), m[key])
        light.build(parent=root)


def snow_plow(m, slot):
    """Runway plow truck: angled blade in front, broom drum behind the cab."""
    root = _root("SnowPlow", slot)
    p = Part("SnowPlow_Body")
    box(p, (0, 0, 0.95), (8.4, 2.2, 0.45), m["dark"])
    _side_profile(p, [(1.8, 1.0), (3.7, 1.0), (3.85, 2.2), (3.5, 3.2), (1.8, 3.2)], -1.25, 1.25, m["orange"])
    _side_profile(p, [(3.62, 2.15), (3.83, 2.22), (3.48, 3.1), (3.28, 3.1)], -1.1, 1.1, m["glass"])
    for y in (-1.26, 1.26):
        box(p, (2.5, y, 2.6), (1.1, 0.02, 0.8), m["glass"])
    box(p, (-1.6, 0, 1.95), (5.0, 2.3, 1.6), m["orange"])  # sand/brine hopper
    box(p, (-1.6, 0, 2.78), (5.1, 2.4, 0.08), m["dark"])
    for y in (-1.16, 1.16):
        box(p, (-1.6, y, 1.6), (4.6, 0.03, 0.25), m["white"])
    # Blade, angled across the front so the snow is thrown to one side.
    blade = [Vector((5.0, -2.4, 0.15)), Vector((5.9, 2.4, 0.15)), Vector((5.9, 2.4, 1.35)), Vector((5.0, -2.4, 1.35))]
    back = [v + Vector((-0.18, 0, 0)) for v in blade]
    loft(p, [blade, back], m["yellow"])
    box(p, (4.6, 0, 0.9), (1.2, 0.4, 0.25), m["steel"])  # blade arm
    # Broom under the rear.
    cylinder(p, (-4.6, -1.3, 0.5), (-4.6, 1.3, 0.5), 0.5, m["grey"], 14)
    _wheels(p, m, (2.8, -2.6), 2.1, 0.6, 0.5)
    p.build(smooth_angle=20, parent=root)
    _beacon("Beacon_SnowPlow", m, (2.7, -0.6, 3.35), root)
    _beacon("Beacon_SnowPlow2", m, (2.7, 0.6, 3.35), root)


def deicing_truck(m, slot):
    """De-icing truck: fluid tank behind the cab, a boom with an open basket."""
    root = _root("DeicingTruck", slot)
    p = Part("DeicingTruck_Body")
    box(p, (0, 0, 0.85), (8.2, 2.0, 0.4), m["dark"])
    _side_profile(p, [(2.4, 0.7), (4.1, 0.7), (4.2, 2.0), (3.9, 2.85), (2.4, 2.85)], -1.2, 1.2, m["green"])
    _side_profile(p, [(3.98, 1.95), (4.18, 2.02), (3.9, 2.78), (3.7, 2.78)], -1.05, 1.05, m["glass"])
    for y in (-1.21, 1.21):
        box(p, (3.05, y, 2.35), (1.0, 0.02, 0.7), m["glass"])
    box(p, (-1.2, 0, 1.85), (5.2, 2.2, 1.6), m["white"])  # fluid tanks
    for y in (-1.11, 1.11):
        box(p, (-1.2, y, 1.6), (5.0, 0.03, 0.3), m["orange"])
    # Boom raised over the cab toward the front, basket at its tip.
    cylinder(p, (-2.8, 0, 2.7), (-2.8, 0, 3.2), 0.45, m["steel"], 12)  # turntable
    cylinder(p, (-2.8, 0, 3.2), (1.8, 0, 6.6), 0.16, m["yellow"], 8)
    cylinder(p, (1.8, 0, 6.6), (3.2, 0, 6.9), 0.12, m["yellow"], 8)
    box(p, (3.6, 0, 6.7), (1.1, 1.1, 0.8), m["orange"])  # basket
    cylinder(p, (4.15, 0, 6.8), (4.7, 0, 6.6), 0.05, m["steel"], 6)  # spray nozzle
    _wheels(p, m, (3.2, -1.6, -2.8), 2.0, 0.52, 0.4)
    p.build(smooth_angle=20, parent=root)
    _beacon("Beacon_DeicingTruck", m, (3.1, 0, 3.0), root)


def ops_car(m, slot):
    """Airside operations pickup: low, with a roof light bar."""
    root = _root("OpsCar", slot)
    p = Part("OpsCar_Body")
    _side_profile(p, [(-2.6, 0.45), (2.6, 0.45), (2.65, 1.05), (2.3, 1.2), (-2.6, 1.2)], -0.95, 0.95, m["yellow"])
    _side_profile(p, [(-0.4, 1.2), (1.3, 1.2), (0.7, 1.85), (-0.3, 1.85)], -0.85, 0.85, m["yellow"])
    _side_profile(p, [(0.75, 1.25), (1.25, 1.25), (0.7, 1.8), (0.6, 1.8)], -0.8, 0.8, m["glass"])
    for y in (-0.86, 0.86):
        box(p, (0.3, y, 1.52), (1.0, 0.02, 0.5), m["glass"])
        box(p, (0, y * 1.11, 0.8), (5.0, 0.02, 0.2), m["green"])  # checker band stand-in
    box(p, (-1.6, 0, 1.25), (2.0, 1.8, 0.05), m["dark"])  # bed
    _wheels(p, m, (1.6, -1.6), 1.6, 0.38, 0.25)
    p.build(smooth_angle=20, parent=root)
    _beacon("Beacon_OpsCar", m, (0.1, 0, 1.98), root, r=0.15)


def all_vehicles():
    m = _mats()
    for slot, make in enumerate((tug, fuel_truck, belt_loader, baggage_tractor, baggage_cart, catering_truck, fire_truck,
                                 snow_plow, deicing_truck, ops_car)):
        make(m, slot)
