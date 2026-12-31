import * as T from 'three'
import {canvasTexture} from './materials.js'
import {consolidate} from './motors.js'
import {clamp,lerp} from './combat.js'

const pi=Math.PI,beat=6.2
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const lit=(color,intensity=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(intensity)})
const metal=color=>new T.MeshStandardMaterial({color,roughness:.3,metalness:.67})
const box=new T.BoxGeometry(),board=new T.PlaneGeometry()
function part(group,g,m,x,y,z,a,b,c=1){
  const mesh=new T.Mesh(g,m)
  mesh.scale.set(a,b,c);mesh.position.set(x,y,z);group.add(mesh)
  return mesh
}
function marquee(id){
  return new T.MeshBasicMaterial({toneMapped:false,map:canvasTexture(1536,512,(c,w,h)=>{
    const color=id?'#ff521a':'#21dffa'
    const grad=c.createLinearGradient(0,h,w,0)
    grad.addColorStop(0,color);grad.addColorStop(.36,'#031222');grad.addColorStop(.68,'#100d1b');grad.addColorStop(1,color)
    c.fillStyle=grad;c.fillRect(0,0,w,h)
    for(let i=0;i<44;i++){
      c.fillStyle=i%4===0?'#ffffff35':'#00000054'
      c.beginPath()
      const x=(i*297)%1920-200
      c.moveTo(x,h);c.lineTo(x+330,0);c.lineTo(x+362,0);c.lineTo(x+32,h);c.fill()
    }
    c.textAlign='center';c.font='italic 950 308px "Inter Tight",sans-serif'
    c.fillStyle=color;c.fillText(id?'AKHIL':'SATISH',770,380)
    c.fillStyle='white';c.fillText(id?'AKHIL':'SATISH',762,371)
    c.font='900 47px "Inter Tight",sans-serif';c.fillText('R A I P U R     R U M B L E',768,94)
    c.fillStyle='#04101958';for(let y=0;y<h;y+=6)c.fillRect(0,y,w,2)
  })})
}
export class Walkout{
  constructor(glow){
    const scene=this.scene=new T.Scene()
    this.camera=new T.PerspectiveCamera(43,1,.05,60)
    scene.background=new T.Color(0x040511)
    scene.fog=new T.FogExp2(0x11172d,.042)
    const staticSet=new T.Group();scene.add(staticSet)
    const black=metal(0x101523),steel=metal(0x768391),floor=metal(0x465260),white=lit(0xe1f1ff,4)
    const accent=this.accent=lit(0x33ceff,2)
    const beam=(...args)=>part(staticSet,box,...args)
    beam(black,0,-.2,0,24,.32,25)
    beam(floor,0,-.09,0,4.1,.18,22)
    for(let i=0;i<23;i++){
      const z=i-12
      beam(black,0,.002,z,4.12,.005,.027)
      beam(black,0,.004,z,1.9,.005,.93)
    }
    for(const side of [-1,1]){
      for(const lane of [1.98,1.83,1.01])beam(accent,lane*side,.01,0,.037,.016,22)
      for(let i=0;i<11;i++){
        const z=i*1.6-8
        beam(steel,side*2.3,.41,z,.062,.92,.062)
        beam(white,side*2.02,.03,z,.08,.03,.53)
        beam(black,side*3.21,.1,z,1.3,.36,1.55)
      }
      beam(steel,side*2.3,.87,.1,.083,.064,16.3)
      beam(accent,side*2.3,.79,.1,.03,.035,16.3)
      for(let i=0;i<3;i++){
        const x=side*(2.12+i*1.27)
        for(const dx of [-.3,.3])beam(steel,x+dx,3.18,-7.1,.063,6.36,.068)
        for(let k=0;k<11;k++)beam(steel,x,.28+.57*k,-7.1,.045,.81,.046).rotation.z=(k%2?1:-1)*.77
        beam(accent,x+.39*side,3.18,-7.1,.068,6.36,.08)
      }
    }
    beam(black,0,3.25,-7.7,18,6.8,.4)
    beam(black,0,1.25,-7,3.37,2.55,.26)
    for(let j=0;j<3;j++)beam(accent,0,2.61+j*.081,-6.86,3.6+j*.16,.032,.04)
    beam(steel,0,6.46,-7.11,14,.22,.22)
    for(let i=-8;i<=8;i++)beam(white,i*.74,6.28,-6.91,.49,.16,.22)
    this.boards=[marquee(0),marquee(1)]
    this.screen=part(scene,board,this.boards[0],0,4.52,-6.82,10.6,3.42)
    this.cones=[]
    this.leds=[]
    for(let i=0;i<8;i++){
      const x=(i%2?-1:1)*(1.63+Math.floor(i/2)*1.18)
      const g=new T.ConeGeometry(1.22,10,20,1,true).translate(0,-5,0)
      const m=new T.MeshBasicMaterial({color:0x4cdfff,transparent:true,blending:T.AdditiveBlending,opacity:.058,depthWrite:false,side:T.DoubleSide})
      const cone=new T.Mesh(g,m);scene.add(cone);cone.position.set(x,6.13,-6.21);this.cones.push(cone)
      const led=new T.Sprite(new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,depthWrite:false}))
      led.position.copy(cone.position);led.scale.setScalar(2.4);scene.add(led);this.leds.push(led)
    }
    // Tiered spectators with heads, sleeves and moving arms lit by phone screens.
    const spectators=[0x182134,0x102135,0x202434,0x461c29,0x163f48].map(v=>lit(v))
    const skin=[0x926756,0x71504b,0xb37c64].map(v=>metal(v))
    const heads=new T.SphereGeometry(1,10,8),torso=new T.CylinderGeometry(.92,.71,1,9)
    this.arms=[]
    for(let i=0;i<160;i++){
      const side=i%2?1:-1,z=(i%40>>1)*.71-6.6,n=Math.floor(i/40),x=side*(2.9+n*.72+.2*Math.sin(i*47))
      const y=.37*n+.138*Math.cos(i*91)+1.55
      const shirt=spectators[(i+n)%5]
      part(staticSet,heads,skin[i%3],x,y+.22,z,.11,.157,.113)
      part(staticSet,heads,black,x,y+.29,z,.122,.103,.122)
      part(staticSet,torso,shirt,x,y-.29,z,.204,.714,.279)
      part(staticSet,heads,shirt,x,y+.018,z,.18,.13,.25)
      part(staticSet,torso,skin[i%3],x,y+.119,z,.08,.164,.081)
      part(staticSet,torso,shirt,x-side*.136,y-.165,z-.237,.081,.48,.086).rotation.z=-side*.46
      part(staticSet,torso,skin[i%3],x-side*.236,y-.272,z-.218,.055,.224,.074).rotation.z=side*.31
      for(const k of [-1,1])part(staticSet,heads,black,x-side*.102,y+.255,z+k*.039,.012,.014,.011)
      if(i%3!==0)beam(white,x-side*.245,y-.18,z-.205,.055,.11,.063)
      const arm=new T.Group();arm.position.set(x,y,z+.198);scene.add(arm)
      part(arm,torso,shirt,0,.213,0,.082,.43,.085)
      part(arm,heads,skin[i%3],0,.46,0,.052,.074,.054)
      this.arms.push(arm)
    }
    consolidate(staticSet)
    this.fill=new T.HemisphereLight(0xe4efff,0x64404a,1.24)
    this.key=new T.DirectionalLight(0xffe9d0,2.85);this.key.position.set(-1,4,4)
    this.rim=new T.DirectionalLight(0x15dfff,4);this.rim.position.set(3,3,-4)
    this.spots=[-1,1].map(side=>{
      const spot=new T.PointLight(0x30edff,36,6);spot.position.set(side*2,1,-2)
      scene.add(spot);return spot
    })
    scene.add(this.fill,this.key,this.rim)
    this.shadow=part(scene,board,new T.MeshBasicMaterial({map:glow,color:0x000000,transparent:true,depthWrite:false}),0,.019,0,1.6,1.07)
    this.shadow.rotation.x=-pi/2
    this.sparks=new T.InstancedMesh(box,lit(0xffbc54,4),480)
    this.sparks.frustumCulled=false;scene.add(this.sparks)
    this.particle=new T.Object3D()
  }
  start(actors,onEvent){
    this.actors=actors;this.onEvent=onEvent;this.t=0;this.id=-1;this.skip=false
    for(const a of actors){this.scene.add(a.group);a.group.visible=false}
  }
  update(dt,renderer){
    this.t+=dt
    if(this.t>=beat*2||this.skip)return false
    const id=Math.floor(this.t/beat),s=this.t%beat,color=id?0xff3f14:0x1dd7ff
    if(this.id!==id){
      this.id=id;this.actors[1-id].group.visible=false;this.actors[id].group.visible=true
      this.screen.material=this.boards[id]
      this.accent.color.set(color).multiplyScalar(2.3);this.rim.color.set(color)
      this.cones.forEach((c,j)=>{c.material.color.set(j%3?color:0xffffff)})
      this.onEvent('walk',id)
    }
    if(s>=3.98&&s-dt<3.98)this.onEvent('pyro')
    const actor=this.actors[id],side=id?-1:1
    const progress=clamp((s-.32)/3.75)
    const dist=progress*5.93,z=-5.7+dist
    const walk=smooth((s-.28)/.38)*(1-smooth((s-3.62)/.53))
    const pose=smooth((s-3.84)/.62)*(1-smooth((s-5.46)/.56))
    const gait=dist*pi/.565
    const state={id,walk,gait,forward:1,side:0,fall:0,stun:0,dodge:0,guard:0,flash:0,
      x:.046*Math.sin(gait)*walk,z,yaw:side*(.094*Math.sin(s*1.7)+pose*.35),pose}
    actor.pose(state,this.t,dt,true)
    this.shadow.position.z=z
    this.spots.forEach(l=>{l.position.z=z-.76;l.color.set(color);l.intensity=18+10*pose})
    this.cones.forEach((c,i)=>{
      c.rotation.set(-.65-.24*Math.sin(3*s+i),0,Math.sin(s*1.79+i*.62)*.62,'ZXY')
      this.leds[i].material.color.set(i%3?color:0xffffff)
    })
    this.arms.forEach((a,i)=>{a.rotation.z=Math.sin(i*29+s*5)*.85;a.rotation.x=Math.cos(i+s*4)*.82})
    let count=0
    for(let i=0;i<480;i++){
      const station=i%4,sign=i%2?-1:1
      const age=s-(station<2?.24:3.97)-((i*229)%487)/487*.82
      if(age<0||age>1.25)continue
      const h=age*(4.4+2.97*Math.sin(i*94)-5.6*age)
      if(h<0)continue
      const m=this.particle
      m.position.set(sign*(1.83+age*Math.sin(i)*.89),h+.09,(station<2?-5.7:-.4)+age*Math.cos(i*71)*.79)
      m.scale.set(.011,.034+.063*Math.abs(Math.cos(i)),.011)
      m.rotation.z=.23*Math.sin(i*13+age*2)
      m.updateMatrix();this.sparks.setMatrixAt(count++,m.matrix)
    }
    this.sparks.count=count;this.sparks.instanceMatrix.needsUpdate=true
    const cam=this.camera,widen=Math.max(0,innerHeight/innerWidth-1)
    cam.aspect=innerWidth/innerHeight
    const open=smooth(s/1.73),close=smooth((s-3.28)/1.94)
    const rad=lerp(6.05,3.63,open)-close*.35+widen*.71
    const angle=side*(.36-.64*open+.76*close)
    cam.position.set(rad*Math.sin(angle),1.03+.42*Math.cos(s*1.15),z+rad*Math.cos(angle))
    cam.lookAt(0,1.65-.65*open+.19*close,z)
    cam.fov=48-5*open+Math.min(24,widen*12);cam.updateProjectionMatrix()
    renderer.render(this.scene,cam)
    return true
  }
}
