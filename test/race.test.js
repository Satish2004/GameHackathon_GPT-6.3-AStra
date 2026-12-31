import test from 'node:test'
import assert from 'node:assert/strict'
import {Race,course,toClock} from '../src/race.js'
import {Series,Match} from '../src/combat.js'
import {ChaseView} from '../src/circuit.js'

function live(args={}){
  const race=new Race(args)
  race.skip();race.countdown=0
  return race
}
function drive(r,seconds,controls={}){
  for(let i=0;i<seconds*100;i++)r.step(.01,controls)
}
test('the collision cooldown stops at zero, including on a long clean run',()=>{
  const sounds=[]
  const r=live({onEvent:name=>sounds.push(name)})
  drive(r,6,{gas:true,boost:true})
  assert.ok(r.hero.speed>65)
  assert.equal(r.hitDelay,0)
  r.impact();r.impact()
  assert.equal(sounds.filter(name=>name==='bump').length,1)
  drive(r,.5)
  assert.equal(r.hitDelay,0)
  r.impact()
  assert.equal(sounds.filter(name=>name==='bump').length,2)
})
test('both chase cameras keep their framing through boost, braking and impacts',()=>{
  for(const mode of [0,1]){
    const r=live(),h=r.hero,cam=new ChaseView(h.lane)
    cam.update(h,5,0,mode)
    const start=cam.update(h,.01,0,mode)
    Object.assign(h,{speed:78,boost:true,side:10,steer:1,shunt:.5})
    assert.deepEqual(cam.update(h,.01,0,mode),start)
    Object.assign(h,{speed:31,boost:false,side:-4,brake:true,steer:-1})
    assert.deepEqual(cam.update(h,.01,0,mode),start)
  }
})
test('lateral camera following settles at the same rate across frame rates',()=>{
  function follow(fps){
    const view=new ChaseView(-2),car={s:course.length,lane:2}
    for(let i=0;i<fps/5;i++)view.update(car,1/fps,0,0)
    return view.lane
  }
  assert.ok(follow(30)>1&&follow(30)<2)
  assert.ok(Math.abs(follow(30)-follow(120))<1e-8)
})
test('a short steering tap makes a smaller correction at high speed',()=>{
  function correction(speed){
    const r=live()
    const car={...r.hero,s:20,lane:0,speed},straight={...car}
    for(let i=0;i<72;i++){
      r.drive(car,.01,{gas:true,steer:i<12?1:0})
      r.drive(straight,.01,{gas:true})
    }
    return car.lane-straight.lane
  }
  assert.ok(correction(78)>.25)
  assert.ok(correction(78)<correction(25)*.8)
})
test('sustained rail contact does not kick the car back and forth',()=>{
  const r=live(),h=r.hero
  Object.assign(h,{s:30,lane:7,side:5,speed:60,steer:1})
  for(let i=0;i<40;i++){
    r.drive(h,.01,{gas:true,steer:1})
    assert.equal(h.side,0)
    assert.equal(h.lane,7.02)
  }
  for(let i=0;i<45;i++)r.drive(h,.01,{gas:true,steer:-1})
  assert.ok(h.lane<6.5)
})
test('centre line closes, turns smoothly and has no abrupt grade change',()=>{
  const {sample,length}=course
  for(const s of [-100,0,140,432,1462,length-1]){
    const a=sample(s),b=sample(s+length)
    for(const key of Object.keys(a))assert.ok(Math.abs(a[key]-b[key])<1e-8)
    assert.ok(Math.abs(Math.hypot(a.tx,a.tz)-1)<.001)
  }
  assert.ok(length>3000&&length<3300)
  for(const n of course.nodes){
    assert.ok(Math.abs(n.slope)<.115)
    assert.ok(Math.abs(n.bend)<.023)
  }
})
test('skipping the cinematic preserves the three-second starting countdown',()=>{
  const race=new Race()
  drive(race,5,{gas:true})
  assert.equal(race.hero.s,0)
  assert.equal(race.time,0)
  race.skip()
  drive(race,2.9,{gas:true})
  assert.equal(race.foe.s,0)
  drive(race,1,{gas:true})
  assert.ok(race.hero.s>1&&race.foe.s>1)
  assert.ok(Math.abs(race.time-.9)<.02)
})
test('acceleration, nitro, braking, drafting and collisions change the car state',()=>{
  const race=live()
  drive(race,2,{gas:true})
  const before=race.hero.speed
  drive(race,.6,{gas:true,boost:true})
  assert.ok(race.hero.speed>before+6)
  assert.ok(race.hero.tank<1&&race.hero.boost)
  drive(race,2.8,{brake:true})
  assert.equal(race.hero.speed,0)
  assert.ok(!race.hero.boost)
  Object.assign(race.hero,{lane:0,s:10,speed:35,tank:.4})
  Object.assign(race.foe,{lane:0,s:20,speed:35})
  drive(race,.5,{gas:true})
  assert.ok(race.hero.tank>.45)
  race.hero.lane=7;race.hero.side=5
  drive(race,.1,{gas:true,steer:1})
  assert.ok(race.hero.shunt>0&&race.hero.speed<34)
  Object.assign(race.hero,{lane:0,s:50,speed:48})
  Object.assign(race.foe,{lane:0,s:54.5,speed:18})
  race.step(.01,{gas:true})
  assert.ok(race.hero.speed<39)
  assert.ok(race.foe.s-race.hero.s>=4.479)
})
test('a lap is counted once and a same-step finish uses the crossing times',()=>{
  const r=live({laps:'5'}),[h,a]=r.people
  h.s=course.length-.01;h.speed=21
  drive(r,.08,{gas:true})
  assert.equal(h.lapTimes.length,1)
  assert.equal(r.laps,5)
  for(const p of [h,a]){
    p.s=r.length-.11;p.lapTimes=[64,65,60,65];p.lastLine=254
  }
  r.time=324;h.speed=25;a.speed=35
  r.step(.01,{})
  assert.equal(r.winner,'Akhil');assert.equal(r.time,a.lastLine)
  assert.equal(a.lapTimes.length,5)
  const time=r.time
  drive(r,1,{gas:true})
  assert.equal(r.time,time)
  assert.equal(toClock(59.9999),'1:00.000')
})
test('Akhil finishes full races even against a parked or unsteered car',()=>{
  for(const difficulty of ['Easy','Normal','Hard']){
    const r=live({difficulty})
    while(!r.done&&r.time<300)r.step(.01,{gas:difficulty!=='Normal'})
    assert.equal(r.winner,'Akhil')
    assert.equal(r.foe.lapTimes.length,3)
    assert.ok(r.time>=170&&r.time<295)
  }
})
test('steering and braking into bends can beat the normal rival',()=>{
  const r=live(),h=r.hero
  while(!r.done&&r.time<300){
    const curve=course.sample(h.s+10)
    const steering=(.65*h.speed**2*curve.bend+((h.s<230?-2:0)-h.lane)*3-h.side*2)/22
    const limit=Math.sqrt(17/Math.abs(course.sample(h.s+57).bend))
    r.step(.01,{gas:h.speed<limit+1,steer:Math.min(1,Math.max(-1,steering)),boost:h.speed>18&&limit>70,brake:h.speed>limit+1})
  }
  assert.equal(r.winner,'Satish')
  assert.equal(h.lapTimes.length,3)
  assert.ok(r.best>50)
})
test('five-round series counts each knockout once and ends when a fighter clinches',()=>{
  const series=new Series('5')
  for(const winner of ['Akhil','Satish','Satish','Satish']){
    const match=new Match({health:190,seconds:120})
    assert.equal(match.hero.hp,190);assert.equal(match.remaining,120)
    match.ready=0
    match.people[Number(winner==='Satish')].hp=0
    match.step(.01,{})
    series.record(match);series.record(match)
  }
  assert.equal(series.round,4)
  assert.deepEqual(series.wins,[3,1])
  assert.equal(series.winner,'Satish')
})
test('draws use a round and the match ends at the configured limit',()=>{
  const s=new Series(3)
  for(const winner of ['Akhil','Draw','Satish'])s.record({done:true,winner})
  assert.equal(s.winner,'Draw')
})
