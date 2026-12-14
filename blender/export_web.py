"""Run in Blender with the Mentrex scene active. Pack the static geometry for WebGL."""
import bpy, gzip, numpy as np
from mathutils import Vector
from pathlib import Path

def export_web(scene, dest, doors_only=False):
    graph=bpy.context.evaluated_depsgraph_get()
    reuse={}
    batches=[]
    # Left and right entrance leaves, passage, kitchen, meeting room, washroom.
    centers=np.array([(155.81,636),(188.19,636),(239,486),(473,486),(278,601),(469,562)])
    leaves=[[[],[]] for _ in centers]
    partitions=[]
    scans={}
    def diffuse(material):
        if material not in scans:
            image=next((node.image for node in material.node_tree.nodes
                        if node.type=='TEX_IMAGE' and node.image and
                        ('basecolor' in node.image.name or '_diff' in node.image.name)),None)
            if image:
                w,h=image.size
                pixels=np.empty(w*h*4,'f')
                image.pixels.foreach_get(pixels)
                scans[material]=np.power(np.maximum(0,pixels.reshape(h,w,4)[::2,::2,:3]),1/2.2)
            else:scans[material]=None
        return scans[material]
    for ob in scene.objects:
        if ob.type not in ('MESH','FONT','CURVE') or ob.hide_render or ob.hide_viewport:continue
        # The server animates door leaves. Omit suspended fittings that block play.
        layer=ob.users_collection[0].name[:2]
        pane=ob.name.startswith('Clear pane')
        if (layer=='04' or pane) != doors_only:continue
        # Replace each scan's 54k pebble faces with a recessed soil surface.
        if ob.get('role')=='dirt':
            angle=np.arange(25)*np.pi/12
            rim=np.column_stack((np.cos(angle)*.205,np.sin(angle)*.205,np.full(25,.306)))
            verts=np.stack([rim[:-1],rim[1:],np.tile([0,0,.306],(24,1))],axis=1).reshape(-1,3)
            pot=next(p for p in scene.objects if p.get('role')=='pot' and p.get('placement')==ob['placement'])
            center=np.array([(v[0],v[1],v[2]) for v in pot.bound_box]).mean(axis=0)
            base=pot.matrix_world @ Vector(center)
            verts=verts*pot.matrix_world.to_scale().x+np.array([base.x,base.y,0])
            xyz=verts*[30,-30,30]+[288,337,0]
            packed=np.empty((len(verts),10),'u1')
            packed[:,:6]=np.rint(xyz*32).astype('<i2').view('u1')
            packed[:,6:]=[68,45,29,0]
            batches.append(packed.tobytes())
            continue
        ev=ob.evaluated_get(graph)
        if not ev.material_slots:continue
        material=ev.material_slots[0].material
        name=material.name.split(' / ')[-1].split('.')[0]
        if name=='frost' or name=='glass' and not doors_only:continue
        # Replace the raised strokes on laptop displays with one filtered screen.
        if ob.name.startswith('Editor.'):continue
        key=ob.data.as_pointer()
        scan=layer in ('23','24','26')
        if key not in reuse:
            mesh=ev.to_mesh()
            mesh.calc_loop_triangles()
            verts=np.empty(len(mesh.vertices)*3,'f')
            idx=np.empty(len(mesh.loop_triangles)*3,'i')
            norms=np.empty(len(mesh.loop_triangles)*3,'f')
            mesh.vertices.foreach_get('co',verts)
            mesh.loop_triangles.foreach_get('vertices',idx)
            mesh.loop_triangles.foreach_get('normal',norms)
            reuse[key]=(verts.reshape(-1,3)[idx],norms.reshape(-1,3))
            if scan and mesh.uv_layers.active:
                uv=np.empty(len(mesh.loops)*2,'f')
                mesh.uv_layers.active.data.foreach_get('uv',uv)
                mesh.loop_triangles.foreach_get('loops',idx)
                pixels=uv.reshape(-1,2)[idx]
                slots=np.empty(len(mesh.loop_triangles),'i')
                mesh.loop_triangles.foreach_get('material_index',slots)
                tones=np.ones((len(idx),3))
                for index,slot in enumerate(ev.material_slots):
                    image=diffuse(slot.material)
                    if image is None:continue
                    mask=slots.repeat(3)==index
                    h,w=image.shape[:2]
                    x,y=(np.mod(pixels[mask],1)*[w,h]).astype(int).T
                    tones[mask]=image[y%h,x%w]
                reuse[(key,'color')]=tones
            ev.to_mesh_clear()
        verts,norms=reuse[key]
        world=np.asarray(ev.matrix_world)
        xyz=verts@world[:3,:3].T+world[:3,3]
        n=norms@np.linalg.inv(world[:3,:3])
        n/=np.maximum(1e-8,np.linalg.norm(n,axis=1,keepdims=True))
        # Keep the north wall, shorten partitions between playable rooms.
        lining=layer=='11' and ob.name.startswith(('Panel backing','Tongue and groove','Valance','Coving','Skirting'))
        cut=0
        if (lining or layer in ('02','03','05','13','14','16','17')) and xyz[:,1].mean()<8.7:
            cut=1 if layer in ('02','03','13') else 2
        if layer=='19' or layer=='We' or ob.name.startswith('Stone | '):cut=3
        if layer=='20' and ob.name.startswith(('Glass header','Channel','Glass stop','Silicone joint')):
            cut=1
        xyz=xyz*[30,-30,30]+[288,337,0]
        tone=np.asarray(material.diffuse_color[:3])**(1/2.2)
        lighting=.69+.34*np.maximum(0,n@[-.38,-.46,.8])
        if name in ('light','screen','day','led'):lighting[:]=1.16
        if ob.get('role')=='pot':tone=np.array([.74,.39,.24])
        if ob.get('role')=='leaves':
            tone=np.array([.32,.53,.18])
            lighting=.70+.32*np.abs(n[:,2])
        # Little-endian XYZ in 1/32 map units, sRGB, texture, cutaway and UV axis.
        packed=np.empty((len(verts),10),'u1')
        packed[:,:6]=np.rint(xyz*32).astype('<i2').view('u1')
        packed[:,6:9]=np.clip((lighting[:,None]*tone*255).repeat(3,axis=0),0,255)
        if scan and (key,'color') in reuse:
            packed[:,6:9]=np.clip(lighting.repeat(3)[:,None]*reuse[key,'color']*255,0,255)
        surface={'teak':1,'honey':1,'oak':1,'ash':1,'rosewood':2,'walnut':2,'seat':3,'hide':3}.get(name,0)
        axis=np.abs(n).argmax(axis=1).repeat(3) if surface else 0
        if layer=='12':
            surface=4
            axis=3 if name.endswith('1') else 2
        if ob.name.startswith('Blade'):surface=5
        if ob.name=='Mirror':surface=6
        if name in ('nickel','chrome','alloy','brass','porcelain'):surface=7
        packed[:,9]=surface+8*cut+32*axis
        if name=='screen' and ob.name.startswith('Display'):
            # Screen colours are emissive. Reuse the first two colour bytes as UV.
            plane=verts[:,[0,2]]
            tex=(plane-plane.min(axis=0))/np.ptp(plane,axis=0)
            packed[:,6:8]=np.rint(tex*[255,-255]+[0,255]).astype('u1')
            packed[:,9]|=128
        if doors_only:
            leaf=np.linalg.norm(centers-xyz[:,:2].mean(axis=0),axis=1).argmin()
            if name=='glass':
                # A single two-sided sheet avoids doubling alpha on the back face.
                lo,hi=xyz.min(axis=0),xyz.max(axis=0)
                short=np.argmin(hi-lo)
                lo[short]=hi[short]=(lo[short]+hi[short])/2
                quad=np.array([lo, [hi[0],hi[1],lo[2]], hi, [lo[0],lo[1],hi[2]]])
                packed=np.zeros((6,10),'u1')
                packed[:,:6]=np.rint(quad[[0,1,2,0,2,3]]*32).astype('<i2').view('u1')
            if pane:
                assert name=='glass'
                # The north studio divider has no etched privacy film.
                if ob.name!='Clear pane':packed[:,6]=255
                partitions.append(packed.tobytes())
            else:
                leaves[leaf][int(name=='glass')].append(packed.tobytes())
        else:
            batches.append(packed.tobytes())
    if doors_only:
        parts=[b''.join(batch) for leaf in leaves for batch in leaf]
        sizes=np.array([len(part)//10 for part in parts],'<u4')
        assert all(sizes[::2]) and list(sizes[1::2])==[6,6,6,6,6,0]
        assert len(partitions)==5
        dest.write_bytes(gzip.compress(b'MXD2'+sizes.tobytes()+b''.join(parts+partitions),mtime=0))
        print('Web doors:',sizes,dest.stat().st_size,'bytes')
        return
    # Group triangles by cutaway visibility and by floor tile. The browser
    # can then skip contiguous spans behind the camera without decoding assets.
    data=np.frombuffer(b''.join(batches),dtype='u1').reshape(-1,3,10).copy()
    if '--bake' in sys.argv:
        from bake_surfaces import shade_surfaces
        shade_surfaces(data)
    center=data[:,:,:6].copy().view('<i2').mean(axis=1)
    x,y,z=np.floor(center.T/(32*48)).astype('i')
    hidden=(data[:,0,9]&24)==24
    order=np.lexsort((z,x,y,hidden))
    raw=b'MX03'+data[order].tobytes()
    dest.write_bytes(gzip.compress(raw,compresslevel=6,mtime=0))
    print('Web mesh:',(len(raw)-4)//30,'triangles,',dest.stat().st_size,'bytes')

scene = bpy.data.scenes['Mentrex | Interior']
with bpy.context.temp_override(scene=scene, view_layer=scene.view_layers[0]):
    import sys
    public=Path(__file__).resolve().parent.parent/'public'
    export_web(scene,public/'doors.mesh.gz',doors_only=True)
    if '--doors-only' not in sys.argv:
        sys.path.insert(0,str(Path(__file__).parent))
        from vestibule import vestibule
        vestibule(scene)
        export_web(scene,public/'office.mesh.gz')
