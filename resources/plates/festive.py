"""Ray-traced New Year pictures with see-through backgrounds: a snowy pine with lights, and a fur-trimmed hat.
   blender -b -P resources/plates/festive.py -- pine <out.png> [seed] [samples] [scale%]
   blender -b -P resources/plates/festive.py -- hat  <out.png> [seed] [samples] [scale%]
Packed to public/newyear/*.webp."""
import sys, math, random
import bpy, numpy as np
from mathutils import Vector, Matrix, Euler, noise

kind, out, *rest = sys.argv[sys.argv.index('--') + 1:]
seed = int(rest[0]) if rest else 1
samples = int(rest[1]) if len(rest) > 1 else 200
pct = int(rest[2]) if len(rest) > 2 else 100
rnd = random.Random(seed)
rng = np.random.default_rng(seed)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = sc.collection

def mesh(name, v, f, mat, smooth=True):
    m = bpy.data.meshes.new(name)
    m.from_pydata([tuple(p) for p in v], [], [tuple(q) for q in f])
    m.materials.append(mat)
    if smooth: m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    return m

def put(m, mat=Matrix()):
    o = bpy.data.objects.new(m.name, m)
    o.matrix_world = mat
    col.objects.link(o)
    return o

def material(name, color, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    for k, v in kw.items():
        b.inputs[k.replace('_', ' ')].default_value = v
    return m

def snowy(m, color, amount=0.55):
    """White where a surface looks up."""
    t = m.node_tree; n = t.nodes; l = t.links
    g = n.new('ShaderNodeNewGeometry'); s = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeMapRange'); x = n.new('ShaderNodeMix')
    x.data_type = 'RGBA'
    l.new(g.outputs['Normal'], s.inputs[0]); l.new(s.outputs[2], r.inputs[0])
    r.inputs[1].default_value = amount; r.inputs[2].default_value = amount + 0.3
    l.new(r.outputs[0], x.inputs[0])
    x.inputs[6].default_value = (*color, 1); x.inputs[7].default_value = (0.75, 0.82, 0.92, 1)
    l.new(x.outputs[2], n['Principled BSDF'].inputs['Base Color'])

def lamp(kind, loc, target, energy, color, size=1.0):
    d = bpy.data.lights.new(kind, kind); d.energy = energy; d.color = color
    if kind == 'AREA': d.size = size
    if kind == 'SUN': d.angle = 0.05
    o = bpy.data.objects.new(kind, d); col.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

def ico(sub):
    import bmesh
    b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=sub, radius=1)
    v = [p.co.copy() for p in b.verts]; f = [[p.index for p in q.verts] for q in b.faces]; b.free()
    return v, f

def camera(w, h, height, centre, tilt=0.0):
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(height, height * w / h)
    o = bpy.data.objects.new('c', c); col.objects.link(o); sc.camera = o
    o.location = Vector(centre) + Vector((0, -20 * math.cos(tilt), 20 * math.sin(tilt))); o.rotation_euler = (math.pi / 2 - tilt, 0, 0)
    sc.render.resolution_x, sc.render.resolution_y = w, h

def hairs(roots, normals, length, width, mat, droop=0.0, messy=0.45, segs=3):
    """Real fur: every hair is a thin tapering blade."""
    n = len(roots)
    d = normals + rng.normal(0, messy, (n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]
    L = length * rng.uniform(0.55, 1.15, n)[:, None]
    curl = rng.normal(0, 0.5, (n, 3)); curl[:, 2] -= droop
    side = np.cross(d, rng.normal(0, 1, (n, 3))); side /= np.linalg.norm(side, axis=1)[:, None]
    V = []; 
    for s in range(segs + 1):
        u = s / segs
        c = roots + d * L * u + curl * L * u * u * 0.5
        w = width * (1 - u) ** 0.7
        V += [c - side * w, c + side * w]
    V = np.stack(V, 1).reshape(-1, 3); k = (segs + 1) * 2
    F = [(i * k + s * 2, i * k + s * 2 + 1, i * k + s * 2 + 3, i * k + s * 2 + 2) for i in range(n) for s in range(segs)]
    put(mesh('fur', V, F, mat))

def pine():
    H = 5.0
    needle = material('needle', (0.012, 0.05, 0.022), Roughness=0.5); snowy(needle, (0.014, 0.06, 0.027), 0.62)
    bark = material('bark', (0.05, 0.028, 0.016), Roughness=0.9)
    snow = material('snow', (0.8, 0.87, 0.96), Roughness=0.55, Subsurface_Weight=0.4, Subsurface_Scale=0.05)
    bulb = material('bulb', (1, 0.6, 0.2), Emission_Color=(1, 0.36, 0.06, 1), Emission_Strength=14)
    balls = [material('red', (0.5, 0.008, 0.012), Metallic=0.6, Roughness=0.16), material('gold', (0.85, 0.45, 0.1), Metallic=1.0, Roughness=0.2)]
    star = material('star', (1, 0.6, 0.15), Metallic=0.6, Roughness=0.25, Emission_Color=(1, 0.55, 0.15, 1), Emission_Strength=3.5)
    # A twig: a thin stem full of needles that lean forwards.
    twigs = []
    for k in range(5):
        v, f = [], []
        for i in range(190):
            u = (i + rnd.random()) / 190
            a = rnd.random() * 6.283; lean = 0.55 + rnd.random() * 0.4
            p = Vector((u * 0.34, 0, 0.02 * math.sin(u * 3)))
            d = Vector((math.cos(lean), math.sin(lean) * math.cos(a), math.sin(lean) * math.sin(a)))
            s = d.cross(Vector((rnd.random(), rnd.random(), rnd.random()))).normalized() * 0.0032
            L = 0.085 * (1 - 0.45 * u) * (0.8 + rnd.random() * 0.4); n = len(v)
            v += [p - s, p + s, p + d * L]; f.append((n, n + 1, n + 2))
        n = len(v); v += [(0, -.005, 0), (0, .005, 0), (.34, 0, .01), (0, 0, .007)]; f += [(n, n + 1, n + 2), (n, n + 3, n + 2)]
        twigs.append(mesh(f'twig{k}', v, f, needle, False))
    lumps = []
    bv, bf = ico(3)
    for k in range(6):
        v = [p * (1 + 0.38 * noise.noise(p * 1.7 + Vector((k * 7, 0, 0))) + 0.1 * noise.noise(p * 5)) for p in bv]
        v = [Vector((p.x, p.y, p.z if p.z > 0 else p.z * 0.35)) for p in v]
        lumps.append(mesh(f'lump{k}', v, bf, snow))
    ball = [mesh(f'ball{k}', *ico(4), m) for k, m in enumerate(balls)]
    dot = mesh('dot', *ico(2), bulb)
    ring = [(0.085 * math.cos(a) * (1 - z / H) , 0.085 * math.sin(a) * (1 - z / H), z) for z in (0, H) for a in np.linspace(0, 6.283, 12, endpoint=False)]
    put(mesh('trunk', ring, [(i, (i + 1) % 12, 12 + (i + 1) % 12, 12 + i) for i in range(12)], bark))

    z, whorl, tips = 0.42, 0, []
    while z < H - 0.06:
        t = z / H
        R = 1.72 * (1 - t) ** 0.86 + 0.05
        for b in range(max(5, int(15 * (1 - t) + 4))):
            a = whorl * 2.4 + b * 6.283 / max(5, int(15 * (1 - t) + 4)) + rnd.uniform(-0.16, 0.16)
            r = R * rnd.uniform(0.82, 1.1); z0 = z + rnd.uniform(-0.07, 0.07)
            rise = 0.1 + 0.75 * t ** 2
            at = lambda u: Vector((math.cos(a) * r * u, math.sin(a) * r * u, z0 + r * (rise * u - 0.52 * u * u + 0.24 * u ** 3)))
            step = 0.085
            n = max(2, int(r / step))
            for i in range(n):
                u = (i + 0.6) / n
                if u * r < 0.1: continue
                p = at(u); d = (at(min(1.05, u + 0.05)) - at(u - 0.05)).normalized()
                for side in ((-1, 1) if i < n - 1 else (-1, 0, 1)):
                    s = (0.55 + 0.85 * (1 - u)) * min(1, 0.45 + r * 0.55) * rnd.uniform(0.8, 1.2)
                    q = d.to_track_quat('X', 'Z').to_matrix().to_4x4()
                    tilt = Euler((rnd.uniform(-.4, .4), rnd.uniform(-0.05, 0.3), side * rnd.uniform(0.55, 0.95))).to_matrix().to_4x4()
                    M = Matrix.Translation(p) @ q @ tilt @ Matrix.Scale(s, 4)
                    put(rnd.choice(twigs), M)
                    if u > 0.3 and rnd.random() < 0.3:
                        c = M @ Vector((rnd.uniform(0.08, 0.24), 0, 0.03))
                        k = s * rnd.uniform(0.6, 1.15)
                        put(rnd.choice(lumps), Matrix.Translation(c) @ q @ tilt @ Matrix.Diagonal((0.12 * k, 0.05 * k, 0.034 * k, 1)))
            tip = at(1.0)
            tips.append((tip, a, r))
            if rnd.random() < 0.75: put(rnd.choice(lumps), Matrix.Translation(at(0.86) + Vector((0, 0, 0.045))) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Diagonal((0.17 * min(1, r), 0.085 * min(1, r + .2), 0.05, 1)))
        z += 0.2 * (1 - t * 0.45); whorl += 1
    for p, a, r in tips:
        if math.sin(a) < 0.45:
            o = Vector((math.cos(a), math.sin(a), 0))
            if rnd.random() < 0.72: put(dot, Matrix.Translation(p + o * 0.06 + Vector((0, 0, rnd.uniform(-.02, .08)))) @ Matrix.Scale(0.024, 4))
            if rnd.random() < 0.45: put(dot, Matrix.Translation(p * 1 - o * r * rnd.uniform(0.15, 0.35) + Vector((0, -0.05, 0.1))) @ Matrix.Scale(0.021, 4))
            if rnd.random() < 0.26 and p.z < H * 0.86: put(rnd.choice(ball), Matrix.Translation(p + o * 0.03 - Vector((0, 0, 0.1))) @ Matrix.Scale(rnd.uniform(0.05, 0.068), 4))
    v = [(0, -0.05, 0), (0, 0.05, 0)] + [(math.sin(i * math.pi / 5) * (0.2 if i % 2 == 0 else 0.085), 0, math.cos(i * math.pi / 5) * (0.2 if i % 2 == 0 else 0.085)) for i in range(10)]
    put(mesh('star', v, [(0, 2 + i, 2 + (i + 1) % 10) for i in range(10)] + [(1, 2 + (i + 1) % 10, 2 + i) for i in range(10)], star, False), Matrix.Translation((0, 0, H + 0.1)))
    # The snow it stands in, running down to the ground on every side.
    N = 150; g = []
    for j in range(N):
        for i in range(N):
            x, y = (i / (N - 1) - 0.5) * 7, (j / (N - 1) - 0.5) * 5
            d = math.hypot(x / 2.1, y / 2.2)
            g.append((x, y, 0.3 * math.exp(-d * d * 1.4) - 0.72 * d ** 2.4 + 0.12 + 0.07 * noise.noise(Vector((x * 1.1, y * 1.1, seed))) + 0.012 * noise.noise(Vector((x * 7, y * 7, 3)))))
    put(mesh('ground', g, [(j * N + i, j * N + i + 1, (j + 1) * N + i + 1, (j + 1) * N + i) for j in range(N - 1) for i in range(N - 1)], snow))
    lamp('SUN', (-6, -3, 7), (0, 0, 2), 1.0, (0.55, 0.7, 1))
    lamp('AREA', (5, 4, 5), (0, 0, 2.4), 420, (0.45, 0.6, 1), 3)
    lamp('AREA', (2, -7, 2.5), (0, 0, 2), 38, (1, 0.7, 0.42), 4)
    camera(1000, 1320, 6.0, (0, 0, 2.5), 0.1)

def hat():
    felt = material('felt', (0.3, 0.002, 0.006), Roughness=0.85, Sheen_Weight=0.35, Sheen_Roughness=0.4)
    felt.node_tree.nodes['Principled BSDF'].inputs['Sheen Tint'].default_value = (1, 0.35, 0.3, 1)
    fur = material('fur', (0.9, 0.9, 0.92), Roughness=0.7, Subsurface_Weight=0.3, Subsurface_Scale=0.03)
    # Cone that leans and folds over to the right, as rings along a bent line.
    P = [Vector(p) for p in ((0, 0, 0), (0.02, 0, 0.55), (0.14, -0.02, 1.0), (0.5, -0.06, 1.3), (0.98, -0.12, 1.2), (1.28, -0.16, 0.82), (1.36, -0.18, 0.5))]
    rad = [0.98, 0.84, 0.66, 0.47, 0.31, 0.19, 0.1]
    def at(u):
        x = u * (len(P) - 1); i = min(int(x), len(P) - 2); f = x - i
        p = [P[max(0, min(len(P) - 1, i + k))] for k in (-1, 0, 1, 2)]
        c = 0.5 * (2 * p[1] + (p[2] - p[0]) * f + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * f * f + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * f ** 3)
        return c, rad[i] * (1 - f) + rad[i + 1] * f
    A, B = 180, 190; v = []
    for j in range(A):
        u = j / (A - 1); c, r = at(u); d = (at(min(1, u + 0.02))[0] - at(max(0, u - 0.02))[0]).normalized()
        y = Vector((0, 1, 0)); x = y.cross(d).normalized()
        for i in range(B):
            a = i / B * 6.283; o = x * math.cos(a) + y * math.sin(a) * 0.85
            bend = math.exp(-((u - 0.5) / 0.2) ** 2)
            fold = 0.07 * bend * math.sin(u * 62 + 2.2 * math.sin(a) + 3 * noise.noise(o * 1.3)) * max(0, 0.35 - math.cos(a)) ** 0.5 if math.cos(a) < 0.35 else 0
            v.append(c + o * r * (1 + fold + 0.07 * noise.noise(Vector((o.x * 1.3, o.z * 1.3 + u * 3, o.y * 1.3 + 4))) * min(1, u * 6) + 0.03 * noise.noise(c * 5 + o * 3)))
    put(mesh('cone', v, [(j * B + i, j * B + (i + 1) % B, (j + 1) * B + (i + 1) % B, (j + 1) * B + i) for j in range(A - 1) for i in range(B)], felt))
    def rim(a, q, grow=1.0):
        R = 1.02; w = 0.15 * grow * (1 + 0.14 * np.sin(a * 5 + 1) + 0.09 * np.sin(a * 11))
        n = np.stack([np.cos(a) * np.cos(q), np.sin(a) * np.cos(q) , np.sin(q)], 1)
        c = np.stack([np.cos(a) * R, np.sin(a) * R * 0.87, 0.02 + 0.03 * np.sin(a * 3)], 1)
        return c + n * np.stack([w, w, w * 1.15], 1), n
    a, q = np.meshgrid(np.linspace(0, 6.2832, 120, endpoint=False), np.linspace(0, 6.2832, 24, endpoint=False), indexing='ij')
    c, _ = rim(a.ravel(), q.ravel())
    put(mesh('rim', c, [(i * 24 + j, ((i + 1) % 120) * 24 + j, ((i + 1) % 120) * 24 + (j + 1) % 24, i * 24 + (j + 1) % 24) for i in range(120) for j in range(24)], fur))
    a, q = rng.uniform(0, 6.2832, 75000), rng.uniform(0, 6.2832, 75000)
    hairs(*rim(a, q), 0.13, 0.0026, fur, 0.35)
    n = rng.normal(0, 1, (36000, 3)); n /= np.linalg.norm(n, axis=1)[:, None]
    pc = np.array([1.37, -0.19, 0.3])
    bv, bf = ico(4); put(mesh('pom', [Vector(pc) + p * 0.19 for p in bv], bf, fur))
    hairs(pc + n * 0.18, n, 0.13, 0.0026, fur, 0.3)
    lamp('AREA', (-3, -5, 5), (0, 0, 0.5), 420, (0.86, 0.91, 1), 2.5)
    lamp('AREA', (4, -3, 2), (0.3, 0, 0.5), 110, (1, 0.75, 0.5), 2)
    lamp('AREA', (1, 5, 4), (0, 0, 0.6), 320, (0.6, 0.72, 1), 2)
    camera(900, 700, 2.5, (0.2, 0, 0.72), 0.14)

(pine if kind == 'pine' else hat)()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.1, 0.17, 0.4, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.35 if kind == 'pine' else 0.9
r = sc.render; r.engine = 'CYCLES'; r.film_transparent = True; r.resolution_percentage = pct
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = out
sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6
sc.view_settings.view_transform = 'AgX'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    for dev in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try: pr.compute_device_type = dev
        except TypeError: continue
        pr.get_devices()
        if any(d.type == dev for d in pr.devices):
            for d in pr.devices: d.use = d.type == dev
            sc.cycles.device = 'GPU'; break
except Exception as e: print('CPU', e)
print('DEVICE', sc.cycles.device, 'OBJECTS', len(col.objects))
bpy.ops.render.render(write_still=True)
