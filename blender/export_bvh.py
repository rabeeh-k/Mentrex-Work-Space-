"""Build the stackless WebGL path-tracing BVH after export_web.py (NumPy)."""
import gzip
import json
import struct
from pathlib import Path
import numpy as np

public = Path(__file__).resolve().parents[1]/'public'
def read(name):
    return gzip.decompress((public/(name+'.gz')).read_bytes())

def unpack(data):
    return data[:,:,:6].copy().view('<i2').astype('f')/32

mesh = np.frombuffer(read('office.mesh'), 'u1', offset=4).reshape(-1,3,10)
p = unpack(mesh)
data = read('principled.bin')
palette = np.frombuffer(data,'<f4',count=3072).reshape(-1,12)
ids = np.frombuffer(data,'u1',offset=12288,count=len(p))
mat = palette[ids]
base = mat[:,:3].copy()
# Native scans use vertex albedo as a compact texture approximation. Keep
# the unlit shader values for the office materials, even on plain faces.
names = json.loads((public/'palette.json').read_text())
scans = np.array([not (name or '').startswith('MX / ') for name in names])[ids]
base[scans] = (mesh[scans,:,6:9].mean(axis=1)/255)**2.2
# Small trim is rasterized at full detail. Omit sub-centimetre triangles
# and animated blades from the secondary-ray structure.
area = np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1)
keep = (area>.18)&((mesh[:,0,9]&7)!=5)
base = np.rint(np.clip(base,0,1)**.5*255)
color = base @ np.array([65536,256,1])
# One float each for packed colour, roughness, emission + fractional metallic.
props = np.column_stack((color, mat[:,3], np.rint(mat[:,6])*2+mat[:,4]))
tri = np.concatenate((p[keep],props[keep,:,None]),axis=2).astype('<f4')
glass = np.frombuffer(read('doors.mesh'), 'u1')[-300:].reshape(-1,3,10)
panes = np.zeros((len(glass),3,4),'<f4')
panes[:,:,:3] = unpack(glass)
panes[:,1,3] = -1
tri = np.concatenate([tri,panes])
centers = tri[:,:,:3].mean(axis=1)
nodes = []
order = []
def visit(ids):
    start = len(nodes)
    xyz = tri[ids,:,:3]
    bounds = [*xyz.min(axis=(0,1))-.002, 0, *xyz.max(axis=(0,1))+.002, -1]
    nodes.append(bounds)
    if len(ids)<=6:
        bounds[7] = len(order)*8+len(ids)
        order.extend(ids)
    else:
        positions = centers[ids]
        axis = np.argmax(np.ptp(positions,axis=0))
        mid = len(ids)//2
        sorted_ids = ids[np.argpartition(positions[:,axis],mid)]
        visit(sorted_ids[:mid])
        visit(sorted_ids[mid:])
    bounds[3] = len(nodes)

visit(np.arange(len(tri)))
header = struct.pack('<4sIII',b'MXRT',len(nodes),len(tri),len(mesh))
stream = header+np.asarray(nodes,'<f4').tobytes()+tri[order].tobytes()
(public/'rays.bin.gz').write_bytes(gzip.compress(stream,compresslevel=6,mtime=0))
print(len(nodes),'nodes',len(tri),'triangles',len(stream),'bytes')
