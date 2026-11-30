"""Small numpy toolkit for sculpting rocks as signed-distance volumes.

A rock is a function on a 3D grid (negative inside).  It is meshed with
marching cubes and handed to Blender.  Working on a volume makes holes,
overhangs and arches (Taihu stones) as easy as lumps.
"""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage import measure


class Noise:
    def __init__(self, seed, n=48):
        rng = np.random.default_rng(seed)
        self.lat = [ndimage.spline_filter(rng.random((n, n, n), dtype=np.float32) * 2 - 1, order=3, mode='grid-wrap')
                    for _ in range(4)]

    def __call__(self, p, lat=0):
        """p: array (3, ...) in lattice units -> smooth noise in about [-1, 1]."""
        return ndimage.map_coordinates(self.lat[lat % 4], p, order=3, mode='grid-wrap', prefilter=False) * 1.9

    def fbm(self, p, octaves=5, lac=2.03, gain=.5, ridged=False):
        out = 0; a = 1; f = 1; norm = 0
        for o in range(octaves):
            v = self(p * f + o * 13.7, o)
            if ridged: v = 1 - 2 * np.abs(v)
            out = out + a * v; norm += a; a *= gain; f *= lac
        return out / norm


def grid(lo, hi, n):
    """Returns P (3, nx, ny, nz) world coordinates and the voxel size."""
    lo = np.asarray(lo, 'f'); hi = np.asarray(hi, 'f'); size = hi - lo
    h = float(size.max() / n)
    dims = np.maximum(8, np.ceil(size / h).astype(int))
    ax = [lo[i] + (np.arange(dims[i], dtype=np.float32) + .5) * h for i in range(3)]
    return np.stack(np.meshgrid(*ax, indexing='ij')), h, lo


def polytope(P, center, planes):
    """Convex block: planes = [(normal, offset)], distance is the max over half-spaces."""
    d = None
    for n, h in planes:
        n = np.asarray(n, 'f'); n = n / np.linalg.norm(n)
        v = (P[0] - center[0]) * n[0] + (P[1] - center[1]) * n[1] + (P[2] - center[2]) * n[2] - h
        d = v if d is None else np.maximum(d, v)
    return d


def random_block(rng, P, center, radii, faces=14, jitter=.28):
    planes = []
    for _ in range(faces):
        n = rng.normal(size=3); n /= np.linalg.norm(n)
        r = np.linalg.norm(n * np.asarray(radii))        # support of the ellipsoid in this direction
        planes.append((n, r * (1 - jitter * rng.random())))
    # random tangent planes alone can leave a facet open to infinity: bound them
    return smax(polytope(P, center, planes), ellipsoid(P, center, [v * 1.1 for v in radii]), .04)


def ellipsoid(P, center, radii):
    q = np.sqrt(((P[0] - center[0]) / radii[0]) ** 2 + ((P[1] - center[1]) / radii[1]) ** 2 + ((P[2] - center[2]) / radii[2]) ** 2)
    return (q - 1) * min(radii)


def capsule(P, a, b, r):
    a = np.asarray(a, 'f'); b = np.asarray(b, 'f'); ab = b - a
    t = ((P[0] - a[0]) * ab[0] + (P[1] - a[1]) * ab[1] + (P[2] - a[2]) * ab[2]) / float(ab @ ab + 1e-9)
    t = np.clip(t, 0, 1)
    d = np.sqrt((P[0] - a[0] - t * ab[0]) ** 2 + (P[1] - a[1] - t * ab[1]) ** 2 + (P[2] - a[2] - t * ab[2]) ** 2)
    return d - r


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def cellular(P, rng, density, half=True):
    """F1, F2 distances to jittered feature points (Worley)."""
    Q = P[:, ::2, ::2, ::2] if half else P
    lo = Q.reshape(3, -1).min(1); hi = Q.reshape(3, -1).max(1)
    n = max(8, int(np.prod(hi - lo) * density))
    pts = lo + rng.random((n, 3)) * (hi - lo)
    d, _ = cKDTree(pts).query(Q.reshape(3, -1).T, k=2)
    f1 = d[:, 0].reshape(Q.shape[1:]).astype('f'); f2 = d[:, 1].reshape(Q.shape[1:]).astype('f')
    if half:
        f1 = ndimage.zoom(f1, [P.shape[i + 1] / f1.shape[i] for i in range(3)], order=1)
        f2 = ndimage.zoom(f2, [P.shape[i + 1] / f2.shape[i] for i in range(3)], order=1)
    return f1, f2


def mesh(D, h, lo, keep_islands=False):
    """Marching cubes -> (verts xyz, faces) plus a cavity value per vertex (0 ridge .. 1 crevice)."""
    D = np.pad(D, 1, constant_values=float(D.max()) + 1)
    if not keep_islands:                                  # drop crumbs floating beside the stone
        lab, n = ndimage.label(D < 0)
        if n > 1:
            sizes = ndimage.sum(D < 0, lab, range(1, n + 1))
            D = np.where((lab == 1 + int(np.argmax(sizes))) | (D >= 0), D, abs(float(D.min())) + 1)
    verts, faces, _, _ = measure.marching_cubes(D, 0.0)
    occ = (D < 0).astype(np.float32)
    cav = []
    for sigma in (1.6, 4.5):
        b = ndimage.gaussian_filter(occ, sigma)
        cav.append(ndimage.map_coordinates(b, verts.T, order=1))
    world = (verts - 1 + .5) * h + lo
    return world.astype('f'), faces, np.stack(cav, 1).astype('f')
