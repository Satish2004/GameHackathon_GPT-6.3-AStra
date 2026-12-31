import {CatmullRomCurve3,Vector3} from 'three'
import {clamp,lerp} from './combat.js'

// Metres, seconds and radians. One arc-length table is shared by the road
// mesh, suspension, steering, split timing and route map.
export const halfRoad=8
export const districtNames=['Marine Drive','Ghadi Chowk','Naya Raipur']
const path=[
  [0,0],[0,230],[80,365],[248,414],[424,565],[647,546],
  [766,432],[743,298],[576,207],[462,72],[537,-49],
  [718,-97],[746,-231],[593,-336],[347,-315],[189,-215],[42,-157]
]
export function makeCourse(){
  const curve=new CatmullRomCurve3(path.map(([x,y])=>new Vector3(x,0,-y)),true)
  curve.arcLengthDivisions=6000
  const length=curve.getLength(),count=Math.round(length/2),step=length/count
  const nodes=curve.getSpacedPoints(count).slice(0,count)
  function at(i){return nodes[(i%count+count)%count]}
  nodes.forEach((p,i)=>{
    const a=at(i-1),b=at(i+1),d=Math.hypot(b.x-a.x,b.z-a.z)
    p.s=i*step
    p.tx=(b.x-a.x)/d;p.tz=(b.z-a.z)/d
    const phi=i/count*Math.PI*2
    p.y=4.8*Math.sin(phi*3)+2.6*Math.sin(phi*7-.9)+1.3*Math.cos(phi*10)
  })
  nodes.forEach((p,i)=>{
    const a=at(i-4),b=at(i+4)
    p.bend=(-(b.tx-a.tx)*p.tz+(b.tz-a.tz)*p.tx)/(8*step)
    p.slope=(b.y-a.y)/(8*step)
    p.bank=clamp(-p.bend*5,-.058,.058)
  })
  function sample(s,offset=0){
    const k=s/step,n=Math.floor(k),f=k-n,a=at(n),b=at(n+1)
    const read=key=>lerp(a[key],b[key],f)
    const tx=read('tx'),tz=read('tz'),bank=read('bank')
    return {x:read('x')-tz*offset,y:read('y')+offset*bank,z:read('z')+tx*offset,
      tx,tz,yaw:Math.atan2(-tx,-tz),bank,slope:read('slope'),bend:read('bend')}
  }
  return {length,nodes,sample,step}
}
export const course=makeCourse()
export const toClock=seconds=>{
  const ms=Math.round(seconds*1000)
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}
const driver=(id,lane)=>({
  id,s:0,lane,speed:0,side:0,steer:0,boost:false,tank:1,brake:false,shunt:0,
  drift:0,accel:0,spin:0,lapTimes:[],lastLine:0,gear:1,rpm:1000
})
export const introSeconds=8
export class Race{
  constructor({difficulty='Normal',laps=3,weather='Dynamic',arena=0,onEvent=()=>{}}={}){
    this.level=['Easy','Normal','Hard'].indexOf(difficulty)
    this.laps=Number(laps)
    this.length=course.length*this.laps
    this.wet=weather==='Rain'?1:weather==='Clear'?0:[.35,.8,.12][arena]
    this.hero=driver(0,-2.25);this.foe=driver(1,2.25)
    this.people=[this.hero,this.foe]
    this.intro=0;this.countdown=3;this.time=0;this.ending=0
    this.done=false;this.onEvent=onEvent;this.best=Infinity
    this.hitDelay=0;this.banner='';this.until=0
  }
  get entering(){return this.intro<introSeconds}
  skip(){this.intro=introSeconds}
  bannerFor(message,delay=1.4){this.banner=message;this.until=this.time+delay}
  // Akhil looks ahead for braking points and tracks a line through the apex.
  cpu(){
    const a=this.foe,h=this.hero,lv=this.level
    const gap=clamp((h.s-a.s)/130,-1,1)
    let limit=[46,53,60][lv]+gap*3,turn=0
    for(let i=0;i<=140;i+=14){
      const k=course.sample(a.s+i).bend
      if(i===42)turn=k
      const corner=Math.sqrt(([9,13.3,16][lv]-this.wet*1.6)/Math.max(.0001,Math.abs(k)))
      limit=Math.min(limit,Math.sqrt(corner*corner+i*17))
    }
    const boost=a.tank>(a.boost?.04:.64)&&limit>50&&Math.abs(turn)<.0028&&a.speed>29
    if(boost)limit+=11
    const ahead=h.s-a.s
    let lane=clamp(turn*360,-3.5,3.5)+.53*Math.sin(a.s/58)
    if(ahead>-5&&ahead<32&&Math.abs(lane-h.lane)<2.6)lane=h.lane+(h.lane>=0?-3:3)
    const k=course.sample(a.s).bend
    const steer=((clamp(lane,-5,5)-a.lane)*5-a.side*2.6+cornerLoad(a,k,this.wet))/22
    return {steer:clamp(steer,-1,1),gas:a.speed<limit,brake:a.speed>limit+1.4,boost}
  }
  drive(p,dt,input){
    const here=course.sample(p.s)
    const before=p.speed
    // Ease into key/touch steering at speed and settle promptly on release.
    const stability=p.id?0:clamp((p.speed-30)/30)
    const response=9+stability*(input.steer?-2:3)
    p.steer=lerp(p.steer,input.steer||0,1-Math.exp(-dt*response))
    p.brake=!!input.brake
    const turbo=!!input.boost&&input.gas&&!p.brake&&p.speed>11&&p.tank>(p.boost?.001:.095)
    if(turbo&&!p.boost&&!p.id)this.onEvent('nitro')
    p.boost=turbo
    const draft=this.people[1-p.id],gap=draft.s-p.s
    const slip=gap>4.7&&gap<26&&Math.abs(p.lane-draft.lane)<1.9
    const accel=(input.gas&&!p.brake?10.5-.068*p.speed:0)+(turbo?9:0)
    const drag=.68+.00147*p.speed*p.speed*(slip?.62:1)+here.slope*9.81
    const brake=p.brake?16-this.wet*3:0
    p.speed=clamp(p.speed+(accel-drag-brake)*dt,0,78)
    const load=cornerLoad(p,here.bend,this.wet)
    const grip=1-this.wet*.12,ratio=clamp(p.speed/15)
    const steer=p.steer*22*grip*ratio
    // Lateral velocity retains momentum when the tyres run out of grip.
    const stress=Math.abs(here.bend)*p.speed**2
    p.drift=clamp((stress-(p.brake?10:16)*grip)/19)*ratio
    const damping=2.57-p.drift*.76+stability*.91
    p.side+=(steer-load-p.side*damping-.19*p.lane*ratio)*dt
    p.side=clamp(p.side,-15,15)
    p.lane+=p.side*ratio*dt
    const kerb=Math.abs(p.lane)>6.5
    p.speed=Math.max(0,p.speed-(p.drift*6+(kerb?7:0)+Math.abs(p.steer)*.73)*dt)
    p.tank=clamp(p.tank+dt*(turbo?-.199:ratio*(.019+.085*p.drift+(slip?.12:0))))
    p.shunt=Math.max(0,p.shunt-dt)
    if(Math.abs(p.lane)>7.02){
      p.lane=Math.sign(p.lane)*7.02
      if(!p.shunt){p.speed*=.77;p.shunt=.54;if(!p.id)this.impact()}
      // Slide along the barrier until the driver steers away.
      p.side=0
    }
    const progress=p.speed*dt*clamp(1+here.bend*p.lane,.89,1.12)
    p.s+=progress;p.spin-=progress/.347
    p.accel=lerp(p.accel,(p.speed-before)/dt,1-Math.exp(-dt*6))
    p.gear=Math.min(7,1+Math.floor(p.speed/11))
    p.rpm=950+Math.min(6600,(p.speed-(p.gear-1)*8.6)*282)+(turbo?340:0)
    const line=(p.lapTimes.length+1)*course.length
    if(p.s>=line){
      const crossing=this.time-(p.s-line)/Math.max(.01,progress)*dt
      const split=crossing-p.lastLine
      p.lapTimes.push(split);p.lastLine=crossing
      if(!p.id){
        this.best=Math.min(this.best,split)
        if(p.lapTimes.length<this.laps){
          this.bannerFor((p.lapTimes.length===this.laps-1?'Final lap':'Lap '+(p.lapTimes.length+1))+'  ·  '+toClock(split),2.5)
          this.onEvent('bell')
        }
      }
    }
  }
  impact(){
    if(this.hitDelay<=0){this.onEvent('bump');this.hitDelay=.37}
  }
  step(dt,input={}){
    if(this.entering){
      this.intro=Math.min(introSeconds,this.intro+dt)
      if(!this.entering)this.onEvent('tick')
      return
    }
    if(this.countdown>0){
      const previous=Math.ceil(this.countdown)
      this.countdown=Math.max(0,this.countdown-dt)
      if(Math.ceil(this.countdown)!==previous)this.onEvent(this.countdown?'tick':'go')
      return
    }
    if(this.done){this.ending+=dt;return}
    this.time+=dt;this.hitDelay=Math.max(0,this.hitDelay-dt)
    const h=this.hero,a=this.foe
    const cpu=this.cpu()
    this.drive(h,dt,input);this.drive(a,dt,cpu)
    if(a.s>=this.length||h.s>=this.length){
      const finish=p=>p.s>=this.length?p.lastLine:Infinity
      this.winner=finish(h)<finish(a)?'Satish':finish(a)<finish(h)?'Akhil':'Draw'
      this.time=Math.min(finish(h),finish(a))
      this.done=true;this.onEvent('finish');return
    }
    // Resolve contacts even when the faster car is a full lap ahead.
    const ds=h.s-a.s-Math.round((h.s-a.s)/course.length)*course.length
    const dx=h.lane-a.lane
    if(Math.abs(ds)<4.48&&Math.abs(dx)<2.03){
      const gap=2.03-Math.abs(dx)
      if(4.48-Math.abs(ds)<gap&&Math.abs(ds)>3){
        const [front,rear]=ds>0?[h,a]:[a,h]
        rear.s-=4.48-Math.abs(ds)
        const hit=Math.max(0,rear.speed-front.speed)
        rear.speed-=hit*.74;front.speed+=hit*.28
        if(hit>3)this.impact()
      }else{
        const sign=dx<0?-1:1
        h.lane+=sign*gap*.5;a.lane-=sign*gap*.5
        if(sign*(h.side-a.side)<0){
          if(Math.abs(h.side-a.side)>2)this.impact()
          const mean=.5*(h.side+a.side)
          h.side=mean+sign*1.35;a.side=mean-sign*1.35
        }
      }
    }
  }
}
function cornerLoad(p,bend,wet){
  return clamp(bend*p.speed*p.speed*(.62+wet*.08),-31,31)
}
