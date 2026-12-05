# Industry icons + safety shield. Executed by build_scene.py (shares its helpers and materials).
# Each icon is modeled at about 1 unit, normalized, and rendered on a transparent background
# with a soft shadow, so the web page can place it on any field color.

ICON_ROOT = collection('Icons')
use('IconRig')
catcher = box('ShadowCatcher', (14, 14, 0.01), M['white'], loc=(0, 0, -0.56), b=0)
catcher.is_shadow_catcher = True
light('IconKey', 'AREA', 400, '#FFF3E4', (-2.3, -2.5, 3.1), aim=(0, 0, 0), size=2.6)
light('IconRim', 'AREA', 320, '#DCE6FF', (2.5, 2.3, 2.3), aim=(0, 0, 0.2), size=2.0)
light('IconFill', 'AREA', 110, '#FFFFFF', (2.8, -2.6, 0.5), aim=(0, 0, 0), size=2.2)
studio = bpy.data.worlds.new('Studio')
sbg = next(n for n in studio.node_tree.nodes if n.type == 'BACKGROUND')
sbg.inputs['Color'].default_value = rgb('#F2F4F8')
sbg.inputs['Strength'].default_value = 0.38

ICONS = {}


def icon(slug):
    def deco(fn):
        ICONS[slug] = fn
        return fn
    return deco


def bubble(name, size, material, loc, tail, dot_mat, parent):
    B = empty(name, loc=loc, parent=parent)
    box(name + 'Body', size, material, parent=B, b=min(size) * 0.45, segs=6)
    sx, sy, sz = size
    rod(name + 'Tail', (tail * sx * 0.26, 0, -sz * 0.3), (tail * sx * 0.4, 0, -sz * 0.78), sz * 0.17, material,
        parent=B, r2=0.004, seg=20)
    for i in (-1, 0, 1):
        sphere('%sDot%d' % (name, i + 1), sz * 0.085, dot_mat, loc=(i * sx * 0.2, -sy / 2 - sz * 0.01, 0), parent=B,
               u=16, v=8, scale=(1, 0.5, 1))
    return B


def gear(name, R_, teeth, depth, thick, hole, material, parent, loc=(0, 0, 0), rot=(0, 0, 0)):
    outer = []
    da = 2 * math.pi / teeth
    for i in range(teeth):
        a = da * i
        for f, rad in ((0.0, R_ - depth), (0.18, R_ - depth), (0.32, R_), (0.68, R_), (0.82, R_ - depth)):
            outer.append((math.cos(a + f * da) * rad, math.sin(a + f * da) * rad))
    holes = [[(math.cos(-2 * math.pi * j / 40) * hole, math.sin(-2 * math.pi * j / 40) * hole) for j in range(40)]]
    return outline_solid(name, outer, thick, material, loc, rot, parent, holes=holes, b=min(0.014, thick * 0.12),
                         segs=2, plane='XZ')


@icon('technology')
def _(R):
    box('TBase', (1.2, 0.82, 0.05), M['alu'], loc=(0, 0, 0.025), parent=R, b=0.018, segs=3)
    box('TWell', (1.06, 0.4, 0.004), M['keyWell'], loc=(0, 0.13, 0.05), parent=R, b=0)
    keys = [((0.07, 0.07, 0.01), (-0.4675 + c * 0.085, 0.27 - r * 0.088, 0.054), 0) for r in range(4) for c in range(12)]
    boxes('TKeys', keys, [M['keys']], parent=R, b=0.005, segs=1)
    box('TPad', (0.36, 0.2, 0.004), M['trackpad'], loc=(0, -0.24, 0.05), parent=R, b=0)
    L = empty('TLid', loc=(0, 0.41, 0.05), rot=(-0.3, 0, 0), parent=R)
    box('TLidBody', (1.2, 0.03, 0.8), M['alu'], loc=(0, 0.015, 0.4), parent=L, b=0.014, segs=3)
    box('TScreen', (1.1, 0.004, 0.71), mat('IconScreen', '#0F1730', rough=0.2, emit='#0F1730', strength=1.0),
        loc=(0, -0.001, 0.41), parent=L, b=0)
    rows = [(0.0, 0.46, 0), (0.08, 0.3, 1), (0.08, 0.4, 2), (0.16, 0.22, 1), (0.08, 0.34, 0), (0.0, 0.14, 2), (0.0, 0.42, 1)]
    code = [((w, 0.004, 0.042), (-0.44 + ind + w / 2, -0.004, 0.66 - i * 0.078), mi) for i, (ind, w, mi) in enumerate(rows)]
    boxes('TCode', code, [mat('CodeLime', '#C6F432', emit='#C6F432', strength=1.6),
                          mat('CodeIce', '#DCE8FF', emit='#DCE8FF', strength=1.2),
                          mat('CodeBlue', '#6E9BF5', emit='#6E9BF5', strength=1.6)], parent=L, b=0)
    R.rotation_euler = (0, 0, 0.18)


@icon('healthcare')
def _(R):
    tube_m = mat('StethTube', '#1E4FD8', rough=0.35)
    for s in (-1, 1):
        tube('SBin%d' % (s + 1), qbez((s * 0.24, 0.68, 0), (s * 0.32, 0.28, 0), (0, 0.15, 0), 14), 0.024, M['steel'],
             parent=R, ref=(0, 0, 1), seg=14, caps=False)
        sphere('SEar%d' % (s + 1), 0.045, M['charcoal'], loc=(s * 0.24, 0.7, 0), parent=R, u=16, v=8, scale=(1, 1.3, 1))
    pts = qbez((0, 0.15, 0), (0, -0.35, 0), (0.3, -0.4, 0), 12) + qbez((0.3, -0.4, 0), (0.56, -0.42, 0), (0.52, -0.14, 0), 10)[1:]
    tube('STube', pts, 0.034, tube_m, parent=R, ref=(0, 0, 1), seg=16)
    sphere('SYoke', 0.04, M['steel'], loc=(0, 0.15, 0), parent=R, u=16, v=8)
    cyl('SChest', 0.16, 0.08, M['steel'], loc=(0.52, 0.04, -0.04), parent=R, b=0.02, segs=3, seg=48)
    cyl('SDiaphragm', 0.13, 0.014, M['iceCobalt'], loc=(0.52, 0.04, 0.035), parent=R, b=0.005, seg=48)
    rod('SStem', (0.52, -0.16, 0), (0.52, -0.08, 0), 0.03, M['steel'], parent=R)
    R.rotation_euler = (0.85, 0, -0.25)


@icon('business')
def _(R):
    box('BBase', (1.25, 0.55, 0.07), M['ice'], loc=(0, 0, 0.035), parent=R, b=0.022, segs=3)
    for i, (h, c) in enumerate(zip((0.34, 0.56, 0.46, 0.9), (M['white'], M['iceCobalt'], M['white'], M['lime']))):
        box('BBar%d' % i, (0.2, 0.2, h), c, loc=(-0.42 + i * 0.28, 0.05, 0.07 + h / 2), parent=R, b=0.02, segs=3)
    corners = [(-0.56, -0.18, 0.46), (-0.28, -0.18, 0.74), (0.0, -0.18, 0.64), (0.28, -0.18, 1.0)]
    pts = []
    for a, b in zip(corners, corners[1:]):
        pts += line(a, b, 4)[(1 if pts else 0):]
    tube('BArrow', pts, 0.03, M['lime'], parent=R, ref=(0, 1, 0), seg=14, joints=(4, 8))
    d = (Vector(corners[-1]) - Vector(corners[-2])).normalized()
    rod('BHead', Vector(corners[-1]) - d * 0.02, Vector(corners[-1]) + d * 0.16, 0.075, M['lime'], parent=R, r2=0.002, seg=24, b=0.004)
    R.rotation_euler = (0, 0, 0.32)


@icon('engineering')
def _(R):
    gw = mat('GearWhite', '#F4F6FA', rough=0.32, metal=0.2)
    gear('EGearBig', 0.5, 12, 0.11, 0.16, 0.15, gw, R)
    cyl('EHubBig', 0.2, 0.2, M['charcoal2'], loc=(0, 0.1, 0), rot=(math.pi / 2, 0, 0), parent=R, b=0.02, seg=40)
    cyl('EHoleBig', 0.08, 0.22, M['charcoal'], loc=(0, 0.11, 0), rot=(math.pi / 2, 0, 0), parent=R, b=0.01, seg=32)
    gear('EGearSmall', 0.3, 9, 0.08, 0.14, 0.08, M['lime'], R, loc=(0.66, 0.04, 0.42), rot=(0, 0.2, 0))
    cyl('EHubSmall', 0.1, 0.17, M['charcoal2'], loc=(0.66, 0.12, 0.42), rot=(math.pi / 2, 0, 0), parent=R, b=0.015, seg=32)
    R.rotation_euler = (0, 0, -0.2)


@icon('law')
def _(R):
    B_ = M['brass']
    lathe('LBase', [(0, 0), (0.34, 0), (0.34, 0.05), (0.24, 0.08), (0.2, 0.12), (0.06, 0.14), (0, 0.14)], B_, parent=R, b=0.01)
    rod('LPost', (0, 0, 0.12), (0, 0, 1.02), 0.032, B_, parent=R, seg=24)
    sphere('LTop', 0.06, B_, loc=(0, 0, 1.08), parent=R, u=24, v=12)
    rod('LBeam', (-0.52, 0, 0.96), (0.52, 0, 0.96), 0.024, B_, parent=R, seg=16)
    sphere('LPivot', 0.05, B_, loc=(0, 0, 0.96), parent=R, u=20, v=10)
    for s in (-1, 1):
        cx = s * 0.5
        sphere('LEnd%d' % (s + 1), 0.036, B_, loc=(cx, 0, 0.96), parent=R, u=16, v=8)
        for k, (dx, dy) in enumerate(((-0.15, 0), (0.15, 0), (0, 0.15))):
            rod('LCh%d%d' % (s + 1, k), (cx, 0, 0.96), (cx + dx, dy, 0.5), 0.006, B_, parent=R, seg=8)
        lathe('LPan%d' % (s + 1), [(0, 0), (0.1, 0), (0.18, 0.06), (0.2, 0.075), (0.19, 0.08), (0.17, 0.066),
                                   (0.09, 0.012), (0, 0.012)], B_, loc=(cx, 0, 0.44), parent=R, b=0.004)
    R.rotation_euler = (0, 0, -0.25)


@icon('education')
def _(R):
    zz = 0
    for i, (w, d, t, c, rz) in enumerate(((1.0, 0.72, 0.17, M['cobalt'], 0.05), (0.92, 0.66, 0.14, M['charcoal'], -0.12),
                                          (0.86, 0.6, 0.13, M['white'], 0.1))):
        book('EBook%d' % i, w, d, t, c, zz, rz, R)
        zz += t
    A = empty('EApple', loc=(0.08, -0.02, zz), parent=R)
    prof = [(0, 0.02), (0.08, 0.0), (0.16, 0.03), (0.21, 0.1), (0.225, 0.19), (0.2, 0.28), (0.14, 0.33),
            (0.07, 0.325), (0.02, 0.29), (0, 0.285)]
    lathe('EAppleBody', prof, mat('Apple', '#D94B3D', rough=0.3, coat=0.4), parent=A, b=0)
    rod('EStem', (0, 0, 0.28), (0.025, 0, 0.39), 0.012, mat('Stem', '#5A3A22', rough=0.7), parent=A, seg=8)
    leaf('EAppleLeaf', 0.16, 0.08, M['leaf'], (0.02, 0, 0.35), 0.5, -1.15, A, bend=0.1)
    R.rotation_euler = (0, 0, 0.3)


@icon('arts')
def _(R):
    out = []
    for i in range(80):
        t = 2 * math.pi * i / 80
        dt = math.atan2(math.sin(t - 0.3), math.cos(t - 0.3))
        r = 1 - 0.24 * math.exp(-(dt / 0.3) ** 2)
        out.append((math.cos(t) * 0.6 * r, math.sin(t) * 0.45 * r))
    hole = [(0.3 + math.cos(-2 * math.pi * j / 36) * 0.07, 0.07 + math.sin(-2 * math.pi * j / 36) * 0.07) for j in range(36)]
    outline_solid('APalette', out, 0.045, mat('Ply', '#E9D2A6', rough=0.55), parent=R, holes=[hole], b=0.014, plane='XY')
    paints = ('#1E4FD8', '#C6F432', '#F07C5A', '#F5C542', '#FFFFFF', '#1E2026', '#6E9BF5')
    for i, (a, c) in enumerate(zip((1.25, 1.75, 2.25, 2.75, 3.3, 3.85, 4.45), paints)):
        sphere('APaint%d' % i, 0.075, mat('Paint%d' % i, c, rough=0.25), loc=(math.cos(a) * 0.4, math.sin(a) * 0.3, 0.03),
               parent=R, u=24, v=12, scale=(1, 0.9, 0.45))
    BR = empty('ABrush', loc=(-0.1, -0.28, 0.07), rot=(0, -0.08, 0.55), parent=R)
    cyl('AHandle', 0.026, 0.62, M['charcoal'], loc=(-0.4, 0, 0), rot=(0, math.pi / 2, 0), parent=BR, r2=0.018, seg=20)
    cyl('AFerrule', 0.03, 0.09, M['steel'], loc=(0.22, 0, 0), rot=(0, math.pi / 2, 0), parent=BR, r2=0.026, seg=20)
    cyl('ABristle', 0.028, 0.12, mat('Bristle', '#2A1E16', rough=0.7), loc=(0.31, 0, 0), rot=(0, math.pi / 2, 0),
        parent=BR, r2=0.004, seg=20, b=0)
    sphere('ABristleTip', 0.012, M['lime'], loc=(0.425, 0, 0), parent=BR, u=12, v=6)
    R.rotation_euler = (0.9, 0, -0.2)


@icon('science')
def _(R):
    glass = mat('Glass', '#FFFFFF', rough=0.02, trans=1.0, ior=1.45)
    prof = [(0, 0), (0.3, 0), (0.33, 0.02), (0.34, 0.05), (0.12, 0.62), (0.1, 0.66), (0.1, 0.86), (0.13, 0.88),
            (0.13, 0.9), (0.085, 0.9), (0.085, 0.665), (0.105, 0.62), (0.315, 0.05), (0.3, 0.03), (0, 0.03)]
    lathe('SFlask', prof, glass, parent=R, b=0.004, steps=64)
    liq = [(0, 0.032), (0.298, 0.032), (0.31, 0.05), (0.218, 0.3), (0, 0.3)]
    lathe('SLiquid', liq, mat('Liquid', '#3A63DD', rough=0.08, trans=0.25, ior=1.33), parent=R, b=0, steps=64)
    for i, (x, z, r) in enumerate(((0.05, 1.0, 0.045), (-0.06, 1.13, 0.034), (0.03, 1.24, 0.024))):
        sphere('SBubble%d' % i, r, M['lime'], loc=(x, 0, z), parent=R, u=20, v=10)
    for i, (x, y, z) in enumerate(((0.08, -0.05, 0.12), (-0.1, 0.06, 0.2), (0.02, 0.1, 0.25))):
        sphere('SFizz%d' % i, 0.018, mat('Fizz', '#DCE8FF', rough=0.1), loc=(x, y, z), parent=R, u=12, v=6)
    R.rotation_euler = (0, 0, 0)


@icon('media')
def _(R):
    MIC = empty('MMic', loc=(0, 0, 0.3), rot=(0.25, -0.3, 0), parent=R)
    sphere('MCore', 0.2, M['charcoal'], loc=(0, 0, 0.62), parent=MIC)
    g = sphere('MGrille', 0.215, M['steel'], loc=(0, 0, 0.62), parent=MIC, u=20, v=12)
    w = g.modifiers.new('Wire', 'WIREFRAME')
    w.thickness = 0.012
    w.use_even_offset = True
    lathe('MBody', [(0, 0), (0.08, 0), (0.09, 0.02), (0.12, 0.4), (0.15, 0.43), (0.15, 0.47), (0, 0.47)], M['charcoal2'],
          parent=MIC, b=0.006)
    torus('MBand', 0.153, 0.02, M['lime'], loc=(0, 0, 0.45), parent=MIC, seg=40, rseg=10)
    lathe('MStandBase', [(0, 0), (0.3, 0), (0.3, 0.04), (0.26, 0.06), (0, 0.07)], M['charcoal'], parent=R, b=0.008)
    rod('MStandPole', (0, 0, 0.06), (0, 0, 0.32), 0.03, M['steel'], parent=R)
    R.rotation_euler = (0, 0, 0.2)


@icon('trades')
def _(R):
    amber = mat('Amber', '#F2A93B', rough=0.32, coat=0.5)
    lathe('THat', [(0, 0.42), (0.1, 0.415), (0.2, 0.38), (0.27, 0.3), (0.31, 0.2), (0.32, 0.1), (0.33, 0.065),
                   (0.43, 0.045), (0.44, 0.03), (0.42, 0.02), (0.31, 0.025), (0.3, 0.06), (0, 0.06)], amber, parent=R,
          b=0.006, steps=64)
    torus('THatRidge', 0.34, 0.028, amber, loc=(0, 0, 0.065), rot=(math.pi / 2, 0, math.pi / 2), parent=R,
          arc=math.pi - 0.7, a0=0.35, seg=24, rseg=10, scale=(0.96, 1.07, 1))
    W = empty('TWrench', loc=(0.08, -0.5, 0.03), rot=(0, 0, 0.42), parent=R)
    box('TWHandle', (0.62, 0.09, 0.035), M['steel'], parent=W, b=0.012)
    torus('TWJaw', 0.085, 0.036, M['steel'], loc=(0.395, 0, 0), parent=W, arc=2 * math.pi - 1.5, a0=0.75, seg=28,
          rseg=10, scale=(1, 1, 0.55))
    torus('TWRing', 0.06, 0.03, M['steel'], loc=(-0.37, 0, 0), parent=W, seg=28, rseg=10, scale=(1, 1, 0.55))
    R.rotation_euler = (0, 0, -0.25)


@icon('mentor')
def _(R):
    bubble('MBub1', (0.86, 0.22, 0.56), M['cobalt'], (-0.14, 0.12, 0.44), -1, M['white'], R)
    bubble('MBub2', (0.64, 0.22, 0.42), M['lime'], (0.3, -0.16, 0.1), 1, M['charcoal'], R)
    R.rotation_euler = (0, 0, -0.3)


@icon('safety')
def _(R):
    top = [(-0.5 + i / 12, 0.56 - 0.07 * (1 - (2 * (-0.5 + i / 12)) ** 2)) for i in range(13)]
    right = [(0.5, 0.45), (0.5, 0.25)] + [(x, z) for x, _, z in qbez((0.5, 0, 0.05), (0.49, 0, -0.36), (0, 0, -0.64), 10)]
    left = [(-x, z) for x, z in reversed(right[:-1])]
    outline = list(reversed(top + right + left))
    outline_solid('SShield', outline, 0.16, M['cobalt'], parent=R, b=0.045, segs=4)
    big = [(x * 1.1, z * 1.08 + 0.005) for x, z in outline]
    outline_solid('SRim', big, 0.1, M['iceCobalt'], loc=(0, 0.06, 0), parent=R, b=0.035, segs=4)
    chk = line((-0.21, -0.12, -0.01), (-0.05, -0.12, -0.18), 3) + line((-0.05, -0.12, -0.18), (0.25, -0.12, 0.2), 4)[1:]
    tube('SCheck', chk, 0.066, M['lime'], parent=R, ref=(0, 1, 0), seg=20, joints=(3,))
    bubble('SBubble', (0.46, 0.15, 0.32), M['white'], (0.56, -0.2, 0.52), -1, M['cobalt'], R)
    R.rotation_euler = (0, 0, -0.32)


def bbox_of(root):
    lo, hi = Vector((1e9, 1e9, 1e9)), Vector((-1e9, -1e9, -1e9))
    for o in descendants(root):
        if o.type != 'MESH':
            continue
        mw = world_matrix(o)
        for c in o.bound_box:
            p = mw @ Vector(c)
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
    return lo, hi


ICON_COLLS = {}
for slug, build in ICONS.items():
    ICON_COLLS[slug] = use('Icon_' + slug, ICON_ROOT)
    root = empty('Icon_' + slug)
    build(root)
    lo, hi = bbox_of(root)
    s = 1.0 / max(hi - lo)
    c = (lo + hi) / 2
    root.scale = (s, s, s)
    root.location = (-c.x * s, -c.y * s, -0.47 - lo.z * s)

SCENE.world = studio
SCENE.render.film_transparent = True
SCENE.render.image_settings.color_mode = 'RGBA'
SCENE.view_settings.look = 'Medium High Contrast'
for slug in ICONS:
    if slug == 'safety' and not want('safety'):
        continue
    if slug != 'safety' and not want('icons'):
        continue
    for k, c in ICON_COLLS.items():
        c.hide_render = k != slug
    size = 1000 if slug == 'safety' else 640
    aim_camera((-1.35, -2.75, 1.25), (0, 0, -0.04), 27.0, 0.0, size, size)
    render('icon-' + slug if slug != 'safety' else 'safety', 96)
