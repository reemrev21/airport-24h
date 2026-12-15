"""
Small textures the app lays over its own geometry, written to public/textures:

  asphalt, concrete, grass   tiling detail, mid-grey = no change (the app multiplies by 2×)
  runway                     wear along the whole runway: rubber in the touchdown zones
  water_normal               tiling ripple normals for the sea
  facade, facade_lit         window grid for the town's buildings, and the windows lit at night
"""
import os

import numpy as np

from terrain import save_image, smooth


def _hash(ix, iy, seed):
    with np.errstate(over="ignore"):
        h = (ix.astype(np.uint32) * np.uint32(374761393) + iy.astype(np.uint32) * np.uint32(668265263)
             + np.uint32((seed * 2246822519) & 0xFFFFFFFF))
        h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
        h = h ^ (h >> np.uint32(16))
    return h.astype(np.float32) / np.float32(4294967296.0)


def tile_noise(size, cells, seed, cells_y=None):
    """Value noise on a size² image that repeats: `cells` lattice cells across."""
    cy = cells_y or cells
    u = (np.arange(size) + 0.5) / size
    x, y = np.meshgrid(u * cells, u * cy)
    ix, iy = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)

    def at(dx, dy):
        return _hash((ix + dx) % cells, (iy + dy) % cy, seed)

    a, b, c, d = at(0, 0), at(1, 0), at(0, 1), at(1, 1)
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy


def tile_fbm(size, cells, seed, octaves=4, gain=0.5):
    total, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        if cells >= size:
            break
        total = total + tile_noise(size, cells, seed + 31 * o) * amp
        norm += amp
        amp *= gain
        cells *= 2
    return total / norm


def _grey(v):
    """Recentres on mid-grey so the detail neither lightens nor darkens overall."""
    v = v - v.mean() + 0.5
    return np.repeat(np.clip(v, 0, 1)[..., None], 3, axis=2).astype(np.float32)


def asphalt(size=512):
    grain = np.random.default_rng(1).uniform(0, 1, (size, size)).astype(np.float32)
    grain = (grain + np.roll(grain, 1, 0) + np.roll(grain, 1, 1)) / 3
    v = 0.5 + 0.22 * (grain - 0.5) + 0.2 * (tile_fbm(size, 4, 2, 5) - 0.5) + 0.12 * (tile_fbm(size, 24, 3, 3) - 0.5)
    return _grey(v)


def concrete(size=1024, slabs=4):
    """`slabs`² paving slabs with sawn joints, each a slightly different shade."""
    u = (np.arange(size) + 0.5) / size * slabs
    x, y = np.meshgrid(u, u)
    shade = _hash(np.floor(x).astype(np.int64), np.floor(y).astype(np.int64), 7)
    edge = np.minimum(np.abs((x + 0.5) % 1 - 0.5), np.abs((y + 0.5) % 1 - 0.5)) * (size / slabs)
    joint = 1 - smooth(0.6, 2.2, edge)
    grain = np.random.default_rng(2).uniform(0, 1, (size, size)).astype(np.float32)
    stain = tile_fbm(size, 5, 8, 5)
    v = 0.5 + 0.06 * (shade - 0.5) + 0.1 * (grain - 0.5) + 0.24 * (stain - 0.5)
    v = v * (1 - 0.3 * joint) - 0.03 * (1 - smooth(2, 26, edge))
    return _grey(v)


def grass(size=512):
    grain = np.random.default_rng(3).uniform(0, 1, (size, size)).astype(np.float32)
    grain = (grain + np.roll(grain, 1, 0)) / 2
    v = 0.5 + 0.3 * (tile_fbm(size, 5, 11, 5) - 0.5) + 0.22 * (tile_fbm(size, 40, 12, 3) - 0.5) + 0.14 * (grain - 0.5)
    return _grey(v)


def runway(width=4096, height=64):
    """Along the runway (u) and across it (v): tyre rubber in both touchdown zones,
    a worn centre track, and patch repairs. Mid-grey = clean."""
    u = (np.arange(width) + 0.5) / width
    v = (np.arange(height) + 0.5) / height
    x, y = np.meshgrid(u, v)
    across = np.abs(y - 0.5) * 2  # 0 centreline … 1 edge
    rng = np.random.default_rng(4)
    streak = np.repeat(rng.uniform(0, 1, (height, 1)).astype(np.float32), width, axis=1)
    streak = (streak + np.roll(streak, 1, 0)) / 2
    along = np.interp(u, np.linspace(0, 1, 96), rng.uniform(0.5, 1, 96)).astype(np.float32)[None, :]

    out = np.full((height, width), 0.5, dtype=np.float32)
    for centre in (0.14, 0.86):
        zone = np.exp(-((x - centre) / 0.085) ** 2)
        # Main gear tracks either side of the centreline.
        tracks = np.exp(-((across - 0.2) / 0.16) ** 2) + 0.5 * np.exp(-(across / 0.1) ** 2)
        out -= 0.3 * zone * np.clip(tracks, 0, 1) * (0.55 + 0.9 * streak) * along
    out -= 0.05 * np.exp(-(across / 0.3) ** 2) * (0.6 + 0.8 * streak)
    # Resurfaced patches.
    for _ in range(26):
        cx, cy = rng.uniform(0.03, 0.97), rng.uniform(0.1, 0.9)
        w, h = rng.uniform(0.004, 0.02), rng.uniform(0.08, 0.3)
        inside = (np.abs(x - cx) < w) & (np.abs(y - cy) < h)
        out = np.where(inside, out + rng.uniform(-0.07, 0.05), out)
    out += 0.06 * (rng.uniform(0, 1, (height, width)).astype(np.float32) - 0.5)
    return np.repeat(np.clip(out, 0, 1)[..., None], 3, axis=2)


def water_normal(size=512):
    hgt = tile_fbm(size, 6, 21, 5, gain=0.55) + 0.5 * tile_fbm(size, 14, 22, 4)
    dx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * size / 40
    dy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * size / 40
    n = np.stack([-dx, -dy, np.ones_like(dx)], axis=2)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return (n * 0.5 + 0.5).astype(np.float32)


FACADE_CELLS = 8
"""The facade tile is this many bays wide and storeys high."""


def facade(size=512):
    cell = size // FACADE_CELLS
    u = (np.arange(size) % cell + 0.5) / cell
    x, y = np.meshgrid(u, u)
    window = (smooth(0.14, 0.2, x) * (1 - smooth(0.8, 0.86, x)) * smooth(0.2, 0.26, y) * (1 - smooth(0.74, 0.8, y)))
    ci, cj = np.meshgrid(np.arange(size) // cell, np.arange(size) // cell)
    rng = np.random.default_rng(6)
    grain = rng.uniform(0, 1, (size, size)).astype(np.float32)
    wall = 0.86 + 0.06 * (tile_fbm(size, 4, 31, 3) - 0.5) + 0.04 * (grain - 0.5)
    wall = wall - 0.1 * (1 - smooth(0.0, 0.05, np.minimum(y, 1 - y)))  # floor bands
    glass_shade = 0.75 + 0.5 * _hash(ci, cj, 9)
    glass = np.stack([0.16 * glass_shade, 0.22 * glass_shade, 0.29 * glass_shade], axis=2)
    day = wall[..., None] * (1 - window[..., None]) + glass * window[..., None]

    lit = _hash(ci, cj, 10) < 0.38
    warmth = _hash(ci, cj, 11)
    glow = np.stack([1.0 + 0 * warmth, 0.78 + 0.16 * warmth, 0.45 + 0.4 * warmth], axis=2)
    night = glow * (window * lit * (0.55 + 0.45 * _hash(ci, cj, 12)))[..., None]
    return day.astype(np.float32), night.astype(np.float32)


def build(out):
    os.makedirs(out, exist_ok=True)
    save_image(asphalt(), os.path.join(out, "asphalt.webp"), 82)
    save_image(concrete(), os.path.join(out, "concrete.webp"), 82)
    save_image(grass(), os.path.join(out, "grass.webp"), 82)
    save_image(runway(), os.path.join(out, "runway.webp"), 85)
    save_image(water_normal(), os.path.join(out, "water_normal.webp"), 92)
    day, night = facade()
    save_image(day, os.path.join(out, "facade.webp"), 88)
    save_image(night, os.path.join(out, "facade_lit.webp"), 88)
