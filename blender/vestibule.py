"""Extend the arrival landing beyond the walkable area for the web follow camera."""
import bpy
import bmesh
from math import pi

def vestibule(scene):
    name='Web | Entrance backdrop'
    if name in scene.collection.children:
        return
    collection=bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    def place(obj,x,y,z,finish):
        collection.objects.link(obj)
        obj.location=((x-288)/30,(337-y)/30,z/30)
        obj.data.materials.append(bpy.data.materials['MX / '+finish])

    def block(label,x,y,z,w,d,h,finish,edge=0):
        mesh=bpy.data.meshes.new(label)
        bm=bmesh.new()
        bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts:
            v.co.x*=w/30
            v.co.y*=d/30
            v.co.z*=h/30
        if edge:
            bmesh.ops.bevel(bm,geom=list(bm.edges),offset=edge/30,segments=2,affect='EDGES')
        bm.to_mesh(mesh)
        bm.free()
        place(bpy.data.objects.new(label,mesh),x,y,z,finish)

    block('Landing',172,687,-1.3,190,96,2,'limestone')
    block('Soffit',172,687,86,190,96,2,'plaster')
    block('Backing',172,735,42,190,2,86,'coal')
    for side in (-1,1):
        block('Lobby wall',172+94*side,687,42,2,96,86,'sand')
        block('Return',172+64.5*side,641,42,61,2,86,'plaster')
        block('Plinth',172+93*side,687,2,1,96,4,'walnut')
        block('Cove',172+65*side,682,84,2,77,1,'led')
    for i in range(59):
        block('Oak fin',172+(i-29)*3.2,732,42,2.5,3.5,84,'oak',.17)
    block('Sign backing',172,729,45,98,3,24,'coal',.55)
    for z in (33,57):
        block('Sign light',172,730,z,96,.75,.55,'led')
    text=bpy.data.curves.new('Mentrex wordmark','FONT')
    text.body='MENTREX'
    text.space_character=1.32
    text.align_x='CENTER'
    text.align_y='CENTER'
    text.size=.42
    text.extrude=.013
    text.bevel_depth=.002
    sign=bpy.data.objects.new('Reception',text)
    place(sign,172,727.2,45,'light')
    sign.rotation_euler=(pi/2,0,pi)
    scene.view_layers[0].update()
