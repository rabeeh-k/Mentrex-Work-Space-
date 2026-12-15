"""Bake diffuse irradiance for the major surfaces of the exact exported triangle stream.
Run in background Blender after export_web.py. The receiver exists only in memory.
"""
import bpy
import gzip
import numpy as np
from pathlib import Path
import struct

public = Path(__file__).resolve().parents[1]/'public'
scene = bpy.data.scenes['Mentrex | Interior']
bpy.context.window.scene = scene
for obj in scene.objects:
    if obj.name.startswith('Blade') or obj.users_collection[0].name.startswith('04 '):
        obj.hide_render = True
raw = gzip.decompress((public/'office.mesh.gz').read_bytes())
mesh = np.frombuffer(raw, 'u1', offset=4).reshape(-1, 3, 10)
xyz = mesh[:,:,:6].copy().view('<i2').astype(float)/32
flags = mesh[:,0,9]
p = (xyz-[288,337,0])*[1,-1,1]
normal = np.cross(p[:,1]-p[:,0], p[:,2]-p[:,0])
area = np.linalg.norm(normal, axis=1)
# Keep vertex AO for tiny fittings, moving fans, metal, screens and mirrors.
ids = np.flatnonzero((area>25) & (flags<128) & ((flags&7)<5) &
                     (xyz[:,:,1].mean(axis=1)<640) & (xyz[:,:,2].mean(axis=1)>=0))
normal = normal[ids]/area[ids,None]
p = p[ids]
# Keep both halves of rectangular panels in the same UV island. Artists'
# primary UVs are independent of this non-overlapping irradiance atlas.
sides = np.linalg.norm(np.roll(p,-1,axis=1)-p,axis=2)
edge = np.argmax(sides,axis=1)
rows = np.arange(len(p))
origin = p[rows,edge]
diagonal = p[rows,(edge+1)%3]-origin
tangent = diagonal/sides.max(axis=1)[:,None]
groups = []
pairs = {}
for i in rows:
    key = tuple(sorted((tuple(origin[i]),tuple(origin[i]+diagonal[i]))))
    other = pairs.get(key)
    if other is not None and np.dot(normal[other],normal[i])>.9999:
        tip = p[i,(edge[i]+2)%3]
        opposite = p[other,(edge[other]+2)%3]
        if np.linalg.norm(tip+opposite-2*origin[i]-diagonal[i])<.05:
            delta = tip-origin[i]
            tangent[other] = delta/np.linalg.norm(delta)
            pairs.pop(key)
            groups.append([other,i])
            continue
    if other is not None:
        groups.append([other])
    pairs[key] = i
groups.extend([i] for i in pairs.values())
uv = np.zeros((len(p),3,2))
bounds = []
for group in groups:
    i = group[0]
    coords = (p[group]-origin[i])@np.stack((tangent[i],np.cross(normal[i],tangent[i]))).T
    coords -= coords.min(axis=(0,1))
    if np.ptp(coords[:,:,1])>np.ptp(coords[:,:,0]):
        coords = coords[:,:,::-1]
    uv[group] = coords
    bounds.append(coords.max(axis=(0,1)))
bounds = np.array(bounds)
assert bounds.min()>0
size = 2048
def pack(scale):
    extent = np.maximum(2,np.ceil(bounds*scale))
    atlas = np.zeros_like(uv)
    x = y = line = 0
    for i in np.argsort(-extent[:,1]):
        w,h = extent[i]+7
        if x+w>size:
            x,y,line = 0,y+line,0
        if y+h>size or w>size:
            return None
        atlas[groups[i]] = uv[groups[i]]*extent[i]/bounds[i]+[x+3.5,y+3.5]
        x += w
        line = max(line,h)
    return atlas/size

scale = 1.0
coords = pack(scale)
while coords is None:
    scale *= .94
    coords = pack(scale)
print('Charts',len(groups),'scale',scale, flush=True)
receiver = bpy.data.meshes.new('Diffuse receivers')
vertices = ((p+normal[:,None]*.064)/30).reshape(-1,3)
receiver.from_pydata(vertices.tolist(), [], np.arange(len(vertices)).reshape(-1,3).tolist())
receiver.uv_layers.new(name='Lightmap').data.foreach_set('uv',coords.astype('f').ravel())
receiver.update()
obj = bpy.data.objects.new('Lightmap', receiver)
scene.collection.objects.link(obj)
obj.visible_diffuse = obj.visible_glossy = obj.visible_shadow = obj.visible_transmission = False
mat = bpy.data.materials.new('Neutral diffuse')
mat.use_nodes = True
tree = mat.node_tree
diffuse = tree.nodes.new('ShaderNodeBsdfDiffuse')
diffuse.inputs[0].default_value = (1,1,1,1)
tree.links.new(diffuse.outputs[0],tree.nodes.get('Material Output').inputs[0])
target = tree.nodes.new('ShaderNodeTexImage')
image = bpy.data.images.new('Irradiance',width=size,height=size,float_buffer=True)
image.colorspace_settings.name = 'Non-Color'
target.image = image
tree.nodes.active = target
receiver.materials.append(mat)
bpy.ops.object.select_all(action='DESELECT')
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 128
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 4
scene.cycles.sample_clamp_indirect = 2
scene.cycles.use_adaptive_sampling = False
scene.cycles.use_denoising = True
scene.render.bake.margin_type = 'EXTEND'
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT','INDIRECT'}, margin=3)
rgb = np.empty(size*size*4,'f')
image.pixels.foreach_get(rgb)
rgb = rgb.reshape(size,size,4)[:,:,:3]
print('Radiance percentiles',np.percentile(rgb,[25,50,80,95,99,100]),flush=True)
assert np.isfinite(rgb).all() and np.max(rgb)>.1
# Filter within the chart padding before encoding HDR as sqrt(linear / 8).
for axis in [0,1]:
    rgb = (6*rgb+4*(np.roll(rgb,1,axis)+np.roll(rgb,-1,axis))+
           np.roll(rgb,2,axis)+np.roll(rgb,-2,axis))/16
data = np.rint(np.sqrt(np.clip(rgb/8,0,1))*255).astype('u1')
secondary = np.zeros((len(mesh),3,2),'<u2')
secondary[ids] = np.rint(coords*65535)
stream = struct.pack('<4sII',b'MXGI',size,len(mesh))+secondary.tobytes()+data.tobytes()
(public/'lightmap.bin.gz').write_bytes(gzip.compress(stream,compresslevel=6,mtime=0))
