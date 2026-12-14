"""Bake unlit procedural colour on the secondary UVs and extract packed metal maps."""
import bpy
import gzip
import json
import numpy as np
from pathlib import Path

public = Path(__file__).resolve().parents[1]/'public'
scene = bpy.data.scenes['Mentrex | Interior']
bpy.context.window.scene = scene
for image in list(bpy.data.images):
    if '_metallic-' not in image.name or image.name.startswith('rig_'):
        continue
    w,h = image.size
    pixels = np.empty(w*h*4,'f')
    image.pixels.foreach_get(pixels)
    blue = pixels.reshape(h,w,4)[:,:,2]
    name = image.name.split('_metallic-')[0]
    print(name,blue.min(),blue.max(),flush=True)
    (public/'pbr'/(name+'-metal.bin.gz')).write_bytes(
        gzip.compress(np.rint(255*blue).astype('u1').tobytes(),mtime=0))

mesh = np.frombuffer(gzip.decompress((public/'office.mesh.gz').read_bytes()),'u1',offset=4).reshape(-1,3,10)
setup = gzip.decompress((public/'principled.bin.gz').read_bytes())
flags = np.frombuffer(setup,'<f4',count=256*12).reshape(256,3,4)[:,1,3]
materials = np.frombuffer(setup,'u1',count=len(mesh),offset=256*48)
names = json.loads((public/'palette.json').read_text())
gi = gzip.decompress((public/'lightmap.bin.gz').read_bytes())
size = int.from_bytes(gi[4:8],'little')
uv = np.frombuffer(gi,'<u2',offset=12,count=len(mesh)*6).reshape(-1,3,2)
ids = np.flatnonzero((flags[materials]>0)&(uv[:,0,0]>0))
xyz = mesh[ids,:,:6].copy().view('<i2').astype(float)/32
points = ((xyz-[288,337,0])*[1,-1,1]/30).reshape(-1,3)
target = bpy.data.meshes.new('Procedural swatches')
target.from_pydata(points.tolist(), [], np.arange(len(points)).reshape(-1,3).tolist())
target.uv_layers.new(name='Lightmap').data.foreach_set('uv',uv[ids].astype('f').ravel()/65535)
obj = bpy.data.objects.new('Material receivers',target)
scene.collection.objects.link(obj)
atlas = bpy.data.images.new('Unlit',width=size,height=size,float_buffer=True)
unique,indices = np.unique(materials[ids],return_inverse=True)
for index in unique:
    material = bpy.data.materials[names[index]].copy()
    tree = material.node_tree
    shader = next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    emission = tree.nodes.new('ShaderNodeEmission')
    tree.links.new(shader.inputs['Base Color'].links[0].from_socket,emission.inputs[0])
    tree.links.new(emission.outputs[0],next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL').inputs[0])
    image = tree.nodes.new('ShaderNodeTexImage')
    image.image = atlas
    tree.nodes.active = image
    target.materials.append(material)
target.polygons.foreach_set('material_index',indices.astype('i').ravel())
target.update()
bpy.ops.object.select_all(action='DESELECT')
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 1
scene.render.bake.margin_type = 'EXTEND'
bpy.ops.object.bake(type='EMIT',margin=3)
data = np.empty(size*size*4,'f')
atlas.pixels.foreach_get(data)
rgb = np.clip(data.reshape(size,size,4)[:,:,:3],0,1)
assert rgb.max()>.1
(public/'procedural.bin.gz').write_bytes(gzip.compress(
    np.rint(255*np.sqrt(rgb)).astype('u1').tobytes(),compresslevel=6,mtime=0))
