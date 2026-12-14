"""Run with Blender in background on Mentrex.blend. No changes are saved to the scene."""
import bpy
import math
import gzip
import sys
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
hdr = '--hdr' in sys.argv
scene.render.image_settings.file_format = 'OPEN_EXR' if hdr else 'PNG'
scene.render.image_settings.color_mode = 'RGB'
positions = [(236,252), (181,578), (352,579), (473,517)]
pixels = np.empty((4, width*height*4), 'f')
with TemporaryDirectory() as directory:
    for i, (x,y) in enumerate(positions):
        camera.location = ((x-288)/30,(337-y)/30,1.45)
        scene.render.filepath = str(Path(directory)/(str(i)+('.exr' if hdr else '.png')))
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(scene.render.filepath)
        image.pixels.foreach_get(pixels[3-i])
        bpy.data.images.remove(image)
public = Path(__file__).resolve().parents[1]/'public'
if hdr:
    # Log encoding spans 0..255 in scene-linear radiance. The web shader
    # decodes this to linear light before applying the Blender view transform.
    rgb = pixels.reshape(height*4,width,4)[::-1,:,:3]
    print('HDR range',rgb.min(),rgb.max())
    encoded = np.rint(np.log2(1+np.clip(rgb,0,255)*16)*(255/12)).astype('u1')
    (public/'radiance.bin.gz').write_bytes(gzip.compress(encoded.tobytes(),mtime=0))
else:
    atlas = bpy.data.images.new("Room reflections", width=width, height=4*height)
    atlas.pixels.foreach_set(pixels.ravel())
    atlas.filepath_raw = str(public/'environment.jpg')
    atlas.file_format = 'JPEG'
    atlas.save()
