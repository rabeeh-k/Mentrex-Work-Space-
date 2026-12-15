"""Render a static Cycles plate for the live camera, in a disposable process."""
import json
import math
import sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

root = Path(__file__).resolve().parent
job = Path(sys.argv[sys.argv.index('--')+1])
view = json.loads((job/'view.json').read_text())
scene = bpy.data.scenes['Mentrex | Interior']
bpy.context.window.scene = scene
scene.timeline_markers.clear()
sys.path.insert(0,str(root))
from vestibule import vestibule
vestibule(scene)
x,y,z = view['eye']
camera = bpy.data.objects.new('Live camera',bpy.data.cameras.new('Web perspective'))
scene.collection.objects.link(camera)
scene.camera = camera
camera.location = ((x-288)/30,(337-y)/30,z/30)
camera.rotation_euler = (math.pi/2+view['pitch'],0,-view['yaw'])
camera.data.sensor_fit = 'HORIZONTAL'
camera.data.sensor_width = 36
camera.data.lens = 36*view['focal']
camera.data.clip_start = .8/30
camera.data.dof.use_dof = view['aperture']>0
camera.data.dof.aperture_fstop = view['aperture'] or 5.6
camera.data.dof.focus_distance = view['focus']
scene.view_settings.exposure += view['ev']

# Render the actual glass, etching and hardware at the active hinge angles.
# The web client retains the opaque depth for live avatar occlusion.
centres = [(155.81,636),(188.19,636),(239,486),(473,486),(278,601),(469,562)]
for obj in bpy.data.collections['04   Door leaves'].objects:
    p = obj.matrix_world.translation
    index = min(range(6),key=lambda i:math.hypot(p.x*30+288-centres[i][0],337-p.y*30-centres[i][1]))
    hx,hy,angle = view['leaves'][index]
    pivot = Matrix.Translation(((hx-288)/30,(337-hy)/30,0))
    obj.matrix_world = pivot @ Matrix.Rotation(-angle,4,'Z') @ pivot.inverted() @ obj.matrix_world

# Resolve only matching originals. Reuse loaded images across material instances.
if view['textures']!='original':
    folder = root/'textures'/view['textures']
    images = {}
    for material in bpy.data.materials:
        if not material.node_tree:continue
        for node in material.node_tree.nodes:
            if node.type!='TEX_IMAGE' or not node.image:continue
            path = folder / Path(node.image.name).name
            if not path.is_file():continue
            if path not in images:
                image = bpy.data.images.load(str(path),check_existing=False)
                image.colorspace_settings.name = node.image.colorspace_settings.name
                images[path] = image
            node.image = images[path]
    if len(images)!=12:raise ValueError('Incomplete source map set')

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
if view['gpu']:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for backend in ('OPTIX','CUDA','HIP','METAL','ONEAPI'):
        try:
            prefs.compute_device_type = backend
            prefs.refresh_devices()
            if not any(d.type==backend for d in prefs.devices):continue
            for d in prefs.devices:d.use = d.type==backend
            scene.cycles.device = 'GPU'
            break
        except (TypeError,RuntimeError):
            continue
print('MX DEVICE '+(backend if scene.cycles.device=='GPU' else 'CPU'),flush=True)
scene.cycles.max_bounces = view['bounces']
scene.cycles.diffuse_bounces = view['bounces']
scene.cycles.glossy_bounces = view['bounces']
scene.cycles.transmission_bounces = view['bounces']
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPENIMAGEDENOISE'
scene.cycles.use_adaptive_sampling = False
scene.render.resolution_percentage = 100
scene.render.pixel_aspect_x = scene.render.pixel_aspect_y = 1
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.color_depth = '8'
scene.render.use_persistent_data = True
for name,scale,samples in [('preview',min(1,640/max(view['width'],view['height'])),4),
                           ('final',1,view['samples'])]:
    scene.render.resolution_x = round(view['width']*scale)
    scene.render.resolution_y = round(view['height']*scale)
    scene.cycles.samples = samples
    scene.render.filepath = str(job/(name+'.png'))
    bpy.ops.render.render(write_still=True)
    print('MX '+name,flush=True)
