"""Run with background Blender on Mentrex.blend. Only write interchange assets."""
import bpy
import json
import sys
from mathutils import Vector
from pathlib import Path

root = Path(__file__).resolve().parents[1]
scene = bpy.data.scenes['Mentrex | Interior']
bpy.context.window.scene = scene
lights, cameras, materials = [], [], {}
for obj in scene.objects:
    if obj.hide_render:
        continue
    if obj.type in {'LIGHT', 'CAMERA'}:
        matrix = obj.matrix_world
        record = dict(name=obj.name, matrix=[list(row) for row in matrix],
                      position=list(matrix.translation), direction=list(matrix.to_quaternion() @ Vector((0,0,-1))))
        data = obj.data
        if obj.type == 'LIGHT':
            lights.append(dict(record, type=data.type, power=data.energy, color=list(data.color),
                               size=getattr(data, 'size', 0), sizeY=getattr(data, 'size_y', 0),
                               shape=getattr(data, 'shape', None)))
        else:
            cameras.append(dict(record, lens=data.lens, sensor=data.sensor_width, type=data.type))
    for slot in obj.material_slots:
        mat = slot.material
        if not mat or mat.name in materials:
            continue
        nodes = mat.node_tree.nodes if mat.node_tree else []
        shader = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
        entry = dict(images=[n.image.name for n in nodes if n.type=='TEX_IMAGE' and n.image],
                     nodes=sorted(set(n.type for n in nodes)))
        if shader:
            for name in ('Base Color','Metallic','Roughness','Transmission Weight','Coat Weight',
                         'Emission Color','Emission Strength','Alpha','IOR'):
                socket = shader.inputs[name]
                val = socket.default_value
                entry[name] = list(val) if hasattr(val, '__iter__') or socket.type=='RGBA' else val
                if socket.is_linked:
                    entry[name+' source'] = socket.links[0].from_node.type
        materials[mat.name] = entry
settings = scene.view_settings
world = scene.world
background = next((n for n in world.node_tree.nodes if n.type=='BACKGROUND'),None) if world.node_tree else None
radiance = ([c*background.inputs['Strength'].default_value for c in background.inputs['Color'].default_value[:3]]
            if background else list(world.color))
meta = dict(background=radiance, lights=lights, cameras=cameras, activeCamera=scene.camera.name if scene.camera else None,
            transform=settings.view_transform, exposure=settings.exposure, look=settings.look,
            world=list(world.color), environment=[n.image.name for n in world.node_tree.nodes
            if n.type=='TEX_ENVIRONMENT' and n.image] if world.node_tree else [], materials=materials)
(root/'public'/'studio.json').write_text(json.dumps(meta, indent=2), encoding='utf8')
# Sample the actual OCIO view and look, including scene exposure, on a log grid.
# Flatten blue slices vertically for trilinear lookup on the GPU.
import numpy as np
import gzip
import tempfile
size = 48
lut = bpy.data.images.new('View transform',width=size,height=size*size,float_buffer=True)
grid = np.exp2(np.linspace(-13,6,size)).astype('f')
colors = np.ones((size,size,size,4),'f')
colors[:,:,:,0] = grid
colors[:,:,:,1] = grid[:,None]
colors[:,:,:,2] = grid[:,None,None]
lut.pixels.foreach_set(colors.ravel())
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_depth = '8'
scene.render.dither_intensity = 0
with tempfile.TemporaryDirectory() as directory:
    filename = str(Path(directory)/'transform.png')
    lut.save_render(filename, scene=scene)
    display = bpy.data.images.load(filename)
    display.colorspace_settings.name = 'Non-Color'
    display.pixels.foreach_get(colors.ravel())
    (root/'public'/'view.bin.gz').write_bytes(gzip.compress(np.rint(colors*255).astype('u1').tobytes(),mtime=0))

if '--glb' in sys.argv:
    bpy.ops.export_scene.gltf(filepath=str(root/'blender'/'Mentrex.glb'), export_format='GLB',
        use_active_scene=True, use_renderable=True, export_cameras=True, export_lights=True,
        export_apply=True, export_texcoords=True, export_normals=True, export_materials='EXPORT',
        export_image_format='AUTO', export_extras=True, export_yup=True)
