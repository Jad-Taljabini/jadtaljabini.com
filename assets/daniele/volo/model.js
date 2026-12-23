// Modelling tools for the cast, hand props and sets. Units are metres outside the portrait rigs.
import * as T from './three.min.js';
import { smooth, part } from '../kit.js';

export const ease = (t, a, b) => smooth(part(t,a,b));
export const sides = [-1,1], pi = Math.PI, tau = pi * 2;
export const up = new T.Vector3(0,1,0);
export const vec = (x,y,z) => new T.Vector3(x,y,z);
export function paint(w,h,draw) {
  const page = document.createElement('canvas');
  page.width = w;
  page.height = h;
  draw(page.getContext('2d'), w, h);
  const texture = new T.CanvasTexture(page);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export const cloth = (color,map=null,shine=15) => new T.MeshPhongMaterial({
  color, map, shininess: shine, specular: 0x19151a, side: T.DoubleSide,
});
export const lit = (color,map=null) => new T.MeshBasicMaterial({ color,map,side:T.DoubleSide });

export function group(parent,x=0,y=0,z=0) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x,y,z);
  return g;
}

export function mesh(parent,geometry,mat,x=0,y=0,z=0) {
  const obj = new T.Mesh(geometry,mat.isMaterial ? mat : cloth(mat));
  parent.add(obj);
  obj.position.set(x,y,z);
  obj.castShadow = obj.receiveShadow = !obj.material.isMeshBasicMaterial && !obj.material.transparent;
  return obj;
}

export function ball(p,m,x,y,z,w,h,d,n=16) {
  const o = mesh(p,new T.SphereGeometry(1,n,Math.ceil(n*.68)),m,x,y,z);
  o.scale.set(w,h,d);
  return o;
}
export function box(p,m,x,y,z,w,h,d,r=0) {
  return mesh(p,r ? new T.RoundedBoxGeometry(w,h,d,r>.05?2:1,r) : new T.BoxGeometry(w,h,d),m,x,y,z);
}
export function tube(p,m,r,path,n=12,sides=8) {
  const line = new T.CatmullRomCurve3(path.map(q=>vec(...q)));
  return mesh(p,new T.TubeGeometry(line,n,r,sides),m);
}
export function rod(p,m,x,y,z,X,Y,Z,r,top=r,n=12) {
  const axis = vec(X-x,Y-y,Z-z);
  const o=mesh(p,new T.CylinderGeometry(top,r,axis.length(),n),m,(x+X)/2,(y+Y)/2,(z+Z)/2);
  o.quaternion.setFromUnitVectors(up,axis.normalize());
  return o;
}

// Loft ovals through stations [elevation, half width, depth radius, forward offset].
// The seam sits on the back of the sculpt. Optional pigment varies across the surface.
export function loft(p,m,rows,n=24,pigment) {
  const positions=[], colors=[], uv=[], indices=[];
  const low=rows[0][0], high=rows.at(-1)[0];
  for (const [j,[y,w,d,dz=0]] of rows.entries()) {
    for(let i=0;i<=n;i++) {
      const t=i/n, a=tau*(t-.5), x=w*Math.sin(a), z=dz+d*Math.cos(a);
      positions.push(x,y,z);
      uv.push(t,(y-low)/(high-low));
      if(pigment) colors.push(...pigment(x,y,z,Math.cos(a)).toArray());
      const k=j*(n+1)+i;
      if(j && i) indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if(pigment) {
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    m.vertexColors=true;
  }
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return mesh(p,geo,m);
}

// Weld rigid, solid-coloured parts under one joint into one draw call.
// Movable parts live on separate joints and keep their own transforms.
export function bake(root) {
  const geos=[], objects=[];
  root.traverse(o=>{
    if(!o.isMesh || !o.material.isMeshPhongMaterial || o.material.map || o.material.transparent) return;
    const g=o.geometry.clone();
    if (!g.index) {
      const n = g.attributes.position.count;
      g.setIndex(Array.from({length:n}, (_,i) => i));
    }
    for(let at=o;at!==root;at=at.parent) {
      at.updateMatrix();
      g.applyMatrix4(at.matrix);
    }
    const tone=o.material.color, count=g.attributes.position.count;
    if(!g.attributes.color) {
      const colors=new Float32Array(count*3);
      for(let i=0;i<count;i++) tone.toArray(colors,3*i);
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    }
    g.deleteAttribute('uv');
    geos.push(g);
    objects.push(o);
  });
  if(!geos.length) return;
  const mat=cloth(0xffffff);
  mat.vertexColors=true;
  const merged=mesh(root,T.mergeGeometries(geos),mat);
  for(const node of objects) node.removeFromParent();
  return merged;
}

// Soft occlusion under feet, wheels and furniture, including on the transparent floor.
export function shadow(p,x,z,w,d,opacity=.55) {
  const map=paint(64,64,ctx=>{
    const f=ctx.createRadialGradient(32,32,1,32,32,32);
    f.addColorStop(0,'#1c1124');
    f.addColorStop(.4,'#29132b99');
    f.addColorStop(1,'#29132b00');
    ctx.fillStyle=f;ctx.fillRect(0,0,64,64);
  });
  const mat=new T.MeshBasicMaterial({map,transparent:true,opacity,depthWrite:false});
  const o=mesh(p,new T.PlaneGeometry(w,d),mat,x,.006,z);
  o.rotation.x=-pi/2;
  return o;
}
