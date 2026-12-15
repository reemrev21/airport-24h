"""
The country around the airfield: a coastal plain with the sea to the south,
farmland and woods around the field, a city to the north-east and a mountain
range on the northern horizon. Everything is a function of simulation
coordinates (x east, y north, metres), so the meshes, their colour maps and
the tree positions all agree.

Writes
  public/models/terrain.glb         Inner (12 km, fine) and Outer (120 km) meshes, with UVs
  public/textures/terrain_*.webp    their colour maps (the app applies them)
  public/models/scenery.json        tree positions

The airfield itself stays dead flat at z = 0: the app lays the pavement on it.
"""
import json
import os

import bpy
import numpy as np

SEA = -3.0
"""Sea level; the airfield is at 0."""

# Inner mesh and texture: sim-metre bounds.
INNER = (-6000.0, -5000.0, 6000.0, 7000.0)
OUTER = (-60000.0, -60000.0, 60000.0, 60000.0)
INNER_CELLS, OUTER_CELLS = 200, 200
INNER_PX, OUTER_PX = 4096, 2048

# Dead-flat airfield (x0, y0, x1, y1) and the mown rectangle the app draws on it.
FIELD = (-2500.0, -430.0, 2200.0, 880.0)
FIELD_MARGIN = 350.0

TOWNS = [
    # centre, radii, street-grid angle (rad), block size, ground height
    dict(name="city", cx=4700.0, cy=2800.0, rx=2000.0, ry=1500.0, angle=0.35, block=96.0, z=9.0),
    dict(name="village", cx=-3700.0, cy=-1350.0, rx=620.0, ry=420.0, angle=-0.2, block=70.0, z=5.0),
    dict(name="suburb", cx=-1200.0, cy=3300.0, rx=900.0, ry=600.0, angle=0.1, block=80.0, z=10.0),
]


# -------------------------------------------------------------------- noise

def _hash(ix, iy, seed):
    with np.errstate(over="ignore"):
        h = (ix.astype(np.int64).astype(np.uint32) * np.uint32(374761393)
             + iy.astype(np.int64).astype(np.uint32) * np.uint32(668265263)
             + np.uint32((seed * 2246822519) & 0xFFFFFFFF))
        h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
        h = h ^ (h >> np.uint32(16))
    return h.astype(np.float32) / np.float32(4294967296.0)


def vnoise(x, y, seed):
    """Smooth value noise, 0..1, period-free."""
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = (x - ix).astype(np.float32), (y - iy).astype(np.float32)
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    a, b = _hash(ix, iy, seed), _hash(ix + 1, iy, seed)
    c, d = _hash(ix, iy + 1, seed), _hash(ix + 1, iy + 1, seed)
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy


def fbm(x, y, seed, octaves, freq, gain=0.5, ridged=False):
    total, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        n = vnoise(x * freq + 17.3 * o, y * freq - 9.1 * o, seed + o * 101)
        if ridged:
            n = 1 - np.abs(2 * n - 1)
        total = total + n * amp
        norm += amp
        amp *= gain
        freq *= 2.03
    return total / norm


def smooth(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


# ------------------------------------------------------------------- layout

def rect_mask(x, y, rect, margin):
    """1 inside the rectangle, easing to 0 `margin` outside it."""
    x0, y0, x1, y1 = rect
    dx = np.maximum(np.maximum(x0 - x, x - x1), 0)
    dy = np.maximum(np.maximum(y0 - y, y - y1), 0)
    return 1 - smooth(0, margin, np.hypot(dx, dy))


def town_mask(x, y, t, soft=0.35):
    """1 in the built-up core, easing to 0 at the (ragged) edge."""
    r = np.hypot((x - t["cx"]) / t["rx"], (y - t["cy"]) / t["ry"])
    r = r + 0.35 * (fbm(x, y, 71, 3, 1 / 700.0) - 0.5)
    return 1 - smooth(1 - soft, 1, r)


def coast_offset(x, y):
    """Metres inland of the shoreline (negative out to sea)."""
    line = (-2700 - 420 * np.sin(x / 4200.0 + 0.6)
            + 3600 * (fbm(x, x * 0 + 3.0, 5, 3, 1 / 26000.0) - 0.5)
            + 900 * (fbm(x, x * 0 + 8.0, 6, 3, 1 / 5000.0) - 0.5))
    line = np.minimum(line, -1500)
    return y - line + 260 * (fbm(x, y, 7, 4, 1 / 1300.0) - 0.5)


ISLANDS = [(-6500, -7200, 950, 170), (3800, -8600, 1400, 280), (11500, -6200, 800, 110), (-19000, -11000, 2200, 420)]


def height(x, y):
    x = np.asarray(x, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)
    plain = 7 + 10 * (fbm(x, y, 1, 4, 1 / 2600.0) - 0.5) * 2
    plain = np.maximum(plain, 1.5)
    north = y + 2600 * (fbm(x, y, 2, 2, 1 / 9000.0) - 0.5) * 2
    foot = smooth(2600, 8000, north) * 150 * fbm(x, y, 4, 4, 1 / 1900.0)
    m = smooth(6500, 19000, north)
    mount = m * (120 + 1700 * fbm(x, y, 3, 6, 1 / 9000.0, ridged=True) ** 1.7 * (0.35 + 0.65 * m))
    side = (smooth(9000, 22000, np.abs(x)) * smooth(2200, 7000, np.abs(y))
            * 520 * fbm(x, y, 8, 5, 1 / 6000.0, ridged=True) ** 1.5)
    land = plain + foot + mount + side

    for t in TOWNS:
        land = lerp(land, t["z"], 0.9 * town_mask(x, y, t, soft=0.6))

    d = coast_offset(x, y)
    seabed = SEA - 1.5 - 45 * smooth(0, 3500, -d)
    h = lerp(seabed, land, smooth(-160, 420, d))
    for ix, iy, r, top in ISLANDS:
        rr = ((x - ix) ** 2 + (y - iy) ** 2) / (r * r)
        h = h + top * np.exp(-rr * 2.2) * (0.6 + 0.8 * fbm(x, y, 9, 4, 1 / 500.0))
    return lerp(h, -0.06, rect_mask(x, y, FIELD, FIELD_MARGIN))


def forest_mask(x, y, h, slope):
    """0..1 density of woodland."""
    n = fbm(x, y, 11, 4, 1 / 1500.0)
    woods = smooth(0.52, 0.62, n)
    hills = smooth(35, 140, h) * (1 - smooth(900, 1250, h + 500 * (fbm(x, y, 13, 3, 1 / 2500.0) - 0.5)))
    f = np.maximum(woods * 0.9, hills * smooth(0.38, 0.52, fbm(x, y, 12, 4, 1 / 1700.0) + 0.12))
    f = f * (1 - smooth(0.55, 0.9, slope)) * smooth(SEA + 2.5, SEA + 6, h)
    f = f * (1 - rect_mask(x, y, FIELD, 120.0))
    for t in TOWNS:
        f = f * (1 - town_mask(x, y, t))
    return f


# -------------------------------------------------------------------- roads

def _coast_road():
    xs = np.arange(-6400.0, 6401.0, 400.0)
    # Walk each point north from the sea until it is 260 m inland.
    pts = []
    for x in xs:
        ys = np.arange(-4500.0, 0.0, 20.0)
        d = coast_offset(np.full_like(ys, x), ys)
        i = int(np.argmax(d > 260))
        pts.append((float(x), float(ys[i])))
    return pts


def roads():
    """(points, width) polylines painted into the inner colour map."""
    fx0, fy0, fx1, fy1 = -2290.0, -405.0, 1990.0, 862.0
    return [
        ([(fx0, fy0), (fx1, fy0), (fx1, fy1), (fx0, fy1), (fx0, fy0)], 6.0),  # perimeter track
        ([(790, 600), (1500, 640), (2050, 760), (2500, 1150), (3200, 1900), (3900, 2400), (4700, 2800)], 14.0),
        ([(-790, 600), (-1500, 640), (-2150, 700), (-2700, 620), (-3250, 250), (-3600, -500), (-3700, -1350)], 10.0),
        ([(-6400, 3300), (-4200, 3650), (-3000, 3700), (-1200, 3450), (0, 3400), (2500, 3300), (4700, 3500),
          (6400, 4300)], 22.0),
        ([(0, 3400), (150, 2400), (350, 1500), (700, 900), (790, 600)], 12.0),
        (_coast_road(), 9.0),
        ([(-3700, -1350), (-3900, -900), (-4600, 600), (-4500, 2200), (-4200, 3650)], 8.0),
        ([(4700, 2800), (5200, 1500), (5000, 300), (4300, -700), (3600, -1250)], 9.0),
    ]


def segment_distance(px, py, pts):
    d = np.full(np.shape(px), 1e9, dtype=np.float32)
    for (ax, ay), (bx, by) in zip(pts[:-1], pts[1:]):
        vx, vy = bx - ax, by - ay
        t = np.clip(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy), 0, 1)
        d = np.minimum(d, np.hypot(px - (ax + t * vx), py - (ay + t * vy)).astype(np.float32))
    return d


def road_cover(x, y, px):
    """(cover 0..1, wide) for a band of the colour map; `px` is metres per pixel."""
    cover = np.zeros(x.shape, dtype=np.float32)
    wide = np.zeros(x.shape, dtype=np.float32)
    xs, ys = x[0], y[:, 0]
    for pts, width in roads():
        for a, b in zip(pts[:-1], pts[1:]):
            pad = width + 2 * px
            if max(a[1], b[1]) + pad < ys[0] or min(a[1], b[1]) - pad > ys[-1]:
                continue
            i0 = int(np.searchsorted(xs, min(a[0], b[0]) - pad))
            i1 = int(np.searchsorted(xs, max(a[0], b[0]) + pad))
            if i1 <= i0:
                continue
            d = segment_distance(x[:, i0:i1], y[:, i0:i1], [a, b])
            c = 1 - smooth(width / 2 - px * 0.3, width / 2 + px * 0.9, d)
            cover[:, i0:i1] = np.maximum(cover[:, i0:i1], c)
            if width > 12:
                wide[:, i0:i1] = np.maximum(wide[:, i0:i1], 1 - smooth(0.4, 1.4, d))
    return cover, wide


# ------------------------------------------------------------------- colour

def rgb(hex_):
    h = hex_.lstrip("#")
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], dtype=np.float32)


CROPS = [rgb(c) for c in ("#7f9150", "#93994f", "#b9a962", "#86735a", "#5f7d43", "#a0a865", "#6d8a4a", "#c4b677",
                           "#75804a", "#8d7f5e")]


def _fields(x, y):
    """Patchwork of fields: (id 0..1, distance to the field's edge in metres)."""
    a = 0.3
    u = x * np.cos(a) + y * np.sin(a) + 160 * (fbm(x, y, 21, 2, 1 / 1500.0) - 0.5)
    v = -x * np.sin(a) + y * np.cos(a) + 160 * (fbm(x, y, 22, 2, 1 / 1500.0) - 0.5)
    s = 300.0
    gu, gv = np.floor(u / s), np.floor(v / s)
    f1 = np.full(x.shape, 1e9, dtype=np.float32)
    f2 = np.full(x.shape, 1e9, dtype=np.float32)
    cid = np.zeros(x.shape, dtype=np.float32)
    for du in (-1, 0, 1):
        for dv in (-1, 0, 1):
            cu, cv = gu + du, gv + dv
            pu = (cu + 0.12 + 0.76 * _hash(cu, cv, 31)) * s
            pv = (cv + 0.12 + 0.76 * _hash(cu, cv, 32)) * s
            d = np.maximum(np.abs(u - pu), np.abs(v - pv) * 1.35).astype(np.float32)
            closer = d < f1
            f2 = np.where(closer, f1, np.minimum(f2, d))
            cid = np.where(closer, _hash(cu, cv, 33), cid)
            f1 = np.where(closer, d, f1)
    return cid, (f2 - f1) * 0.5, u, v


def colour(x, y, px, fine):
    """sRGB colour map for sample points on a regular grid (`px` metres apart)."""
    h = height(x, y).astype(np.float32)
    gy, gx = np.gradient(h, px)
    slope = np.hypot(gx, gy)
    d = coast_offset(x, y)

    def mix(base, tint, k):
        return base + (tint - base) * k[..., None]

    # Meadow, mottled at a few scales.
    n1 = fbm(x, y, 41, 4, 1 / 420.0)
    n2 = fbm(x, y, 42, 3, 1 / 60.0) if fine else 0.5 + 0 * n1
    col = mix(rgb("#687a49"), rgb("#84905a"), n1)
    col = col * (0.9 + 0.2 * n2)[..., None]

    # Farmland on the plain.
    cid, edge, u, v = _fields(x, y)
    idx = np.minimum((cid * len(CROPS)).astype(np.int32), len(CROPS) - 1)
    crop = np.stack(CROPS)[idx]
    crop = crop * (0.86 + 0.28 * ((cid * 7.31) % 1.0))[..., None]
    if fine:
        along = np.where(((cid * 13.7) % 1.0) > 0.5, u, v)
        crop = crop * (1 + 0.05 * np.sin(along * (2 * np.pi / 15.0)))[..., None]
        crop = crop * (0.93 + 0.14 * n2)[..., None]
    hedge = 1 - smooth(2.0, 7.0 if fine else px * 0.5, edge)
    crop = mix(crop, rgb("#3f5532"), hedge * (0.75 if fine else 0.35))
    farm = (1 - smooth(30, 70, h)) * (1 - smooth(0.06, 0.14, slope)) * smooth(250, 600, d)
    farm = farm * smooth(0.3, 0.42, fbm(x, y, 43, 2, 1 / 5000.0) + 0.18)
    col = mix(col, crop, farm)

    # Woodland.
    forest = forest_mask(x, y, h, slope)
    canopy = fbm(x, y, 44, 3, 1 / 14.0) if fine else 0.5 + 0 * n1
    wood = mix(rgb("#2f4429"), rgb("#476238"), fbm(x, y, 45, 3, 1 / 260.0))
    wood = wood * (0.72 + 0.56 * canopy)[..., None]
    col = mix(col, wood, smooth(0.25, 0.6, forest))

    # Rock and scree where it is steep or high; pale summits.
    # Alpine grass above the tree line, rock where it is steep or very high, snow on the summits.
    rough = fbm(x, y, 47, 4, 1 / 900.0) - 0.5
    alpine = mix(rgb("#7c7f57"), rgb("#8a7f62"), fbm(x, y, 49, 3, 1 / 1200.0))
    col = mix(col, alpine, smooth(950, 1300, h + 400 * rough) * (1 - smooth(0.25, 0.6, forest)))
    rock = np.maximum(smooth(0.5, 0.9, slope), smooth(1500, 1900, h + 500 * rough))
    stone = mix(rgb("#6f6a5f"), rgb("#8f8a7e"), fbm(x, y, 46, 4, 1 / 300.0))
    col = mix(col, stone, rock)
    col = mix(col, rgb("#dfe2e3"), smooth(1750, 2050, h + 500 * rough) * (1 - smooth(0.7, 1.1, slope)))

    # Towns: pavement-grey ground with a street grid; the buildings are models.
    for t in TOWNS:
        k = town_mask(x, y, t)
        ground = mix(rgb("#8f8c84"), rgb("#7c8a5e"), smooth(0.55, 0.7, fbm(x, y, 48, 3, 1 / 220.0)))
        if fine:
            ca, sa = np.cos(t["angle"]), np.sin(t["angle"])
            tu = (x - t["cx"]) * ca + (y - t["cy"]) * sa
            tv = -(x - t["cx"]) * sa + (y - t["cy"]) * ca
            b = t["block"]
            du = np.abs((tu / b + 0.5) % 1.0 - 0.5) * b
            dv = np.abs((tv / b + 0.5) % 1.0 - 0.5) * b
            street = 1 - smooth(4.0, 4.0 + px, np.minimum(du, dv))
            ground = mix(ground, rgb("#4f5153"), street)
        col = mix(col, ground, k)

    # The airfield's own grass, to meet the mown rectangle the app draws.
    field = rect_mask(x, y, FIELD, 160.0)
    col = mix(col, rgb("#6b7a4f") * (0.94 + 0.12 * n1)[..., None], field)

    if fine:
        cover, wide = road_cover(x, y, px)
        col = mix(col, rgb("#55585a"), cover)
        col = mix(col, rgb("#c9c9c2"), wide * 0.5)

    # Beach, then the seabed darkening with depth (seen through the water).
    col = mix(col, rgb("#cdbf96"), (1 - smooth(SEA + 1.2, SEA + 3.2, h)) * (1 - field))
    depth = np.maximum(SEA - h, 0)
    col = mix(col, rgb("#5f8f8c"), smooth(0.0, 2.5, depth))
    col = mix(col, rgb("#1c3f4e"), smooth(1.0, 32, depth))

    # Relief the coarse mesh cannot light: steeper is darker, south faces brighter.
    relief = 1 - 0.3 * smooth(0.1, 1.0, slope) - 0.45 * np.clip(gy, -0.8, 0.8) * smooth(0.03, 0.3, slope)
    return np.clip(col * relief[..., None], 0, 1)


def colour_map(bounds, size, fine):
    x0, y0, x1, y1 = bounds
    px = (x1 - x0) / size
    xs = x0 + (np.arange(size) + 0.5) * px
    ys = y0 + (np.arange(size) + 0.5) * px
    out = np.empty((size, size, 3), dtype=np.float32)
    band, pad = 256, 2
    for j0 in range(0, size, band):
        a, b = max(0, j0 - pad), min(size, j0 + band + pad)
        x, y = np.meshgrid(xs, ys[a:b])
        out[j0:j0 + band] = colour(x, y, px, fine)[j0 - a:j0 - a + min(band, size - j0)]
        print(f"  colour map {size}px: {min(size, j0 + band)}/{size}", flush=True)
    return out


SEA_DEPTH_PX = 2048
SEA_DEPTH_RANGE = 10.0
"""Metres of water the depth map spans; the shoreline is at 0.1."""


def sea_depth_map(bounds, size):
    """Water depth over `bounds` for the app's sea shader (shallows, surf):
    grey = 0.1 + depth / SEA_DEPTH_RANGE, so dry land just above the tide is below 0.1."""
    x0, y0, x1, y1 = bounds
    px = (x1 - x0) / size
    xs = x0 + (np.arange(size) + 0.5) * px
    ys = y0 + (np.arange(size) + 0.5) * px
    out = np.empty((size, size), dtype=np.float32)
    band = 256
    for j0 in range(0, size, band):
        x, y = np.meshgrid(xs, ys[j0:j0 + band])
        out[j0:j0 + band] = np.clip(0.1 + (SEA - height(x, y)) / SEA_DEPTH_RANGE, 0, 1)
    return np.repeat(out[..., None], 3, axis=2)


def save_image(pixels, path, quality=80):
    """Writes an (h, w, 3) sRGB array, row 0 at the bottom, as WebP."""
    h, w, _ = pixels.shape
    img = bpy.data.images.new("out", w, h, alpha=False)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = pixels
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = path
    img.file_format = "WEBP"
    img.save(quality=quality)
    bpy.data.images.remove(img)
    print(f"wrote {os.path.normpath(path)} ({os.path.getsize(path) // 1024} KB)")


def downsample(pixels):
    h, w, c = pixels.shape
    return pixels.reshape(h // 2, 2, w // 2, 2, c).mean(axis=(1, 3))


# --------------------------------------------------------------------- mesh

def _grid_mesh(name, bounds, cells, sink=None, skirt=0.0):
    """Height-field grid with UVs spanning `bounds`. `sink` (bounds, metres)
    lowers the vertices strictly inside a rectangle, where a finer mesh sits on
    top; `skirt` drops a wall around the rim to hide the seam from the side."""
    x0, y0, x1, y1 = bounds
    n = cells + 1
    xs = np.linspace(x0, x1, n)
    ys = np.linspace(y0, y1, n)
    x, y = np.meshgrid(xs, ys)
    z = height(x, y)
    if sink:
        (sx0, sy0, sx1, sy1), drop = sink
        inside = (x > sx0 + 1) & (x < sx1 - 1) & (y > sy0 + 1) & (y < sy1 - 1)
        z = np.where(inside, z - drop, z)
    verts = np.stack([x.ravel(), y.ravel(), z.ravel()], axis=1)
    uv = np.stack([((x - x0) / (x1 - x0)).ravel(), ((y - y0) / (y1 - y0)).ravel()], axis=1)
    i, j = np.meshgrid(np.arange(cells), np.arange(cells))
    a = (j * n + i).ravel()
    faces = np.stack([a, a + 1, a + n + 1, a + n], axis=1)

    if skirt:
        # Once round the rim, corners counted once, back to the start.
        e = np.arange(n - 1)
        rim = np.concatenate([e, e * n + n - 1, n * n - 1 - e, (n - 1 - e) * n, [0]])
        base = len(verts)
        low = verts[rim].copy()
        low[:, 2] -= skirt
        verts = np.concatenate([verts, low])
        uv = np.concatenate([uv, uv[rim]])
        k = np.arange(len(rim) - 1)
        faces = np.concatenate([faces, np.stack([rim[k + 1], rim[k], base + k, base + k + 1], axis=1)])

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts.tolist(), [], faces.tolist())
    layer = mesh.uv_layers.new(name="UVMap")
    loops = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get("vertex_index", loops)
    layer.data.foreach_set("uv", uv[loops].ravel())
    mesh.shade_smooth()
    mat = bpy.data.materials.get("Terrain") or bpy.data.materials.new("Terrain")
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


# -------------------------------------------------------------------- trees

TREE_TYPES = 4  # 0, 1 broadleaf; 2, 3 conifer (scenery.trees)


def place_trees(count=7000, seed=5):
    rng = np.random.default_rng(seed)
    out = []
    roads_ = roads()
    while len(out) < count:
        n = 20000
        x = rng.uniform(-6500, 6500, n)
        y = rng.uniform(-4200, 6600, n)
        h = height(x, y)
        e = 6.0
        slope = np.hypot(height(x + e, y) - h, height(x, y + e) - h) / e
        f = forest_mask(x, y, h, slope)
        # Dense in the woods, a scatter elsewhere.
        p = 0.05 + 0.95 * smooth(0.2, 0.7, f)
        ok = rng.uniform(0, 1, n) < p
        ok &= h > SEA + 2.5
        ok &= rect_mask(x, y, FIELD, 60.0) < 0.01
        ok &= ~((np.abs(y) < 320) & (np.abs(x) < 5200))  # approach paths
        for t in TOWNS:
            ok &= (town_mask(x, y, t) < 0.2) | (rng.uniform(0, 1, n) < 0.04)
        for pts, width in roads_:
            ok &= segment_distance(x, y, pts) > width / 2 + 6
        conifer = rng.uniform(0, 1, n) < np.clip(0.2 + (h - 20) / 160, 0.15, 0.9)
        kind = np.where(conifer, 2 + rng.integers(0, 2, n), rng.integers(0, 2, n))
        scale = rng.uniform(0.75, 1.35, n)
        tint = rng.uniform(0, 1, n)
        for i in np.nonzero(ok)[0]:
            out.append([round(float(x[i]), 1), round(float(y[i]), 1), round(float(h[i]), 1),
                        round(float(scale[i]), 2), int(kind[i]), round(float(tint[i]), 2)])
    return out[:count]


# -------------------------------------------------------------------- build

def build(model_dir, texture_dir):
    os.makedirs(texture_dir, exist_ok=True)
    _grid_mesh("Outer", OUTER, OUTER_CELLS, sink=(INNER, 25.0))
    _grid_mesh("Inner", INNER, INNER_CELLS, skirt=40.0)

    inner = colour_map(INNER, INNER_PX, fine=True)
    save_image(inner, os.path.join(texture_dir, "terrain_inner.webp"))
    save_image(downsample(inner), os.path.join(texture_dir, "terrain_inner_2k.webp"))
    del inner
    save_image(colour_map(OUTER, OUTER_PX, fine=False), os.path.join(texture_dir, "terrain_outer.webp"), quality=85)

    save_image(sea_depth_map(INNER, SEA_DEPTH_PX), os.path.join(texture_dir, "sea_depth.webp"), quality=95)

    trees = place_trees()
    path = os.path.join(model_dir, "scenery.json")
    with open(path, "w") as f:
        json.dump({"sea": SEA, "trees": trees}, f, separators=(",", ":"))
    print(f"wrote {os.path.normpath(path)} ({os.path.getsize(path) // 1024} KB, {len(trees)} trees)")
