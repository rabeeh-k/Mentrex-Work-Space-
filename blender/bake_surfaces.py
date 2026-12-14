"""Bake short-range ambient occlusion into the WebGL vertex colours."""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def shade_surfaces(data):
    xyz=data[:,:,:6].copy().view('<i2').astype('f')/32
    # Mapping Blender Y to screen Y reverses the triangle winding.
    normals=np.cross(xyz[:,2]-xyz[:,0],xyz[:,1]-xyz[:,0])
    magnitude=np.linalg.norm(normals,axis=1)
    normals/=np.maximum(.00001,magnitude[:,None])
    # Floors/desktops have a dedicated high-resolution contact map. Keep large
    # wall faces free of interpolation artifacts from darkened corner vertices.
    selected=(magnitude>.00001)&(np.ptp(xyz,axis=1).max(axis=1)<35)&(xyz[:,:,2].min(axis=1)>1.2)
    selected&=((data[:,0,9]&7)!=5)&(data[:,0,9]<128)
    selected&=(data[:,0,6:9].min(axis=1)<232)
    pos=xyz[selected].reshape(-1,3)
    norm=np.repeat(normals[selected],3,axis=0)
    keys=np.concatenate([np.rint(pos*4),np.rint(norm*3)],axis=1).astype('i2')
    _,indices,inverse=np.unique(keys,return_index=True,return_inverse=True,axis=0)
    samples=pos[indices]+norm[indices]*.11
    surface=norm[indices]
    print('Surface lighting samples:',len(samples),flush=True)
    # Trace a Fibonacci sphere, cosine weighted on the visible hemisphere.
    tree=BVHTree.FromPolygons(xyz.reshape(-1,3).tolist(),
        np.arange(xyz.size//3).reshape(-1,3).tolist(),all_triangles=True)
    origins=[Vector(p) for p in samples.tolist()]
    shade=np.zeros(len(samples),'f')
    total=shade.copy()
    for i,z in enumerate(np.linspace(-.969,.969,32)):
        radius=np.sqrt(1-z*z)
        v=Vector((np.cos(i*2.39996)*radius,np.sin(i*2.39996)*radius,z))
        weights=np.maximum(0,surface@np.asarray(v,dtype='f'))*(1+.42*z)
        rays=np.flatnonzero(weights>.01)
        d=np.fromiter((tree.ray_cast(origins[j],v,30)[3] or 100 for j in rays),'f',len(rays))
        shade[rays]+=weights[rays]*np.exp(-d/11)
        total+=weights
    occlusion=(shade/total)[inverse.reshape(-1)][:,None]
    rgb=data[selected,:,6:9].reshape(-1,3)
    data[selected,:,6:9]=np.clip(rgb*(1.045-occlusion*[.39,.41,.435]),0,255).reshape(-1,3,3)
    light=np.ones((len(data),3),'f')
    light[selected]=(1.045-.41*occlusion).reshape(-1,3)
    return light
