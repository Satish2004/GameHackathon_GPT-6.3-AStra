// Distances in metres. Attack windows and recovery use simulation time.
export const moves = {
  jab:   {duration:.38, hit:.155, damage:9, reach:1.16, step:.28, push:.16, stun:.245},
  cross: {duration:.44, hit:.183, damage:12,reach:1.23, step:.36, push:.30, stun:.305},
  kick:  {duration:.69, hit:.32, damage:18,reach:1.52, step:.26, push:.86, stun:.40},
  fury:  {duration:.92, hit:.44, damage:34,reach:1.62, step:1.65, push:2.45, stun:.74}
}
export const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x))
export const lerp=(a,b,t)=>a+(b-a)*t
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const fighter=(id,x)=>({
  id,x,z:0,yaw:id?-Math.PI/2:Math.PI/2, hp:100,power:0,attack:null,age:0,stun:0,
  walk:0,gait:0,forward:0,side:0,guard:0,block:false,dodge:0,evadeCD:0,
  dx:0,dz:0,kx:0,kz:0,flash:0,combo:0,comboTime:0,lastJab:0,fall:0
})

export class Series{
  constructor(rounds=5){
    this.rounds=Number(rounds)
    this.round=1
    this.wins=[0,0]
    this.winner=null
  }
  record(match){
    if(this.winner||!match.done||this.last===match)return
    this.last=match
    if(match.winner!=='Draw')this.wins[Number(match.winner==='Akhil')]++
    const [a,b]=this.wins
    if(this.round>=this.rounds||Math.max(a,b)>this.rounds/2){
      this.winner=a===b?'Draw':a>b?'Satish':'Akhil'
    }else this.round++
  }
}
export class Match {
  constructor({free=false,difficulty='Normal',onEvent=()=>{},random=Math.random,health=100,seconds=90}={}){
    this.free=free
    this.level=['Easy','Normal','Hard'].indexOf(difficulty)
    this.hero=fighter(0,free?0:-1.29)
    this.foe=fighter(1,1.29)
    this.people=[this.hero,this.foe]
    this.health=health
    this.hero.hp=this.foe.hp=health
    this.remaining=seconds
    this.time=0
    this.ready=free?0:1.62
    this.wait=.95
    this.aiBlock=0
    this.freeze=0
    this.random=random
    this.onEvent=onEvent
    this.queue={}
    if(free)this.hero.yaw=Math.PI
  }
  command(key){
    if(!this.done && this.ready<.45)this.queue={key,life:.245}
  }
  start(p,name) {
    if(p.attack||p.stun>0||p.dodge>0)return false
    if(name==='fury'){
      if(p.power<100)return false
      p.power=0
    }
    if(name==='jab'&&p.lastJab>0)name='cross'
    p.lastJab=name==='jab'?.83:0
    p.attack=name
    p.age=0
    p.block=false
    p.struck=false
    this.onEvent('swing',p,name)
    return true
  }
  impact(p,t){
    const move=moves[p.attack]
    const heavy=p.attack==='kick'||p.attack==='fury'
    const fury=p.attack==='fury'
    const blocked=t.block&&!fury
    const amount=Math.round(move.damage*(blocked?.13:1)*(p.id?[.62,.85,1.05][this.level]:1))
    t.hp=Math.max(0,t.hp-amount)
    if(!blocked){
      if(t.attack!=='fury'||t.hp===0){t.attack=null;t.stun=move.stun}
      p.combo=p.comboTime>0?p.combo+1:1
      p.comboTime=1.05
      t.comboTime=0
      t.flash=.12
    }
    const force=move.push*(blocked?1.6:8)
    t.kx=Math.sin(p.yaw)*force
    t.kz=Math.cos(p.yaw)*force
    if(!fury)p.power=clamp(p.power+(blocked?6:20),0,100)
    t.power=clamp(t.power+(blocked?11:14),0,100)
    this.freeze=blocked?.028:fury?.15:heavy?.085:.052
    this.onEvent(blocked?'block':'hit',p,t)
  }
  ai(dt){
    const a=this.foe,b=this.hero,d=dist(a,b)
    const r=this.random,level=this.level
    this.wait-=dt
    this.aiBlock-=dt
    if(a.stun>0||a.attack)return [0,0]
    if(b.attack&&!b.struck&&b.age<.11&&d<1.7&&this.responded!==b.attack){
      this.responded=b.attack
      if(r()<[.06,.22,.41][level])this.aiBlock=.48
    }
    if(!b.attack)this.responded=null
    if(this.aiBlock>0){a.block=true;return [0,0]}
    a.block=false
    if(d<1.42&&this.wait<=0){
      const type=a.power===100&&r()<.65?'fury':d>1.14||r()<.36?'kick':'jab'
      this.start(a,type)
      this.wait=moves[a.attack].duration+[.88,.50,.16][level]+r()*.46
      return [0,0]
    }
    const speed=d>1.14?[.88,1.14,1.52][level]:d<.91?-.56:0
    const s=Math.sin(this.time*2.2)*.31
    return [Math.sin(a.yaw)*speed+Math.cos(a.yaw)*s,Math.cos(a.yaw)*speed-Math.sin(a.yaw)*s]
  }
  step(dt,input){
    if(this.freeze>0){this.freeze-=dt;return}
    this.time+=dt
    if(this.done){
      this.ending+=dt
      for(const p of this.people){
        if(p.hp<=0)p.fall=Math.min(1,p.fall+dt*1.62)
        else if(p.attack){p.age+=dt;if(p.age>=moves[p.attack].duration)p.attack=null}
        p.flash=Math.max(0,p.flash-dt)
        p.guard*=Math.exp(-dt*6)
        p.walk*=Math.exp(-dt*6)
        p.x+=p.kx*dt;p.z+=p.kz*dt
        p.kx*=Math.exp(-dt*11);p.kz*=Math.exp(-dt*11)
      }
      return
    }
    if(this.ready>0){this.ready=Math.max(0,this.ready-dt);return}
    if(!this.free)this.remaining=Math.max(0,this.remaining-dt)
    const h=this.hero,e=this.foe, people=this.free?[h]:this.people
    for(const p of people){
      for(const key of ['stun','dodge','evadeCD','flash','comboTime','lastJab'])p[key]=Math.max(0,p[key]-dt)
      if(!this.free&&(!p.attack||p.age<.08)&&!p.dodge){
        const t=p===h?e:h
        const y=Math.atan2(t.x-p.x,t.z-p.z)-p.yaw
        p.yaw+=Math.atan2(Math.sin(y),Math.cos(y))*Math.min(1,dt*20)
      }
    }
    const {x=0,z=0,guard=false,run=false}=input
    const speed=this.free?(run?5.6:3):guard?.78:2.3
    if(this.free&&(x||z)&&!h.attack){
      const y=Math.atan2(x,z)-h.yaw
      h.yaw+=Math.atan2(Math.sin(y),Math.cos(y))*Math.min(1,dt*14)
    }
    h.block=guard&&!h.attack&&!h.stun&&!h.dodge
    if(this.queue.life>0){
      this.queue.life-=dt
      const key=this.queue.key
      if(key==='dodge'){
        if(!h.evadeCD&&!h.attack&&!h.stun){
          h.dodge=.34;h.evadeCD=.82
          h.dx=x||z?x:-Math.sin(h.yaw)
          h.dz=x||z?z:-Math.cos(h.yaw)
          h.block=false
          this.queue={}
          this.onEvent('swing',h,'dodge')
        }
      }else if(this.start(h,key))this.queue={}
    }
    const enemyMotion=this.free?[0,0]:this.ai(dt)
    for(const p of people){
      const t=p===h?e:h
      let [vx,vz]=p===h?[x*speed,z*speed]:enemyMotion
      if(p.stun||p.attack)vx=vz=0
      if(p.dodge){vx=p.dx*4.25;vz=p.dz*4.25}
      const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw)
      const stride=Math.hypot(vx,vz),blend=1-Math.exp(-dt*15)
      p.forward=lerp(p.forward,(vx*sn+vz*cs)/Math.max(.001,stride),blend)
      p.side=lerp(p.side,(vx*cs-vz*sn)/Math.max(.001,stride),blend)
      p.walk=lerp(p.walk,clamp(stride*.7),blend)
      p.gait+=dt*(3+stride*3.6)
      p.guard=lerp(p.guard,p.block?1:0,blend)
      if(p.attack){
        const m=moves[p.attack]
        p.age+=dt
        if(p.age<m.hit&&(this.free||dist(p,t)>.88)){
          const v=m.step/m.hit
          vx+=sn*v;vz+=cs*v
        }
        if(p.age>=m.hit&&!p.struck){
          p.struck=true
          this.onEvent('strike',p)
          if(!this.free&&dist(p,t)<=m.reach&&t.dodge<.065&&(t.x-p.x)*sn+(t.z-p.z)*cs>.16)this.impact(p,t)
        }
        if(p.age>=m.duration)p.attack=null
      }
      p.x+=dt*(p.kx+vx);p.z+=dt*(p.kz+vz)
      p.kx*=Math.exp(-dt*8);p.kz*=Math.exp(-dt*8)
    }
    if(this.free)return
    const d=dist(h,e)||.001
    if(d<.895){
      const k=(.895-d)*.5/d,ox=(h.x-e.x)*k,oz=(h.z-e.z)*k
      h.x+=ox;h.z+=oz;e.x-=ox;e.z-=oz
    }
    for(const p of people){
      p.x=clamp(p.x,-7.6,7.6);p.z=clamp(p.z,-3,3)
    }
    if(!h.hp||!e.hp||!this.remaining){
      this.done=true;this.ending=0
      this.winner=h.hp>e.hp?'Satish':e.hp>h.hp?'Akhil':'Draw'
      this.onEvent('finish')
    }
  }
}
