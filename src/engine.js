import * as T from 'three'
import {Actor} from './fighter.js'
import {Match,Series,clamp,lerp,dist} from './combat.js'
import {Circuit} from './circuit.js'
import {Walkout} from './walkout.js'
import {city,constrain} from './city.js'
import {panorama,paving,street,postProcess} from './materials.js'
const v=(...args)=>new T.Vector3(...args)
const random=(a,b)=>lerp(a,b,Math.random())
const palette=[
  [0xffc79b,0x96dafe,0xc7d8ea,0x88604b,0x443740],
  [0xffc69c,0x90c7ff,0x95b6fe,0x804167,0x142438],
  [0xffda96,0xfffff3,0xdfecff,0xad8056,0xe3ae7a]
]

export class Game{
  constructor(canvas,options,event){
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
    const r=this.renderer
    r.shadowMap.enabled=true
    r.shadowMap.type=T.PCFShadowMap
    r.toneMapping=T.ACESFilmicToneMapping
    this.options=options
    this.notify=event
    this.camera=new T.PerspectiveCamera(36,1,.08,100)
    this.scene=new T.Scene()
    this.scene.fog=new T.FogExp2(0x574230,.032)
    this.grit=new T.PointLight(0xff9229,0,6)
    this.sun=new T.DirectionalLight()
    this.sun.castShadow=true
    Object.assign(this.sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.1,far:32})
    this.sun.shadow.mapSize.set(1024,1024)
    this.sun.shadow.bias=-.0003
    this.sun.shadow.normalBias=.018
    this.sun.shadow.radius=3
    this.rim=new T.DirectionalLight()
    this.rim.position.set(3,3.3,-4)
    this.sky=new T.HemisphereLight()
    this.scene.add(this.rim,this.sun,this.sun.target,this.sky,this.grit)
    this.lights=[-4.15,4.15].map(x=>{
      const l=new T.PointLight(0xffac47,14,7)
      l.position.set(x,3,-4.39);this.scene.add(l);return l
    })
    this.at=new T.Vector3()
    this.low=false
    this.post=postProcess()
    this.objects=[]
  }
  async init(){
    const loader=new T.TextureLoader()
    const [people,places,detail]=await Promise.all(['/art/fighters.png','/art/locations.png','/art/surfaces.png'].map(name=>loader.loadAsync(name)))
    people.colorSpace=T.SRGBColorSpace;people.anisotropy=4
    this.actors=[new Actor(people,false),new Actor(people,true)]
    this.panos=[0,1,2].map(i=>panorama(places.image,i))
    this.town=city(this.panos,detail.image)
    this.road=street(paving())
    this.scene.add(this.road.base,this.road.mirror,this.town.world)
    this.contact=[]
    this.shadows=this.actors.map(a=>{
      this.scene.add(a.group)
      const shadow=new T.Mesh(new T.PlaneGeometry(1.24,1.69),new T.MeshBasicMaterial({
        color:0x0a0305,map:this.town.glowMap,transparent:true,depthWrite:false,opacity:.98
      }))
      shadow.rotation.x=-Math.PI/2
      a.limbs.forEach(limb=>{
        const o=shadow.clone()
        o.material=shadow.material.clone()
        o.scale.set(.42,.46,1)
        o.renderOrder=3
        this.scene.add(o);this.contact.push({limb,o,a})
      })
      shadow.renderOrder=2
      this.scene.add(shadow)
      return shadow
    })
    this.fx=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),350)
    this.fx.count=0;this.fx.frustumCulled=false;this.scene.add(this.fx)
    this.dummy=new T.Object3D()
    this.rain=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xdbe9ff,transparent:true,opacity:.28,depthWrite:false}))
    const data=new Float32Array(1500*6)
    for(let j=0;j<data.length;j+=6){
      data[j]=random(-10,10);data[j+1]=random(0,7);data[j+2]=random(-7,7)
    }
    this.rain.geometry.setAttribute('position',new T.BufferAttribute(data,3))
    this.rain.frustumCulled=false
    this.scene.add(this.rain)
    this.blast=new T.Sprite(new T.SpriteMaterial({map:this.town.glowMap,blending:T.AdditiveBlending,color:0xff8f2b,transparent:true,depthWrite:false}))
    this.scene.add(this.blast)
    this.ratio=1
    this.resize()
  }
  resize(){
    const w=innerWidth,h=innerHeight
    const quality=this.options.quality
    this.low=quality==='Low'||quality==='Auto'&&this.ratio<=.6
    const cap=quality==='High'?2400:this.low?1060:1680
    const ratio=quality==='Auto'?this.ratio:1
    const scale=Math.min(devicePixelRatio,cap/Math.max(w,h))*ratio
    this.renderer.setPixelRatio(scale)
    this.renderer.setSize(w,h,false)
    const samples=quality==='High'?4:0
    if(this.post.rt.samples!==samples){
      this.post.rt.dispose()
      this.post.rt.samples=samples
    }
    this.post.rt.setSize(Math.floor(w*scale),Math.floor(h*scale))
    this.camera.aspect=w/h
    this.camera.updateProjectionMatrix()
    this.road.mirror.visible=!this.low
    this.renderer.shadowMap.enabled=!this.low
  }
  setArena(i){
    this.arena=i
    this.town.world.position.x=(1-i)*24
    this.objects=this.town.breakables.filter(o=>o.arena===i)
    this.town.districts.forEach((d,j)=>{d.visible=this.match.free||Math.abs(i-j)<2})
    const [key,rim,sky,bounce,fog]=palette[i]
    this.sun.color.set(key)
    this.sun.intensity=[2.25,1.85,2.58][i]
    this.rim.color.set(rim);this.rim.intensity=[2.75,2.2,2.1][i]
    this.sky.color.set(sky);this.sky.groundColor.set(bounce)
    this.sky.intensity=[1.48,1.45,1.5][i]
    this.scene.background=new T.Color([0x476079,0x0b2543,0x9bb8cf][i])
    this.scene.environment=this.panos[i].probe
    this.scene.environmentIntensity=[.55,1.05,.38][i]
    this.scene.fog.color.set(fog)
    this.renderer.toneMappingExposure=[1.04,1.12,1][i]
    this.wet=[.56,.78,.04][i]
    this.notify('location',i)
  }
  start(arena,free,racing=false){
    this.racing=racing
    this.entering=false
    this.ratio=1;this.slow=0;this.fpsTime=0
    if(racing){
      this.arena=arena
      this.circuit??=new Circuit(this.panos,this.town.glowMap)
      this.match=this.circuit.start(arena,this.options,this.notify)
      this.renderer.toneMappingExposure=1.03
      this.resize()
      return
    }
    this.series=new Series(this.options.rounds)
    this.nextRound(arena,free)
    if(!free&&this.options.entrances!==false){
      this.walkout??=new Walkout(this.town.glowMap)
      this.walkout.start(this.actors,this.notify)
      this.entering=true
    }
  }
  skipIntro(){
    if(this.racing)this.match.skip()
    else if(this.entering)this.walkout.skip=true
  }
  nextRound(arena=this.arena,free=false){
    this.match=new Match({free,difficulty:this.options.difficulty,health:free?100:190,seconds:free?90:120,onEvent:(...args)=>this.event(...args)})
    this.setArena(arena)
    for(const b of this.town.breakables){b.broken=false;b.obj.visible=true}
    this.parts=[]
    this.actors.forEach((a,i)=>{
      this.scene.add(a.group)
      a.group.visible=this.shadows[i].visible=!i||!free
    })
    this.yaw=0;this.orbit=0;this.pitch=0
    this.flash=0;this.force=0;this.shake=0;this.angle=0;this.slow=0;this.fpsTime=0
    this.distance=4.4
    this.at.set(0,.98,0)
    this.resize()
  }
  event(type,p,t){
    if(type==='hit'||type==='block'){
      const heavy=p.attack==='fury'||p.attack==='kick'
      const block=type==='block'
      const x=t.x-Math.sin(p.yaw)*.19,z=t.z-Math.cos(p.yaw)*.19
      const y=p.attack==='kick'?1.19:1.52
      this.burst(x,y,z,block?'guard':heavy?'heavy':'hit')
      this.shake=block?.025:heavy?.085:.054
      this.force=block?.18:heavy?1:.48
      if(p.attack==='fury'){
        const near=[...this.objects].filter(b=>!b.broken&&b.kind).sort((a,b)=>dist(t,a)-dist(t,b))[0]
        if(near&&dist(t,near)<6)this.destroy(near)
      }
    }
    if(type==='strike'){
      for(const b of this.objects)if(!b.broken){
        const facing=(b.x-p.x)*Math.sin(p.yaw)+(b.z-p.z)*Math.cos(p.yaw)
        if(facing>-.25&&dist(p,b)<(p.attack==='kick'?1.84:1.42))this.destroy(b)
      }
    }
    this.notify(type,p,t)
  }
  destroy(obj){
    obj.broken=true;obj.obj.visible=false
    this.burst(obj.x,.55,obj.z,obj.kind?'boom':'wood')
    this.shake=obj.kind?.16:.06
    this.notify(obj.kind?'boom':'smash')
    if(this.match.free)this.match.hero.power=clamp(this.match.hero.power+25,0,100)
  }
  burst(x,y,z,type){
    const boom=type==='boom',wood=type==='wood'
    this.grit.position.set(x,y,z+.24)
    this.blast.position.copy(this.grit.position).lerp(this.camera.position,.086)
    this.flash=boom?1:type==='heavy'?.51:.27
    this.blast.material.color.set(type==='guard'?0x9ceeff:0xff9c44)
    const count=boom?128:wood?31:type==='heavy'?44:18
    for(let i=0;i<count;i++){
      const debris=wood||boom&&i%4===0
      const speed=random(.46,boom?7:4)
      const color=debris?(wood?0x9a6435:0x302723):type==='guard'?0xa0ecff:i%2?0xff962c:0xffebb4
      const life=debris?random(.53,1.25):random(.1,boom?.87:.39)
      this.parts.push({x,y,z,vx:random(-speed,speed),vy:random(-.7,speed*1.3),vz:random(-speed,speed),
        life,total:life,size:debris?random(.035,.15):random(.006,.018),color:new T.Color(color).multiplyScalar(debris?1:2.4)})
    }
  }
  visuals(dt){
    const sim=this.match,i=this.arena
    const change=.5+.5*Math.sin(sim.time*.16+.4)
    const target=this.options.weather==='Clear'?0:this.options.weather==='Rain'?1:[.52,.95,.13][i]*change
    this.wet=lerp(this.wet,target,Math.min(1,dt*2))
    this.road.mirror.material.uniforms.wet.value=(i===2?.135:.30)+this.wet*.54
    this.scene.fog.density=.023+this.wet*.025
    const storm=this.rain.geometry,arr=storm.attributes.position.array
    const count=Math.floor(1500*Math.max(0,this.wet-.08))
    storm.setDrawRange(0,2*count)
    this.rain.visible=count>0
    for(let k=0;k<count*6;k+=6){
      arr[k]+=.62*dt;arr[k+1]-=dt*(7.8+k%5)
      if(arr[k+1]<0){arr[k+1]+=7;arr[k]=random(-10,10)+sim.hero.x*.42}
      arr[k+3]=arr[k]-.011;arr[k+4]=arr[k+1]+.104;arr[k+5]=arr[k+2]
    }
    storm.attributes.position.needsUpdate=true
    this.flash*=Math.exp(-dt*9)
    this.grit.intensity=this.flash*16
    this.blast.scale.setScalar(this.flash*5.3)
    this.blast.visible=this.flash>.025
    const m=this.dummy
    this.parts=this.parts.filter(p=>(p.life-=dt)>0).slice(-350)
    this.fx.count=this.parts.length
    this.parts.forEach((p,k)=>{
      p.x+=dt*p.vx;p.y+=dt*p.vy;p.z+=dt*p.vz;p.vy-=dt*9.8
      if(p.y<.03){p.y=.035;p.vy*=-.42}
      const s=p.size*Math.min(1,3*p.life/p.total)
      m.position.set(p.x,p.y,p.z)
      m.scale.set(s,s*.63,s*3.2)
      m.lookAt(p.x+p.vx,p.y+p.vy,p.z+p.vz)
      m.updateMatrix()
      this.fx.setMatrixAt(k,m.matrix);this.fx.setColorAt(k,p.color)
    })
    this.fx.instanceMatrix.needsUpdate=true
    if(this.fx.instanceColor)this.fx.instanceColor.needsUpdate=true
    this.shake*=Math.exp(-dt*12)
    this.force*=Math.exp(-dt*7)
  }
  moveCamera(dt){
    const game=this.match,h=game.hero,e=game.foe,cam=this.camera
    const motion=this.options.motion
    let x=h.x,y=.99,z=h.z,arm=3.34,ang=this.orbit,up=.87+this.pitch
    if(!game.free){
      const separation=dist(h,e)
      x=(h.x+e.x)/2;z=(h.z+e.z)/2
      const intro=motion?clamp((game.ready-.22)/1.4)**2:0
      const finish=motion&&game.done?clamp(game.ending*.95):0
      let delta=Math.atan2(h.z-e.z,e.x-h.x)-this.yaw
      this.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*7.8)
      ang=this.yaw+intro*.53+.24*finish+(motion?.045*Math.sin(game.time*.85)+this.force*.12:0)
      if(!game.ready&&motion)ang+=clamp(Math.abs(z)-1.4)*.12
      arm=Math.max(4.32,(separation+1.49)/(.612*cam.aspect))
      arm=Math.min(arm,Math.max(4.35,separation*.66))
      arm+=.04*intro-(motion?.29*this.force:0)
      if(separation>4.45)up+=(separation-4.45)*.64
      up+=-.65*intro-.55-.30*finish
      if(game.done)y-=.25*finish
    }else this.yaw=this.orbit
    const f=1-Math.exp(-dt*9.8)
    this.angle=ang
    this.distance=lerp(this.distance,arm,f)
    this.at.lerp(v(x,y,z),f)
    if(game.free&&dist(this.at,h)>4)this.at.set(h.x,1,h.z)
    const R=Math.max(this.distance,.2)
    const pos=v(this.at.x+Math.sin(ang)*R,this.at.y+up,this.at.z+Math.cos(ang)*R)
    if(pos.z>4.53||pos.z<-4.48){
      const k=clamp(((pos.z>0?4.53:-4.48)-this.at.z)/(pos.z-this.at.z))
      pos.lerp(this.at,1-k)
      pos.y+=Math.sqrt(1-k*k)*R*.96
    }
    const jitter=motion?this.shake:0
    cam.position.set(pos.x+random(-jitter,jitter),pos.y+random(-jitter,jitter),pos.z)
    cam.lookAt(this.at)
    const wanted=game.free?55:Math.max(36,Math.min(112,2*Math.atan((dist(h,e)+1.26)/(2*R*cam.aspect))*180/Math.PI))
    cam.fov=game.time<.1?wanted:lerp(cam.fov,wanted,Math.min(1,dt*9))
    cam.updateProjectionMatrix()
    this.sun.target.position.set(x,0,z)
    this.sun.position.set(x-3.4,6.8,z+4.3)
    cam.updateMatrixWorld()
    for(let i=0;i<this.lights.length;i++){
      this.post.u.lamps.value[i].copy(this.lights[i].position).applyMatrix4(cam.matrixWorldInverse)
    }
    this.post.u.frustum.value.set(Math.tan(cam.fov*Math.PI/360)*cam.aspect,Math.tan(cam.fov*Math.PI/360))
    this.post.u.mist.value=.021+.042*this.wet
    this.post.u.focus.value=cam.position.distanceTo(this.at)
    this.post.u.blur.value=motion?this.force*.034:0
    this.post.u.grain.value=game.time
  }
  frame(dt,input){
    const game=this.match
    if(this.options.quality==='Auto'&&this.ratio>.6){
      this.fpsTime+=dt
      if(this.fpsTime>1.6&&dt>.038)this.slow+=dt
      if(this.slow>1){this.ratio-=.22;this.slow=0;this.resize()}
    }
    if(this.racing){
      this.circuit.frame(dt,input,this.renderer)
      return
    }
    if(this.entering){
      if(this.walkout.update(dt,this.renderer))return
      this.entering=false
      for(const actor of this.actors)this.scene.add(actor.group)
      this.actors.forEach(a=>{a.group.visible=true})
    }
    const steps=Math.ceil(dt*110)||1
    const sin=Math.sin(this.yaw),cos=Math.cos(this.yaw)
    const move={x:input.x*cos+input.z*sin,z:-input.x*sin+input.z*cos,guard:input.guard,run:input.run}
    for(let s=0;s<steps;s++){
      game.step(dt/steps,move)
      const h=game.hero
      if(game.free){
        if(h.x>12&&this.arena<2){h.x-=24;this.at.x-=24;this.setArena(this.arena+1)}
        if(h.x< -12&&this.arena>0){h.x+=24;this.at.x+=24;this.setArena(this.arena-1)}
        h.x=clamp(h.x,-11.99,11.99)
      }
      for(const p of game.people){
        if(game.free&&p.id||game.done)continue
        constrain(p,this.objects,b=>this.destroy(b))
        const dx=p.x-(this.arena===1?-5.55:5.7),dz=p.z+3.6
        const rot=this.arena===1?.43:Math.PI-.49, cs=Math.cos(rot), sn=Math.sin(rot)
        const ax=dx*cs-dz*sn,az=dx*sn+dz*cs
        if(Math.abs(ax)<1.6&&Math.abs(az)<.97){
          const xo=1.6-Math.abs(ax),zo=.97-Math.abs(az)
          if(xo<zo){p.x+=Math.sign(ax)*xo*cs;p.z-=Math.sign(ax)*xo*sn}
          else {p.x+=Math.sign(az)*zo*sn;p.z+=Math.sign(az)*zo*cs}
          p.z=Math.max(p.z,game.free?-4:-3)
        }
      }
    }
    game.people.forEach((p,i)=>{
      if(game.free&&i)return
      this.actors[i].pose(p,game.time,dt,game.free,game.free?1.45:dist(game.hero,game.foe))
      const shadow=this.shadows[i]
      shadow.position.set(p.x,.009,p.z)
      shadow.rotation.z=p.yaw
    })
    for(const {limb,o,a} of this.contact){
      o.visible=a.group.visible
      limb.sole.getWorldPosition(o.position)
      o.material.opacity=clamp(1-o.position.y*4)
      o.position.y=.012
      o.rotation.z=a.group.rotation.y
    }
    this.moveCamera(dt)
    this.visuals(dt)
    const r=this.renderer
    if(this.low||!r.extensions.has('EXT_color_buffer_float')){
      r.render(this.scene,this.camera)
    }else{
      const {rt,scene,camera}=this.post
      r.setRenderTarget(rt)
      r.render(this.scene,this.camera)
      r.setRenderTarget(null)
      r.render(scene,camera)
    }
  }
}
