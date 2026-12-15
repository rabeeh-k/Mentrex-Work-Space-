"""Export a lightweight skinned character and the motion library from Mentrex.blend."""
import gzip,json,struct
from pathlib import Path
import numpy as np
from mathutils import Matrix,Vector,Quaternion
from math import sin,cos,pi
import math,bpy
rig=bpy.data.objects['Noah | Performance']
bones=list(rig.data.bones)
bind={b.name:b.matrix_local.copy() for b in bones}
invBind={n:m.inverted() for n,m in bind.items()}
heads={b.name:b.head_local.copy() for b in bones}
I=Matrix.Identity(3)
def Rx(a):return Matrix.Rotation(a,3,'X')
def Ry(a):return Matrix.Rotation(a,3,'Y')
def Rz(a):return Matrix.Rotation(a,3,'Z')
def mix(a,b,t):return a*(1-t)+b*t
def smooth(t):
    t=max(0,min(1,t))
    return t*t*t*(10+t*(-15+6*t))
def span(t,a,b):return smooth((t-a)/(b-a))
def pulse(t,a,b,c,d):return span(t,a,b)-span(t,c,d)
def rotBetween(a,b):return Vector(a).rotation_difference(Vector(b)).to_matrix()
def orient(vec,side,aim,palm):
    a=Vector(vec).normalized()
    c=a.cross(Vector(side)).normalized()
    b=c.cross(a)
    A=Vector(aim).normalized()
    C=A.cross(Vector(palm)).normalized()
    B=C.cross(A)
    return Matrix([A,B,C]).transposed()@Matrix([a,b,c])
def m4(R,P):
    m=R.to_4x4();m.translation=Vector(P);return m
def solve(a,b,c,start,end,pole):
    u,v=heads[b]-heads[a],heads[c]-heads[b]
    target=Vector(end)-start
    length=min(target.length,u.length+v.length-.025)
    f=target.normalized()
    h=(length**2+u.length**2-v.length**2)/(2*length)
    offset=(Vector(pole)-f.dot(Vector(pole))*f).normalized()
    pivot=start+f*h+offset*math.sqrt(max(0,u.length**2-h**2))
    return rotBetween(u,pivot-start),rotBetween(v,start+f*length-pivot)
def fingertips():
    # Sample the actual fingertips once in rest space so contacts follow the mesh.
    mesh=bpy.data.objects['Noah | Grey jersey'].data
    xyz=np.empty(len(mesh.vertices)*3,'f')
    mesh.vertices.foreach_get('co',xyz)
    xyz=xyz.reshape(-1,3)
    tips={}
    for s,side in [(-1,'Right'),(1,'Left')]:
        for i in range(4):
            k=side+'Digit'+str(i)
            strip=xyz[(xyz[:,0]*s>50.)&(xyz[:,2]<81.)&(abs(xyz[:,1]-heads[k].y)<1.16)]
            tips[k]=strip-np.asarray(heads[k])
    return tips
pads=fingertips()

def key_contact(wrist,finger,s,height):
    # Find the angle at which the lowest point on this finger meets its key.
    pivot=heads[finger]
    target=height-(wrist@pivot).z
    normal=wrist.to_3x3().transposed()@Vector((0,0,1))
    lo,hi=-.04,.48
    for _ in range(7):
        angle=(lo+hi)*.5
        gap=np.min(pads[finger]@np.asarray(Ry(-s*angle)@normal))-target
        if gap>0:lo=angle
        else:hi=angle
    return (lo+hi)*.5

def posture(mode,t):
    if mode in ('walk','run'):return locomotion(mode,t),Matrix.Identity(4)
    drinking=mode=='coffee'
    work=mode=='typing'
    sit=1 if work or mode=='rest' else span(t,0,1) if mode=='sit' else 0
    phase=2*pi*t
    breath=sin(phase/4)
    reach=pulse(t,0,.9,4.35,5.2) if drinking else 0
    lift=pulse(t,.95,2.39,3.16,4.27) if drinking else 0
    tip=pulse(t,2.28,2.85,3.04,3.6) if drinking else 0
    wave=pulse(t,0,.77,2.06,2.8) if mode=='wave' else 0
    shift=sin(phase/4)*.495-2.1*wave
    sway=wave*sin(phase*1.5-.6)
    lean=(.37 if work else .06)*sit+.16*reach-.115*lift+.32*sin(pi*sit)+.008*breath
    if mode=='tired':lean+=.16
    root=Vector((shift,4-15*sit,98-34.9*sit+.21*breath))
    m={}
    def joint(k,R,pt=None):
        if pt is None:
            parent=rig.data.bones[k].parent.name
            pt=m[parent]@heads[k]
        m[k]=m4(R,pt)@Matrix.Translation(-heads[k])
    joint('Hips',I,root)
    for k,frac in [('Spine02',.42),('Spine01',.78),('Spine',1)]:
        joint(k,Ry(.015*breath)@Rz(.03*breath+.085*wave*frac)@Rx(lean*frac))
    nod=.035*sin(phase/2)+.29*work+.22*reach-.164*lift-.145*tip
    if mode=='tired':nod+=.41+.13*sin(phase/4)
    joint('neck',Rx(nod*.82+.04))
    joint('Head',Rz(.073*sin(phase/4)+.042*wave)@Ry(.054*wave)@Rx(nod+.068-.08*wave))
    for k in ('head_end','headfront'):m[k]=m['Head'].copy()
    mouth=m['Head']@Vector((0,-10.08,155.05))
    cupRot=Rx(-.58*tip)
    dest=mouth-cupRot@Vector((0,4.22,9.1))
    cupPos=Vector((-16,-44,100.1)).lerp(dest,lift)
    if drinking:
        clear=pulse(t,.90,1.54,3.89,4.38)
        cupPos.y+=16*clear*(1-lift)
        cupPos.z=100.1+(dest.z-100.1)*pulse(t,1.36,2.39,3.16,4.00)
    for s,side in [(-1,'Right'),(1,'Left')]:
        hip,knee,foot,toe=[side+k for k in ('UpLeg','Leg','Foot','ToeBase')]
        up=m['Hips']@heads[hip]
        z=14.65
        ankle=Vector((s*(14-2*sit),1-48*sit,z))
        thigh,shin=solve(hip,knee,foot,up,ankle,(s*.095,-1,.085))
        joint(hip,thigh);joint(knee,shin)
        joint(foot,Rz(-s*.057))
        m[toe]=m[foot].copy()
        shoulder,arm,elbow,wrist=[side+k for k in ('Shoulder','Arm','ForeArm','Hand')]
        raise_arm=wave if s<0 else 0
        joint(shoulder,Rz(-s*(.29*work+.16*reach+.21*raise_arm))@Ry(.244*raise_arm)@Rx(lean))
        base=m[shoulder]@heads[arm]
        relaxed=Vector((s*27,-5,90))
        goal=relaxed.lerp(Vector((s*17,-39,70)),sit)
        axis=Vector((s*.13,-.31-.65*sit,-1+.81*sit))
        palm=Vector((-s,0,-.3*sit))
        pole=Vector((s*.48,.51,-.92))
        if work:
            tap=sin(phase*2.5+1.8*s)+.42*sin(phase*4+2*s)
            pause=pulse(t%4,2.16,2.45,2.78,3.13)
            goal=Vector((s*(9+.76*sin(phase+s)),-63.0+1.55*cos(phase*.75+s),86.32+.14*tap*(1-pause)+pause*.37))
            axis=Vector((-.16*s,-1,-.205+.009*tap*(1-pause)))
            palm=Vector((-.12*s,0,-1))
        if s<0 and drinking:
            # Keep the knuckles outside the ceramic wall. Curl the fingers around
            # the far side of the handle, with the wrist following the cup tilt.
            handAxis=Vector((.22,-1,-.37)).lerp(Vector((.32,-.7,.79)),smooth((lift-.08)/.92)).normalized()
            grip=cupPos+cupRot@(Vector((-8.2,-1.25,4.85))-handAxis*10.2)
            goal=goal.lerp(grip,reach)
            axis=axis.lerp(cupRot@handAxis,reach)
            palm=Vector((1,0,0)).lerp(cupRot@Vector((1,0,-.06)),reach)
            pole=Vector((-.34,.58,-1.)).lerp(Vector((-.98,-.17,-1)),lift)
        if s<0 and wave:
            goal=goal.lerp(Vector((-39+3.6*sway,-21,151+1.1*cos(phase*1.5))),wave)
            goal.y-=9*sin(pi*wave)
            pole=Vector((-.77,.16,-1))
            axis=Vector((.32*sin(phase*1.5-.93),-.10,1))
            palm=Vector((0,-1,0))
        hum,fore=solve(arm,elbow,wrist,base,goal,pole)
        # Use the plane of flexion to orient both bones through a deep elbow bend.
        u,v=heads[elbow]-heads[arm],heads[wrist]-heads[elbow]
        axisH=(hum@u).cross(fore@v).normalized()
        hinge=Vector((-1,0,-.56*s))
        ratio=reach if s<0 and drinking else wave if s<0 else 0
        if ratio:
            def blendrot(a,b,k):return a.to_quaternion().slerp(b.to_quaternion(),k).to_matrix()
            hum=blendrot(hum,orient(u,hinge,hum@u,axisH),ratio*(.58 if wave else 1.))
            fore=blendrot(fore,orient(v,hinge,fore@v,axisH),ratio)
        joint(arm,hum)
        joint(elbow,fore)
        hand=orient((s*.32,-.055,-1),(-s,0,0),axis,palm)
        if s<0 and wave:
            relaxedHand=orient((s*.32,-.055,-1),(-s,0,0),(-.13,-.31,-1),(1,0,0))
            hand=blendrot(relaxedHand,hand,pulse(t,.09,.78,2.04,2.68))
        if s<0 and drinking:
            # Move axial roll into the forearm while preserving the elbow hinge.
            f=fore@v
            natural=orient(v,(1,0,0),f,hand@Vector((1,0,0)))
            joint(elbow,blendrot(fore,natural,.61*reach) if reach else fore)
        joint(wrist,hand)
        for i in range(4):
            finger=side+'Digit'+str(i)
            rest=heads[finger]
            bend=.17
            if work:
                # Stagger individual strokes instead of bobbing both wrists.
                hit=max(0,cos(phase*1.5+i*1.57+s*.64))**5*(1-pause)
                bend=key_contact(m[wrist],finger,s,78.96-.63*hit+.26*pause)
            if s<0 and drinking:bend=.17+(.33,.45,.42,.38)[i]*pulse(t,.57,.97,4.29,4.68)
            if s<0 and wave:bend=.17*(1-wave)
            m[finger]=m[wrist]@Matrix.Translation(rest)@Ry(s*bend).to_4x4()@Matrix.Translation(-rest)
    return m,m4(cupRot,cupPos)
def locomotion(action,t):
    clip=bpy.data.actions[action]
    channels=clip.layers[0].strips[0].channelbags[0].fcurves
    trans={n:Vector() for n in bind}
    quats={n:Quaternion() for n in bind}
    for fc in channels:
        n=fc.data_path.split('"')[1]
        if fc.data_path.endswith('location'):v=trans[n]
        elif fc.data_path.endswith('rotation_quaternion'):v=quats[n]
        else:continue
        v[fc.array_index]=fc.evaluate(t*24)
    m={}
    for b in bones:
        n=b.name
        p=m[b.parent.name] if b.parent else Matrix.Identity(4)
        m[n]=p@bind[n]@m4(quats[n].normalized().to_matrix(),trans[n])@invBind[n]
    return m

def read(data, field, dim, dtype='f'):
    out=np.empty(len(data)*dim,dtype)
    data.foreach_get(field,out)
    return out.reshape(-1,dim)

def geometry(obj,graph,cup=False):
    evaluated=obj.evaluated_get(graph)
    mesh=evaluated.to_mesh(preserve_all_data_layers=True,depsgraph=graph)
    mesh.calc_loop_triangles()
    indices=read(mesh.loop_triangles,'vertices',3,'i').ravel()
    points=read(mesh.vertices,'co',3)
    normals=read(mesh.vertices,'normal',3)
    jw=np.zeros((len(points),8),'f')
    if cup:
        points=(points+np.array(obj.matrix_basis.translation))*100
        jw[:,0]=len(bones)
        jw[:,4]=1
        uv=np.zeros((len(indices),2),'f')
        uv[:,0]=-1
        uv[:,1]=int(obj.name in ['Crema','Dark roast'])
    else:
        loops=read(mesh.loop_triangles,'loops',3,'i').ravel()
        uv=read(mesh.uv_layers.active.data,'uv',2)[loops]
        ids={b.name:i for i,b in enumerate(bones)}
        for vert in mesh.vertices:
            groups=sorted([(g.weight,ids[obj.vertex_groups[g.group].name]) for g in vert.groups
                           if obj.vertex_groups[g.group].name in ids and g.weight>0],reverse=True)[:4] or [(1.,0)]
            weight=sum(g[0] for g in groups)
            for slot,(value,joint) in enumerate(groups):
                jw[vert.index,slot]=joint
                jw[vert.index,slot+4]=value/weight
    data=np.column_stack((points[indices],normals[indices],uv,jw[indices])).astype('<f4')
    evaluated.to_mesh_clear()
    return data

def dual_quat(m):
    q=m.to_quaternion().normalized()
    d=Quaternion((0,*m.translation))@q
    return [q.x,q.y,q.z,q.w,d.x*.5,d.y*.5,d.z*.5,d.w*.5]

def export(dest):
    scene=bpy.data.scenes['Mentrex | A working day']
    scene.frame_set(121)
    body=scene.objects['Noah | Grey jersey']
    lod=body.copy()
    scene.collection.objects.link(lod)
    lod.modifiers.clear()
    lod.modifiers.new('Web','DECIMATE').ratio=.075
    try:
        graph=bpy.context.evaluated_depsgraph_get()
        avatar=geometry(lod,graph)
        # Preserve all source triangles in a separate close-up LOD. Keep the
        # same bind space and motion clips for distant players and WebGL 1.
        lod.modifiers.clear()
        graph.update()
        original=geometry(lod,graph)
        full,faces=np.unique(original,axis=0,return_inverse=True)
        data=struct.pack('<4sII',b'MXH2',len(full),len(original))+full.tobytes()+faces.astype('<u4').tobytes()
        (dest/'avatars'/'jersey.mesh.gz').write_bytes(gzip.compress(data,compresslevel=6,mtime=0))
        print('Full jersey mesh',len(full),len(original),flush=True)
        maps=bpy.data.images['rig_metallic-rig_roughness']
        values=np.empty(maps.size[0]*maps.size[1]*4,'f')
        maps.pixels.foreach_get(values)
        rough=np.rint(255*values.reshape(maps.size[1],maps.size[0],4)[::-1,:,1]).astype('u1')
        (dest/'avatars'/'jersey-rough.bin.gz').write_bytes(gzip.compress(rough.tobytes(),mtime=0))
        cup=np.vstack([geometry(ob,graph,True) for ob in scene.objects['Coffee | grip'].children])
    finally:
        bpy.data.objects.remove(lod,do_unlink=True)
    vertices,indices=np.unique(np.vstack([avatar,cup]),axis=0,return_inverse=True)
    assert len(vertices)<65536
    header=dict(count=len(avatar),cup=len(cup),vertices=len(vertices),bones=len(bones)+1,clips={})
    animation=[]
    for mode,duration in [('walk',1),('run',.625),('idle',4),('typing',4),('rest',4),
                          ('sit',1),('tired',4),('wave',2.8),('coffee',5.2)]:
        steps=round(duration*24)
        header['clips'][mode]=[len(animation),steps,duration]
        for t in np.linspace(0,duration,steps+1):
            m,c=posture(mode,t)
            animation.append([dual_quat(m[b.name]) for b in bones]+[dual_quat(c)])
    meta=json.dumps(header).encode()
    meta+=b' '*(-len(meta)%4)
    raw=(b'MXH1'+struct.pack('<I',len(meta))+meta+vertices.tobytes()+
         np.asarray(animation,'<f4').tobytes()+indices.astype('<u2').tobytes())
    (dest/'worker.mesh.gz').write_bytes(gzip.compress(raw,compresslevel=7,mtime=0))
    (dest/'materials'/'jersey.jpg').write_bytes(bpy.data.images['rig_basecolor'].packed_file.data)
    print('Motion library',header)

if __name__=='__main__':
    scene=bpy.data.scenes['Mentrex | A working day']
    with bpy.context.temp_override(scene=scene,view_layer=scene.view_layers[0]):
        export(Path(__file__).resolve().parent.parent/'public')
