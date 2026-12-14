"""Run with Blender in background on Mentrex.blend. No changes are saved to the scene."""
import bpy
import math
import numpy as np
from pathlib import Path
from tempfile import TemporaryDirectory

scene = bpy.data.scenes['Mentrex | Interior']
bpy.context.window.scene = scene
scene.timeline_markers.clear()
lens = bpy.data.cameras.new("Reflection probe")
lens.type = 'PANO'
lens.panorama_type = 'EQUIRECTANGULAR'
camera = bpy.data.objects.new("Reflection probe", lens)
scene.collection.objects.link(camera)
scene.camera = camera
camera.rotation_euler = (math.pi/2, 0, 0)
# Moving parts must not appear as a second door in the glass.
for obj in bpy.data.collections['04   Door leaves'].objects:
    obj.hide_render = True
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 12
scene.cycles.max_bounces = 6
scene.cycles.use_denoising = True
scene.render.use_persistent_data = True
scene.render.use_compositing = False
scene.render.film_transparent = False
scene.render.resolution_percentage = 100
width, height = 1024, 512
scene.render.resolution_x = width
scene.render.resolution_y = height
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
positions = [(236,252), (181,578), (352,579), (473,517)]
pixels = np.empty((4, width*height*4), 'f')
with TemporaryDirectory() as directory:
    for i, (x,y) in enumerate(positions):
        camera.location = ((x-288)/30,(337-y)/30,1.45)
        scene.render.filepath = str(Path(directory)/f'{i}.png')
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(scene.render.filepath)
        image.pixels.foreach_get(pixels[3-i])
        bpy.data.images.remove(image)
# Blender stores the bottom row first. Save the display-referred panoramas once.
atlas = bpy.data.images.new("Room reflections", width=width, height=4*height)
atlas.pixels.foreach_set(pixels.ravel())
atlas.filepath_raw = str(Path(__file__).resolve().parents[1]/'public'/'environment.jpg')
atlas.file_format = 'JPEG'
atlas.save()
