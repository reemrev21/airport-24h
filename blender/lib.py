"""
Geometry helpers shared by the model scripts.

Meshes are assembled from plain vertex/face lists (lofts, lathes, boxes,
surface patches) so every model is reproducible from code alone.

Axes are Blender's: x forward/east, y left/north, z up. The glTF exporter
turns that into three.js (x, z, -y), which is exactly the scene's mapping of
simulation coordinates, so buildings can be modelled in sim metres directly.
"""
import math

import bmesh
import bpy
from mathutils import Vector


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------- materials

def _linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name, color, metallic=0.0, roughness=0.5, backface_culling=True):
    """Named PBR material. The app swaps some of them by name at runtime."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    h = color.lstrip("#")
    rgb = [_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)]
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    m.diffuse_color = (*rgb, 1.0)
    m.use_backface_culling = backface_culling
    return m


# ------------------------------------------------------------------ builder

class Part:
    """Accumulates faces per material, then becomes one Blender object."""

    def __init__(self, name):
        self.name = name
        self.verts = []
        self.faces = []
        self.face_mats = []
        self.mats = []

    def _mat(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def add(self, verts, faces, mat):
        base = len(self.verts)
        idx = self._mat(mat)
        self.verts.extend(Vector(v) for v in verts)
        for f in faces:
            self.faces.append([base + i for i in f])
            self.face_mats.append(idx)

    def build(self, smooth_angle=35.0, fix_normals=True, parent=None, location=(0, 0, 0)):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([tuple(v) for v in self.verts], [], self.faces)
        for m in self.mats:
            mesh.materials.append(m)
        for poly, mi in zip(mesh.polygons, self.face_mats):
            poly.material_index = mi
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        if fix_normals:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(smooth_angle))
        obj = bpy.data.objects.new(self.name, mesh)
        obj.location = location
        bpy.context.scene.collection.objects.link(obj)
        if parent:
            obj.parent = parent
        return obj


def empty(name, location=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.location = location
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


# --------------------------------------------------------------- primitives

def loft(part, rings, mat, cap_start=True, cap_end=True, closed=True, mats=None):
    """Skin consecutive rings (equal point counts). `mats[i]` overrides the
    material of the band between ring i and i+1."""
    for i in range(len(rings) - 1):
        _add_band(part, rings[i], rings[i + 1], closed, mats[i] if mats else mat)
    if cap_start:
        fan(part, rings[0], mat)
    if cap_end:
        fan(part, rings[-1], mat)


def _add_band(part, r0, r1, closed, mat):
    n = len(r0)
    seg = n if closed else n - 1
    faces = [[j, (j + 1) % n, n + (j + 1) % n, n + j] for j in range(seg)]
    part.add(list(r0) + list(r1), faces, mat)


def fan(part, ring, mat):
    c = sum((Vector(p) for p in ring), Vector()) / len(ring)
    n = len(ring)
    part.add([c] + list(ring), [[0, 1 + j, 1 + (j + 1) % n] for j in range(n)], mat)


def lathe(part, profile, center, segments=28, z_scale_below=1.0, mats=None, mat=None):
    """Revolve (axial, radius) points around an x-parallel axis through
    `center`; axial runs toward -x (front of a nacelle first)."""
    cx, cy, cz = center
    rings = []
    for ax, r in profile:
        if r < 1e-6:
            rings.append(Vector((cx - ax, cy, cz)))  # on the axis: a single apex
            continue
        ring = []
        for k in range(segments):
            t = 2 * math.pi * k / segments
            y, z = r * math.cos(t), r * math.sin(t)
            if z < 0:
                z *= z_scale_below
            ring.append(Vector((cx - ax, cy + y, cz + z)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        a, b, m = rings[i], rings[i + 1], mats[i] if mats else mat
        if isinstance(a, Vector):
            part.add([a] + b, [[0, 1 + (j + 1) % segments, 1 + j] for j in range(segments)], m)
        elif isinstance(b, Vector):
            part.add([b] + a, [[0, 1 + j, 1 + (j + 1) % segments] for j in range(segments)], m)
        else:
            _add_band(part, a, b, True, m)


def box(part, center, size, mat):
    cx, cy, cz = center
    sx, sy, sz = (s / 2 for s in size)
    v = [(cx + x * sx, cy + y * sy, cz + z * sz) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    faces = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
    part.add(v, faces, mat)


def cylinder(part, a, b, r, mat, segments=12, r2=None):
    """Capped cylinder (or frustum) between points a and b."""
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    u = axis.orthogonal().normalized()
    w = axis.cross(u)
    ra, rb = r, (r if r2 is None else r2)
    ring_a = [a + (u * math.cos(t) + w * math.sin(t)) * ra for t in _angles(segments)]
    ring_b = [b + (u * math.cos(t) + w * math.sin(t)) * rb for t in _angles(segments)]
    _add_band(part, ring_a, ring_b, True, mat)
    fan(part, ring_a, mat)
    fan(part, ring_b, mat)


def sphere(part, center, radius, mat, segments=12, rings=8, scale=(1, 1, 1)):
    cx, cy, cz = center
    pts = []
    for i in range(1, rings):
        phi = math.pi * i / rings
        ring = []
        for t in _angles(segments):
            ring.append(Vector((
                cx + radius * scale[0] * math.sin(phi) * math.cos(t),
                cy + radius * scale[1] * math.sin(phi) * math.sin(t),
                cz + radius * scale[2] * math.cos(phi),
            )))
        pts.append(ring)
    top = Vector((cx, cy, cz + radius * scale[2]))
    bottom = Vector((cx, cy, cz - radius * scale[2]))
    for i in range(len(pts) - 1):
        _add_band(part, pts[i], pts[i + 1], True, mat)
    n = segments
    part.add([top] + pts[0], [[0, 1 + (j + 1) % n, 1 + j] for j in range(n)], mat)
    part.add([bottom] + pts[-1], [[0, 1 + j, 1 + (j + 1) % n] for j in range(n)], mat)


def extrude_x(part, profile, x0, x1, mat, cap=True):
    """Extrude a closed (y, z) profile along x."""
    r0 = [Vector((x0, y, z)) for y, z in profile]
    r1 = [Vector((x1, y, z)) for y, z in profile]
    _add_band(part, r0, r1, True, mat)
    if cap:
        fan(part, r0, mat)
        fan(part, r1, mat)


def _angles(n):
    return [2 * math.pi * k / n for k in range(n)]


# ------------------------------------------------------------------ airfoil

def airfoil(n=10, thickness=0.12, camber=0.02):
    """Closed ring of (chordwise 0..1, normal offset) points: upper surface
    from the trailing edge to the leading edge, then the lower surface back."""
    xs = [0.5 * (1 - math.cos(math.pi * i / n)) for i in range(n + 1)]

    def half(x):
        return 5 * thickness * (0.2969 * math.sqrt(x) - 0.1260 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4)

    def mean(x):
        return camber * math.sin(math.pi * x) * 0.5

    upper = [(x, mean(x) + half(x)) for x in reversed(xs)]
    lower = [(x, mean(x) - half(x)) for x in xs[1:-1]]
    return upper + lower


def wing_section(le, chord, thickness, tilt_deg, camber=0.02, n=10, sweep_dir=(-1, 0, 0)):
    """Airfoil ring with its leading edge at `le`. `tilt_deg` rotates the
    thickness direction about x: 0 for a wing (thickness up), 90 for a fin."""
    le = Vector(le)
    t = math.radians(tilt_deg)
    normal = Vector((0, -math.sin(t), math.cos(t)))
    chord_dir = Vector(sweep_dir)
    return [le + chord_dir * (x * chord) + normal * (y * chord) for x, y in airfoil(n, thickness, camber)]


# ------------------------------------------------------------------- export

def export(path, texcoords=False):
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=texcoords,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        use_selection=False,
    )
