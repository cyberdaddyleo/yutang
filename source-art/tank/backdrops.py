"""Painted, not rendered: the far ink-wash mountains behind the water and the tiling light net for the sand.

usage: python3 backdrops.py [project root]
Both pictures only carry *density*; the tank tints them to suit the water it is showing.
"""
import sys, os, math
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'tank', 'backdrop'); os.makedirs(OUT, exist_ok=True)


def fbm1(x, rng, octaves=6, base=3.0, gain=.5, ridged=False):
    out = np.zeros_like(x); a = 1; f = base; norm = 0
    for _ in range(octaves):
        n = int(f * 4.5) + 4; knots = rng.normal(size=n)
        t = x * f; i = np.floor(t).astype(int) % (n - 1); u = t - np.floor(t); u = u * u * (3 - 2 * u)
        v = knots[i] * (1 - u) + knots[i + 1] * u
        if ridged: v = 1 - np.abs(v)
        out += a * v; norm += a; a *= gain; f *= 2.07
    return out / norm


def mountains(W=2560, H=860, seed=21):
    """Three receding ranges, each dark along its crest and washed out into mist below - the way a
    brush loaded at the tip leaves a ridge - with a few dry vertical strokes on the nearest slopes."""
    rng = np.random.default_rng(seed); x = np.linspace(0, 1, W); yy = np.arange(H)[:, None]
    alpha = np.zeros((H, W), np.float32)
    layers = [  # crest height (fraction from top), relief, density, roughness base, mist length
        (.46, .24, .24, 2.0, .50),
        (.58, .34, .40, 2.9, .40),
        (.74, .40, .66, 4.1, .30),
    ]
    for k, (crest, relief, dens, base, mist) in enumerate(layers):
        big = fbm1(x + k * .37, rng, 5, base, .52)
        peaks = fbm1(x + k * 1.1, rng, 4, base * 2.4, .5, ridged=True)
        sharp = np.sign(peaks - .5) * np.abs(peaks - .5) ** .8 * 1.6            # steeper, more pointed summits
        ridge = crest - relief * (.5 * big + .5 * sharp) * (.8 + .2 * np.sin(x * math.pi))
        ry = ridge * H
        d = (yy - ry[None, :]) / H                                  # >0 below the crest
        body = np.clip(d / .004, 0, 1)                              # crisp crest
        wash = np.exp(-np.clip(d, 0, None) / mist * 2.6)            # fades into mist
        edge = np.exp(-np.clip(d, 0, None) / .018)                  # the darker loaded-brush edge
        lay = body * dens * (.55 * wash + .45 * edge * wash + .08)
        if k == 2:                                                  # 披麻皴: long dry strokes down the near slopes
            tex = ndimage.gaussian_filter(rng.random((H // 3 + 1, W)), (14, .7)); tex = np.repeat(tex, 3, 0)[:H]
            tex = (tex - tex.min()) / (tex.max() - tex.min())
            lay *= .8 + .45 * (tex - .5) * 2 * np.clip(d / .12, 0, 1)
        grain = ndimage.gaussian_filter(rng.random((H, W)), 1.2); grain = (grain - grain.mean()) / grain.std()
        lay *= 1 + .05 * grain
        alpha = alpha + lay * (1 - alpha * .85)                     # nearer washes cover what is behind
    alpha *= np.clip((H - yy) / (H * .16), 0, 1)                    # let it die away at the foot
    alpha = np.clip(alpha, 0, 1)
    a8 = (alpha * 255).astype(np.uint8)
    img = Image.merge('RGBA', [Image.new('L', (W, H), 255)] * 3 + [Image.fromarray(a8)])
    img.save(os.path.join(OUT, 'mountains.webp'), quality=82, method=6)
    Image.fromarray(a8).save(os.path.join(OUT, 'mountains-preview.png'))
    return alpha


def caustics(N=512):
    """Tileable net of light, after the well-known iterated-sine water caustic."""
    TAU = 2 * math.pi
    y, x = np.mgrid[0:N, 0:N] / N
    px = (x * TAU) % TAU - 250; py = (y * TAU) % TAU - 250
    ix, iy = px.copy(), py.copy(); c = np.ones_like(px); inten = .005; t = 1.7
    for n in range(5):
        tt = t * (1 - 3.5 / (n + 1))
        nix = px + np.cos(tt - ix) + np.sin(tt + iy); niy = py + np.sin(tt - iy) + np.cos(tt + ix)
        ix, iy = nix, niy
        c += 1 / np.hypot(px / (np.sin(ix + tt) / inten), py / (np.cos(iy + tt) / inten))
    c /= 5; c = 1.17 - np.power(c, 1.4)
    v = np.clip(np.power(np.abs(c), 8), 0, 1)
    v = ndimage.gaussian_filter(v, .8, mode='wrap')
    v = np.clip(v / np.percentile(v, 99.6), 0, 1) ** .9
    a8 = (v * 255).astype(np.uint8)
    Image.merge('RGBA', [Image.new('L', (N, N), 255)] * 3 + [Image.fromarray(a8)]).save(os.path.join(ROOT, 'public', 'assets', 'tank', 'caustics.webp'), quality=78, method=6)
    Image.fromarray(a8).save(os.path.join(OUT, 'caustics-preview.png'))


if __name__ == '__main__':
    mountains(); caustics(); print('backdrops written to', OUT)
