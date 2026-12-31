const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const arenas = ['Marine Drive','Ghadi Chowk','Naya Raipur']
const readKey=key=>{try{return localStorage.getItem(key)}catch{return null}}
const writeKey=(key,value)=>{try{localStorage.setItem(key,value)}catch{/* Private browsing can disable storage. */}}
const opt = Object.assign({sound:true,quality:'Auto',difficulty:'Normal',weather:'Dynamic',motion:true,rounds:'5',laps:'3',entrances:true},JSON.parse(readKey('rumble-prefs')||'{}'))
const save = () => writeKey('rumble-prefs',JSON.stringify(opt))
const icon = name => '<svg><use href="#'+name+'"/></svg>'
let arena=Number(readKey('arena')||0)
function select(id) {
  arena=(id+3)%3
  writeKey('arena',arena)
  $$('.card').forEach((el,i)=>el.setAttribute('aria-pressed',i===arena))
}
arenas.forEach((name,i)=>{
  const card = document.createElement('button')
  card.className='card'
  card.innerHTML='<strong>'+name+'</strong>'+icon('check')
  card.style.setProperty('--pos',50*i+'%')
  card.onclick=()=>select(i)
  $('#cards').append(card)
})
select(arena)
$('#next').onclick=()=>select(arena+1)
$('#prev').onclick=()=>select(arena-1)
function menuFX(){
  if(window.matchMedia('(prefers-reduced-motion:reduce)').matches)return
  const c=$('#atmosphere'),ctx=c.getContext('2d')
  let width,height,prev=0
  const particles=Array.from({length:205},(_,i)=>({x:Math.random(),y:Math.random(),speed:Math.random()+.3,rain:i>=80}))
  function frame(time){
    if($('#menu').hidden){prev=0;return}
    if(width!==innerWidth||height!==innerHeight){c.width=width=innerWidth;c.height=height=innerHeight}
    if(time-prev>26){
      const dt=Math.min(.06,(time-prev)/1000)
      prev=time
      ctx.clearRect(0,0,width,height)
      for(const p of particles){
        const v=dt*p.speed
        p.x=(p.x+1+(p.rain?-.08:p.x<.5?.048:-.042)*v)%1
        p.y=(p.y+1+(p.rain?.85:-.145)*v)%1
        const x=p.x*width,y=p.y*height
        if(p.rain){ctx.strokeStyle='rgba(215,244,255,.10)';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-2,y+26*p.speed);ctx.stroke()}
        else if(p.y>.25){
          ctx.save();ctx.globalAlpha=(p.y-.25)*(.77+.2*Math.sin(time/330+x));ctx.translate(x,y);ctx.rotate(p.x<.5?.55:-.55)
          ctx.shadowColor='#ff4400';ctx.shadowBlur=7;ctx.fillStyle='#ff863a';ctx.fillRect(-1,-2,1.9*p.speed,5*p.speed);ctx.restore()
        }
      }
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
menuFX()

import {Game} from './engine.js'
import {soundEffects} from './audio.js'
import {dashboard,showIntro} from './dashboard.js'
import {toClock} from './race.js'
const audio=soundEffects(opt)
const keys=new Set(),popup=$('#popup'),panel=$('#panel')
const bind={KeyJ:'jab',KeyK:'kick',KeyF:'fury',Space:'dodge'}
let frameId,game,active=false,paused=false,starting=false,prev=0,comboAt=0,modal='',lastCue='',origin
let joyX=0,joyZ=0
function clear(){
  keys.clear();joyX=joyZ=0
  $('#joystick i').style.transform=''
  $$('[data-key]').forEach(b=>b.classList.remove('down'))
}
function soundIcon(){
  $('#sound').innerHTML=icon(opt.sound?'audio':'muted')
  $('#sound').title=opt.sound?'Mute':'Enable sound'
  $('#sound').setAttribute('aria-pressed',opt.sound)
}
soundIcon()
$('#sound').onclick=()=>{
  audio.initialize()
  opt.sound=!opt.sound;save();soundIcon();audio.volume(0);audio.play('click')
}
document.addEventListener('click',e=>{
  if(e.target.closest('button')&&!e.target.closest('#game')){
    audio.initialize();audio.play('click')
  }
})
$('#fullscreen').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()
    else show('display')
  }catch{show('display')}
}
document.onfullscreenchange=()=>{
  $('#fullscreen').innerHTML=icon(document.fullscreenElement?'shrink':'expand')
}
function setting(name,key,list){
  return '<label>'+name+'<select id="'+key+'">'+list.map(v=>'<option '+(opt[key]===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
}
function show(which){
  clear()
  modal=which
  if(active){paused=true;cancelAnimationFrame(frameId);audio.volume(0)}
  const actions=[]
  let title,html=''
  const btn=(name,action)=>actions.push([name,action])
  $('#closeBtn').hidden=false
  switch(which){
    case 'controls':
      title='Controls'
      html='<div class="place">Street race</div><div class="guide">'+[
        ['W / ↑','Accelerate'],['A D / ← →','Steer'],['S / ↓','Brake'],['Shift / Space','Hold nitro'],['C','Change camera'],['Enter','Skip intro']
      ].map(([key,name])=>'<div><span>'+name+'</span><kbd>'+key+'</kbd></div>').join('')+'</div>'+
      '<p>Brake before sharp bends. Follow Akhil closely or slide through corners to refill nitro.</p><div class="place">Fight</div><div class="guide">'+[
        ['W A S D','Move / sidestep'],['J','Punch · repeat for a cross'],['K','Front kick'],['L','Hold guard'],['Space','Dodge'],['F','Fury strike'],['Esc','Pause']
      ].map(([key,name])=>'<div><span>'+name+'</span><kbd>'+key+'</kbd></div>').join('')+'</div>'+
      '<p>Land strikes or guard to fill the orange Fury bar. At full power, press F to break through Akhil’s guard. Knock him out or lead on health when time runs out.</p><p>In free roam, drag to look around. Hold Shift to run between districts. On touchscreens, use the stick and action buttons.</p>'
      btn('Back',back)
      break
    case 'settings':
      title='Settings'
      html=setting('Difficulty','difficulty',['Easy','Normal','Hard'])+setting('Graphics','quality',['Auto','High','Low'])+setting('Weather','weather',['Dynamic','Rain','Clear'])+
      setting('Fight · best of','rounds',['1','3','5'])+setting('Race laps','laps',['3','5','7'])+
      '<label>Play entrances<input type="checkbox" id="entrances" '+(opt.entrances?'checked':'')+'></label>'+
      (active?'<p>Length, weather for races and entrances apply on restart.</p>':'')+
      '<label>Camera effects<input type="checkbox" id="motion" '+(opt.motion?'checked':'')+'></label><label>Sound<input type="checkbox" id="audioOption" '+(opt.sound?'checked':'')+'></label>'
      btn('Done',back)
      break
    case 'pause':
      title='Paused'
      html='<div class="place">'+arenas[game.arena]+' · '+(game.racing?'Street race':game.match.free?'Free roam':'Satish vs Akhil')+'</div>'
      btn('Resume',resume);btn('Restart',()=>begin(!!game.match.free,origin,game.racing));btn('Controls',()=>show('controls'));btn('Settings',()=>show('settings'));btn('Main menu',home)
      break
    case 'result':{
      const m=game.match
      if(game.racing){
        title=m.winner==='Satish'?'Victory':m.winner==='Draw'?'Photo finish':'Defeat'
        const stat=p=>p.s>=m.length?toClock(p.lastLine):Math.ceil(m.length-p.s)+' m left'
        html='<div class="place">Raipur circuit · '+m.laps+' laps</div><div class="results"><div>Satish <b>'+stat(m.hero)+'</b></div><div>Akhil <b>'+stat(m.foe)+'</b></div></div>'+
          (isFinite(m.best)?'<p>Your best lap · '+toClock(m.best)+'</p>':'')
        $('#closeBtn').hidden=true
        btn('Race again',()=>begin(false,game.arena,true))
        btn('Fight Akhil',()=>begin(false,game.arena))
        btn('Main menu',home)
        break
      }
      const {winner,wins}=game.series
      title=winner==='Satish'?'Victory':winner==='Akhil'?'Defeat':'Draw'
      const score=w=>w+(w===1?' win':' wins')
      html='<div class="place">Best of '+game.series.rounds+' · '+arenas[game.arena]+'</div><div class="results"><div>Satish <b>'+score(wins[0])+'</b></div><div>Akhil <b>'+score(wins[1])+'</b></div></div>'
      $('#closeBtn').hidden=true
      btn('Rematch',()=>begin(false,game.arena))
      btn('Street race',()=>begin(false,game.arena,true))
      btn('Next arena',()=>begin(false,(game.arena+1)%3))
      btn('Main menu',home)
      break
    }
    case 'display':
      title='Full screen'
      html='<p>This browser limits full screen. Open the game in a separate tab or use the browser’s full-screen command.</p>';btn('Back',back)
      break
    case 'error':
      title='Graphics unavailable'
      html='<p>Couldn’t start the 3D scene. Open the game in a WebGL 2 browser with graphics acceleration enabled.</p>';btn('Main menu',home)
      break
  }
  panel.innerHTML='<h2 class="dialogTitle" id="dialogTitle">'+title+'</h2>'+html
  actions.forEach(([name,fn],i)=>{
    const b=document.createElement('button')
    b.innerHTML='<span>'+name+'</span>'
    b.className=i?'secondary':'primary';b.onclick=fn
    panel.append(b)
  })
  if(which==='settings'){
    panel.onchange=e=>{
      const el=e.target,key=el.id==='audioOption'?'sound':el.id
      opt[key]=el.type==='checkbox'?el.checked:el.value
      save();soundIcon();audio.volume(0)
      if(game&&active){
        game.match.level=['Easy','Normal','Hard'].indexOf(opt.difficulty)
        game.ratio=1;game.resize()
      }
    }
  }
  if(!popup.open)popup.showModal()
  panel.querySelector('button')?.focus({preventScroll:true})
  popup.scrollTop=0
}
function back(){
  if(modal==='result')return
  if(active&&modal!=='pause')show('pause')
  else if(active)resume()
  else popup.close()
}
function resume(){
  popup.close();clear();paused=false;prev=performance.now()
  frameId=requestAnimationFrame(loop)
}
function home(){
  cancelAnimationFrame(frameId)
  active=false;paused=false;popup.close();clear()
  $('#game').hidden=true
  if($('#menu').hidden){$('#menu').hidden=false;menuFX()}
  audio.volume(0)
}
function pause(){if(active&&!paused)show('pause')}
$('#pauseBtn').onclick=pause
$('#controls').onclick=()=>show('controls')
$('#settings').onclick=()=>show('settings')
$('#closeBtn').onclick=back
popup.oncancel=e=>{e.preventDefault();back()}
popup.onclick=e=>{if(e.target===popup&& !e.target.closest('#panel')){
  const r=popup.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)back()
}}
function event(type,p,t){
  if(type==='location'){
    select(p)
    $('#location span').textContent=['Marine Drive · Telibandha','Ghadi Chowk','Naya Raipur'][p]
  }else if(type==='hit'){
    if(t.id===0){
      $('#damage').animate([{opacity:.84},{opacity:0}],{duration:345})
    }
    if(p.combo>=2||p.attack==='fury'){
      comboAt=game.match.time+.79
      $('#combo').textContent=p.attack==='fury'?'Fury!':p.combo+' hit combo'
      $('#combo').className=p.id?'right':'left'
    }
  }
  audio.play(type,t)
}
async function begin(free,id=arena,racing=false){
  if(starting)return
  starting=true
  cancelAnimationFrame(frameId)
  active=false;paused=false;clear()
  audio.initialize();audio.play('start')
  popup.close()
  $('#loader strong').textContent=racing?'Raipur circuit':arenas[id]
  $('#loader').hidden=false;$('#menu').hidden=true
  await new Promise(r=>setTimeout(r,40))
  try{
    if(!game){
      game=new Game($('#world'),opt,event)
      await game.init()
    }
    origin=id
    game.start(id,free,racing)
    if(racing&&!opt.entrances)game.skipIntro()
    $('#game').hidden=false
    $('#game').classList.toggle('free',free)
    $('#game').classList.toggle('racing',racing)
    $('#raceHUD').hidden=!racing
    $('#location').hidden=racing
    $('#travel').hidden=!free
    $('#hud').hidden=$('#tips').hidden=free||racing
    $('#combo').hidden=true
    comboAt=-1;lastCue=''
    active=true
    prev=performance.now()
    tick(.016)
    prev=performance.now()
    frameId=requestAnimationFrame(loop)
  }catch(err){
    console.error(err)
    active=false;game=null;show('error')
  }finally{
    starting=false;$('#loader').hidden=true
  }
}
const bars=$$('.vitals')
function tick(dt){
  const held=(k,a)=>Number(keys.has(k)||keys.has(a))
  const x=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+joyX
  const z=held('KeyS','ArrowDown')-held('KeyW','ArrowUp')+joyZ
  const len=Math.max(1,Math.hypot(x,z))
  game.frame(dt,{x:x/len,z:z/len,guard:keys.has('KeyL'),run:!!held('ShiftLeft','ShiftRight')||Math.hypot(joyX,joyZ)>.83,
    steer:x,gas:z<0,brake:z>0,boost:!!held('ShiftLeft','ShiftRight')||keys.has('Space')})
  const sim=game.match
  const entering=showIntro(game,game.arena)
  if(game.racing){
    audio.volume(sim.wet,sim.hero,entering||sim.countdown?1800*(.5+.5*Math.sin(sim.intro*4-sim.countdown*6)):0)
    cueText(entering?'':dashboard(game))
    if(sim.done&&sim.ending>2.5)show('result')
    return
  }
  if(entering){cueText('');audio.volume(0);return}
  const series=game.series
  $('#round').textContent='R'+series.round+' · '+series.wins.join('–')
  sim.people.forEach((p,i)=>{
    const bar=bars[i]
    bar.querySelector('b').style.transform='scaleX('+p.hp/sim.health+')'
    bar.querySelector('.power span').style.transform='scaleX('+p.power/100+')'
    bar.classList.toggle('charged',p.power===100)
  })
  $('#super').classList.toggle('charged',sim.hero.power===100)
  $('[data-key=KeyF]').classList.toggle('charged',sim.hero.power===100)
  $('#clock').textContent=String(Math.ceil(sim.remaining)).padStart(2,'0')
  $('#combo').hidden=comboAt<sim.time||sim.done
  const finish=sim.ending<1.1?(sim.remaining?'K.O.':'Time up'):sim.winner==='Draw'?'Draw':sim.winner+' wins'
  cueText(sim.done?finish:sim.ready>.59?'Round '+series.round:sim.ready?'Fight!':'')
  audio.volume(game.wet)
  if(sim.done&&sim.ending>2.8){
    series.record(sim)
    if(series.winner){
      $('#round').textContent='R'+series.round+' · '+series.wins.join('–')
      show('result')
    }
    else {clear();comboAt=-1;game.nextRound()}
  }
}
function cueText(cue){
  $('#cue').textContent=cue
  if(cue!==lastCue){
    if(cue==='Fight!')audio.play('bell')
    if(opt.motion)$('#cue').animate([{opacity:0,filter:'blur(12px)',scale:1.55},{opacity:1,scale:1,filter:'none'}],{duration:210})
    lastCue=cue
  }
}
function loop(t){
  if(paused||!active)return
  const dt=Math.max(.001,Math.min(.081,(t-prev)/1000))
  prev=t
  tick(dt)
  if(!paused)frameId=requestAnimationFrame(loop)
}
$('#start').onclick=()=>begin(false)
$('#race').onclick=()=>begin(false,arena,true)
$('#skip').onclick=()=>game.skipIntro()
$('#roam').onclick=()=>begin(true)
$('#challenge').onclick=()=>begin(false,game.arena)
window.addEventListener('blur',()=>{clear();pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
window.onresize=()=>{if(active)game.resize()}
function down(code){
  if(!active||paused)return
  if(!$('#cinema').hidden){
    if(code==='Enter'||code==='Space')game.skipIntro()
    else if(game.racing)keys.add(code)
    return
  }
  if(keys.has(code))return
  keys.add(code)
  if(game.racing){
    if(code==='KeyC')game.circuit.cameraMode^=1
  }else if(bind[code])game.match.command(bind[code])
}
window.addEventListener('keydown',e=>{
  if(popup.open||starting)return
  if(active){
    if(e.code==='Escape'||e.code==='KeyP'){if(!e.repeat)pause();return}
    if(e.code.startsWith('Arrow')||e.code==='Space'||e.code==='Enter'&&!$('#cinema').hidden)e.preventDefault()
    if(!e.repeat)down(e.code)
  }else if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
    select(arena+(e.code==='ArrowLeft'?-1:1))
  }else if(e.code==='Enter'&&e.target===document.body)begin(false)
})
window.onkeyup=e=>keys.delete(e.code)
for(const b of $$('[data-key]')){
  b.onpointerdown=e=>{e.preventDefault();if(e.isTrusted)b.setPointerCapture(e.pointerId);down(b.dataset.key);b.classList.add('down')}
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{keys.delete(b.dataset.key);b.classList.remove('down')}
}
const stick=$('#joystick')
function dragStick(e){
  const rect=stick.getBoundingClientRect(),r=rect.width/2
  const x=e.clientX-rect.left-r,z=e.clientY-rect.top-r
  const l=Math.max(r*.69,Math.hypot(x,z))
  joyX=x/l;joyZ=z/l
  $('#joystick i').style.transform='translate('+joyX*115+'%,'+joyZ*115+'%)'
}
stick.onpointerdown=e=>{if(e.isTrusted)stick.setPointerCapture(e.pointerId);dragStick(e)}
stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))dragStick(e)}
stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=()=>{joyX=joyZ=0;$('#joystick i').style.transform=''}
const world=$('#world')
let mx=0,my=0
world.onpointerdown=e=>{if(game.match.free){world.setPointerCapture(e.pointerId);mx=e.clientX;my=e.clientY}}
world.onpointermove=e=>{
  if(world.hasPointerCapture(e.pointerId)){
    game.orbit-=(e.clientX-mx)*.009
    game.pitch=Math.max(-.72,Math.min(2,game.pitch+(e.clientY-my)*.006))
    mx=e.clientX;my=e.clientY
  }
}
