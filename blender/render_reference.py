"""Render four matched Cycles cameras without modifying the source file."""
from pathlib import Path
from math import pi
import bpy

out = Path(__file__).resolve().parent/'comparison'
out.mkdir(exist_ok=True)
scene = bpy.data.scenes['Mentrex | Interior']
bpy.context.window.scene = scene
scene.timeline_markers.clear()
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 9
scene.cycles.max_bounces = 5
scene.cycles.use_denoising = True
scene.render.resolution_x = 896
scene.render.resolution_y = 560
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.use_persistent_data = True
camera = bpy.data.objects.new("Comparison", bpy.data.cameras.new("Reference"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.lens = 36*.47
for name,x,y,angle,dy in [('desk',246,346,-90,0),('lounge',199,618,-102,0),
                         ('brewer',462,528,314,50),('wash',473,569,616,36)]:
    camera.location = ((x-288)/30,(337-y)/30,47/30)
    camera.rotation_euler = (pi/2-.13-dy*.005,0,-angle*.005)
    scene.render.filepath = str(out/('cycles-'+name+'.png'))
    bpy.ops.render.render(write_still=True)
