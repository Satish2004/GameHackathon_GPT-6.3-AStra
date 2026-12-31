import {course,districtNames,toClock} from './race.js'
import {clamp} from './combat.js'

const $=s=>document.querySelector(s)
let prevCard=''
export function showIntro(game,arena){
  const racing=game.racing,sim=game.match,entering=racing?sim.entering:game.entering
  $('#game').classList.toggle('entering',entering)
  $('#cinema').hidden=!entering
  if(!entering){prevCard='';return false}
  const id=racing?(sim.intro<2?-1:sim.intro<4.4?0:sim.intro<6.65?1:2):game.walkout.id
  const key=(racing?'car':'walk')+arena+id
  if(prevCard!==key){
    const card=$('#billing')
    card.hidden=id===2
    card.classList.toggle('enemy',id===1)
    card.querySelector('small').textContent=id===-1?'Street race':id?'CPU  /  02':'Player 1  /  01'
    card.querySelector('strong').textContent=id===-1?'Raipur circuit':id?'Akhil':'Satish'
    card.querySelector('span').textContent=racing?
      (id===-1?sim.laps+' laps  ·  '+(sim.length/1000).toFixed(2)+' km':id?'Scarlet GT  ·  02':'Cobalt GT  ·  01'):
      districtNames[arena]+'  ·  Best of '+game.series.rounds
    if(game.options.motion&&id!==2)card.animate([{transform:'translateX(-36%)',opacity:0},{transform:'none',opacity:1}],{duration:340,easing:'ease-out'})
    prevCard=key
  }
  return true
}

let map
function route(sim){
  const canvas=$('#route'),c=canvas.getContext('2d')
  const project=p=>[42+p.x*.392,258+p.z*.392]
  if(!map){
    map=document.createElement('canvas');map.width=380;map.height=430
    const ctx=map.getContext('2d')
    ctx.beginPath()
    for(const p of course.nodes)ctx.lineTo(...project(p))
    ctx.closePath();ctx.lineJoin='round'
    ctx.lineWidth=26;ctx.strokeStyle='#04111fcc';ctx.stroke()
    ctx.lineWidth=10;ctx.strokeStyle='#ecfbffcc';ctx.stroke()
    ctx.fillStyle='#ff8e33';ctx.fillRect(20,254,44,9)
  }
  c.clearRect(0,0,380,430);c.drawImage(map,0,0)
  for(const p of [sim.foe,sim.hero]){
    const point=course.sample(p.s,p.lane)
    c.save();c.translate(...project(point));c.rotate(-point.yaw)
    c.fillStyle=p.id?'#ff4c21':'#1dddf8';c.lineWidth=5;c.strokeStyle='#03111c'
    c.beginPath()
    if(p.id)c.arc(0,0,15,0,Math.PI*2)
    else {c.moveTo(0,-24);c.lineTo(17,15);c.lineTo(0,9);c.lineTo(-17,15);c.closePath()}
    c.stroke();c.fill();c.restore()
  }
}
export function dashboard(game){
  const r=game.match,p=r.hero,delta=p.s-r.foe.s
  const finalLap=Math.min(r.laps,1+p.lapTimes.length)
  $('#position').textContent=delta>=0?'1/2':'2/2'
  $('#gap').textContent=Math.abs(delta)<1?'Side by side':Math.round(Math.abs(delta))+' m '+(delta>0?'ahead':'behind')
  $('#lap').textContent='Lap '+finalLap+' / '+r.laps
  $('#elapsed').textContent=toClock(r.time)
  $('#split').textContent=isFinite(r.best)?'Best '+toClock(r.best):((r.length-p.s)/1000).toFixed(2)+' km left'
  $('#speed').textContent=Math.round(p.speed*3.6)
  $('#gearNum').textContent=p.gear
  $('.fuel b').style.transform='scaleX('+p.tank+')'
  $('#speedometer').classList.toggle('boosting',p.boost)
  $('#speedFX').style.opacity=game.options.motion&&p.boost?1:0
  const projected=game.circuit.rivalMarker
  const rival=$('#rivalMarker')
  rival.hidden=r.done||!!r.countdown||delta>1||delta< -85||projected.z>1||projected.z<0||
    Math.abs(projected.x)>.87||projected.y>.54||projected.y<-.5
  if(!rival.hidden){
    rival.style.left=50*(1+projected.x)+'%'
    rival.style.top=50*(1-projected.y)+'%'
  }
  const bend=course.sample(p.s+clamp(p.speed*1.45,30,105)).bend
  const sign=$('#turn')
  const turn=bend>0?'↱ Right':'↰ Left'
  sign.textContent=r.countdown||r.done||r.time<1||Math.abs(bend)<.005?'':turn+(p.speed**2*Math.abs(bend)>18?'  ·  Brake':'')
  $('#raceBanner').textContent=r.done?'':r.until>r.time?r.banner:''
  route(r)
  return r.done?'Finish':r.countdown?String(Math.ceil(r.countdown)):r.time<.83?'Go!':''
}
