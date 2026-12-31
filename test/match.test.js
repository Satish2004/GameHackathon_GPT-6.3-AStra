import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,dist} from '../src/combat.js'
import {Actor} from '../src/fighter.js'
import {constrain} from '../src/city.js'
import {Texture} from 'three'

function start(args={}){
  const m=new Match({random:()=>.9,...args})
  m.ready=0
  m.hero.x=-.5
  m.foe.x=.5
  m.wait=10
  return m
}
function advance(m,duration,input={}){
  for(let i=0;i<Math.ceil(duration*120);i++)m.step(1/120,input)
}
test('a jab inflicts damage once, chains into a cross and builds Fury',()=>{
  const m=start()
  m.command('jab');advance(m,.49)
  assert.equal(m.foe.hp,91)
  m.command('jab');advance(m,.02)
  assert.equal(m.hero.attack,'cross')
  advance(m,.43)
  assert.equal(m.hero.combo,2)
  assert.equal(m.foe.hp,79)
  assert.equal(m.hero.power,40)
})
test('out of range attacks miss',()=>{
  const m=start()
  m.foe.x=5
  m.command('kick')
  advance(m,.75)
  assert.equal(m.foe.hp,100)
  assert.equal(m.hero.power,0)
})
test('guard reduces incoming damage and dodge avoids a hit',()=>{
  for(const mode of ['none','guard','dodge']){
    const m=start()
    m.start(m.foe,'jab')
    if(mode==='dodge')m.command('dodge')
    advance(m,.29,{guard:mode==='guard'})
    if(mode==='dodge')assert.equal(m.hero.hp,100)
    if(mode==='guard')assert.equal(m.hero.hp,99)
    if(mode==='none')assert.equal(m.hero.hp,92)
  }
})
test('Fury requires a full meter, breaks guard and uses the charge',()=>{
  const m=start()
  m.command('fury')
  advance(m,.04)
  assert.equal(m.hero.attack,null)
  m.hero.power=100
  m.aiBlock=2
  m.command('fury')
  advance(m,.48)
  assert.equal(m.foe.hp,66)
  assert.equal(m.hero.power,0)
})
test('computer can knock out an idle opponent and end the round',()=>{
  const m=new Match({random:()=>.57})
  advance(m,65)
  assert.equal(m.winner,'Akhil')
  assert.equal(m.hero.hp,0)
  assert.equal(m.hero.fall,1)
})
test('a knockout stops the timer and blocks further commands',()=>{
  const m=start()
  m.foe.hp=8
  m.command('kick');advance(m,1)
  const end=m.remaining
  m.command('jab');advance(m,2)
  assert.equal(m.winner,'Satish')
  assert.equal(m.remaining,end)
  assert.equal(m.hero.attack,null)
})
test('timeout compares remaining health and allows draws',()=>{
  for(const hp of [71,100]){
    const m=start()
    m.remaining=.016;m.foe.hp=hp;advance(m,.05)
    assert.equal(m.winner,hp===71?'Satish':'Draw')
  }
})
test('free roam permits movement beyond the ring without enemy attacks',()=>{
  const m=new Match({free:true})
  advance(m,3,{x:1,run:true})
  assert.ok(m.hero.x>15)
  assert.equal(m.hero.hp,100)
  assert.equal(m.remaining,90)
})
test('ordinary collisions stop at a crate, knockback breaks it',()=>{
  const p={x:0,z:0,kx:0,kz:0},crate={x:.41,z:.26}
  const smash=o=>{o.broken=true}
  constrain(p,[crate],smash)
  assert.ok(dist(p,crate)>.63)
  assert.ok(!crate.broken)
  p.kx=4;p.x=.21
  constrain(p,[crate],smash)
  assert.equal(crate.broken,true)
})
test('joint transforms stay finite across all attacks for both models',()=>{
  const m=start()
  for(const p of m.people){
    const model=new Actor(new Texture(),Boolean(p.id))
    for(const a of ['jab','cross','fury','kick']){
      p.attack=null
      p.power=100
      m.start(p,a)
      for(let i=0;i<16;i++){
        p.age=i*.024
        model.pose(p,i*.024,.024)
        model.group.updateMatrixWorld()
        model.group.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
      }
    }
  }
})
