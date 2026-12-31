import * as THREE from "three";
const lin = h => new THREE.Color(h);
export const WOODS = {
  raw:    { name: "Raw",         light: "#e2cfb4", dark: "#b8966f", rough: .78, contrast: .62 },
  oak:    { name: "Natural oak", light: "#c59d72", dark: "#8a6040", rough: .46, contrast: .72 },
  walnut: { name: "Walnut",      light: "#80532f", dark: "#3a2011", rough: .42, contrast: .9 },
  smoked: { name: "Smoked oak",  light: "#6b4c35", dark: "#33211a", rough: .48, contrast: .75 },
  black:  { name: "Black ash",   light: "#2b2624", dark: "#0f0d0d", rough: .5,  contrast: .8 },
};
export const FABRICS = {
  burgundy: { name: "Burgundy wool", color: "#54121a", weave: 1 },
  cream:    { name: "Cream bouclé",  color: "#e2d6c2", weave: 0 },
  tan:      { name: "Tan wool",      color: "#a8713f", weave: 1 },
  ink:      { name: "Charcoal wool", color: "#34302f", weave: 1 },
};
const NOISE = /* glsl */`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 bumpN(vec3 vp,vec3 n,float h,float fd){vec3 sx=dFdx(vp),sy=dFdy(vp);vec3 r1=cross(sy,n),r2=cross(n,sx);
 float d=dot(sx,r1)*fd;vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*n-g);}
`;
const VERT = s => s.replace("#include <common>", `#include <common>
attribute vec3 gpos;varying vec3 vG;varying vec3 vW;varying vec3 vON;`)
  .replace("#include <begin_vertex>", `#include <begin_vertex>
vG=gpos;vON=normal;vW=(modelMatrix*vec4(position,1.)).xyz;`);

// Solid wood: colour is a function of the 3D position inside the board, so faces, edges and end grain agree.
export function woodMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .5, clearcoat: 0, envMapIntensity: 1 });
  const u = { uWipe: { value: 1 }, uTop: { value: 1 } };
  for (const s of ["A", "B"]) Object.assign(u, { ["uL" + s]: { value: lin("#fff") }, ["uD" + s]: { value: lin("#fff") }, ["uP" + s]: { value: new THREE.Vector2(.5, 1) } });
  m.userData.u = u;
  m.userData.set = (s, w) => { u["uL" + s].value.set(w.light); u["uD" + s].value.set(w.dark); u["uP" + s].value.set(w.rough, w.contrast); };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = VERT(sh.vertexShader);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vG;varying vec3 vW;varying vec3 vON;uniform float uWipe,uTop;uniform vec3 uLA,uDA,uLB,uDB;uniform vec2 uPA,uPB;${NOISE}
float gH,gR;`)
      .replace("#include <color_fragment>", `{
 vec3 p=vG;
 float bend=vn(vec3(p.y*1.7,p.x*2.,3.))*.05+vn(vec3(p.y*5.,p.z*3.,9.))*.012;
 float r=length(p.xz+vec2(bend,bend*.6))+(vn(vec3(p.x*14.,p.y*2.2,p.z*14.))-.5)*.011;
 float ring=r*215.;float id=floor(ring),f=fract(ring);float w=fwidth(ring);
 float amp=.45+.55*h31(vec3(id,1.7,4.1));
 float late=smoothstep(.15,.86,f)*(1.-smoothstep(.9,1.,f))*amp;
 late=mix(late,.3,smoothstep(.35,1.1,w));
 float fw=length(fwidth(p.xz))*520.;
 float fib=mix(vn(vec3(p.x*520.,p.y*9.,p.z*520.)),.5,smoothstep(.5,1.6,fw));
 float fw2=length(fwidth(p.xz))*1300.;
 float pore=mix(smoothstep(.72,.95,vn(vec3(p.x*1300.,p.y*34.,p.z*1300.))),.05,smoothstep(.5,1.5,fw2));
 float cloud=vn(vec3(p.x*7.,p.y*1.6,p.z*7.));
 float wob=(vn(vW*26.)-.5)*.05+(vn(vW*90.)-.5)*.012;
 float k=smoothstep(-.012,.012,vW.y+wob-mix(uTop,-.12,uWipe));
 vec3 L=mix(uLA,uLB,k),D=mix(uDA,uDB,k);vec2 P=mix(uPA,uPB,k);
 float t=clamp((late*.8+(fib-.5)*.42+(cloud-.5)*.35+.12)*P.y,0.,1.);
 vec3 c=mix(L,D,t);c*=1.-pore*.32*P.y;
 // the wet edge while oil goes on
 float wet=k*(1.-k)*4.;c*=1.-.25*wet;
 diffuseColor.rgb*=c;gH=(fib*.5-late*.25-pore*.9)*.00011;gR=clamp(P.x+(fib-.5)*.16-late*.08+pore*.1-wet*.25,.08,1.);
}`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=gR;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal=bumpN(-vViewPosition,normal,gH,faceDirection);");
  };
  m.customProgramCacheKey = () => "wood";
  return m;
}
export function fabricMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .95, sheen: .4, sheenRoughness: .5, sheenColor: new THREE.Color("#fff") });
  const u = { uWv: { value: 1 } }; m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = VERT(sh.vertexShader);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vG;varying vec3 vW;varying vec3 vON;uniform float uWv;${NOISE}
float wv(vec2 q){vec2 a=q*1150.;float s=sin(a.x)*sin(a.y);float o=step(0.,s);float th=mix(abs(sin(a.x)),abs(sin(a.y)),o);
 return mix(th,.62,smoothstep(.5,1.7,length(fwidth(a))));}float gH;`)
      .replace("#include <color_fragment>", `{
 vec3 n=abs(normalize(vON));n=pow(n,vec3(6.));n/=n.x+n.y+n.z;
 float a=wv(vG.xz)*n.x+wv(vG.xy)*n.y+wv(vG.yz)*n.z;
 float fd=smoothstep(.4,1.6,length(fwidth(vG))*260.);
 float b=mix(vn(vG*260.)*.65+vn(vG*520.)*.35,.5,fd);b=smoothstep(.15,.85,b);
 float mel=vn(vG*vec3(300.,70.,300.))*.34+vn(vG*vec3(70.,300.,300.))*.33+vn(vG*vec3(300.,300.,70.))*.33;mel=mix(mel,.5,smoothstep(.5,1.6,length(fwidth(vG))*230.));float h=mix(b,a*.6+(mel-.5)*1.5+.2,uWv);float mott=vn(vG*34.);
 diffuseColor.rgb*=mix(.55,1.18,h)*(.88+.24*mott);gH=h*mix(.0011,.0011,uWv)*(1.-fd*.6);
}`)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal=bumpN(-vViewPosition,normal,gH,faceDirection);");
  };
  m.customProgramCacheKey = () => "fabric";
  return m;
}
