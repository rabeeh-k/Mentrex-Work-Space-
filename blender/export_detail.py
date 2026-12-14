"""Pack Blender's OpenGL normal XY and linear roughness into repeating web textures."""
import bpy
import numpy as np
from pathlib import Path

target = Path(__file__).resolve().parents[1] / 'public' / 'detail'
target.mkdir(exist_ok=True)

def pixels(name):
    image = bpy.data.images[name]
    assert tuple(image.size) == (1024, 1024)
    assert image.colorspace_settings.name == 'Non-Color'
    values = np.empty(1024 * 1024 * 4, 'f')
    image.pixels.foreach_get(values)
    return values.reshape(-1, 4)

for material in ['oak_veneer_01', 'wood_table_001', 'brown_leather', 'rectangular_parquet']:
    normal = pixels(material + '-nor_gl.jpg')
    rough = pixels(material + '-Rough.jpg')
    # Give shallow normals extra range before JPEG quantization.
    normal[:, :2] = np.clip(.5 + (normal[:, :2] - .5) * 2, 0, 1)
    normal[:, 2] = rough[:, 0]
    print(material, normal[:, :3].mean(0), normal[:, :3].std(0))
    image = bpy.data.images.new('Web surface', width=1024, height=1024, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(normal.ravel())
    image.file_format = 'JPEG'
    image.filepath_raw = str(target / (material + '.jpg'))
    image.save(quality=95)
    bpy.data.images.remove(image)
