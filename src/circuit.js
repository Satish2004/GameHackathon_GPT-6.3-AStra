import * as T from 'three'
import {Race,course,introSeconds} from './race.js'
import {makeTrack,makeSky} from './track.js'
import {vehicle} from './motors.js'
import {clamp,lerp} from './combat.js'

const ease=t=>clamp(t)**2*(3-2*clamp(t))
const vec=(...v)=>new T.Vector3(...v)
function point(s,lane,height){
  const p=course.sample(s,lane)
  return vec(p.x,p.y+height,p.z)
}

// Follow distance along the track exactly. Filtering world positions would
// leave the car behind the camera on sudden stops or add lag through bends.
export class ChaseView{
  constructor(lane){
    this.lane=lane
    this.near=0
  }
  update(car,dt,portrait,mode){
    const follow=1-Math.exp(-dt*11)
    this.lane=lerp(this.lane,clamp(car.lane,-6.46,6.46),follow)
    this.near=lerp(this.near,mode,follow)
    const distance=lerp(8.55,6.85,this.near)+Math.min(2,portrait*1.3)
    const height=lerp(3.35,2.1,this.near)+portrait*.67
    return {
      pos:point(car.s-distance,this.lane,height),
      aim:point(car.s+15,this.lane*.92,.12),
      fov:62+Math.min(25,portrait*14)
    }
  }
}

export class Circuit{
  constructor(panos,glow){
    this.scene=new T.Scene()
    this.camera=new T.PerspectiveCamera(59,1,.065,950)
    this.scene.fog=new T.FogExp2(0xb49182,.0063)
    this.track=makeTrack(this.scene,glow)
    this.panos=panos
    this.skies=[]
    this.sun=new T.DirectionalLight()
    this.fill=new T.HemisphereLight()
    this.rim=new T.DirectionalLight(0x9be9ff,2.45)
    this.scene.add(this.sun,this.fill,this.rim)
    this.vehicles=[0,1].map(i=>{
      const car=vehicle(i,glow)
      this.scene.add(car.group)
      const light=new T.PointLight(0xff1404,1,4)
      const front=new T.PointLight(0xc1eaff,12,8)
      car.group.add(light,front)
      front.position.set(0,.56,-3.2);light.position.set(0,.39,2.63)
      return {...car,light,front}
    })
    this.rivalMarker=new T.Vector3()
    this.rain=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xe5efff,transparent:true,depthWrite:false,opacity:.19}))
    this.rain.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3600),3))
    this.rain.frustumCulled=false
    this.scene.add(this.rain)
  }
  start(arena,options,onEvent){
    this.sim=new Race({...options,arena,onEvent})
    const sim=this.sim
    this.scene.remove(...this.skies.filter(Boolean))
    this.sky=this.skies[arena]??=makeSky(this.panos[arena].picture,arena)
    this.scene.add(this.sky)
    this.scene.environment=this.panos[arena].probe
    this.scene.environmentIntensity=arena===1?1.45:.8
    this.scene.fog.color.set([0xb89280,0x193751,0xa9c3d8][arena])
    this.scene.fog.density=.0049+.0013*sim.wet
    this.scene.background=new T.Color([0x3c6085,0x0e2034,0x639ed2][arena])
    this.sun.color.set([0xffd8ab,0xaccfff,0xffedcf][arena]);this.sun.intensity=[3.1,1.6,3.35][arena]
    this.fill.color.set([0xc5dffb,0x8ebdea,0xd1ebff][arena])
    this.fill.groundColor.set(0x977358);this.fill.intensity=1.75
    this.sun.position.set(-7,9,-2);this.rim.position.set(4,3,5)
    this.track.road.roughness=.84-sim.wet*.56
    this.track.patch.opacity=.07+sim.wet*.33
    this.cameraMode=0
    this.chase=new ChaseView(sim.hero.lane)
    return sim
  }
  updateCar(p,t,coast){
    const {group,animate,light,front}=this.vehicles[p.id]
    const a=course.sample(p.s+coast,p.lane)
    const yaw=Math.atan2(p.side,Math.max(14,p.speed))*.6+p.steer*.038
    group.position.set(a.x,a.y+.02,a.z)
    group.rotation.set(Math.atan(a.slope),a.yaw-yaw,Math.atan(a.bank),'YXZ')
    animate(coast?{...p,spin:p.spin-coast/.347,boost:false,brake:true}:p,t)
    light.color.set(p.boost?0x00caff:0xff1807)
    light.intensity=p.boost?6:p.brake?3.4:.51
    front.intensity=6+this.sim.wet*12
  }
  frame(dt,input,renderer){
    const r=this.sim,cam=this.camera,h=r.hero
    const steps=Math.max(1,Math.ceil(dt*100))
    for(let j=0;j<steps;j++)r.step(dt/steps,input)
    const t=r.intro+3-r.countdown+r.time+r.ending
    // Roll the cars past the line in slow motion, preserving the official times.
    const coast=p=>r.done?p.speed*.23*(1-Math.exp(-r.ending*.85)):0
    for(const p of r.people)this.updateCar(p,t,coast(p))
    const ratio=clamp(h.speed/69)
    cam.aspect=innerWidth/innerHeight
    const portrait=Math.max(0,1/cam.aspect-.88)
    let pos,aim,fov
    if(r.entering){
      // Crane over the grid, a separate tracking shot for each driver,
      // then a dolly past the exhausts into the player's camera.
      const k=r.intro
      if(k<2){
        const u=ease(k/2)
        pos=point(24-u*13,-10+u*6,12.8-u*9)
        aim=point(0,0,.65)
        fov=42
      }else if(k<4.4){
        const u=ease((k-2)/2.4)
        pos=point(5.51-3.2*u,-5.46-1.5*u,.56+u*.56)
        aim=point(.26,-2.17,.63)
        fov=42-6*u
      }else if(k<6.65){
        const u=ease((k-4.4)/2.25)
        pos=point(-4.14-u*1.67,5.69-u*2.61,.75+u*.42)
        aim=point(-.67,2.25,.62)
        fov=44
      }else{
        const u=ease((k-6.65)/(introSeconds-6.65))
        const chase=this.chase.update(h,dt,portrait,this.cameraMode)
        pos=point(-4.91,.63,1.07).lerp(chase.pos,u)
        aim=point(-.61,-.21,.81).lerp(chase.aim,u)
        fov=lerp(49+Math.min(48,portrait*35),chase.fov,u)
      }
      if(k<6.65)fov+=Math.min(48,portrait*35)
    }else if(r.done){
      const u=ease(r.ending/2.5),p=r.winner==='Akhil'?r.foe:h
      const s=p.s+coast(p)
      pos=point(s-5.6+u*10.7,p.lane+Math.sin(u*Math.PI)*4.26*(p.lane>0?-1:1),1.48+1.17*(1-u))
      aim=point(s,p.lane,.68);fov=54+Math.min(40,portrait*20)
    }else{
      const chase=this.chase.update(h,dt,portrait,this.cameraMode)
      pos=chase.pos;aim=chase.aim;fov=chase.fov
    }
    cam.position.copy(pos);cam.lookAt(aim)
    cam.fov=fov
    cam.updateProjectionMatrix()
    this.sky.position.copy(cam.position);this.sky.position.y+=5
    const drops=this.rain.geometry.attributes.position
    const count=Math.round(600*clamp((r.wet-.53)*2))
    this.rain.visible=count>0
    if(count){
      const a=course.sample(h.s)
      this.rain.geometry.setDrawRange(0,count*2)
      for(let i=0;i<count;i++){
        const x=cam.position.x+Math.sin(i*731)*12,y=cam.position.y+5-(t*14+i*6.34)%9,z=cam.position.z+Math.cos(i*193)*12
        drops.setXYZ(i*2,x,y,z);drops.setXYZ(i*2+1,x+ratio*a.tx*.46,y+.17,z+ratio*a.tz*.46)
      }
      drops.needsUpdate=true
    }
    renderer.render(this.scene,cam)
    this.rivalMarker.copy(this.vehicles[1].group.position)
    this.rivalMarker.y+=1.7
    this.rivalMarker.project(cam)
  }
}
