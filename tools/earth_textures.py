"""
Bakes the stylized Earth used in the home page's space intro.

Everything is generated from noise (no satellite imagery), so the planet is
original artwork in the site's palette. The noise is sampled on the unit sphere
(not on the flat map), which keeps the left and right edges of the map seamless
and the poles free of pinching.

  python3 tools/earth_textures.py            (needs numpy and Pillow)

Outputs (equirectangular, 2:1):
  public/img/3d/earth.webp          surface colour
  public/img/3d/earth-clouds.webp   cloud cover (white = cloud), used as an alpha map
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'public', 'img', '3d')
W, H = 2048, 1024


def hash3(ix, iy, iz, seed):
    # Integer lattice hash -> [0, 1). Plain arithmetic, so it is the same on every machine.
    n = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761)
    n = (n ^ (n >> 13)) * 1274126177
    n = n ^ (n >> 16)
    return (n & 0xFFFFFF).astype(np.float64) / float(0xFFFFFF)


def value_noise(p, seed):
    x, y, z = p
    ix, iy, iz = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64), np.floor(z).astype(np.int64)
    fx, fy, fz = x - ix, y - iy, z - iz
    ux, uy, uz = (f * f * f * (f * (f * 6 - 15) + 10) for f in (fx, fy, fz))   # quintic fade
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (ux if dx else 1 - ux) * (uy if dy else 1 - uy) * (uz if dz else 1 - uz)
                out = out + w * hash3(ix + dx, iy + dy, iz + dz, seed)
    return out


def fbm(p, octaves, seed, lac=2.03, gain=0.5):
    amp, freq, total, norm = 0.5, 1.0, 0.0, 0.0
    for o in range(octaves):
        total = total + amp * value_noise(tuple(c * freq for c in p), seed + o * 17)
        norm += amp
        amp *= gain
        freq *= lac
    return total / norm


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float64) / 255


def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return a * (1 - t) + b * t


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def main():
    os.makedirs(OUT, exist_ok=True)
    lon = (np.arange(W) + 0.5) / W * 2 * np.pi - np.pi
    lat = np.pi / 2 - (np.arange(H) + 0.5) / H * np.pi
    LON, LAT = np.meshgrid(lon, lat)
    # three.js SphereGeometry maps u=0 to -X and wraps toward +Z; any consistent mapping works here.
    X, Y, Z = np.cos(LAT) * np.cos(LON), np.sin(LAT), np.cos(LAT) * np.sin(LON)

    # --- continents: domain-warped fbm
    s = 1.55
    P = (X * s, Y * s, Z * s)
    wx = fbm(tuple(c * 1.7 + 3.1 for c in P), 4, 11)
    wy = fbm(tuple(c * 1.7 + 7.7 for c in P), 4, 23)
    wz = fbm(tuple(c * 1.7 + 1.3 for c in P), 4, 37)
    Pw = (P[0] + (wx - 0.5) * 1.1, P[1] + (wy - 0.5) * 1.1, P[2] + (wz - 0.5) * 1.1)
    h = fbm(Pw, 7, 5)
    sea = float(np.quantile(h, 0.69))   # about 31% land, like Earth
    land = smooth(sea - 0.004, sea + 0.004, h)

    moist = fbm(tuple(c * 2.6 + 9.0 for c in P), 5, 51)
    ridge = 1 - np.abs(fbm(tuple(c * 4.0 + 2.0 for c in Pw), 5, 71) * 2 - 1)
    alat = np.abs(LAT) / (np.pi / 2)

    # --- ocean: deep navy to teal shallows near the coast
    depth = smooth(sea - 0.16, sea, h)
    col = mix(hexc('#0B2A63'), hexc('#1A5EA8'), depth ** 1.4)
    col = mix(col, hexc('#2FB6A6'), smooth(0.78, 1.0, depth) * 0.85)

    # --- land biomes by latitude and moisture
    lowland = mix(hexc('#3E9A55'), hexc('#2F7E48'), moist)
    dry = smooth(0.42, 0.28, moist) * (1 - smooth(0.45, 0.62, alat))
    lowland = mix(lowland, hexc('#D9B977'), dry)
    lowland = mix(lowland, hexc('#7FB65C'), smooth(0.35, 0.6, alat) * (1 - dry))
    lowland = mix(lowland, hexc('#8C8A6A'), smooth(0.62, 0.78, alat))
    elev = smooth(sea + 0.03, sea + 0.17, h) * ridge
    lowland = mix(lowland, hexc('#9B7B57'), smooth(0.45, 0.85, elev) * 0.8)
    lowland = mix(lowland, hexc('#EEF2F6'), smooth(0.9, 0.98, elev) * smooth(0.3, 0.7, alat + 0.25))
    col = mix(col, lowland, land)

    # --- ice caps
    ice_edge = 0.875 + (fbm(tuple(c * 3.0 for c in P), 4, 91) - 0.5) * 0.16
    col = mix(col, hexc('#F4F8FC'), smooth(ice_edge - 0.015, ice_edge + 0.015, alat))

    img = Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8), 'RGB')
    img.save(os.path.join(OUT, 'earth.webp'), 'WEBP', quality=86, method=6)

    # --- clouds: warped fbm, streaked along latitude, thinner over the poles
    C = (X * 2.4, Y * 5.2, Z * 2.4)
    cw = fbm(tuple(c * 0.8 + 4.4 for c in C), 3, 131)
    Cw = (C[0] + (cw - 0.5) * 2.2, C[1], C[2] + (cw - 0.5) * 2.2)
    c = fbm(Cw, 6, 141)
    band = 0.75 + 0.25 * np.cos(LAT * 6)
    v = c * band
    lo, hi = float(np.quantile(v, 0.5)), float(np.quantile(v, 0.93))
    cloud = smooth(lo, hi, v) ** 1.3 * (1 - 0.6 * smooth(0.8, 1.0, alat))
    Image.fromarray((cloud * 255).astype(np.uint8), 'L').save(os.path.join(OUT, 'earth-clouds.webp'), 'WEBP', quality=80, method=6)
    for n in ('earth.webp', 'earth-clouds.webp'):
        print(n, os.path.getsize(os.path.join(OUT, n)) // 1024, 'KB')


if __name__ == '__main__':
    main()
