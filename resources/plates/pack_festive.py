"""python pack_festive.py <folder with pine1.png pine2.png hat.png> : writes public/newyear/*.webp and src/components/Festive/bulbs.js"""
import sys, os, json
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..', '..')
out = os.path.join(root, 'public', 'newyear'); os.makedirs(out, exist_ok=True)
bulbs, stars = [], []
for n in (1, 2):
    im = Image.open(os.path.join(sys.argv[1], f'pine{n}.png')).convert('RGBA')
    a = np.asarray(im).astype(float); W, H = im.size
    lum = a[..., 0] * (a[..., 3] > 200)
    hot = np.where((lum > 225) & (a[..., 0] - a[..., 2] > 60), lum, 0)
    found = []
    while len(found) < 60 and hot.max() > 0:
        y, x = np.unravel_index(hot.argmax(), hot.shape)
        if 0.11 * H < y < 0.9 * H and 0.1 < x / W < 0.88: found.append([round(x / W, 3), round(y / H, 3)])
        hot[max(0, y - 26):y + 27, max(0, x - 26):x + 27] = 0
    bulbs.append(found)
    top = np.argwhere(a[..., 3] > 200)[0][0]
    row = a[int(top + 0.033 * H), :, 3] > 200
    stars.append([round(float(np.mean(np.nonzero(row)[0])) / W, 3), round((top + 0.033 * H) / H, 3)])
    im.resize((760, round(760 * H / W)), Image.LANCZOS).save(os.path.join(out, f'pine-{n}.webp'), quality=82, alpha_quality=88, method=6)
hat = Image.open(os.path.join(sys.argv[1], 'hat.png')).convert('RGBA')
hat.resize((420, round(420 * hat.height / hat.width)), Image.LANCZOS).save(os.path.join(out, 'hat.webp'), quality=86, method=6)
with open(os.path.join(root, 'src', 'components', 'Festive', 'bulbs.js'), 'w', newline='\n') as f:
    f.write('// Written by resources/plates/pack_festive.py: where the lights and the star are on each pine picture (fractions).\n')
    f.write(f'export const PINE = {W / H:.4f} // width / height\nexport const STAR = {json.dumps(stars)}\nexport const BULBS = [\n' + ''.join(f'  {json.dumps(b)},\n' for b in bulbs) + ']\n')
print([len(b) for b in bulbs], stars, {f: os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)})
