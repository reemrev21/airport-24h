"""
Scenery around the field.

  trees      four trees (Tree0, Tree1 broadleaf; Tree2, Tree3 conifer), each about
             its real height in metres with the base at z = 0; the app instances
             them at the positions in scenery.json
  town       the city, the suburb and the seaside village on the terrain, in sim
             metres. Walls named Facade* carry UVs for the app's window texture.
  hangar     maintenance hangar, origin at its centre; doors face south (-y)
  firestation  fire station, origin at its centre; bay doors on the north face
  cargo      freight shed, origin at its centre; truck docks north, airside south
  fuelfarm   fuel tanks in a bund, origin at its centre
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector

import terrain
from lib import Part, box, cylinder, loft, material
from textures import FACADE_CELLS


# -------------------------------------------------------------------- trees

def _blob(part, centre, radius, mat, seed, segments=8, rings=5, squash=1.0):
    """A lumpy ball: a crown of leaves."""
    rng = np.random.default_rng(seed)
    cx, cy, cz = centre
    pts = []
    for i in range(1, rings):
        phi = math.pi * i / rings
        ring = []
        for k in range(segments):
            t = 2 * math.pi * (k + 0.5 * (i % 2)) / segments
            r = radius * rng.uniform(0.78, 1.15)
            ring.append(Vector((cx + r * math.sin(phi) * math.cos(t), cy + r * math.sin(phi) * math.sin(t),
                                cz + r * squash * math.cos(phi))))
        pts.append(ring)
    top = Vector((cx, cy, cz + radius * squash))
    bottom = Vector((cx, cy, cz - radius * squash * 0.8))
    n = segments
    for a, b in zip(pts[:-1], pts[1:]):
        part.add(a + b, [[n + j, n + (j + 1) % n, (j + 1) % n, j] for j in range(n)], mat)
    part.add([top] + pts[0], [[0, 1 + j, 1 + (j + 1) % n] for j in range(n)], mat)
    part.add([bottom] + pts[-1], [[0, 1 + (j + 1) % n, 1 + j] for j in range(n)], mat)


def _cone(part, z0, z1, r, mat, segments=7, twist=0.0):
    ring = [Vector((r * math.cos(2 * math.pi * k / segments + twist), r * math.sin(2 * math.pi * k / segments + twist),
                    z0)) for k in range(segments)]
    part.add([Vector((0, 0, z1))] + ring, [[0, 1 + j, 1 + (j + 1) % segments] for j in range(segments)], mat)


def trees():
    trunk = material("Trunk", "#5a4a3b", 0.0, 1.0)
    leaf = material("Leaf", "#59783f", 0.0, 1.0)
    dark = material("LeafDark", "#48663a", 0.0, 1.0)
    needle = material("Needle", "#3c5a36", 0.0, 1.0)

    def trunk_of(part, h, r):
        ring0 = [Vector((r * math.cos(2 * math.pi * k / 5), r * math.sin(2 * math.pi * k / 5), -0.5)) for k in range(5)]
        ring1 = [Vector((0.6 * r * math.cos(2 * math.pi * k / 5), 0.6 * r * math.sin(2 * math.pi * k / 5), h))
                 for k in range(5)]
        loft(part, [ring0, ring1], trunk, cap_start=False, cap_end=False)

    p = Part("Tree0")  # spreading broadleaf
    trunk_of(p, 6, 0.45)
    _blob(p, (0, 0, 8.6), 4.6, leaf, 1, squash=0.8)
    _blob(p, (2.2, 0.8, 6.8), 2.8, dark, 2, segments=6, rings=4, squash=0.8)
    p.build(smooth_angle=80)

    p = Part("Tree1")  # taller, narrower
    trunk_of(p, 8, 0.4)
    _blob(p, (0, 0, 9.0), 3.4, dark, 3, squash=1.25)
    _blob(p, (-0.6, 0.5, 13.2), 2.5, leaf, 4, segments=6, rings=4, squash=1.2)
    p.build(smooth_angle=80)

    p = Part("Tree2")  # spruce
    trunk_of(p, 4, 0.35)
    for z0, z1, r, tw in ((2.2, 8.5, 3.4, 0.0), (6.0, 12.5, 2.6, 0.4), (10.0, 17.0, 1.7, 0.8)):
        _cone(p, z0, z1, r, needle, twist=tw)
    p.build(smooth_angle=40)

    p = Part("Tree3")  # pine: slimmer, shorter
    trunk_of(p, 5, 0.3)
    for z0, z1, r, tw in ((3.0, 9.0, 2.5, 0.2), (7.0, 13.5, 1.6, 0.7)):
        _cone(p, z0, z1, r, dark, twist=tw)
    p.build(smooth_angle=40)


# --------------------------------------------------------------------- town

class UvMesh:
    """Faces with UVs, grouped by material, built into one object."""

    def __init__(self, name):
        self.name = name
        self.verts, self.faces, self.uvs, self.mats, self.face_mats = [], [], [], [], []

    def quad(self, pts, uvs, mat):
        base = len(self.verts)
        self.verts.extend(pts)
        self.faces.append(list(range(base, base + len(pts))))
        self.uvs.append(uvs)
        if mat not in self.mats:
            self.mats.append(mat)
        self.face_mats.append(self.mats.index(mat))

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([tuple(v) for v in self.verts], [], self.faces)
        for m in self.mats:
            mesh.materials.append(m)
        layer = mesh.uv_layers.new(name="UVMap")
        for poly, mi, uvs in zip(mesh.polygons, self.face_mats, self.uvs):
            poly.material_index = mi
            for li, uv in zip(poly.loop_indices, uvs):
                layer.data[li].uv = uv
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


BAY, STOREY = 3.4, 3.3


def _building(mesh, rng, centre, size, angle, z, height, wall, roof, pitched=False):
    """Box (or gabled house) of plan `size`, turned by `angle`, standing on z."""
    cx, cy = centre
    w, d = size
    ca, sa = math.cos(angle), math.sin(angle)

    def at(u, v, h):
        return (cx + u * ca - v * sa, cy + u * sa + v * ca, z + h)

    base = -3.0  # into the ground, so sloping sites leave no gap
    corners = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    ou, ov = rng.integers(0, FACADE_CELLS) / FACADE_CELLS, rng.integers(0, FACADE_CELLS) / FACADE_CELLS
    for i in range(4):
        (u0, v0), (u1, v1) = corners[i], corners[(i + 1) % 4]
        run = math.hypot(u1 - u0, v1 - v0)
        # Whole bays and storeys, so no window is cut by a corner or the eaves.
        tu = max(1, round(run / BAY)) / FACADE_CELLS
        tv = max(1, round(height / STOREY)) / FACADE_CELLS
        mesh.quad([at(u0, v0, base), at(u1, v1, base), at(u1, v1, height), at(u0, v0, height)],
                  [(ou, ov), (ou + tu, ov), (ou + tu, ov + tv), (ou, ov + tv)], wall)
    flat = [(0, 0)] * 4
    if not pitched:
        mesh.quad([at(u, v, height) for u, v in corners], flat, roof)
        if height > 40 and w > 14:
            # Plant room on the tower's roof.
            pw, pd, ph = w * 0.45, d * 0.45, 4.0
            pc = [(-pw / 2, -pd / 2), (pw / 2, -pd / 2), (pw / 2, pd / 2), (-pw / 2, pd / 2)]
            for i in range(4):
                (u0, v0), (u1, v1) = pc[i], pc[(i + 1) % 4]
                mesh.quad([at(u0, v0, height), at(u1, v1, height), at(u1, v1, height + ph), at(u0, v0, height + ph)],
                          flat, roof)
            mesh.quad([at(u, v, height + ph) for u, v in pc], flat, roof)
        return
    ridge = height + min(w, d) * 0.38
    e = 0.5  # eaves overhang
    if w >= d:  # ridge along u
        a, b = (-w / 2, 0), (w / 2, 0)
        mesh.quad([at(-w / 2 - e, -d / 2 - e, height), at(w / 2 + e, -d / 2 - e, height), at(b[0] + e, 0, ridge),
                   at(a[0] - e, 0, ridge)], flat, roof)
        mesh.quad([at(w / 2 + e, d / 2 + e, height), at(-w / 2 - e, d / 2 + e, height), at(a[0] - e, 0, ridge),
                   at(b[0] + e, 0, ridge)], flat, roof)
        for s in (-1, 1):
            tri = [at(s * w / 2, -s * d / 2, height), at(s * w / 2, s * d / 2, height), at(s * w / 2, 0, ridge)]
            mesh.quad(tri, [(0, 0)] * 3, wall)
    else:
        mesh.quad([at(-w / 2 - e, d / 2 + e, height), at(-w / 2 - e, -d / 2 - e, height), at(0, -d / 2 - e, ridge),
                   at(0, d / 2 + e, ridge)], flat, roof)
        mesh.quad([at(w / 2 + e, -d / 2 - e, height), at(w / 2 + e, d / 2 + e, height), at(0, d / 2 + e, ridge),
                   at(0, -d / 2 - e, ridge)], flat, roof)
        for s in (-1, 1):
            tri = [at(s * w / 2, s * d / 2, height), at(-s * w / 2, s * d / 2, height), at(0, s * d / 2, ridge)]
            mesh.quad(tri, [(0, 0)] * 3, wall)


def town():
    facades = [material("FacadeA", "#d9d5ca", 0.0, 0.8), material("FacadeB", "#cdbfa8", 0.0, 0.8),
               material("FacadeC", "#a9b8c2", 0.2, 0.5), material("FacadeD", "#b9b3a8", 0.0, 0.8)]
    house_walls = [material("HouseWall", "#e6e0d2", 0.0, 0.9), material("HouseWallWarm", "#d8c4a4", 0.0, 0.9)]
    flat_roofs = [material("RoofFlat", "#8d8f8e", 0.0, 0.9), material("RoofFlatLight", "#b5b4ad", 0.0, 0.9)]
    tiles = [material("RoofTile", "#a4553a", 0.0, 0.9), material("RoofSlate", "#5b6066", 0.0, 0.9),
             material("RoofTileDark", "#7f4634", 0.0, 0.9)]
    mesh = UvMesh("Town")
    rng = np.random.default_rng(12)
    road_list = terrain.roads()
    count = 0

    for t in terrain.TOWNS:
        b = t["block"]
        ca, sa = math.cos(t["angle"]), math.sin(t["angle"])
        reach = int(max(t["rx"], t["ry"]) * 1.3 / b) + 1
        for i in range(-reach, reach + 1):
            for j in range(-reach, reach + 1):
                # Blocks sit between the street lines the terrain map paints at whole multiples.
                u, v = (i + 0.5) * b, (j + 0.5) * b
                bx, by = t["cx"] + u * ca - v * sa, t["cy"] + u * sa + v * ca
                k = float(terrain.town_mask(np.array([bx]), np.array([by]), t)[0])
                if k < 0.3 or rng.uniform() < 0.1:
                    continue
                r = math.hypot((bx - t["cx"]) / t["rx"], (by - t["cy"]) / t["ry"])
                lot = b - 14.0
                if t["name"] == "city" and r < 0.3:
                    kind, n = "tower", 1 if rng.uniform() < 0.5 else 2
                elif t["name"] == "city" and r < 0.62:
                    kind, n = "block", 2
                else:
                    kind, n = "house", 3
                for a in range(n):
                    for c in range(n if kind != "tower" else 1):
                        if kind == "house" and rng.uniform() < 0.25 * (1.3 - k):
                            continue
                        cell_u, cell_v = lot / n, lot / (n if kind != "tower" else 1)
                        lu = u - lot / 2 + (a + 0.5) * cell_u
                        lv = v - lot / 2 + (c + 0.5) * cell_v
                        x, y = t["cx"] + lu * ca - lv * sa, t["cy"] + lu * sa + lv * ca
                        if any(float(terrain.segment_distance(np.array([x]), np.array([y]), pts)[0]) < w / 2 + 16
                               for pts, w in road_list if w > 8):
                            continue
                        z = float(terrain.height(np.array([x]), np.array([y]))[0])
                        if z < terrain.SEA + 2:
                            continue
                        turn = t["angle"] + (math.pi / 2 if rng.uniform() < 0.5 else 0)
                        if kind == "tower":
                            h = STOREY * round(rng.uniform(10, 22) * (1.6 if rng.uniform() < 0.25 else 1) * (1.2 - r))
                            size = (min(cell_u, cell_v) * rng.uniform(0.55, 0.85),) * 2
                            size = (size[0], size[1] * rng.uniform(0.7, 1.0))
                            _building(mesh, rng, (x, y), size, turn, z, h, facades[rng.integers(0, 4)],
                                      flat_roofs[rng.integers(0, 2)])
                        elif kind == "block":
                            h = STOREY * round(rng.uniform(3, 9))
                            size = (cell_u * rng.uniform(0.6, 0.88), cell_v * rng.uniform(0.6, 0.88))
                            _building(mesh, rng, (x, y), size, t["angle"], z, h, facades[rng.integers(0, 4)],
                                      flat_roofs[rng.integers(0, 2)])
                        else:
                            h = rng.uniform(4.5, 7.5)
                            size = (rng.uniform(9, 14), rng.uniform(7, 10))
                            _building(mesh, rng, (x, y), size, turn, z, h, house_walls[rng.integers(0, 2)],
                                      tiles[rng.integers(0, 3)], pitched=True)
                        count += 1
    obj = mesh.build()
    obj.data.shade_flat()
    print(f"town: {count} buildings, {len(obj.data.polygons)} faces")


# ------------------------------------------------------- airfield buildings

def _arch(y, half, wall, rise, n=14, inset=0.0):
    """Barrel-roof outline in the x–z plane at `y`: wall up, arc over, wall down."""
    pts = [Vector((-half + inset, y, 0))]
    for i in range(n + 1):
        t = math.pi * i / n
        pts.append(Vector((-(half - inset) * math.cos(t), y, wall + (rise - inset) * math.sin(t))))
    pts.append(Vector((half - inset, y, 0)))
    return pts


def hangar():
    skin = material("HangarSkin", "#a9b2b7", 0.35, 0.5)
    roof = material("HangarRoof", "#8e989e", 0.4, 0.45)
    door = material("HangarDoor", "#c9ced1", 0.3, 0.5)
    frame = material("Mullion", "#3b4148", 0.6, 0.4)
    office = material("Concrete", "#bdb8ad", 0.0, 0.85)
    glass = material("Window", "#1b2530", 0.3, 0.15)
    stripe = material("HangarStripe", "#2d5d8a", 0.2, 0.5)
    p = Part("Hangar")
    half, depth, wall, rise = 70.0, 80.0, 12.0, 14.0

    front, back = _arch(-depth / 2, half, wall, rise), _arch(depth / 2, half, wall, rise)
    n = len(front)
    # Side walls and the vault, as separate bands so walls and roof differ.
    for i in range(n - 1):
        m = skin if i in (0, n - 2) else roof
        p.add([front[i], front[i + 1], back[i + 1], back[i]], [[0, 1, 2, 3]], m)
    for ring in (front, back):
        c = Vector((0, ring[0].y, 0))
        p.add([c] + ring, [[0, 1 + j, 2 + j] for j in range(n - 1)], skin)
    # Roof ribs.
    for y in range(-30, 31, 20):
        outer, inner = _arch(y - 0.4, half + 0.35, wall, rise + 0.35), _arch(y + 0.4, half + 0.35, wall, rise + 0.35)
        for i in range(1, n - 2):
            p.add([outer[i], outer[i + 1], inner[i + 1], inner[i]], [[0, 1, 2, 3]], frame)

    # Sliding doors: six leaves in a dark frame, a colour band above.
    y = -depth / 2 - 0.25
    box(p, (0, y, 9.2), (124, 0.5, 18.4), frame)
    for k in range(6):
        x = -51.25 + k * 20.5
        box(p, (x, y - 0.3 - 0.25 * (k % 2), 9.0), (20.0, 0.3, 17.6), door)
        box(p, (x, y - 0.5 - 0.25 * (k % 2), 12.5), (17.0, 0.1, 1.6), glass)
    box(p, (0, y - 0.1, 19.6), (124, 0.5, 2.0), stripe)

    # Workshop and office annex along the east side.
    box(p, (half + 11, 4, 4.5), (22, 62, 9), office)
    box(p, (half + 11, 4, 9.3), (23, 63, 0.6), roof)
    for yy in range(-22, 31, 8):
        box(p, (half + 22.05, yy, 6.2), (0.2, 5.4, 1.6), glass)
        box(p, (half + 22.05, yy, 2.6), (0.2, 5.4, 1.6), glass)
    for x in (half + 6, half + 15):
        box(p, (x, 10, 10.4), (4, 5, 1.8), frame)
    # Door gear: top track on outriggers, bottom rails, a dark base band along the walls.
    low = material("CargoSkinLow", "#7d868c", 0.3, 0.6)
    steel = material("Steel", "#d9d9d6", 0.6, 0.4)
    sign = material("CargoSign", "#f2f3f1", 0.0, 0.6)
    box(p, (0, y - 0.55, 18.5), (134, 0.9, 0.7), frame)
    box(p, (0, y - 0.45, 0.06), (134, 0.9, 0.12), frame)
    for s in (-1, 1):
        box(p, (s * (half + 0.12), 0, 1.3), (0.3, depth, 2.6), low)
    box(p, (0, depth / 2 + 0.12, 1.3), (2 * half, 0.3, 2.6), low)
    box(p, (0, y - 0.4, 19.6), (26, 0.12, 1.2), sign)
    # Ridge ventilators and annex details.
    for yy in range(-30, 31, 12):
        cylinder(p, (0, yy, wall + rise - 0.1), (0, yy, wall + rise + 0.9), 0.9, steel, 8)
        cylinder(p, (0, yy, wall + rise + 0.9), (0, yy, wall + rise + 1.2), 1.2, steel, 8, r2=0.2)
    _downpipes(p, (half + 22.3,), -26.8, 8.8, frame)
    _downpipes(p, (half + 22.3,), 34.8, 8.8, frame)
    box(p, (half + 22.1, -24, 1.3), (0.2, 1.4, 2.6), frame)
    box(p, (half + 23.2, -24, 2.9), (2.2, 2.6, 0.2), frame)
    _roller_door(p, half + 11, -27, 6.0, 5.0, door, frame, -1)
    p.build(smooth_angle=30)


FIRE_BAYS = (-18, -6, 6, 18, 30, 42, 54)
"""Bay door offsets from the station centre: client/airsideOps BAYS."""


def fire_station():
    wall = material("StationWall", "#dcd8cf", 0.0, 0.8)
    trim = material("StationRed", "#b3261e", 0.1, 0.6)
    red_door = material("StationDoorRed", "#a3241d", 0.3, 0.5)
    grey_door = material("StationDoor", "#7d8489", 0.3, 0.5)
    roof = material("Roof", "#e4e1da", 0.1, 0.6)
    frame = material("Mullion", "#3b4148", 0.6, 0.4)
    glass = material("Window", "#1b2530", 0.3, 0.15)
    plant = material("Plant", "#8c9196", 0.3, 0.6)
    p = Part("FireStation")
    w, d, h = 92.0, 26.0, 10.0

    # The ops car's bay (+54) lies past the nominal width, so the shed runs on east.
    east = 62.0
    cx, span = (east - w / 2) / 2, east + w / 2
    box(p, (cx, 0, h / 2), (span, d, h), wall)
    box(p, (cx, 0, h + 0.25), (span + 1.2, d + 1.2, 0.5), roof)
    box(p, (cx, d / 2 + 0.2, h - 0.8), (span, 0.4, 1.2), trim)
    for x in FIRE_BAYS:
        m = red_door if x < 12 else grey_door
        box(p, (x, d / 2 + 0.05, 3.5), (9.6, 0.3, 7.2), frame)
        box(p, (x, d / 2 + 0.2, 3.4), (9.0, 0.3, 6.8), m)
        # Door sections and a row of lights.
        for z in (1.7, 3.4, 5.1):
            box(p, (x, d / 2 + 0.36, z), (9.0, 0.05, 0.08), frame)
        box(p, (x, d / 2 + 0.37, 4.25), (7.6, 0.05, 0.9), glass)
    # Canopy lip over the doors.
    box(p, (18, d / 2 + 1.6, 7.6), (84, 3.2, 0.35), roof)

    # Watch room: a tower at the west end with glazing all round.
    tx = -w / 2 + 10
    box(p, (tx, -2, 8), (14, 18, 16), wall)
    box(p, (tx, -2, 14.0), (14.3, 18.3, 2.6), glass)
    for dx in (-7.15, 7.15):
        for dy in range(-10, 7, 4):
            box(p, (tx + dx, dy, 14.0), (0.12, 0.25, 2.6), frame)
    for dy in (-11.15, 7.15):
        for dx in range(-6, 7, 4):
            box(p, (tx + dx, dy, 14.0), (0.25, 0.12, 2.6), frame)
    box(p, (tx, -2, 16.3), (15.6, 19.6, 0.6), roof)
    cylinder(p, (tx + 4, -6, 16.6), (tx + 4, -6, 23), 0.15, frame, 6)
    # Rooftop plant, hose-drying frame.
    for x in (10, 34):
        box(p, (x, -3, h + 1.4), (8, 5, 1.8), plant)
    # Rear windows.
    for x in range(-24, 57, 8):
        box(p, (x, -d / 2 - 0.05, 6.4), (5, 0.2, 1.6), glass)
    p.build(smooth_angle=30)


def _roof_unit(p, x, y, z, mat, frame, size=(3.2, 2.2, 1.5)):
    """Rooftop air handler on a kerb, with a darker grille."""
    box(p, (x, y, z + 0.15), (size[0] + 0.4, size[1] + 0.4, 0.3), frame)
    box(p, (x, y, z + 0.3 + size[2] / 2), size, mat)
    box(p, (x, y - size[1] / 2 - 0.03, z + 0.3 + size[2] * 0.55), (size[0] * 0.7, 0.06, size[2] * 0.5), frame)


def _downpipes(p, xs, y, top, mat):
    for x in xs:
        cylinder(p, (x, y, 0.1), (x, y, top), 0.14, mat, 6)
        box(p, (x, y, top + 0.15), (0.5, 0.4, 0.4), mat)


def _roller_door(p, x, y, w, h, slat, frame, face):
    """Slatted roller door in a frame on a wall facing `face` (±1 along y), proud of the plinth cladding."""
    box(p, (x, y + face * 0.25, h / 2), (w + 0.7, 0.4, h + 0.35), frame)
    box(p, (x, y + face * 0.4, h / 2 - 0.1), (w, 0.2, h - 0.2), slat)
    n = max(3, int(h / 0.9))
    for k in range(1, n):
        box(p, (x, y + face * 0.52, k * h / n), (w, 0.06, 0.07), frame)
    box(p, (x, y + face * 0.55, h + 0.45), (w + 0.5, 0.7, 0.5), frame)


def _truck(p, x, y, cab, body, tyre, dark, length=12.5):
    """Box trailer backed onto a dock with its tractor facing +y."""
    box(p, (x, y + length / 2, 2.55), (2.5, length, 2.7), body)
    box(p, (x, y + length / 2, 1.05), (2.3, length, 0.3), dark)
    box(p, (x, y + length + 1.7, 1.9), (2.4, 2.4, 2.4), cab)
    box(p, (x, y + length + 2.92, 2.35), (2.1, 0.06, 0.9), dark)
    for yy in (y + 1.6, y + 2.9, y + length + 0.3, y + length + 2.2):
        for sx in (-1.05, 1.05):
            cylinder(p, (x + sx - 0.15, yy, 0.5), (x + sx + 0.15, yy, 0.5), 0.5, tyre, 10)


def _uld(p, x, y, mat, edge, z=0.45):
    """Air freight container (LD3-like, one chamfered side) on a dolly."""
    box(p, (x, y, z - 0.12), (1.7, 2.2, 0.16), edge)
    profile = [(-0.78, 0.0), (0.5, 0.0), (0.78, 0.5), (0.78, 1.62), (-0.78, 1.62)]
    rings = [[Vector((x + px, yy, z + pz)) for px, pz in profile] for yy in (y - 1.0, y + 1.0)]
    loft(p, rings, mat)
    for sx in (-0.6, 0.6):
        for sy in (-0.8, 0.8):
            cylinder(p, (x + sx, y + sy - 0.08, 0.16), (x + sx, y + sy + 0.08, 0.16), 0.16, edge, 6)


def cargo():
    skin = material("CargoSkin", "#d3d6d4", 0.3, 0.55)
    low = material("CargoSkinLow", "#7d868c", 0.3, 0.6)
    roof = material("HangarRoof", "#8e989e", 0.4, 0.45)
    fascia = material("CargoBand", "#2f5673", 0.2, 0.55)
    dock = material("Recess", "#2a2d30", 0.0, 0.9)
    frame = material("Mullion", "#3b4148", 0.6, 0.4)
    slat = material("RollerDoor", "#b9bec0", 0.5, 0.45)
    concrete = material("Concrete", "#bdb8ad", 0.0, 0.85)
    glass = material("Window", "#1b2530", 0.3, 0.15)
    steel = material("Steel", "#d9d9d6", 0.6, 0.4)
    light = material("RoofLight", "#dfe6e2", 0.0, 0.35)
    rubber = material("Tire", "#141416", 0.0, 0.9)
    yellow = material("Bollard", "#e2b21c", 0.1, 0.6)
    sign = material("CargoSign", "#f2f3f1", 0.0, 0.6)
    lorry_a = material("TruckWhite", "#e8e9e6", 0.2, 0.5)
    lorry_b = material("TruckBlue", "#2b5f8f", 0.2, 0.5)
    lorry_c = material("TruckRed", "#a8322b", 0.2, 0.5)
    uld = material("UldAlu", "#c4c9cc", 0.75, 0.35)
    uld_b = material("UldBlue", "#3f6f9c", 0.3, 0.5)
    p = Part("Cargo")
    w, d = 150.0, 52.0

    def shed(x0, x1, eave, ridge):
        """A gabled bay from x0 to x1, ridge along x: dark plinth cladding, pale above."""
        plinth = 2.4
        for s in (-1, 1):
            y = s * d / 2
            box(p, ((x0 + x1) / 2, y, plinth / 2), (x1 - x0, 0.5, plinth), low)
            box(p, ((x0 + x1) / 2, y, (plinth + eave) / 2), (x1 - x0, 0.36, eave - plinth), skin)
            # Gutter along the eave.
            box(p, ((x0 + x1) / 2, y + s * 0.45, eave - 0.15), (x1 - x0, 0.4, 0.3), frame)
        for x in (x0, x1):
            gable = [Vector((x, -d / 2, 0)), Vector((x, d / 2, 0)), Vector((x, d / 2, eave)), Vector((x, 0, ridge)), Vector((x, -d / 2, eave))]
            order = [0, 1, 2, 3, 4] if x == x1 else [4, 3, 2, 1, 0]
            p.add(gable, [order], skin)
        for s in (-1, 1):
            a = [Vector((x, s * (d / 2 + 0.7), eave - 0.2)) for x in (x0 - 0.5, x1 + 0.5)]
            b = [Vector((x, 0, ridge + 0.12)) for x in (x0 - 0.5, x1 + 0.5)]
            p.add([a[0], a[1], b[1], b[0]], [[0, 1, 2, 3]] if s < 0 else [[3, 2, 1, 0]], roof)
        # Ridge capping and a row of ventilators.
        box(p, ((x0 + x1) / 2, 0, ridge + 0.2), (x1 - x0 + 1, 0.9, 0.25), frame)
        x = x0 + 8
        while x < x1 - 6:
            cylinder(p, (x, 0, ridge + 0.3), (x, 0, ridge + 1.1), 0.55, steel, 8)
            cylinder(p, (x, 0, ridge + 1.1), (x, 0, ridge + 1.35), 0.8, steel, 8, r2=0.15)
            x += 12
        # Translucent rooflight strips on both slopes.
        slope = (ridge - eave) / (d / 2)
        x = x0 + 10
        while x < x1 - 8:
            for s in (-1, 1):
                for yy in (9, 18):
                    box(p, (x, s * yy, ridge - slope * yy + 0.22), (2.2, 5.0, 0.12), light)
            x += 14

    # High-bay warehouse with a lower sorting hall on the west end.
    shed(-w / 2 + 44, w / 2, 12.5, 16.5)
    shed(-w / 2, -w / 2 + 44, 8.5, 11.5)
    box(p, (15, -d / 2 - 0.35, 11.0), (60, 0.25, 1.5), fascia)
    box(p, (15, -d / 2 - 0.5, 11.0), (22, 0.1, 0.9), sign)
    box(p, (15, d / 2 + 0.35, 11.0), (60, 0.25, 1.5), fascia)
    _downpipes(p, range(-28, 75, 17), -d / 2 - 0.45, 12.2, frame)
    _downpipes(p, range(-28, 75, 17), d / 2 + 0.45, 12.2, frame)
    _downpipes(p, (-72, -55, -38), -d / 2 - 0.45, 8.2, frame)

    # Airside: freight doors under a continuous canopy, bollards, floodlights.
    for x in range(-18, 67, 14):
        _roller_door(p, x, -d / 2, 9.0, 6.2, slat, frame, -1)
        for sx in (-5.4, 5.4):
            cylinder(p, (x + sx, -d / 2 - 1.4, 0), (x + sx, -d / 2 - 1.4, 1.1), 0.16, yellow, 6)
    for x in (-66, -52):
        _roller_door(p, x, -d / 2, 6.0, 4.6, slat, frame, -1)
    box(p, (24, -d / 2 - 2.6, 7.6), (98, 5.2, 0.3), roof)
    box(p, (24, -d / 2 - 5.1, 7.4), (98, 0.25, 0.7), frame)
    for x in range(-25, 74, 14):
        cylinder(p, (x, -d / 2 - 0.3, 9.4), (x, -d / 2 - 4.9, 7.8), 0.08, frame, 5)
    for x in range(-20, 71, 30):
        box(p, (x, -d / 2 - 0.6, 12.0), (1.2, 0.5, 0.35), frame)
    box(p, (-40, -d / 2 - 0.25, 1.1), (1.1, 0.12, 2.2), frame)

    # Landside: raised dock with shelters, levellers, steps, a canopy on posts.
    box(p, (14, d / 2 + 1.6, 0.6), (112, 3.2, 1.2), concrete)
    for x in range(-36, 65, 10):
        box(p, (x, d / 2 + 0.2, 3.4), (3.4, 0.4, 3.6), dock)
        for sx in (-1.85, 1.85):
            box(p, (x + sx, d / 2 + 0.75, 3.4), (0.35, 0.9, 3.8), rubber)
        box(p, (x, d / 2 + 0.75, 5.35), (4.05, 0.9, 0.4), rubber)
        box(p, (x, d / 2 + 3.3, 0.9), (0.9, 0.25, 0.5), rubber)
    box(p, (14, d / 2 + 4.0, 7.4), (114, 8.0, 0.3), roof)
    for x in range(-41, 70, 10):
        cylinder(p, (x, d / 2 + 7.6, 0), (x, d / 2 + 7.6, 7.3), 0.14, frame, 6)
    for i in range(5):
        box(p, (-44.5 - 0.3 * i, d / 2 + 1.6, 1.08 - 0.24 * i), (0.3, 2.6, 0.24), concrete)
    trucks = ((-26, lorry_a, lorry_a), (-6, lorry_b, lorry_a), (4, lorry_a, lorry_c), (34, lorry_a, lorry_b), (54, lorry_c, lorry_a))
    for x, cab, body in trucks:
        _truck(p, x, d / 2 + 3.3, cab, body, rubber, frame)
    # Sorting-hall van doors.
    for x in (-68, -60, -52):
        _roller_door(p, x, d / 2, 3.6, 3.8, slat, frame, 1)

    # Office block on the east end: storeys of ribbon glazing, parapet, plant, stair.
    ox = w / 2 + 9
    box(p, (ox, 6, 5.6), (18, 30, 11.2), concrete)
    box(p, (ox, 6, 11.5), (18.6, 30.6, 0.6), frame)
    box(p, (ox, 6, 11.3), (17.4, 29.4, 0.3), roof)
    for z in (2.6, 6.0, 9.2):
        box(p, (ox, -9.08, z), (15.4, 0.2, 1.7), glass)
        box(p, (ox + 9.08, 6, z), (0.2, 27, 1.7), glass)
        for k in range(-3, 4):
            box(p, (ox + k * 2.2, -9.2, z), (0.1, 0.1, 1.7), frame)
        for k in range(-6, 7):
            box(p, (ox + 9.2, 6 + k * 2.05, z), (0.1, 0.1, 1.7), frame)
    box(p, (ox, -10.6, 3.4), (6, 3.0, 0.25), frame)
    box(p, (ox, -9.1, 1.4), (3.2, 0.25, 2.8), glass)
    _roof_unit(p, ox - 4, 12, 11.4, steel, frame)
    _roof_unit(p, ox + 3, 14, 11.4, steel, frame)
    _roof_unit(p, ox + 2, 0, 11.4, steel, frame, (2.2, 2.2, 1.1))
    cylinder(p, (ox - 6, -4, 11.4), (ox - 6, -4, 16.5), 0.08, frame, 5)

    # Freight waiting on the airside apron: rows of containers and pallets.
    for row, x0 in enumerate((-10, 10, 44)):
        for k in range(5 - row):
            for lane in range(2):
                _uld(p, x0 + k * 2.3, -d / 2 - 12 - lane * 3.2, uld_b if (k + lane + row) % 4 == 0 else uld, frame)
    for k in range(6):
        x, y = -30 + (k % 3) * 2.6, -d / 2 - 9 - (k // 3) * 2.8
        box(p, (x, y, 0.1), (2.0, 2.4, 0.2), frame)
        box(p, (x, y, 0.2 + 0.55 + 0.1 * (k % 2)), (1.8, 2.2, 1.1 + 0.2 * (k % 2)), concrete)
    p.build(smooth_angle=30)


def fuel_farm():
    tank = material("TankWhite", "#ecebe6", 0.2, 0.45)
    steel = material("Steel", "#d9d9d6", 0.6, 0.4)
    bund = material("Concrete", "#bdb8ad", 0.0, 0.85)
    floor = material("BundFloor", "#8a8983", 0.0, 0.95)
    pipe = material("Pipe", "#b8a33a", 0.4, 0.5)
    band = material("TankBand", "#2d5d8a", 0.2, 0.5)
    plant = material("Plant", "#8c9196", 0.3, 0.6)
    p = Part("FuelFarm")
    box(p, (0, 0, 0.1), (96, 58, 0.2), floor)
    for x, y, sx, sy in ((0, 29, 96, 0.6), (0, -29, 96, 0.6), (48, 0, 0.6, 58), (-48, 0, 0.6, 58)):
        box(p, (x, y, 0.8), (sx, sy, 1.6), bund)
    for i, x in enumerate((-30, 0, 30)):
        for y in (-13, 13):
            r, h = 10.5, 12.0 + (i % 2)
            cylinder(p, (x, y, 0.2), (x, y, h), r, tank, 28)
            cylinder(p, (x, y, h), (x, y, h + 1.6), r, tank, 28, r2=0.6)
            cylinder(p, (x, y, h - 2.2), (x, y, h - 1.4), r + 0.06, band, 28)
            # Spiral stair approximated by a rail post and platform.
            box(p, (x + r + 0.5, y, h / 2), (0.25, 0.9, h), steel)
            box(p, (x + r * 0.5, y, h + 0.9), (r, 1.0, 0.12), steel)
    # Pipe run and pump house.
    cylinder(p, (-44, 0, 0.9), (44, 0, 0.9), 0.35, pipe, 8)
    for x in (-30, 0, 30):
        cylinder(p, (x, -3, 0.9), (x, 3, 0.9), 0.3, pipe, 8)
    box(p, (58, -12, 2.5), (12, 16, 5), plant)
    box(p, (58, -12, 5.2), (13, 17, 0.4), steel)
    cylinder(p, (44, 0, 0.9), (58, -6, 0.9), 0.35, pipe, 8)
    p.build(smooth_angle=40)
