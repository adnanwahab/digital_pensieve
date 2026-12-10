#!/usr/bin/env python3
"""Rebuild original penthouse GLBs using only Python's standard library.

All control surfaces, meshes and image maps are authored here, in meters.
No downloaded model, scanned person, game texture or private media is used.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import random
import struct
import zlib

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'public/braindance/assets/penthouse'
TAU = math.tau


def add(a, b): return tuple(x+y for x, y in zip(a, b))
def sub(a, b): return tuple(x-y for x, y in zip(a, b))
def mul(a, s): return tuple(x*s for x in a)
def dot(a, b): return sum(x*y for x, y in zip(a, b))
def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def unit(a): return mul(a, 1/max(1e-14, math.sqrt(dot(a, a))))
def spow(x, p): return math.copysign(abs(x)**p, x)
def clamp(x, a, b): return max(a, min(b, x))


def transform(p, position=(0, 0, 0), rotation=(0, 0, 0)):
    x, y, z = p
    a, b, c = rotation
    y, z = y*math.cos(a)-z*math.sin(a), y*math.sin(a)+z*math.cos(a)
    x, z = x*math.cos(b)+z*math.sin(b), -x*math.sin(b)+z*math.cos(b)
    x, y = x*math.cos(c)-y*math.sin(c), x*math.sin(c)+y*math.cos(c)
    return (x+position[0], y+position[1], z+position[2])


def curve(rows, t):
    t = clamp(t, 0, 1)*(len(rows)-1)
    i = min(int(t), len(rows)-2); f = t-i
    p0, p1, p2, p3 = [rows[clamp(j, 0, len(rows)-1)] for j in (i-1, i, i+1, i+2)]
    return tuple(.5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f*f+(-a+3*b-3*c+d)*f*f*f)
                 for a, b, c, d in zip(p0, p1, p2, p3))


def png(rgb, size):
    def chunk(kind, data):
        return struct.pack('>I', len(data))+kind+data+struct.pack('>I', zlib.crc32(kind+data)&0xffffffff)
    rows = b''.join(b'\0'+bytes(rgb[y*size*3:(y+1)*size*3]) for y in range(size))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))+chunk(b'IDAT', zlib.compress(rows, 9))+chunk(b'IEND', b'')


def texture(kind, normal=False, size=256):
    rng = random.Random(168)
    rgb = bytearray()
    for y in range(size):
        for x in range(size):
            if kind == 'linen':
                base = (216, 210, 198); h = math.sin(x*TAU/4)*.5+math.sin(y*TAU/4)*.5
                color = [v+h*2+(rng.random()-.5)*3 for v in base]
                dx, dy = math.cos(x*TAU/4)*.14, math.cos(y*TAU/4)*.14
            elif kind == 'jacket':
                base = (222, 219, 210); h = math.sin((x+y)*TAU/6)*.8
                color = [v+h+(rng.random()-.5)*2 for v in base]; dx, dy = h*.06, h*.06
            elif kind == 'walnut':
                h = math.sin(y*.43+math.sin(x*.04)*3)+.4*math.sin(y*1.19+math.sin(x*.03)*6)
                color = [66+h*8, 42+h*5, 29+h*3]; dx, dy = math.sin(x*.03)*.018, math.cos(y*.43)*.06
            elif kind == 'stone':
                v = math.sin(x*.034+y*.023+math.sin(y*.042)*1.5)
                vein = max(0, 1-abs(v)*25)
                color = [36+vein*52, 38+vein*45, 37+vein*33]; dx, dy = v*.012, v*.012
            elif kind == 'skin':
                h = (rng.random()-.5)*3
                color = [173+h, 125+h, 99+h]; dx, dy = h*.016, (rng.random()-.5)*.03
            else:
                color = [58+(rng.random()-.5)*4, 62, 69]; dx, dy = math.sin(x*.9)*.04, math.sin(y*.7)*.04
            if normal:
                n = unit((-dx, -dy, 1)); color = [(v*.5+.5)*255 for v in n]
            rgb.extend(int(clamp(v, 0, 255)) for v in color)
    return png(rgb, size)


class Asset:
    def __init__(self, identity, description):
        self.identity, self.description = identity, description
        self.groups = {}; self.materials = []; self.maps = {}; self.names = []

    def material(self, name, color, rough=.7, metal=0, pattern=None, alpha=1, normal_strength=.35):
        entry = {'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [*color, alpha], 'metallicFactor': metal, 'roughnessFactor': rough},
                 'extras': {'provenance': 'Original authored material; no photographic or game texture'}}
        if alpha < 1: entry.update(alphaMode='BLEND', doubleSided=True)
        if pattern:
            for role in ('color', 'normal'):
                key = (pattern, role)
                if key not in self.maps: self.maps[key] = texture(pattern, role == 'normal')
            entry['_pattern'] = pattern
            entry['_normalScale'] = normal_strength
        self.materials.append(entry)
        return len(self.materials)-1

    def surface(self, name, fn, nu, nv, material, uv_scale=(1, 1), caps=False):
        g = self.groups.setdefault(material, {'positions': [], 'normals': [], 'uv': [], 'indices': []})
        offset = len(g['positions']); eps = .00002
        for j in range(nv+1):
            v = j/nv
            for i in range(nu+1):
                u = i/nu; p = fn(u, v)
                du = sub(fn(u+eps, v), fn(u-eps, v)); dv = sub(fn(u, v+eps), fn(u, v-eps))
                n = unit(cross(du, dv))
                if dot(n, n) < .5: n = (0, 1 if v > .5 else -1, 0)
                g['positions'].append(p); g['normals'].append(n); g['uv'].append((u*uv_scale[0], v*uv_scale[1]))
        for j in range(nv):
            for i in range(nu):
                a = offset+j*(nu+1)+i
                g['indices'].extend((a, a+1, a+nu+1, a+1, a+nu+2, a+nu+1))
        if caps:
            for end in (0, 1):
                ring = [fn(i/nu, end) for i in range(nu)]
                center = tuple(sum(p[k] for p in ring)/nu for k in range(3))
                direction = unit(sub(fn(.25, end), fn(0, end)))
                normal = unit(cross(sub(ring[1], ring[0]), sub(center, ring[0])))
                if end == 0: normal = mul(normal, -1)
                start = len(g['positions'])
                g['positions'].append(center); g['normals'].append(normal); g['uv'].append((.5, .5))
                for i, point in enumerate(ring):
                    g['positions'].append(point); g['normals'].append(normal); g['uv'].append((.5+.5*math.sin(i/nu*TAU), .5+.5*math.cos(i/nu*TAU)))
                for i in range(nu):
                    a, b, c = start, start+1+i, start+1+(i+1)%nu
                    g['indices'].extend((a, c, b) if end == 0 else (a, b, c))
        self.names.append(name)

    def pillow(self, name, size, position, material, rotation=(0, 0, 0), power=.43, nu=48, nv=22):
        w, h, d = [v/2 for v in size]
        def fn(u, v):
            a, b = u*TAU, (v-.5)*math.pi
            flat = abs(math.cos(b))**power
            p = (w*spow(math.sin(a), power)*flat,
                 h*spow(math.sin(b), power)+.002*math.sin(a*9)*math.cos(b)**2,
                 d*spow(math.cos(a), power)*flat)
            return transform(p, position, rotation)
        self.surface(name, fn, nu, nv, material, (5, 3))

    def loft(self, name, rows, material, nu=40, nv=24, deform=None, angle=(0, TAU), caps=True):
        def fn(u, v):
            y, rx, rz, x, z = curve(rows, v); theta = angle[0]+u*(angle[1]-angle[0])
            p = (x+max(.0001, rx)*math.sin(theta), y, z+max(.0001, rz)*math.cos(theta))
            return deform(p, theta, v) if deform else p
        self.surface(name, fn, nu, nv, material, (3, 3), caps=caps and angle == (0, TAU))

    def round_slab(self, name, size, position, material, bevel=.025, power=.28, rotation=(0, 0, 0), nu=48):
        w, h, d = size; bevel = min(bevel, h*.49, w*.2, d*.2)
        profile = []
        for i in range(5):
            a = i/4*math.pi/2
            profile.append((-h/2+bevel*(1-math.cos(a)), bevel*(1-math.sin(a))))
        profile.append((h/2-bevel, 0))
        for i in range(1, 5):
            a = i/4*math.pi/2
            profile.append((h/2-bevel+bevel*math.sin(a), bevel*(1-math.cos(a))))
        def fn(u, v):
            # Linear profile interpolation cannot overshoot an architectural edge.
            q=clamp(v,0,1)*(len(profile)-1); index=min(int(q),len(profile)-2); f=q-index
            y,inset=tuple(profile[index][k]*(1-f)+profile[index+1][k]*f for k in range(2)); a = u*TAU
            return transform(((w/2-inset)*spow(math.sin(a), power), y, (d/2-inset)*spow(math.cos(a), power)), position, rotation)
        self.surface(name, fn, nu, 16, material, (3, 2), caps=True)

    def pipe(self, name, points, radius, material, nu=7, segments=None, closed=False, radius_end=None):
        if closed: points = [*points, points[0], points[1]]
        rows = points
        count = segments or max(8, len(points)*6)
        def fn(u, v):
            point = curve(rows, v); before = curve(rows, v-.0001); after = curve(rows, v+.0001)
            tangent = unit(sub(after, before)); ref = (0, 1, 0) if abs(tangent[1]) < .95 else (1, 0, 0)
            right = unit(cross(tangent, ref)); other = unit(cross(tangent, right))
            r = radius if radius_end is None else radius+(radius_end-radius)*v
            a = u*TAU
            return add(point, add(mul(right, math.cos(a)*r), mul(other, math.sin(a)*r)))
        self.surface(name, fn, nu, count, material, caps=not closed)

    def export(self):
        # A single reusable asset origin: centered in X/Z and resting on Y=0.
        points = [p for g in self.groups.values() for p in g['positions']]
        low = [min(p[k] for p in points) for k in range(3)]
        high = [max(p[k] for p in points) for k in range(3)]
        offset = ((low[0]+high[0])/2, low[1], (low[2]+high[2])/2)
        for group in self.groups.values():
            group['positions'] = [sub(p, offset) for p in group['positions']]
        binary = bytearray(); views = []; accessors = []; images = []; textures = []
        def blob(data, target=None):
            while len(binary)%4: binary.append(0)
            index = len(views); view = {'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)}
            if target: view['target'] = target
            views.append(view); binary.extend(data); return index
        def accessor(values, components, kind, component=5126, bounds=False):
            flat = [v for row in values for v in row] if components > 1 else values
            packed = struct.pack('<'+{5126:'f',5125:'I',5123:'H'}[component]*len(flat), *flat)
            entry = {'bufferView': blob(packed, 34962 if component == 5126 else 34963), 'componentType': component, 'count': len(values), 'type': kind}
            if bounds:
                entry['min'] = [min(row[k] for row in values) for k in range(components)]
                entry['max'] = [max(row[k] for row in values) for k in range(components)]
            accessors.append(entry); return len(accessors)-1
        texture_ids = {}
        for key, data in self.maps.items():
            images.append({'name': '-'.join(key), 'bufferView': blob(data), 'mimeType': 'image/png'})
            textures.append({'source': len(images)-1, 'sampler': 0}); texture_ids[key] = len(textures)-1
        materials = []
        for raw in self.materials:
            material = {key: value for key, value in raw.items() if not key.startswith('_')}
            if '_pattern' in raw:
                pattern = raw['_pattern']
                material['pbrMetallicRoughness']['baseColorTexture'] = {'index': texture_ids[(pattern, 'color')]}
                material['normalTexture'] = {'index': texture_ids[(pattern, 'normal')], 'scale': raw['_normalScale']}
            materials.append(material)
        primitives = []; all_positions = []
        for material, group in self.groups.items():
            all_positions.extend(group['positions'])
            primitives.append({'attributes': {'POSITION': accessor(group['positions'], 3, 'VEC3', bounds=True),
                'NORMAL': accessor(group['normals'], 3, 'VEC3'), 'TEXCOORD_0': accessor(group['uv'], 2, 'VEC2')},
                'indices': accessor(group['indices'], 1, 'SCALAR', 5123 if max(group['indices'])<=65535 else 5125), 'material': material, 'mode': 4})
        document = {'asset': {'version': '2.0', 'generator': 'Digital Pensieve original parametric mesh authoring 1.0', 'copyright': 'CC0-1.0 original authored geometry and texture maps'},
            'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': self.identity, 'mesh': 0}], 'meshes': [{'name': self.identity, 'primitives': primitives}],
            'materials': materials, 'buffers': [{'byteLength': len(binary)}], 'bufferViews': views, 'accessors': accessors,
            'extras': {'units': 'meter', 'up': '+Y', 'front': '+Z', 'pivot': 'ground-center', 'originalComponents': self.names}}
        if images: document.update(images=images, textures=textures, samplers=[{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}])
        encoded = json.dumps(document, separators=(',', ':'), allow_nan=False).encode()
        encoded += b' '*((-len(encoded))%4); binary.extend(b'\0'*((-len(binary))%4))
        glb = struct.pack('<4sII', b'glTF', 2, 12+8+len(encoded)+8+len(binary))+struct.pack('<I4s', len(encoded), b'JSON')+encoded+struct.pack('<I4s', len(binary), b'BIN\0')+binary
        OUT.mkdir(parents=True, exist_ok=True)
        filename = self.identity+'.glb'; (OUT/filename).write_bytes(glb)
        minimum = [min(p[k] for p in all_positions) for k in range(3)]; maximum = [max(p[k] for p in all_positions) for k in range(3)]
        return {'id': self.identity, 'url': '/braindance/assets/penthouse/'+filename, 'file': filename,
            'dimensions_m': [b-a for a, b in zip(minimum, maximum)], 'bounds_m': {'min': minimum, 'max': maximum},
            'author': 'Digital Pensieve / Codex original procedural authoring', 'license': 'CC0-1.0', 'provenance': 'original authored',
            'description': self.description, 'sha256': hashlib.sha256(glb).hexdigest(), 'bytes': len(glb),
            'vertexCount': len(all_positions), 'triangleCount': sum(len(g['indices'])//3 for g in self.groups.values()),
            'primitiveCount': len(primitives), 'materialCount': len(materials), 'textureCount': len(images)}


def lounge_chair():
    a = Asset('lounge-chair', 'Original tailored three-cushion pale sofa: continuous curved back/arms, plump contoured cushions, piping, seams, woven throw and tapered bronze/walnut supports.')
    cloth = a.material('warm ivory woven upholstery', (1, 1, 1), .88, pattern='linen')
    seam = a.material('tonal piping and seam thread', (.60, .55, .47), .94)
    walnut = a.material('walnut underframe', (1, 1, 1), .32, pattern='walnut')
    bronze = a.material('dark satin bronze feet', (.22, .17, .105), .3, .82)
    throw = a.material('warm taupe throw', (.72, .68, .60), .98, pattern='linen')
    a.round_slab('sculpted walnut underframe', (3.04, .17, 1.02), (0, .25, -.015), walnut, .04)
    a.pillow('continuous upholstered seat deck', (3.04, .28, 1.08), (0, .37, 0), cloth, power=.36)
    a.pillow('flowing curved back shell', (3.03, .68, .30), (0, .735, -.425), cloth, rotation=(-.11, 0, 0), power=.38)
    for side in (-1, 1):
        def arm(u, v, side=side):
            # Mirroring a sweep also reverses its winding. Keep both arms outward.
            t = -side*u*TAU; z = -.43+v*.93
            return (side*(1.465+.115*math.sin(t)), .61+.205*math.cos(t)-.065*v, z)
        a.surface('swept upholstered arm', arm, 32, 24, cloth, (2, 4), caps=True)
        for z in (-.41, .40):
            a.pipe('splayed bronze support', [(side*1.30, .015, z+.025), (side*1.26, .12, z), (side*1.24, .25, z)], .025, bronze, 10, 10, radius_end=.032)
    for i in range(3):
        x = (i-1)*.905
        a.pillow('individually sculpted seat cushion', (.875, .205, .82), (x, .535, .105), cloth, power=.48, nu=48, nv=22)
        a.pillow('reclined back cushion', (.88, .55, .215), (x, .795, -.35), cloth, rotation=(-.16, 0, 0), power=.48)
        for back in (False, True):
            points = []
            for j in range(65):
                t = j/64*TAU
                p = (.425*spow(math.sin(t), .48), .252*spow(math.cos(t), .48), .112) if back else (.425*spow(math.sin(t), .48), .012, .395*spow(math.cos(t), .48))
                points.append(transform(p, (x, .795, -.35) if back else (x, .535, .105), (-.16, 0, 0) if back else (0, 0, 0)))
            a.pipe('continuous cushion welt piping', points, .0038, seam, 5, 96)
    a.pillow('loose diagonal bolster pillow', (.43, .42, .15), (-1.03, .77, .19), throw, rotation=(-.13, -.18, .25), power=.62, nu=32, nv=18)
    def drape(u, v):
        return (1.18+.37*u, .78-.55*v+.027*math.sin(u*18+v*3), .06+.49*u+.025*math.cos(v*14))
    a.surface('draped woven throw with longitudinal folds', drape, 32, 28, throw, (3, 4))
    return a


def coffee_table():
    a = Asset('coffee-table', 'Original low dark veined stone table with rounded beveled slab, bronze reveal, curved sculptural supports and inset walnut shelf.')
    stone = a.material('honed dark stone with original veins', (1, 1, 1), .24, .05, 'stone')
    bronze = a.material('brushed warm bronze', (.30, .21, .11), .28, .88)
    wood = a.material('satin walnut lower shelf', (1, 1, 1), .35, .03, 'walnut')
    a.round_slab('fully beveled stone slab', (2.7, .09, 1.35), (0, .505, 0), stone, .025, .44, nu=64)
    a.round_slab('recessed continuous bronze reveal', (2.60, .025, 1.25), (0, .45, 0), bronze, .01, .45)
    a.round_slab('inset lower walnut tray', (2.12, .045, .88), (0, .15, 0), wood, .014, .43)
    for side in (-1, 1):
        for z in (-.37, .37):
            points = [(side*1.07, .015, z*1.1), (side*.96, .10, z), (side*.69, .33, z*.8), (side*.70, .45, z*.82)]
            a.pipe('swept sculptural bronze table support', points, .036, bronze, 12, 24)
    return a


def window_assembly():
    a = Asset('window-assembly', 'Original panoramic glazed architectural assembly with beveled bronze mullions, nested gaskets, walnut sill, cornice reveals and clear low-opacity glazing; no opaque backing.')
    dark = a.material('anodized dark bronze', (.09, .075, .06), .28, .72)
    bronze = a.material('fine brushed bronze trim', (.38, .29, .18), .29, .85)
    gasket = a.material('matte black glazing gaskets', (.018, .023, .026), .92)
    wood = a.material('long walnut sill', (1, 1, 1), .31, .02, 'walnut')
    glass = a.material('clear blue tinted glazing', (.43, .67, .75), .07, .08, alpha=.115)
    for x in (-6.94, -4.64, -2.32, 0, 2.32, 4.64, 6.94):
        a.round_slab('beveled structural mullion', (.115, 4.1, .23), (x, 2.05, 0), dark, .017, .32, nu=24)
        a.round_slab('bronze mullion center inlay', (.021, 4.02, .014), (x, 2.05, .124), bronze, .005, .35, nu=16)
    for y in (.065, 2.77, 4.03):
        a.round_slab('continuous transom extrusion', (14, .13, .21), (0, y, 0), dark, .022, .28, nu=40)
    for i in range(6):
        x = -5.80+i*2.32
        for y, height in ((1.43, 2.54), (3.39, 1.10)):
            width = 2.20
            def pane(u, v, x=x, y=y, height=height):
                return (x+(u-.5)*width, y+(v-.5)*height, -.025)
            a.surface('clear glass panel', pane, 1, 1, glass)
            for sign in (-1, 1):
                a.round_slab('nested vertical glazing seal', (.018, height, .025), (x+sign*(width/2+.015), y, .06), gasket, .004, .3, nu=12)
            for yy in (y-height/2, y+height/2):
                a.round_slab('nested horizontal glazing seal', (width, .02, .025), (x, yy, .06), gasket, .004, .3, nu=20)
    a.round_slab('rounded walnut sill', (14, .09, .35), (0, .045, 0), wood, .025, .26, nu=64)
    a.round_slab('top bronze shadow reveal', (14, .08, .31), (0, 4.06, 0), bronze, .018, .26, nu=64)
    return a


def clothed_adult():
    a = Asset('clothed-adult', 'Original anatomically proportioned adult in a tailored ivory jacket and dark trousers: continuous sculpted face, ears, eyes, separate fingers, lapels, pockets, garment seams and welted lace-up shoes. Generic authored identity; no scanned likeness.')
    jacket = a.material('ivory fine woven tailored wool', (1, 1, 1), .84, pattern='jacket')
    pants = a.material('charcoal twill trousers', (.74, .77, .82), .86, pattern='twill')
    skin = a.material('warm skin with original pore map', (1, 1, 1), .57, pattern='skin', normal_strength=.15)
    hair = a.material('sculpted dark hair and brows', (.036, .024, .019), .88)
    leather = a.material('polished espresso leather shoes', (.045, .029, .022), .29)
    dark = a.material('shadow seams and dark shirt', (.055, .067, .075), .91)
    eye = a.material('soft ivory eye whites', (.76, .72, .65), .34)
    iris = a.material('brown irises and pupil', (.045, .025, .018), .17)
    lips = a.material('natural lips', (.34, .16, .13), .68)
    metal = a.material('dark bronze buttons', (.22, .17, .10), .26, .7)
    # Foot proportions and an actual instep/toe profile rather than shoe blocks.
    for side in (-1, 1):
        x = side*.108
        a.loft('welted leather shoe', [(0.025,.067,.153,x,.050),(.055,.072,.158,x,.052),(.10,.064,.135,x,.040),(.16,.053,.075,x,-.005)], leather, 36, 20)
        a.loft('rubber sole and narrow welt', [(0,.064,.147,x,.050),(.018,.072,.158,x,.052),(.032,.069,.154,x,.052)], dark, 36, 5)
        a.pipe('shoe vamp seam', [(x-.052,.085,.13),(x-.042,.12,.086),(x,.132,.069),(x+.042,.12,.086),(x+.052,.085,.13)], .0018, leather, 5, 22)
        for j in range(4):
            yy=.121+j*.008; zz=.072-j*.014
            a.pipe('fine shoe lace', [(x-.023,yy,zz),(x+.022,yy+.003,zz-.010)], .0013, dark, 4, 4)
        legrows=[(.14,.052,.056,x,0),(.28,.059,.064,x,-.004),(.49,.073,.076,x,-.014),(.58,.077,.081,x,-.004),(.72,.087,.092,x,.006),(.91,.108,.105,x,.002),(.99,.112,.11,x*.92,0)]
        def folds(p,theta,v):
            xx,yy,zz=p; r=.0025*math.sin(yy*69+theta*.8)*math.exp(-((yy-.52)/.17)**2)
            return (xx+r*math.sin(theta),yy,zz+r*math.cos(theta))
        a.loft('tapered trouser leg with knee folds', legrows, pants, 36, 34, folds)
        a.pipe('pressed front trouser crease', [(x,.17,.056),(x,.35,.066),(x,.53,.075),(x,.73,.099),(x,.92,.108)], .0014, dark, 4, 30)
        a.pipe('outer trouser seam', [(x+side*.052,.16,0),(x+side*.065,.41,-.01),(x+side*.082,.67,0),(x+side*.105,.94,0)], .0012, dark, 4, 28)
    torso=[(.93,.195,.119,0,-.004),(1.00,.197,.119,0,-.004),(1.12,.175,.108,0,0),(1.29,.203,.122,0,-.005),(1.43,.236,.119,0,-.015),(1.49,.214,.102,0,-.012),(1.53,.082,.061,0,-.002)]
    # Share the jacket's centerline/profile rather than crossing it with an
    # independent shirt fit. The 12–18mm inset exceeds the 2mm jacket folds.
    shirt=[(y,rx-.018,rz-.012,x,z) for y,rx,rz,x,z in torso]
    a.loft('fitted inset shirt and waist',shirt,dark,40,38)
    a.loft('sculpted neck', [(1.49,.055,.048,0,0),(1.57,.056,.047,0,.002),(1.63,.055,.047,0,.001)], skin, 28, 12)
    # Open-front tailored jacket, shoulder fullness, waist suppression and a rounded hem.
    def jacketfold(p,theta,v):
        x,y,z=p
        wrinkle=.002*math.sin(y*55+theta*4)*math.exp(-((y-1.12)/.18)**2)
        return (x+wrinkle*math.sin(theta),y,z+wrinkle*math.cos(theta))
    a.loft('continuous fitted open jacket', torso, jacket, 64, 38, jacketfold, angle=(.20,TAU-.20))
    for side in (-1,1):
        # Surface patches have their own folds and roll; a visible shirt remains between them.
        def lapel(u,v,side=side):
            if side<0: u=1-u  # reflected tailoring must retain an outward front face
            rows=[(side*.045,1.17,.126),(side*.107,1.39,.128),(side*.073,1.51,.072)]
            x,y,z=curve(rows,v)
            width=(.04+.018*math.sin(v*math.pi))*(1-.2*v)
            return (x+side*(u-.5)*width,y+(u-.5)*.022,z+.008*math.sin(u*math.pi)+.004)
        a.surface('rolled tailored notch lapel',lapel,8,22,jacket,(1,3))
        a.pipe('lapel edge stitch',[(side*.027,1.17,.132),(side*.089,1.39,.137),(side*.058,1.51,.081)],.0011,dark,4,28)
        a.pipe('jacket front seam',[(side*.033,.945,.116),(side*.028,1.07,.117),(side*.025,1.20,.13)],.0013,dark,4,20)
        a.pipe('hip pocket welt',[(side*.095,1.07,.111),(side*.17,1.08,.091)],.004,jacket,6,10)
        a.pipe('pocket shadow slit',[(side*.095,1.072,.116),(side*.17,1.082,.096)],.0014,dark,4,10)
        a.pipe('shoulder seam',[(side*.065,1.515,.014),(side*.15,1.492,.013),(side*.235,1.445,.006)],.0013,dark,4,16)
        arm=[(.965,.042,.044,side*.278,.022),(1.02,.047,.050,side*.286,.014),(1.16,.061,.061,side*.291,-.012),(1.22,.067,.067,side*.285,-.016),(1.37,.074,.077,side*.259,-.018),(1.45,.073,.076,side*.226,-.012),
             (1.475,.066,.069,side*.223,-.012),(1.495,.043,.053,side*.202,-.011),(1.508,.018,.030,side*.177,-.009),(1.512,.008,.012,side*.140,-.008)]
        def sleevefold(p,theta,v):
            x,y,z=p; r=.003*math.sin(y*74+theta*.5)*math.exp(-((y-1.17)/.11)**2)
            return (x+r*math.sin(theta),y,z+r*math.cos(theta))
        a.loft('shaped two-piece jacket sleeve',arm,jacket,32,30,sleevefold)
        a.loft('visible shirt cuff',[(.95,.041,.043,side*.278,.023),(.975,.042,.044,side*.278,.022)],eye,24,5)
        a.pipe('sleeve outer seam',[(side*.31,.98,.022),(side*.35,1.17,-.014),(side*.321,1.35,-.018),(side*.274,1.445,-.008)],.0012,dark,4,24)
        for yy in (.993,1.011,1.029):
            a.pillow('small sleeve button',(.008,.009,.004),(side*.307,yy,.063),metal,nu=12,nv=6,power=1)
        # Relaxed hands: sculpted palm and individually tapered, slightly bent fingers.
        a.loft('relaxed palm',[(.855,.028,.018,side*.277,.030),(.88,.038,.023,side*.279,.029),(.925,.036,.025,side*.278,.024),(.953,.029,.022,side*.278,.024)],skin,24,16)
        for finger in range(4):
            xx=side*(.253+finger*.015); length=(.064,.080,.076,.060)[finger]
            a.pipe('individual finger',[(xx,.88,.033),(xx,.855,.040),(xx+side*.003,.88-length,.048),(xx+side*.004,.873-length,.043)],.007,skin,8,14,radius_end=.005)
            a.pillow('small fingernail',(.008,.010,.0015),(xx+side*.003,.881-length,.052),eye,nu=12,nv=6,power=.75)
        a.pipe('curved thumb',[(side*.246,.921,.034),(side*.232,.896,.054),(side*.231,.870,.065)],.010,skin,9,16,radius_end=.006)
    a.pipe('breast pocket welt',[(-.145,1.365,.102),(-.087,1.371,.120)],.0035,jacket,6,12)
    a.pillow('single jacket fastening button',(.013,.013,.006),(.025,1.17,.136),metal,power=1,nu=16,nv=8)
    # Cranial/jaw profile with a continuous modeled nose, cheekbones and eye sockets.
    head=[(1.595,.035,.040,0,.015),(1.62,.055,.056,0,.011),(1.66,.068,.066,0,.005),(1.70,.078,.071,0,0),(1.75,.080,.072,0,-.005),(1.80,.079,.068,0,-.009),(1.835,.056,.048,0,-.010),(1.85,.008,.008,0,-.010)]
    def face(p,theta,v):
        x,y,z=p; front=max(0,math.cos(theta))**8
        nose=.035*math.exp(-(x/.018)**2-((y-1.709)/.032)**2)
        bridge=.009*math.exp(-(x/.015)**2-((y-1.745)/.029)**2)
        cheeks=.006*(math.exp(-((x-.048)/.022)**2)+math.exp(-((x+.048)/.022)**2))*math.exp(-((y-1.704)/.022)**2)
        sockets=-.008*(math.exp(-((x-.033)/.019)**2)+math.exp(-((x+.033)/.019)**2))*math.exp(-((y-1.75)/.012)**2)
        brow=.005*math.exp(-((abs(x)-.033)/.024)**2-((y-1.767)/.009)**2)
        mouth=-.003*math.exp(-(x/.033)**4-((y-1.666)/.005)**2)
        return(x,y,z+front*(nose+bridge+cheeks+sockets+brow+mouth))
    a.loft('continuous sculpted face and cranium',head,skin,96,64,face)
    for side in (-1,1):
        a.pillow('ear pinna',(.021,.047,.028),(side*.080,1.714,-.006),skin,rotation=(0,0,side*-.12),power=.8,nu=24,nv=16)
        a.pipe('ear helix',[(side*.086,1.693,.006),(side*.091,1.712,.009),(side*.087,1.735,.003),(side*.079,1.729,-.010)],.0034,skin,7,20)
        xx=side*.032
        # Almond visible eye patch, softly enclosed by the eyelid rims.
        def eyepatch(u,v,xx=xx):
            angle=-u*TAU; r=v
            return(xx+.0175*r*math.cos(angle),1.751+.0053*r*math.sin(angle),.063+.0018*(1-r*r))
        a.surface('almond visible eye',eyepatch,24,5,eye)
        a.pillow('iris',(.0075,.0075,.0017),(xx,1.751,.066),iris,power=1,nu=18,nv=10)
        for sign in (-1,1):
            a.pipe('sculpted eyelid rim',[(xx-.017,1.751,.062),(xx,1.751+sign*.0055,.064),(xx+.017,1.751,.061)],.0015,skin,6,16)
        a.pipe('tapered eyebrow',[(xx-side*.020,1.768,.061),(xx,1.775,.065),(xx+side*.019,1.769,.055)],.0027,hair,7,18,radius_end=.0013)
        a.pipe('nostril crease',[(side*.007,1.697,.100),(side*.015,1.696,.091),(side*.018,1.700,.086)],.0014,lips,5,12)
    a.pipe('upper lip with cupid bow',[(-.027,1.665,.065),(-.011,1.669,.075),(0,1.667,.078),(.011,1.669,.075),(.027,1.665,.065)],.0028,lips,7,32)
    a.pipe('soft lower lip',[(-.026,1.664,.065),(0,1.659,.077),(.026,1.664,.065)],.003,lips,7,24)
    a.pipe('mouth separation',[(-.024,1.665,.068),(0,1.665,.079),(.024,1.665,.068)],.0008,dark,4,24)
    # Hair follows the upper skull with an asymmetric natural hairline and fine grooves.
    def haircap(u,v):
        theta=u*TAU; edge=1.767+.024*max(0,math.cos(theta))+.008*math.sin(theta*2)
        yy=edge+(1.853-edge)*v
        rad=math.sqrt(max(.0001,1-((yy-1.774)/.087)**2))
        r=.083*rad
        return(r*math.sin(theta),yy,-.012+r*.87*math.cos(theta)+.0012*math.sin(theta*38+v*11))
    a.surface('sculpted close hair cap',haircap,80,28,hair)
    return a


def decor_group():
    a=Asset('decor-group','Original beveled walnut sideboard and small still life: inset fluted doors, bronze pulls, feet, thick-rim ceramic vessel, curved leaves and stems, page-layered books and a spun-metal bowl.')
    wood=a.material('fine satin walnut cabinetry',(1,1,1),.36,.02,'walnut')
    bronze=a.material('satin bronze details',(.33,.24,.14),.3,.84)
    shadow=a.material('deep shadow joints',(.028,.023,.019),.9)
    ceramic=a.material('unglazed ivory ceramic',(.76,.73,.64),.74)
    green=a.material('dusty olive leaves',(.16,.21,.105),.81)
    a.materials[green]['doubleSided']=True
    paper=a.material('warm page edges',(.68,.65,.55),.93)
    cover=a.material('muted clay cloth binding',(.38,.24,.16),.87,pattern='linen')
    a.round_slab('beveled cabinet shell',(2.70,.30,.60),(0,.23,0),wood,.026,.26)
    a.round_slab('inset top tray',(2.63,.022,.55),(0,.391,0),wood,.008,.3)
    for x in (-1.20,1.20):
        for z in (-.23,.23):
            a.pipe('tapered bronze sideboard foot',[(x,0,z),(x,.10,z)],.018,bronze,10,8,radius_end=.014)
    for i in range(3):
        x=(i-1)*.86
        a.round_slab('inset framed door',(.837,.245,.019),(x,.228,.307),shadow,.006,.3)
        a.round_slab('curved walnut inset panel',(.822,.231,.020),(x,.228,.322),wood,.007,.3)
        for j in range(12):
            xx=x-.38+j*.069
            a.pipe('fine vertical door fluting',[(xx,.13,.336),(xx,.325,.336)],.0022,wood,5,5)
        a.pipe('bronze finger pull',[(x-.08,.288,.35),(x+.08,.288,.35)],.0045,bronze,8,8)
    # Open-mouth pot with a modeled inner wall and substantial ceramic rim.
    vx=.75; vz=-.015
    a.loft('ceramic vase outer belly',[(.401,.070,.070,vx,vz),(.42,.09,.09,vx,vz),(.49,.11,.11,vx,vz),(.58,.082,.082,vx,vz),(.64,.052,.052,vx,vz),(.65,.054,.054,vx,vz)],ceramic,48,28,caps=False)
    def rim(u,v):
        angle=u*TAU; rr=.0495+.0055*math.cos(v*TAU); yy=.649+.0055*math.sin(v*TAU)
        return(vx+rr*math.sin(angle),yy,vz+rr*math.cos(angle))
    a.surface('thick rolled ceramic lip',rim,48,10,ceramic)
    a.loft('dark pot interior',[(.59,.041,.041,vx,vz),(.645,.046,.046,vx,vz)],shadow,36,10,angle=(TAU,0),caps=False)
    a.round_slab('recessed interior vase bottom',(.081,.003,.081),(vx,.59,vz),shadow,.001,power=1,nu=24)
    for i in range(7):
        angle=i*2.4; tx=vx+math.sin(angle)*(.12+.013*i); tz=vz+math.cos(angle)*.10; top=.74+.035*(i%3)
        a.pipe('arching botanical stem',[(vx,.615,vz),((vx+tx)/2,top-.04,(vz+tz)/2),(tx,top,tz)],.0023,green,6,14,radius_end=.0008)
        def leaf(u,v,angle=angle,tx=tx,tz=tz,top=top):
            u=1-u  # upper leaf surface faces the room lights
            length=.085; width=.028*math.sin(v*math.pi); center=(tx+math.sin(angle)*v*length,top+.018*math.sin(v*math.pi)-v*.012,tz+math.cos(angle)*v*length)
            return(center[0]+math.cos(angle)*(u-.5)*width*2,center[1]+abs(u-.5)*.012,center[2]-math.sin(angle)*(u-.5)*width*2)
        a.surface('curved tapered leaf',leaf,8,16,green)
    for i,(w,d,h,rotation) in enumerate(((.48,.31,.033,.08),(.42,.29,.028,-.13),(.46,.30,.025,.03))):
        y=.405+sum((.033,.028,.025)[:i])
        a.round_slab('cloth-bound book cover',(w,h,d),(-.72,y+h/2,.035),cover,.007,.28,rotation=(0,rotation,0),nu=28)
        a.round_slab('book page block',(w-.024,h*.65,d-.018),(-.72,y+h/2,.041),paper,.003,.28,rotation=(0,rotation,0),nu=28)
        for j in range(3):
            a.pipe('fine page layering',[(-.72-w*.44,y+h*(.3+j*.16),.041+d*.49),(-.72+w*.44,y+h*(.3+j*.16),.041+d*.49)],.0006,paper,4,6)
    # Thin open bowl; both outer and inner dishes are surfaces, not a solid cylinder.
    def bowl(u,v):
        theta=u*TAU; radius=.16*v; y=.408+.052*v*v
        return(radius*math.sin(theta)-.08,y,radius*math.cos(theta)+.035)
    a.materials[bronze]['doubleSided']=True
    a.surface('spun bronze bowl',bowl,48,16,bronze)
    a.pipe('bowl rolled rim',[(math.sin(j/64*TAU)*.16-.08,.460,math.cos(j/64*TAU)*.16+.035) for j in range(65)],.003,bronze,6,64)
    return a


BUILDERS = {'lounge-chair': lounge_chair, 'coffee-table': coffee_table, 'window-assembly': window_assembly,
            'clothed-adult':clothed_adult,'decor-group':decor_group}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--only', choices=list(BUILDERS), nargs='*')
    args = parser.parse_args()
    selected=args.only or list(BUILDERS)
    entries_by_id={}
    if args.only and (OUT/'manifest.json').exists():
        previous=json.loads((OUT/'manifest.json').read_text())
        entries_by_id={entry['id']:entry for entry in previous.get('assets',[]) if entry['id'] in BUILDERS and (OUT/entry['file']).is_file()}
    for key in selected: entries_by_id[key]=BUILDERS[key]().export()
    entries=[entries_by_id[key] for key in BUILDERS if key in entries_by_id]
    manifest = {'schema': 'braindance-assets/1.0', 'license': 'CC0-1.0',
        'generator': {'path': 'scripts/braindance/generate-penthouse-assets.py', 'version': 1,
                      'reproductionCommand': 'python3 scripts/braindance/generate-penthouse-assets.py'},
        'coordinate_system': {'handedness': 'right', 'up': '+Y', 'front': '+Z', 'units': 'meter', 'pivot': 'ground-center'},
        'assets': entries}
    (OUT/'manifest.json').write_text(json.dumps(manifest, indent=2)+'\n')
    (OUT/'LICENSE.txt').write_text('CC0 1.0 Universal\n\nAll geometry, control surfaces and procedural texture maps in this directory were authored originally for Digital Pensieve. To the extent possible under law, the authors waive copyright and related rights under CC0 1.0.\nhttps://creativecommons.org/publicdomain/zero/1.0/\n\nNo game models, game textures, downloaded character likenesses, photographs, private scans or third-party asset packs are included. These are approximate original scene props, not extracted or exact Cyberpunk 2077 assets.\n')
    print(json.dumps(entries, indent=2))


if __name__ == '__main__': main()
