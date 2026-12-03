"""Konvertiert den Rhino-OBJ-Ring in eine kompakte GLB-Datei (Metall + Steine getrennt)."""
import re, sys, json, struct, numpy as np
src, dst = sys.argv[1], sys.argv[2]
t = open(src, encoding='utf-8', errors='replace').read().replace('\r', '')
t = re.sub(r'\\\n', ' ', t)
V, N = [], []
faces = {}  # group -> list of (vi, ni) triangles
cur = 'default'
for line in t.split('\n'):
    if line.startswith('v '):   V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('vn '): N.append([float(x) for x in line.split()[1:4]])
    elif line[:2] in ('g ', 'o '): cur = line[2:].strip()
    elif line.startswith('f '):
        ids = []
        for tk in line.split()[1:]:
            p = tk.split('/')
            vi = int(p[0]); ni = int(p[2]) if len(p) > 2 and p[2] else vi
            ids.append((vi - 1 if vi > 0 else len(V) + vi, ni - 1 if ni > 0 else len(N) + ni))
        for k in range(1, len(ids) - 1):
            faces.setdefault(cur, []).append((ids[0], ids[k], ids[k + 1]))
V = np.array(V, np.float32); N = np.array(N, np.float32)
print('Gruppen:', {g: len(f) for g, f in faces.items()})

def build(tris):
    keymap, pos, nor, idx = {}, [], [], []
    for tri in tris:
        for key in tri:
            if key not in keymap:
                keymap[key] = len(pos); pos.append(V[key[0]]); nor.append(N[key[1]])
            idx.append(keymap[key])
    pos = np.array(pos, np.float32); nor = np.array(nor, np.float32)
    nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
    return pos, nor, np.array(idx, np.uint32)

metal_groups = [g for g in faces if 'diamond' not in g.lower()]
stone_groups = [g for g in faces if 'diamond' in g.lower()]
parts = {'metal': sum((faces[g] for g in metal_groups), []), 'stones': sum((faces[g] for g in stone_groups), [])}

mp = build(parts['metal'])[0]
r = np.sqrt(mp[:, 0] ** 2 + mp[:, 2] ** 2)
info = {'innerRadiusMM': float(r.min()), 'outerRadiusMM': float(r.max()),
        'widthMM': float(mp[:, 1].max() - mp[:, 1].min())}
print('Ringmaße:', info)

bin_ = bytearray(); views, accs, meshes, nodes = [], [], [], []
def add_view(data, target):
    while len(bin_) % 4: bin_.append(0)
    views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(data), 'target': target})
    bin_.extend(data); return len(views) - 1
for name, tris in parts.items():
    if not tris: continue
    pos, nor, idx = build(tris)
    a0 = len(accs)
    accs.append({'bufferView': add_view(pos.tobytes(), 34962), 'componentType': 5126, 'count': len(pos), 'type': 'VEC3',
                 'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()})
    accs.append({'bufferView': add_view(nor.tobytes(), 34962), 'componentType': 5126, 'count': len(nor), 'type': 'VEC3'})
    accs.append({'bufferView': add_view(idx.tobytes(), 34963), 'componentType': 5125, 'count': len(idx), 'type': 'SCALAR'})
    meshes.append({'name': name, 'primitives': [{'attributes': {'POSITION': a0, 'NORMAL': a0 + 1}, 'indices': a0 + 2}]})
    nodes.append({'name': name, 'mesh': len(meshes) - 1})
while len(bin_) % 4: bin_.append(0)
gltf = {'asset': {'version': '2.0', 'generator': 'obj2glb.py'}, 'scene': 0,
        'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
        'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}],
        'extras': info}
js = json.dumps(gltf, separators=(',', ':')).encode()
js += b' ' * ((4 - len(js) % 4) % 4)
out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_))
out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_)
open(dst, 'wb').write(out)
print('GLB geschrieben:', dst, round(len(out) / 1024), 'KB')
