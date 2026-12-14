"""Build the web PBR library from the packed originals and Poly Haven 2K scans.
Run in background Blender with -- <download cache>. No scene changes are saved.
"""
import bpy
import hashlib
import json
import numpy as np
from pathlib import Path
import sys
from urllib.request import Request, urlopen
resolution=next((key for key in ['4k','8k'] if '--'+key in sys.argv),'2k')

cache=Path(sys.argv[sys.argv.index('--')+1])
cache.mkdir(parents=True,exist_ok=True)
out=Path(__file__).resolve().parents[1]/'public'/'pbr'
out.mkdir(exist_ok=True)

def download(url):
    with urlopen(Request(url,headers={'User-Agent':'Mentrex-Office-Asset-Exporter/1.0'}),timeout=60) as r:
        return r.read()

def scan(name):
    sources=json.loads(download('https://api.polyhaven.com/files/'+name))
    for role in ('Diffuse','nor_gl','Rough'):
        info=sources[role][resolution]['jpg']
        path=cache/(name+'-'+role+'.jpg')
        data=path.read_bytes() if path.exists() else download(info['url'])
        if hashlib.md5(data).hexdigest()!=info['md5']:
            raise ValueError('Invalid texture '+path.name)
        if not path.exists():path.write_bytes(data)
        if resolution!='2k':
            # Store the original encoded scans. No decode/recompression or scaling.
            library=Path(__file__).resolve().parent/'textures'/resolution
            library.mkdir(exist_ok=True,parents=True)
            (library/path.name).write_bytes(data)
            print('Verified',resolution,path.name,flush=True)
            continue
        image=bpy.data.images.load(str(path),check_existing=False)
        if role!='Diffuse':image.colorspace_settings.name='Non-Color'
        yield image

def pixels(image):
    w,h=image.size
    values=np.empty(w*h*4,'f')
    image.pixels.foreach_get(values)
    return values.reshape(h,w,4)

def write(name,base,normal,rough,combined=False):
    w,h=base.size
    # Retain the encoded sRGB originals without a second colour conversion.
    data=base.packed_file.data if base.packed_file else Path(base.filepath).read_bytes()
    assert data[:2]==b'\xff\xd8'
    (out/(name+'.jpg')).write_bytes(data)
    values=pixels(normal)
    values[:,:,:2]=np.clip(.5+2*(values[:,:,:2]-.5),0,1)
    values[:,:,2]=pixels(rough)[:,:,1 if combined else 0]
    # Normal XY and perceptual roughness share one filtered texture.
    detail=bpy.data.images.new(name+' finish',width=w,height=h,alpha=False)
    detail.colorspace_settings.name='Non-Color'
    detail.pixels.foreach_set(values.ravel())
    detail.filepath_raw=str(out/(name+'-finish.jpg'))
    detail.file_format='JPEG'
    detail.save(quality=96)
    bpy.data.images.remove(detail)
    print('Exported',name,w,h,flush=True)

for name in ['oak_veneer_01','wood_table_001','brown_leather','rectangular_parquet']:
    images=list(scan(name))
    if images:write(name,*images)
    for image in images:bpy.data.images.remove(image)

for name in ['potted_plant_02_leaves','potted_plant_02_pot','book_encyclopedia_set_01_cover',
             'book_encyclopedia_set_01_paper','coffee-machine_portafilter','coffee-machine_body',
             'toilet_lid','toilet_body','toilet_seat']:
    if resolution!='2k':break
    def source(*keys):
        return next(im for im in bpy.data.images if im.name.startswith(name+'_') and
                    any(key in im.name for key in keys))
    rough=source('_rough')
    write(name,source('_diff','_basecolor'),source('_nor_gl','_normal'),rough,'metallic' in rough.name)
