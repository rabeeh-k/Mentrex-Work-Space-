"""After exporting the office, run in Python with NumPy, SciPy and embreex."""
from pathlib import Path
import gzip
import numpy as np
from scipy.ndimage import gaussian_filter
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh

public=Path(__file__).resolve().parent.parent/'public'
raw=gzip.decompress((public/'office.mesh.gz').read_bytes())
assert raw[:4]==b'MX03'
triangles=np.frombuffer(raw[4:],dtype='u1').reshape(-1,3,10)
xyz=triangles[:,:,:6].copy().view('<i2').astype('f')/32
scene=EmbreeScene()
model=TriangleMesh(scene,xyz)
# Bake contact shadows and indirect skylight over the parquet, tile and desktops.
# Coordinates are map units. A texel covers roughly 16 mm along the floor.
width,height=1024,1280
def bake(x0,y0,z,w,h,rays):
    grid=np.indices((h,w),dtype='f')
    p=np.column_stack((x0+(grid[1].ravel()+.5)*.5,y0+(grid[0].ravel()+.5)*.5,np.full(w*h,z,'f')))
    shade=np.zeros(w*h,dtype='f')
    for index in range(rays):
        t=(index+.5)/rays
        angle=index*2.399963
        direction=np.empty_like(p)
        direction[:]=(np.sqrt(t)*np.cos(angle),np.sqrt(t)*np.sin(angle),np.sqrt(1-t))
        dist=scene.run(p,direction,query='DISTANCE')
        shade+=np.exp(-dist/23.)*.64+np.exp(-dist/5.)*.36
    occlusion=gaussian_filter(shade.reshape(h,w)/rays,1.)
    return np.round(np.clip(occlusion*300,0,255)).astype('u1')

floor=bake(32,32,1.12,width,height,56)
top=np.zeros_like(floor)
for x,y,w,h in [(138,145,74,218),(358,164,74,212),(302,540,120,58)]:
    top[(y-32)*2:(y+h-32)*2,(x-32)*2:(x+w-32)*2]=bake(x,y,23.31,2*w,2*h,56)
packed=np.stack((floor,top),axis=-1)
(public/'lighting.bin.gz').write_bytes(gzip.compress(packed.tobytes(),mtime=0))
print('Baked lighting',packed.shape,packed.max(axis=(0,1)),packed.mean(axis=(0,1)))
