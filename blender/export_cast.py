"""Run in background Blender with -- <folder of the rigged Grab3D GLBs>."""
import sys
from pathlib import Path

folder=Path(sys.argv[-1])
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
import bpy,gzip,struct
import numpy as np
from export_motion import geometry,bones,heads,read

dest=here.parent/'public'/'avatars'
dest.mkdir(exist_ok=True)
scene=bpy.data.scenes['Mentrex | A working day']
bpy.context.window.scene=scene

def align(data,source):
    # Move each joint to the common skeleton, stretching along its own axis.
    # Blending the offsets by the skin weights keeps the rest surface continuous.
    origin={b.name:np.array(b.head_local) for b in source.data.bones}
    target={k:np.array(v) for k,v in heads.items()}
    pos=data[:,:3].copy()
    result=np.zeros_like(pos)
    for slot in range(4):
        indices=data[:,8+slot]
        weights=data[:,12+slot]
        for i,b in enumerate(bones):
            mask=(indices==i)&(weights>0)
            if not mask.any():continue
            k=b.name
            if k in ('head_end','headfront'):k='Head'
            delta=pos[mask]-origin[k]
            children=[c for c in b.children if c.name in origin]
            if children and k!='Head' and k!='Hips':
                child=children[0].name
                axis=origin[child]-origin[k]
                length=(delta@axis)/(axis@axis)
                delta+=length[:,None]*(target[child]-target[k]-axis)
            elif k=='Head':
                delta*=1.04
            elif k.endswith('Hand'):
                delta*=1.09
            result[mask]+=(delta+target[k])*weights[mask,None]
    data[:,:3]=result
    # Divide the single hand influence into four digit controls.
    for side,sign in [('Left',1),('Right',-1)]:
        names=[b.name for b in bones]
        hand=names.index(side+'Hand')
        wrist=target[side+'Hand']
        mask=(result[:,0]*sign>46)&(result[:,2]<87)&(result[:,2]>69)
        for j in np.flatnonzero(mask):
            row=data[j]
            slot=int(np.argmax(row[12:]))
            if row[8+slot]!=hand:continue
            pct=np.clip((86.5-row[2])/4.2,0,1)
            digit=int(np.clip(np.round((row[1]-wrist[1]+3.8)/2.33),0,3))
            spare=int(np.argmin(row[12:]))
            row[8+spare]=names.index(side+'Digit'+str(digit))
            row[12+spare]=row[12+slot]*pct
            row[12+slot]*=1-pct
            row[12:]/=row[12:].sum()
    return data

def export_variant(name,slug):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=str(folder/(slug+'.glb')))
    rig=next(o for o in bpy.context.selected_objects if o.type=='ARMATURE')
    obj=next(o for o in bpy.context.selected_objects if o.type=='MESH')
    obj.modifiers.clear()
    obj.modifiers.new('Web detail','DECIMATE').ratio=min(1,39000/len(obj.data.polygons))
    graph=bpy.context.evaluated_depsgraph_get()
    rows=geometry(obj,graph)
    verts,ids=np.unique(rows,axis=0,return_inverse=True)
    assert len(verts)<65536
    align(verts,rig)
    # Offset the head relative to each model's neck pivot for lip contact.
    y,z={'knit':(-7.6,.6),'suit':(-6.1,0.),'tweed':(1.8,-1.1)}[name]
    neck=np.clip((verts[:,2]-130)/19,0,1)
    verts[:,1]+=neck*y
    verts[:,2]+=neck*z
    hand=np.clip((95-verts[:,2])/18,0,1)*np.clip((np.abs(verts[:,0])-39)/8,0,1)
    verts[:,2]+=hand*({'knit':1.,'suit':1.3,'tweed':3.9}[name])
    verts[:,1]+=hand*({'knit':1.,'suit':1.6,'tweed':2.4}[name])
    raw=struct.pack('<4sII',b'MXC1',len(verts),len(rows))+verts.tobytes()+ids.astype('<u2').tobytes()
    (dest/(name+'.mesh.gz')).write_bytes(gzip.compress(raw,compresslevel=6,mtime=0))
    for node in obj.data.materials[0].node_tree.nodes:
        if node.type!='TEX_IMAGE':continue
        key=node.image.name
        if 'basecolor' in key:suffix=''
        elif 'normal' in key:suffix='-normal'
        else:continue
        (dest/(name+suffix+'.jpg')).write_bytes(node.image.packed_file.data)
    print('Character',name,len(verts),len(rows),verts[:,:3].min(0),verts[:,:3].max(0))

(dest/'jersey-normal.jpg').write_bytes(bpy.data.images['rig_normal'].packed_file.data)
for name,slug in [('knit','woman-in-sweater'),('suit','business-woman'),('tweed','teacher')]:
    export_variant(name,slug)
