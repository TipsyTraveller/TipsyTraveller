"""Builds the Glühwein Truck vehicle (GLB + thumbnail) procedurally.

Run with Blender (Cycles bakes the light map and renders the thumbnail):
  Blender -b --python scripts/build-gluhwein-truck.py -- <out.glb> <thumb.png> [preview_dir]

Output: one unlit mesh whose vertex colours are multiplied by a small baked
light map, plus a tiny see-through glass mesh. Nose on -X and Y up after export.
Authoring space: X = front(-) to rear(+), -Y = serving side, Z = up.
"""
import json
import math
import os
import random
import struct
import sys

from mathutils import Euler, Matrix, Vector

random.seed(11)
Z = Vector((0, 0, 1))
TRIS = []  # (a, b, c, normal, linear rgb, emit)
GLASS = []  # (a, b, c) of the see-through window panes
XF = [Matrix.Identity(4)]


def srgb(hex_color):
    h = hex_color.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


class xform:
    def __init__(self, matrix):
        self.matrix = matrix

    def __enter__(self):
        XF.append(XF[-1] @ self.matrix)

    def __exit__(self, *args):
        XF.pop()


def add_convex(points, faces, color, emit=False):
    """Adds a convex solid; `color` is one hex or one hex per face."""
    pts = [XF[-1] @ Vector(p) for p in points]
    centroid = sum(pts, Vector()) / len(pts)
    for index, face in enumerate(faces):
        col = srgb(color[index] if isinstance(color, (list, tuple)) else color)
        for i in range(1, len(face) - 1):
            a, b, c = pts[face[0]], pts[face[i]], pts[face[i + 1]]
            n = (b - a).cross(c - a)
            if n.length < 1e-9:
                continue
            if n.dot((a + b + c) / 3 - centroid) < 0:
                b, c, n = c, b, -n
            TRIS.append((a, b, c, n.normalized(), col, emit))


def add_poly(points, color, away_from, jitter=0.0):
    """Adds one open polygon, facing away from `away_from`."""
    pts = [XF[-1] @ Vector(p) for p in points]
    ref = XF[-1] @ Vector(away_from)
    base = srgb(color)
    for i in range(1, len(pts) - 1):
        a, b, c = pts[0], pts[i], pts[i + 1]
        n = (b - a).cross(c - a)
        if n.length < 1e-9:
            continue
        if n.dot((a + b + c) / 3 - ref) < 0:
            b, c, n = c, b, -n
        k = 1 - random.uniform(0, jitter)
        TRIS.append((a, b, c, n.normalized(), tuple(v * k for v in base), False))


def glass(points):
    pts = [XF[-1] @ Vector(p) for p in points]
    for i in range(1, len(pts) - 1):
        GLASS.append((pts[0], pts[i], pts[i + 1]))


BOX_FACES = [(0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)]


def box(center, size, color, rot=None, emit=False):
    m = Matrix.Translation(center)
    if rot:
        m = m @ Euler(rot).to_matrix().to_4x4()
    hx, hy, hz = (v / 2 for v in size)
    pts = [m @ Vector((sx * hx, sy * hy, sz * hz))
           for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    add_convex(pts, BOX_FACES, color, emit)


def beam(p1, p2, a, b, color, ref=Z):
    p1, p2 = Vector(p1), Vector(p2)
    d = (p2 - p1).normalized()
    side = d.cross(Vector(ref))
    if side.length < 1e-4:
        side = d.cross(Vector((1, 0, 0)))
    side.normalize()
    up = side.cross(d).normalized()
    pts = [p + side * (sa * a / 2) + up * (sb * b / 2)
           for p in (p1, p2) for sa in (-1, 1) for sb in (-1, 1)]
    add_convex(pts, BOX_FACES, color)


def frustum(p1, p2, r1, r2, segments, color, cap1=None, cap2=None, emit=False):
    p1, p2 = Vector(p1), Vector(p2)
    d = (p2 - p1).normalized()
    u = d.cross(Z)
    if u.length < 1e-4:
        u = Vector((1, 0, 0))
    u.normalize()
    v = d.cross(u).normalized()

    def ring(p, r):
        return [p + (u * math.cos(t) + v * math.sin(t)) * r
                for t in (2 * math.pi * (i + 0.5) / segments for i in range(segments))]

    n = segments
    pts = ring(p1, r1)
    faces, colors = [tuple(range(n))], [cap1 or color]
    if r2 > 0:
        pts += ring(p2, r2)
        faces.append(tuple(range(n, 2 * n)))
        colors.append(cap2 or color)
        for i in range(n):
            faces.append((i, (i + 1) % n, n + (i + 1) % n, n + i))
            colors.append(color)
    else:
        pts.append(p2)
        for i in range(n):
            faces.append((i, (i + 1) % n, n))
            colors.append(color)
    add_convex(pts, faces, colors, emit)


def sphere(center, radius, color, segments=8, rings=4, scale=(1, 1, 1), emit=False):
    c = Vector(center)
    pts = [c + Vector((0, 0, radius * scale[2])), c - Vector((0, 0, radius * scale[2]))]
    for r in range(1, rings):
        phi = math.pi * r / rings
        for s in range(segments):
            th = 2 * math.pi * s / segments
            pts.append(c + Vector((
                radius * scale[0] * math.sin(phi) * math.cos(th),
                radius * scale[1] * math.sin(phi) * math.sin(th),
                radius * scale[2] * math.cos(phi))))
    faces = []
    for s in range(segments):
        s2 = (s + 1) % segments
        faces.append((0, 2 + s, 2 + s2))
        last = 2 + (rings - 2) * segments
        faces.append((1, last + s, last + s2))
        for r in range(rings - 2):
            a = 2 + r * segments
            faces.append((a + s, a + s2, a + segments + s2, a + segments + s))
    add_convex(pts, faces, color, emit)


def prism(axis, profile, a0, a1, color):
    def place(a, u, v):
        return {'x': (a, u, v), 'y': (u, a, v), 'z': (u, v, a)}[axis]

    n = len(profile)
    pts = [place(a, u, v) for a in (a0, a1) for (u, v) in profile]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    add_convex(pts, faces, color)


# ---------------------------------------------------------------- palette
TAN, TAN_LIGHT = '#d9bd94', '#e6d0aa'
BROWN, BROWN_DARK, BROWN_DEEP = '#8f5f44', '#6f4530', '#4f3222'
PLANK_A, PLANK_B, WOOD_LIGHT = '#a87650', '#9c6b47', '#c39468'
INTERIOR = '#70431f'
GREY, GREY_DARK, GREY_LIGHT = '#8f9096', '#45454a', '#b9b9bd'
TIRE = '#30333a'
SNOW = '#f2f6fd'
WIRE = '#26282a'
BULBS = ['#ff6f7d', '#ffe66b', '#66e57a', '#74c6ff']

CX0, CX1 = -0.25, 2.0          # chalet front / rear
CMID, CLEN = (CX0 + CX1) / 2, CX1 - CX0
HALF_W = 0.92                  # chalet half width
WALL_Z0, WALL_Z1 = 0.62, 2.95
WMID, WH = (WALL_Z0 + WALL_Z1) / 2, WALL_Z1 - WALL_Z0
D = WALL_Z1 - 2.45             # roof lift relative to the first draft
EAVE_Y, RISE = 1.05, 0.74      # roof half width and ridge rise
ROOF_X0, ROOF_X1 = -0.58, 2.2


def lamp_color(index):
    """Colour of the index-th bulb on a light string."""
    # TODO(human): design the bulb colour pattern.
    return BULBS[index % len(BULBS)]


# ---------------------------------------------------------------- chassis
def wheel(x, s):
    z = 0.42
    frustum((x, s * 0.70, z), (x, s * 0.92, z), 0.42, 0.42, 10, TIRE)
    frustum((x, s * 0.92, z), (x, s * 0.98, z), 0.42, 0.35, 10, TIRE)
    frustum((x, s * 0.98, z), (x, s * 1.00, z), 0.25, 0.25, 8, GREY)
    frustum((x, s * 1.00, z), (x, s * 1.015, z), 0.17, 0.17, 8, GREY_LIGHT)
    frustum((x, s * 1.015, z), (x, s * 1.03, z), 0.07, 0.07, 8, '#55555a')
    arc = [(x + 0.53 * math.cos(a), s * 0.93, z + 0.53 * math.sin(a))
           for a in (math.radians(12 + 39 * i) for i in range(5))]
    for p, q in zip(arc, arc[1:]):
        beam(p, q, 0.2, 0.07, '#7d5139')


def build_chassis():
    box((0, 0, 0.5), (4.2, 1.3, 0.2), GREY_DARK)
    box((-2.22, 0, 0.5), (0.2, 2.0, 0.24), GREY)
    box((2.14, 0, 0.5), (0.2, 2.0, 0.22), GREY)
    frustum((2.24, 0, 0.5), (2.32, 0, 0.5), 0.07, 0.07, 6, '#6c6c72', cap2='#1c1c1e')
    for s in (-1, 1):
        wheel(-1.3, s)
        wheel(1.2, s)
        frustum((0.05, s * 0.62, 0.4), (0.7, s * 0.62, 0.4), 0.13, 0.13, 8, GREY)
        frustum((-0.45, s * 0.62, 0.4), (0.05, s * 0.62, 0.4), 0.045, 0.045, 5, '#77777b')
        frustum((0.7, s * 0.62, 0.4), (0.8, s * 0.62, 0.4), 0.05, 0.05, 5, '#77777b', cap2='#1c1c1e')
    frustum((1.75, 0.5, 0.34), (2.3, 0.5, 0.34), 0.06, 0.06, 6, '#77777b', cap2='#1c1c1e')


def build_cab():
    # Brown fenders with chamfered corners; tan hood sloping down to the grille.
    prism('z', [(-1.15, -0.9), (-1.85, -0.9), (-2.1, -0.62), (-2.1, 0.62), (-1.85, 0.9), (-1.15, 0.9)],
          0.6, 1.02, BROWN)
    prism('y', [(-1.15, 0.6), (-2.13, 0.6), (-2.13, 1.1), (-1.15, 1.28)], -0.56, 0.56, TAN)
    box((-2.14, 0, 0.84), (0.03, 0.64, 0.36), '#2a2a27')
    for s in (-1, 1):
        m = Vector((-1.975, s * 0.76, 0.82))
        n = Vector((-0.746, s * 0.666, 0))
        frustum(m - n * 0.02, m + n * 0.05, 0.16, 0.16, 8, '#3a302a')
        frustum(m + n * 0.05, m + n * 0.08, 0.115, 0.115, 8, '#f3cf3a', emit=True)

    box((-0.72, 0, 0.9), (0.86, 1.74, 0.6), TAN)
    box((-0.66, 0, 2.17), (0.86, 1.8, 0.05), TAN)
    box((-0.66, 0, 2.24), (0.8, 1.72, 0.09), TAN_LIGHT)
    box((-0.72, 0, 1.205), (0.7, 1.5, 0.02), '#5a4630')
    box((-1.03, 0, 1.23), (0.14, 1.5, 0.08), '#3b3b3d')
    box((-0.48, 0, 1.4), (0.12, 1.4, 0.5), '#5f4634')
    frustum((-0.9, -0.4, 1.38), (-0.92, -0.4, 1.395), 0.13, 0.13, 8, '#26262b')
    glass([(-1.125, -0.77, 1.22), (-1.125, 0.77, 1.22), (-0.985, 0.77, 2.15), (-0.985, -0.77, 2.15)])
    for s in (-1, 1):
        beam((-1.12, s * 0.82, 1.2), (-0.98, s * 0.82, 2.17), 0.1, 0.1, TAN)
        box((-0.34, s * 0.82, 1.68), (0.1, 0.1, 0.96), TAN)
        glass([(-1.07, s * 0.84, 1.22), (-0.39, s * 0.84, 1.22), (-0.39, s * 0.84, 2.15), (-0.94, s * 0.84, 2.15)])
        box((-1.1, s * 0.98, 1.36), (0.05, 0.13, 0.26), '#4a4a50')
        box((-1.1, s * 0.9, 1.34), (0.03, 0.1, 0.03), '#4a4a50')
        box((-0.5, s * 0.875, 1.05), (0.14, 0.02, 0.04), '#5a4636')
        for x in (-1.06, -0.36):
            box((x, s * 0.872, 0.93), (0.015, 0.01, 0.5), '#b79c74')


# ---------------------------------------------------------------- chalet
def planks(y, z0, z1, count):
    h = (z1 - z0) / count
    for i in range(count):
        box((CMID, y, z0 + h * (i + 0.5)), (CLEN - 0.12, 0.05, h - 0.02), PLANK_A if i % 2 else PLANK_B)


def log(x, y0, y1, z, index):
    frustum((x, y0, z), (x, y1, z), 0.1, 0.1, 6, PLANK_A if index % 2 else PLANK_B, cap1=WOOD_LIGHT, cap2=WOOD_LIGHT)


def build_chalet():
    box((CMID, 0, WALL_Z0 + 0.01), (CLEN, 1.8, 0.04), GREY_DARK)
    box((CMID, 0, 1.2), (CLEN - 0.05, 1.76, 0.04), '#7a5230')
    # Plain side (+Y).
    box((CMID, 0.88, WMID), (CLEN, 0.04, WH), INTERIOR)
    planks(0.91, WALL_Z0, WALL_Z1, 8)
    # Serving side (-Y): lower panel and header around the open window.
    box((CMID, -0.88, 0.935), (CLEN, 0.04, 0.63), INTERIOR)
    planks(-0.91, WALL_Z0, 1.25, 3)
    box((CMID, -0.88, WALL_Z1 - 0.09), (CLEN, 0.04, 0.18), INTERIOR)
    planks(-0.91, WALL_Z1 - 0.18, WALL_Z1, 1)
    for x in (CX0 + 0.06, CX1 - 0.06):
        for s in (-1, 1):
            box((x, s * 0.9, WMID), (0.14, 0.14, WH + 0.04), BROWN_DARK)

    # Front wall: only the logs above the cab are ever visible.
    box((CX0 + 0.02, 0, WMID), (0.04, 1.8, WH), INTERIOR)
    for i, z in enumerate((2.37, 2.62, 2.84)):
        box((CX0 - 0.02, 0, z), (0.05, 1.7, 0.23), PLANK_A if i else PLANK_B)
    # Rear wall: log strips around a framed opening above the tailgate.
    for s in (-1, 1):
        box((CX1 - 0.02, s * 0.69, (1.2 + WALL_Z1) / 2), (0.04, 0.46, WALL_Z1 - 1.2), INTERIOR)
        for i in range(9):
            log(CX1 + 0.03, s * 0.84, s * 0.5, 1.35 + i * 0.19, i)
        box((CX1 + 0.02, s * 0.47, 1.85), (0.08, 0.1, 1.3), WOOD_LIGHT)
    box((CX1 - 0.02, 0, (2.58 + WALL_Z1) / 2), (0.04, 1.8, WALL_Z1 - 2.58), INTERIOR)
    log(CX1 + 0.03, -0.5, 0.5, 2.68, 1)
    log(CX1 + 0.03, -0.5, 0.5, 2.87, 0)
    box((CX1 + 0.02, 0, 2.53), (0.08, 1.04, 0.1), WOOD_LIGHT)
    box((CX1 + 0.02, 0, 0.91), (0.1, 1.84, 0.6), BROWN)
    box((CX1 + 0.03, 0, 1.2), (0.14, 1.84, 0.06), WOOD_LIGHT)
    for s in (-1, 1):
        for z in (0.76, 1.04):
            frustum((CX1 + 0.07, s * 0.62, z), (CX1 + 0.1, s * 0.62, z), 0.13, 0.13, 8, BROWN_DEEP)
            frustum((CX1 + 0.1, s * 0.62, z), (CX1 + 0.125, s * 0.62, z), 0.095, 0.095, 8, '#ee2a2e', emit=True)
    box((CX1 + 0.085, 0, 0.9), (0.04, 0.46, 0.5), '#8792a0')
    box((CX1 + 0.1, 0, 0.9), (0.03, 0.36, 0.4), '#3f4753')
    for i in range(4):
        box((CX1 + 0.115, 0, 0.76 + i * 0.093), (0.02, 0.36, 0.035), '#8792a0')

    # Gables, roof, barge boards.
    for x0, xl in ((CX0, CX0 - 0.03), (CX1 - 0.06, CX1 + 0.03)):
        apex = 2.25 + RISE
        prism('x', [(-0.9, WALL_Z1), (0.9, WALL_Z1), (0, apex + D)], x0, x0 + 0.06, PLANK_B)
        for s in (-1, 1):
            beam((xl, s * 0.6, WALL_Z1 + 0.03), (xl, 0, WALL_Z1 + 0.42), 0.05, 0.08, BROWN_DARK)
        box((xl, 0, WALL_Z1 + 0.04), (0.05, 1.7, 0.08), BROWN_DARK)
    for s in (-1, 1):
        prism('x', [(s * EAVE_Y, 2.26 + D), (0, 2.26 + RISE + D), (0, 2.39 + RISE + D), (s * EAVE_Y, 2.39 + D)],
              ROOF_X0, ROOF_X1, '#7a4e34')
        beam((ROOF_X0, s * (EAVE_Y - 0.06), 2.33 + D), (ROOF_X1, s * (EAVE_Y - 0.06), 2.33 + D), 0.1, 0.12, BROWN_DARK)
        for x in (ROOF_X0 - 0.02, ROOF_X1 + 0.02):
            beam((x, s * (EAVE_Y + 0.06), 2.26 + D), (x, 0, 2.35 + RISE + D), 0.1, 0.14, BROWN_DARK)
    for x in (ROOF_X0 - 0.05, ROOF_X1 + 0.05):
        box((x, 0, 2.13 + RISE + D), (0.08, 0.12, 0.4), BROWN_DARK)


def build_snow():
    # A thick slab with rounded edges that bulges towards the middle.
    nx, nt = 7, 4
    x0, x1 = ROOF_X0 + 0.04, ROOF_X1 - 0.04
    inside = (CMID, 0, 2.4 + D)
    side_color = '#cfdcee'
    ridge = [random.uniform(-0.03, 0.07) for _ in range(nx)]
    for s in (-1, 1):
        normal = Vector((0, s * RISE, EAVE_Y)).normalized()
        nodes = {}
        for i in range(nx):
            u = i / (nx - 1)
            for j in range(nt):
                v = j / (nt - 1)
                t = 0.03 + 0.97 * v
                x = x0 + (x1 - x0) * u + (random.uniform(-0.05, 0.05) if 0 < i < nx - 1 else 0)
                base = Vector((x, s * EAVE_Y * (1 - t), 2.39 + D + RISE * t))
                bulge = math.sin(math.pi * (0.15 + 0.7 * u)) * math.sin(math.pi * (0.15 + 0.45 * v))
                thick = 0.2 + 0.22 * bulge
                if j == nt - 1:
                    top = base + Z * (thick * 1.15 + ridge[i])
                else:
                    top = base + normal * (thick + random.uniform(-0.06, 0.08))
                    if j == 0:
                        top += Vector((0, -s * 0.06, 0.0))   # round the eave edge
                if i in (0, nx - 1):
                    top.x += 0.07 if i == 0 else -0.07       # round the gable edge
                nodes[i, j] = (base, top)
        for i in range(nx - 1):
            for j in range(nt - 1):
                q = [nodes[i, j][1], nodes[i + 1, j][1], nodes[i + 1, j + 1][1], nodes[i, j + 1][1]]
                if (i + j) % 2:
                    q = q[1:] + q[:1]
                add_poly(q[:3], SNOW, inside, 0.14)
                add_poly([q[0], q[2], q[3]], SNOW, inside, 0.14)
            add_poly([nodes[i, 0][0], nodes[i + 1, 0][0], nodes[i + 1, 0][1], nodes[i, 0][1]], side_color, inside, 0.05)
        for i in (0, nx - 1):
            for j in range(nt - 1):
                add_poly([nodes[i, j][0], nodes[i, j + 1][0], nodes[i, j + 1][1], nodes[i, j][1]],
                         side_color, inside, 0.05)


def light_string(anchors, sag, bulbs_per_span, start):
    index = start
    for a, b in zip(anchors, anchors[1:]):
        a, b = Vector(a), Vector(b)
        steps = bulbs_per_span + 1
        pts = [a.lerp(b, k / steps) - Z * (sag * 4 * (k / steps) * (1 - k / steps)) for k in range(steps + 1)]
        for p, q in zip(pts, pts[1:]):
            frustum(p, q, 0.014, 0.014, 3, WIRE)
        for p in pts[1:-1]:
            box(p - Z * 0.035, (0.05, 0.05, 0.05), '#2f5a35')
            box(p - Z * 0.115, (0.115, 0.115, 0.115), lamp_color(index),
                rot=(0, 0, random.uniform(0, 1.5)), emit=True)
            index += 1
    return index


def build_lights():
    index = 0
    for s in (-1, 1):
        index = light_string([(ROOF_X0 - 0.04, s * (EAVE_Y + 0.08), 2.36 + D), (CMID, s * (EAVE_Y + 0.08), 2.36 + D),
                                     (ROOF_X1 + 0.04, s * (EAVE_Y + 0.08), 2.36 + D)], 0.06, 4, index)
    for x in (ROOF_X0 - 0.09, ROOF_X1 + 0.09):
        index = light_string([(x, -(EAVE_Y + 0.08), 2.34 + D), (x, 0, 2.3 + RISE + D), (x, EAVE_Y + 0.08, 2.34 + D)],
                             0.05, 3, index)


# ---------------------------------------------------------------- stall props
def build_counter():
    box((0.86, -1.14, 1.27), (2.2, 0.5, 0.07), '#c39468')
    box((0.86, -1.4, 1.27), (2.2, 0.03, 0.09), BROWN)
    for x in (-0.08, 1.74):
        prism('x', [(-0.92, 1.26), (-1.32, 1.26), (-0.92, 0.88)], x, x + 0.06, BROWN)


def build_host():
    black, skin, hair, hair_dark = '#27272b', '#f2cfae', '#f0d98f', '#d9bd6c'
    x, y = 0.2, -0.7
    pivot = Vector((x, y, 1.22))
    with xform(Matrix.Translation(pivot) @ Matrix.Diagonal((1.25, 1.25, 1.25, 1)) @ Matrix.Translation(-pivot)):
        # Jacket, shoulders and two-part arms.
        sphere((x, y, 1.5), 1, black, 8, 4, scale=(0.2, 0.14, 0.27))
        for s in (-1, 1):
            shoulder = (x + s * 0.19, y, 1.6)
            elbow = (x + s * 0.21, y - 0.16, 1.41)
            hand = (x + s * 0.065, y - 0.33, 1.36)
            sphere(shoulder, 0.075, black, 6, 3)
            beam(shoulder, elbow, 0.085, 0.085, black)
            beam(elbow, hand, 0.075, 0.075, '#303035')
            sphere(hand, 0.048, skin, 6, 3)
        # Back hair first, so the head and scarf sit on top of it.
        box((x, y + 0.12, 1.7), (0.3, 0.09, 0.42), hair_dark)
        sphere((x, y + 0.04, 1.9), 0.188, hair, 10, 5)
        sphere((x, y - 0.02, 1.87), 0.165, skin, 10, 6)
        for s in (-1, 1):
            beam((x + s * 0.15, y - 0.04, 1.93), (x + s * 0.175, y - 0.09, 1.52), 0.075, 0.07, hair)
            box((x + s * 0.07, y - 0.135, 1.99), (0.15, 0.06, 0.055), hair, rot=(0.35, 0, s * 0.35))
            # Face: eye white, iris, lash, brow.
            box((x + s * 0.062, y - 0.176, 1.885), (0.046, 0.012, 0.03), '#ffffff')
            box((x + s * 0.062, y - 0.181, 1.883), (0.022, 0.012, 0.026), '#3b2a20')
            box((x + s * 0.062, y - 0.181, 1.904), (0.056, 0.014, 0.009), '#2a1d18')
            box((x + s * 0.064, y - 0.176, 1.928), (0.055, 0.012, 0.01), '#b0914f', rot=(0, s * 0.15, 0))
            box((x + s * 0.095, y - 0.15, 1.83), (0.035, 0.012, 0.025), '#f0b9a4')
        box((x, y - 0.19, 1.855), (0.026, 0.03, 0.036), '#e9c09d')
        box((x, y - 0.176, 1.806), (0.05, 0.02, 0.02), '#cf5d68')
        # Checked scarf: wrap, knot and a hanging tail.
        light, dark = '#e9e9ee', '#45454d'
        sphere((x, y - 0.02, 1.69), 1, '#b9b9be', 8, 3, scale=(0.145, 0.135, 0.075))
        for k in range(5):
            ang = math.radians(-150 + k * 30)
            box((x + 0.15 * math.cos(ang), y - 0.02 + 0.14 * math.sin(ang), 1.69), (0.03, 0.03, 0.1),
                dark if k % 2 else light, rot=(0, 0, ang))
        for r in range(4):
            for c in range(2):
                box((x + 0.03 + c * 0.04, y - 0.152, 1.635 - r * 0.045), (0.04, 0.014, 0.045),
                    light if (r + c) % 2 else dark)
        # Red mug between the hands, with a wisp of steam.
        mx, my = x, y - 0.37
        frustum((mx, my, 1.29), (mx, my, 1.42), 0.065, 0.065, 8, '#d3212b', cap2='#5a1216')
        box((mx + 0.08, my, 1.36), (0.035, 0.03, 0.07), '#d3212b')
        sphere((mx + 0.01, my, 1.5), 0.028, '#ffffff', 5, 3)


def build_pot():
    x, y = 0.98, -1.06
    terracotta = '#b4603a'
    pivot = Vector((x, y, 1.305))
    XF.append(XF[-1] @ Matrix.Translation(pivot) @ Matrix.Diagonal((1.3, 1.3, 1.3, 1)) @ Matrix.Translation(-pivot))
    sphere((x, y, 1.52), 0.23, terracotta, 8, 4, scale=(1, 1, 0.82))
    frustum((x, y, 1.63), (x, y, 1.69), 0.2, 0.2, 8, '#c96d3e', cap2='#6e1a1c')
    for dx, dy, col in ((0.05, 0.04, '#e08a2c'), (-0.07, -0.03, '#c9302c'), (0.0, -0.08, '#e08a2c')):
        box((x + dx, y + dy, 1.7), (0.06, 0.05, 0.03), col)
    for s in (-1, 1):
        box((x + s * 0.25, y, 1.58), (0.06, 0.08, 0.05), terracotta)
    beam((x + 0.05, y + 0.02, 1.66), (x + 0.27, y + 0.1, 2.0), 0.035, 0.035, '#b98a5c')
    sphere((x - 0.07, y, 1.98), 0.05, '#ffffff', 6, 3)
    sphere((x, y - 0.02, 2.13), 0.065, '#ffffff', 6, 3)
    beam((x - 0.1, y, 1.84), (x - 0.04, y, 2.02), 0.015, 0.015, '#d9dde3')
    for dx, dy in ((0.12, 0.1), (-0.12, 0.1), (0, -0.15)):
        box((x + dx, y + dy, 1.32), (0.04, 0.04, 0.06), '#3a3a3d')
    XF.pop()


STROKES = {
    'G': [(1, 1, 0, 1), (0, 1, 0, 0), (0, 0, 1, 0), (1, 0, 1, 0.5), (1, 0.5, 0.5, 0.5)],
    'L': [(0, 1, 0, 0), (0, 0, 1, 0)],
    'U': [(0, 0.75, 0, 0), (0, 0, 1, 0), (1, 0, 1, 0.75), (0.1, 1, 0.3, 1), (0.7, 1, 0.9, 1)],
    'H': [(0, 0, 0, 1), (1, 0, 1, 1), (0, 0.5, 1, 0.5)],
    'W': [(0, 1, 0.25, 0), (0.25, 0, 0.5, 0.6), (0.5, 0.6, 0.75, 0), (0.75, 0, 1, 1)],
    'E': [(0, 0, 0, 1), (0, 1, 1, 1), (0, 0.5, 0.8, 0.5), (0, 0, 1, 0)],
    'I': [(0.5, 0, 0.5, 1)],
    'N': [(0, 0, 0, 1), (0, 1, 1, 0), (1, 0, 1, 1)],
}


def build_sign():
    with xform(Matrix.Translation((1.66, -1.2, 1.305)) @ Matrix.Rotation(-0.17, 4, 'X')):
        box((0, 0, 0.31), (0.52, 0.05, 0.58), PLANK_B)
        box((0, -0.02, 0.31), (0.43, 0.03, 0.49), '#2b2d2a')
        for row, word in enumerate(('GLUH', 'WEIN')):
            for k, letter in enumerate(word):
                ox, oz, w, h = -0.165 + k * 0.09, 0.36 - row * 0.2, 0.06, 0.12
                for x0, z0, x1, z1 in STROKES[letter]:
                    beam((ox + x0 * w, -0.038, oz + z0 * h), (ox + x1 * w, -0.038, oz + z1 * h),
                         0.018, 0.008, '#edc79a', ref=(0, 1, 0))
        beam((0, 0.02, 0.56), (0, 0.2, 0.0), 0.03, 0.03, BROWN_DARK)


def build_tree():
    rope = '#b88a58'
    lean = Matrix.Rotation(-0.06, 4, 'Y')
    ty = -0.62
    with xform(Matrix.Translation((CX1 + 0.14, ty, 1.2)) @ lean
               @ Matrix.Translation((0.36, 0, 0)) @ Matrix.Diagonal((0.72, 1.15, 1.15, 1))):
        frustum((0, 0, 0), (0, 0, 0.4), 0.07, 0.07, 6, '#7a4a22')
        for z0, z1, r, col in ((0.3, 0.9, 0.5, '#4a9644'), (0.7, 1.25, 0.4, '#55a54c'), (1.05, 1.65, 0.3, '#60b256')):
            frustum((0, 0, z0), (0, 0, z1), r, 0, 8, col, cap1='#2f6b33')
        for cz, radius, tilt in ((0.8, 0.37, 0.45), (0.8, 0.37, -0.45), (1.2, 0.27, 0.15)):
            loop = [(radius * math.cos(a), radius * math.sin(a), cz + tilt * radius * math.sin(a))
                    for a in (2 * math.pi * k / 10 for k in range(10))]
            for p, q in zip(loop, loop[1:] + loop[:1]):
                frustum(p, q, 0.024, 0.024, 3, rope)
    # Ropes that tie the tree to the rear wall.
    for dy in (-0.33, 0.33):
        beam((CX1 + 0.26, ty + dy * 0.9, 2.1), (CX1 + 0.05, ty + dy * 1.2, 2.25), 0.03, 0.03, rope)
        box((CX1 + 0.06, ty + dy * 1.2, 2.25), (0.05, 0.06, 0.06), BROWN_DEEP)


build_chassis()
build_cab()
build_chalet()
build_snow()
build_lights()
build_counter()
build_host()
build_pot()
build_sign()
build_tree()


# ---------------------------------------------------------------- bake + export
# Base colours stay crisp in vertex colours; soft sun, sky light and ambient
# occlusion are baked by Cycles into one small light map that multiplies them.
import tempfile

import bpy
import numpy as np

LIGHT_MAP_SIZE = 512
WHITE_UV = (4.5 / LIGHT_MAP_SIZE, 4.5 / LIGHT_MAP_SIZE)  # texel block kept pure white
GLASS_COLOR, GLASS_ALPHA = srgb('#b4c6cc'), 0.42

lo = Vector((min(p[k] for t in TRIS for p in t[:3]) for k in range(3)))
hi = Vector((max(p[k] for t in TRIS for p in t[:3]) for k in range(3)))
center, unit = (lo + hi) / 2, 1 / (hi.x - lo.x)


def local(p):
    q = (p - center) * unit
    return (round(q.x, 5), round(q.y, 5), round(q.z, 5))


def build_mesh():
    lookup, verts, faces, base, emits = {}, [], [], [], []
    for a, b, c, _normal, color, emit in TRIS:
        face = []
        for p in (a, b, c):
            key = local(p)
            if key not in lookup:
                lookup[key] = len(verts)
                verts.append(key)
            face.append(lookup[key])
        if len(set(face)) < 3:
            continue
        faces.append(face)
        base.append(color)
        emits.append(1.0 if emit else 0.0)
    mesh = bpy.data.meshes.new('truck')
    mesh.from_pydata(verts, [], faces)
    assert len(mesh.polygons) == len(faces)
    colors = mesh.color_attributes.new('Base', 'FLOAT_COLOR', 'CORNER')
    colors.data.foreach_set('color', [v for c in base for _ in range(3) for v in (*c, 1.0)])
    mesh.attributes.new('Emit', 'FLOAT', 'FACE').data.foreach_set('value', emits)
    mesh.uv_layers.new(name='UV')
    obj = bpy.data.objects.new('truck', mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        if emits[poly.index]:
            for li in poly.loop_indices:
                uv[li].uv = WHITE_UV  # glowing parts ignore the baked shadows
    return obj


def bake_light_map(obj, path):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 160
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    scene.world = world
    background = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    background.inputs[0].default_value = (0.74, 0.83, 1.0, 1)
    background.inputs[1].default_value = 1.0
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.angle, sun.color = 3.0, math.radians(28), (1.0, 0.95, 0.86)
    sun_obj = bpy.data.objects.new('sun', sun)
    sun_obj.rotation_euler = Vector((-0.5, -0.65, 0.9)).to_track_quat('Z', 'Y').to_euler()
    scene.collection.objects.link(sun_obj)

    image = bpy.data.images.new('light', LIGHT_MAP_SIZE, LIGHT_MAP_SIZE, alpha=False, float_buffer=True)
    material = bpy.data.materials.new('bake')
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    base = tree.nodes.new('ShaderNodeAttribute')
    base.attribute_name = 'Base'
    emit = tree.nodes.new('ShaderNodeAttribute')
    emit.attribute_name = 'Emit'
    diffuse = tree.nodes.new('ShaderNodeBsdfDiffuse')
    glow = tree.nodes.new('ShaderNodeEmission')
    glow.inputs['Strength'].default_value = 2.5
    mix = tree.nodes.new('ShaderNodeMixShader')
    out = tree.nodes.new('ShaderNodeOutputMaterial')
    target = tree.nodes.new('ShaderNodeTexImage')
    target.image = image
    tree.links.new(base.outputs['Color'], diffuse.inputs['Color'])
    tree.links.new(base.outputs['Color'], glow.inputs['Color'])
    tree.links.new(emit.outputs['Fac'], mix.inputs[0])
    tree.links.new(diffuse.outputs[0], mix.inputs[1])
    tree.links.new(glow.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], out.inputs['Surface'])
    tree.nodes.active = target
    obj.data.materials.append(material)

    bake = scene.render.bake
    bake.use_pass_direct, bake.use_pass_indirect, bake.use_pass_color = True, True, False
    bake.margin = 6
    bpy.ops.object.bake(type='DIFFUSE')

    size = LIGHT_MAP_SIZE
    rgb = np.array(image.pixels[:], dtype=np.float32).reshape(size, size, 4)[:, :, :3]
    lum = rgb.mean(axis=2)
    used = lum > 1e-4
    rgb = rgb / np.percentile(lum[used], 90)      # sunlit surfaces keep their base colour
    rgb[~used] = 0.75
    rgb = np.clip(rgb, 0, 1) ** 0.9
    rgb[:9, :9] = 1.0
    encoded = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - 0.055)
    final = bpy.data.images.new('light_final', size, size, alpha=False)
    final.pixels = np.dstack([encoded, np.ones((size, size, 1), np.float32)]).ravel().tolist()
    final.filepath_raw = path
    final.file_format = 'JPEG'
    final.save(quality=90)
    bpy.data.objects.remove(sun_obj)
    return final, material


def to_preview_material(material, light_map):
    tree = material.node_tree
    tree.nodes.clear()
    base = tree.nodes.new('ShaderNodeAttribute')
    base.attribute_name = 'Base'
    light = tree.nodes.new('ShaderNodeTexImage')
    light.image = light_map
    multiply = tree.nodes.new('ShaderNodeVectorMath')
    multiply.operation = 'MULTIPLY'
    emission = tree.nodes.new('ShaderNodeEmission')
    out = tree.nodes.new('ShaderNodeOutputMaterial')
    tree.links.new(base.outputs['Color'], multiply.inputs[0])
    tree.links.new(light.outputs['Color'], multiply.inputs[1])
    tree.links.new(multiply.outputs[0], emission.inputs['Color'])
    tree.links.new(emission.outputs[0], out.inputs['Surface'])


def add_glass_object():
    lookup, verts, faces = {}, [], []
    for tri in GLASS:
        faces.append([lookup.setdefault(local(p), len(lookup)) for p in tri])
    verts = sorted(lookup, key=lookup.get)
    mesh = bpy.data.meshes.new('glass')
    mesh.from_pydata(verts, [], faces)
    material = bpy.data.materials.new('glass')
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    clear = tree.nodes.new('ShaderNodeBsdfTransparent')
    tint = tree.nodes.new('ShaderNodeEmission')
    tint.inputs['Color'].default_value = (*GLASS_COLOR, 1)
    mix = tree.nodes.new('ShaderNodeMixShader')
    mix.inputs[0].default_value = GLASS_ALPHA
    out = tree.nodes.new('ShaderNodeOutputMaterial')
    tree.links.new(clear.outputs[0], mix.inputs[1])
    tree.links.new(tint.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], out.inputs['Surface'])
    mesh.materials.append(material)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('glass', mesh))


def write_glb(obj, light_map_path, path):
    mesh = obj.data
    uv = mesh.uv_layers.active.data
    base = mesh.attributes['Base'].data
    lookup, pos, col, tex, indices, glass_indices = {}, [], [], [], [], []

    def vertex(p, rgba, st):
        key = (p, rgba, (round(st[0], 5), round(st[1], 5)))
        if key not in lookup:
            lookup[key] = len(pos)
            pos.append((p[0], p[2], -p[1]))  # Z-up authoring -> glTF Y-up
            col.append(rgba)
            tex.append((st[0], 1 - st[1]))
        return lookup[key]

    def quantize(color, alpha=1.0):
        return tuple(int(round(max(0.0, min(1.0, v)) * 65535)) for v in (*color[:3], alpha))

    for poly in mesh.polygons:
        for li in poly.loop_indices:
            p = tuple(round(v, 5) for v in mesh.vertices[mesh.loops[li].vertex_index].co)
            indices.append(vertex(p, quantize(base[li].color), uv[li].uv))
    for tri in GLASS:
        glass_indices.extend(vertex(local(p), quantize(GLASS_COLOR, GLASS_ALPHA), WHITE_UV) for p in tri)
    assert len(pos) < 65536, 'uint16 index budget exceeded'

    def pad(data, fill=b'\0'):
        return data + fill * (-len(data) % 4)

    with open(light_map_path, 'rb') as handle:
        jpeg = handle.read()
    chunks = [
        b''.join(struct.pack('<3f', *p) for p in pos),
        b''.join(struct.pack('<4H', *c) for c in col),
        b''.join(struct.pack('<2f', *t) for t in tex),
        pad(struct.pack('<%dH' % (len(indices) + len(glass_indices)), *indices, *glass_indices)),
        pad(jpeg),
    ]
    offsets = [sum(len(c) for c in chunks[:i]) for i in range(len(chunks))]
    unlit = {'KHR_materials_unlit': {}}
    attributes = {'POSITION': 0, 'COLOR_0': 1, 'TEXCOORD_0': 2}
    doc = {
        'asset': {'version': '2.0'},
        'extensionsUsed': ['KHR_materials_unlit'],
        'scene': 0,
        'scenes': [{'nodes': [0, 1]}],
        'nodes': [{'mesh': 0, 'name': 'gluhwein_truck'}, {'mesh': 1, 'name': 'glass'}],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
        'images': [{'mimeType': 'image/jpeg', 'bufferView': 4}],
        'textures': [{'source': 0, 'sampler': 0}],
        'materials': [
            {'name': 'baked', 'doubleSided': True, 'extensions': unlit,
             'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}},
            {'name': 'glass', 'alphaMode': 'BLEND', 'doubleSided': True, 'extensions': unlit,
             'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}},
        ],
        'meshes': [
            {'primitives': [{'attributes': attributes, 'indices': 3, 'material': 0}]},
            {'primitives': [{'attributes': {'POSITION': 0, 'COLOR_0': 1}, 'indices': 4, 'material': 1}]},
        ],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3',
             'min': [min(p[k] for p in pos) for k in range(3)], 'max': [max(p[k] for p in pos) for k in range(3)]},
            {'bufferView': 1, 'componentType': 5123, 'normalized': True, 'count': len(pos), 'type': 'VEC4'},
            {'bufferView': 2, 'componentType': 5126, 'count': len(pos), 'type': 'VEC2'},
            {'bufferView': 3, 'componentType': 5123, 'count': len(indices), 'type': 'SCALAR'},
            {'bufferView': 3, 'byteOffset': len(indices) * 2, 'componentType': 5123,
             'count': len(glass_indices), 'type': 'SCALAR'},
        ],
        'bufferViews': [
            {'buffer': 0, 'byteOffset': offsets[0], 'byteLength': len(chunks[0]), 'target': 34962},
            {'buffer': 0, 'byteOffset': offsets[1], 'byteLength': len(chunks[1]), 'target': 34962},
            {'buffer': 0, 'byteOffset': offsets[2], 'byteLength': len(chunks[2]), 'target': 34962},
            {'buffer': 0, 'byteOffset': offsets[3], 'byteLength': (len(indices) + len(glass_indices)) * 2,
             'target': 34963},
            {'buffer': 0, 'byteOffset': offsets[4], 'byteLength': len(jpeg)},
        ],
        'buffers': [{'byteLength': sum(len(c) for c in chunks)}],
    }
    text = pad(json.dumps(doc, separators=(',', ':')).encode(), b' ')
    binary = b''.join(chunks)
    with open(path, 'wb') as handle:
        handle.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(binary)))
        handle.write(struct.pack('<I4s', len(text), b'JSON') + text)
        handle.write(struct.pack('<I4s', len(binary), b'BIN\0') + binary)
    print('GLB: %d verts, %d tris, light map %d bytes, file %d bytes'
          % (len(pos), (len(indices) + len(glass_indices)) // 3, len(jpeg), os.path.getsize(path)))


def render(thumb_path, preview_dir):
    scene = bpy.context.scene
    camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 1.3
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.world = None
    scene.cycles.samples = 16
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'

    def shoot(path, direction, size):
        d = Vector(direction).normalized()
        camera.location = d * 5
        camera.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        scene.render.resolution_x = scene.render.resolution_y = size
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)

    shoot(thumb_path, (-0.75, -1, 0.8), 720)
    image = bpy.data.images.load(thumb_path)
    w, h = image.size
    px = np.array(image.pixels[:]).reshape(h, w, 4)
    rows = np.where(px[:, :, 3].max(axis=1) > 0.01)[0]
    cols = np.where(px[:, :, 3].max(axis=0) > 0.01)[0]
    crop = px[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1]
    out = bpy.data.images.new('thumb', crop.shape[1], crop.shape[0], alpha=True)
    out.pixels = crop.ravel().tolist()
    out.filepath_raw = thumb_path
    out.file_format = 'PNG'
    out.save()
    if preview_dir:
        views = {'side': (0, -1, 0.05), 'rear_left': (1, -0.9, 0.45), 'rear_right': (1, 1, 0.45),
                 'front_right': (-1, 1, 0.4), 'top': (-0.2, -0.3, 1)}
        for name, direction in views.items():
            shoot(os.path.join(preview_dir, name + '.png'), direction, 700)


args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if args:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    truck = build_mesh()
    light_path = os.path.join(tempfile.mkdtemp(), 'light.jpg')
    light_map, truck_material = bake_light_map(truck, light_path)
    write_glb(truck, light_path, args[0])
    if len(args) > 1:
        to_preview_material(truck_material, light_map)
        add_glass_object()
        render(args[1], args[2] if len(args) > 2 else None)
