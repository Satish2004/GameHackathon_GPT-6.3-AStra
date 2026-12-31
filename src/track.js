import * as T from 'three'
import {course,districtNames,halfRoad} from './race.js'
import {canvasTexture} from './materials.js'
import {clamp,lerp} from './combat.js'

const pi=Math.PI
function rng(){
  let n=416
  return ()=>((n=Math.imul(n,16807)>>>0)/4294967296)
}
const ink=(color,power=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power),side:T.DoubleSide})
const surface=(color,roughness=.66,metalness=.14)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
const painted=map=>new T.MeshBasicMaterial({map,side:T.DoubleSide})
function asphalt(){
  const rand=rng()
  const tex=canvasTexture(1024,2048,(c,w,h)=>{
    const data=c.createImageData(w,h)
    for(let x=0;x<w;x++){
      const ruts=Math.pow(Math.cos((x-170)/341*pi*2),8)
      const strip=rand()*3+5*Math.sin(x*.036)+3*Math.sin(x*.085)
      for(let y=0;y<h;y++){
        const i=(y*w+x)*4
        const n=63+strip-10*ruts+(rand()-.5)*41+(rand()<.012?39:0)
        data.data[i]=n*.94;data.data[i+1]=n;data.data[i+2]=n*1.09;data.data[i+3]=255
      }
    }
    c.putImageData(data,0,0)
    c.fillStyle='#f3f6dfcc'
    for(const x of [347,677])for(let y=0;y<h;y+=512)c.fillRect(x-5,y,10,233)
    for(const side of [0,1]){
      c.save()
      if(side){c.translate(w,0);c.scale(-1,1)}
      c.fillStyle='#fff3b7';c.fillRect(39,0,9,h)
      for(let y=0;y<h;y+=128){
        c.fillStyle=y%256?'#eb6028':'#dedbd1';c.fillRect(0,y,31,128)
      }
      c.fillStyle='#0c192891'
      for(let i=0;i<130;i++)c.fillRect(rand()*36,rand()*h,1+rand()*12,rand()*12)
      c.restore()
    }
    for(let i=0;i<30;i++){
      const x=rand()*w,y=rand()*h
      c.strokeStyle='rgba(6,13,18,.39)';c.lineWidth=1+rand()*2
      c.beginPath();c.moveTo(x,y)
      for(let j=1;j<16;j++)c.lineTo(x+j*7+rand()*8,y+j*2+rand()*12)
      c.stroke()
    }
    for(let i=0;i<7;i++){
      const x=rand()*840,y=rand()*h
      for(let j=0;j<2;j++){
        c.lineWidth=11+rand()*5;c.strokeStyle='#00000038';c.beginPath()
        c.moveTo(x+j*92,y);c.quadraticCurveTo(x+j*92+56,y+103,x+j*92+76,y+290);c.stroke()
      }
    }
  })
  tex.wrapT=T.RepeatWrapping;tex.anisotropy=8
  return tex
}
function towerMap(){
  const r=rng()
  return canvasTexture(384,768,(c,w,h)=>{
    c.fillStyle='#192937';c.fillRect(0,0,w,h)
    for(let i=0;i<12;i++)for(let j=0;j<24;j++){
      c.fillStyle=r()<.34?(r()<.39?'#ffc578':'#b9e5fc'):(r()<.45?'#243c4b':'#345162')
      c.globalAlpha=.46+r()*.54;c.fillRect(32*i+3,32*j+3,25,19)
    }
    c.globalAlpha=.33;c.fillStyle='#061523'
    for(let i=0;i<12;i++)c.fillRect(32*i,0,4,h)
  })
}
function banner(title,color,checks=false){
  return painted(canvasTexture(1024,160,(c,w,h)=>{
    c.fillStyle='#061521';c.fillRect(0,0,w,h)
    c.fillStyle=color;c.fillRect(0,0,w,7);c.fillRect(0,h-7,w,7)
    for(const side of [0,1]){
      c.save()
      if(side){c.translate(w,0);c.scale(-1,1)}
      if(checks){
        for(let i=0;i<4;i++)for(let j=0;j<4;j++){
          c.fillStyle=(i+j)%2?color:'#162a34';c.fillRect(i*34,12+j*34,34,34)
        }
      }else{
        c.transform(1,0,-.36,1,50,0)
        for(let i=0;i<3;i++)c.fillRect(18+i*34,8,21,h-16)
      }
      c.restore()
    }
    c.font='italic 950 94px "Inter Tight", sans-serif';c.fillStyle='#faf5e9';c.textAlign='center'
    c.fillText(title.toUpperCase(),512,115,666)
  }))
}
function ribbon(scene,mat,section,repeat=1){
  const pos=[],uv=[],idx=[]
  const n=section.length,m=course.nodes.length
  for(let i=0;i<=m;i++){
    const p=course.nodes[i%m]
    section.forEach(([offset,h,u],j)=>{
      pos.push(p.x-p.tz*offset,p.y+p.bank*offset+h,p.z+p.tx*offset)
      uv.push(u,i/m*repeat)
      const k=i*n+j
      if(i&&j)idx.push(k-n-1,k-n,k,k-n-1,k,k-1)
    })
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals()
  const mesh=new T.Mesh(g,mat);scene.add(mesh)
  return mesh
}
export function makeSky(picture,arena){
  // Keep the skyline at eye level. The water continues below the city
  // with horizontal ripples shading the reflected lights.
  const skyTex=canvasTexture(2048,2048,(c,w,h)=>{
    const horizon=1042
    const top=['#152a47','#071327','#6992b9'][arena]
    const edge=['#784544','#112642','#91adcd'][arena]
    const grad=c.createLinearGradient(0,0,0,horizon)
    grad.addColorStop(0,top);grad.addColorStop(1,edge)
    c.fillStyle=grad;c.fillRect(0,0,w,h)
    const skyH=424,base=horizon-skyH
    c.drawImage(picture.image,0,0,1254,[296,337,316][arena],0,base,w,skyH)
    const veil=c.createLinearGradient(0,base,0,base+166)
    veil.addColorStop(0,top);veil.addColorStop(1,top+'00')
    c.fillStyle=veil;c.fillRect(0,0,w,base+168)
    const random=rng()
    for(let i=0;i<h-horizon;i++){
      const source=horizon-1-Math.min(400,Math.floor(i*.62+random()*(3+i*.28)))
      const offset=2+random()*(6+i*.13)
      c.globalAlpha=.66+random()*.32
      c.drawImage(c.canvas,0,source,w,1,-offset,horizon+i,w+2*offset,1)
    }
    c.globalAlpha=1
    const lake=c.createLinearGradient(0,horizon,0,h)
    lake.addColorStop(0,'#03162744');lake.addColorStop(.28,'#0a263ae6');lake.addColorStop(1,'#051a27')
    c.fillStyle=lake;c.fillRect(0,horizon,w,h-horizon)
  })
  // Only the starting straight looks into the sun. Continue the distant
  // waterfront around the other three sides without reflecting the flag.
  const mat=painted(skyTex);mat.fog=false;mat.toneMapped=false
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      float az=fract(vMapUv.x-.5);
      float u=az*4.;
      vec2 uvSky=vec2(u,vMapUv.y);
      if(u>1.){
        float f=clamp((u-1.)/3.,0.,1.);
        float sweep=abs(1.-2.*fract(f*2.5));
        vec4 a=texture2D(map,vec2(.44+.56*sweep,uvSky.y));
        vec4 b=texture2D(map,vec2(.182*abs(1.-2.*fract(f*7.5)),uvSky.y));
        diffuseColor*=mix(a,b,smoothstep(.88,.995,f));
      }else diffuseColor*=texture2D(map,uvSky);
    `)
  }
  const mesh=new T.Mesh(new T.CylinderGeometry(440,440,1380,112,1,true),mat)
  mesh.rotation.y=-.42;mesh.renderOrder=-5;mesh.frustumCulled=false
  return mesh
}
function palm(){
  const pos=[]
  for(let i=0;i<16;i++){
    const a=i/16,b=(i+1)/16,height=f=>3.5*f-4.35*f*f
    for(const side of [-1,1]){
      const width=side*(.08+.4*Math.sin(a*pi))
      const root=[a*3.15,height(a),0],next=[b*3.15,height(b),0]
      const tip=[a*3.15+.45,height(a)-.34,width]
      pos.push(...root,...next,...tip,...next,...tip,b*3.15+.43,height(b)-.35,width*.86)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals()
  return g
}
export function makeTrack(scene,glow){
  const rand=rng()
  const road=surface(0xb8c2cc,.62,.08)
  road.map=asphalt()
  ribbon(scene,road,[[-halfRoad,0,0],[halfRoad,0,1]],98)
  const concrete=surface(0x758894),dark=surface(0x1d2a35),rail=surface(0x586773,.36,.7)
  const cyan=ink(0x19d9ff,2.2),orange=ink(0xff6513,2.4),white=ink(0xffedbe,3.2)
  const building=painted(towerMap())

  const walls=painted(canvasTexture(1024,80,(c,w,h)=>{
    c.fillStyle='#182630';c.fillRect(0,0,w,h);c.fillStyle='#f9f4e6'
    c.font='italic 900 48px "Inter Tight", sans-serif';c.textAlign='center';c.fillText('RAIPUR  RUMBLE',512,59)
    for(let j=0;j<7;j++){
      c.fillStyle=j%2?'#ff6920':'#000f1a'
      c.fillRect(32*j,0,32,h);c.fillRect(w-32*(j+1),0,32,h)
    }
  }))
  walls.map.wrapT=T.RepeatWrapping
  for(const side of [-1,1]){
    const x=halfRoad*side
    ribbon(scene,concrete,[[x,-13,0],[x,.31,1]])
    ribbon(scene,dark,[[x,.32,0],[x,.9,1]])
    ribbon(scene,rail,[[x,.896,0],[x+.28*side,.896,1]])
    ribbon(scene,side<0?cyan:orange,[[x-side*.01,.77,0],[x-side*.01,.811,1]])
    ribbon(scene,rail,[[x,.91,0],[x,.99,1]])
  }
  // Static props share instanced draw calls, including the track lights.
  const pool=new Map(),block=new T.BoxGeometry(),plane=new T.PlaneGeometry(),dummy=new T.Object3D()
  const beam=ink(0xffc780)
  Object.assign(beam,{map:glow,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.36})
  const patch=beam.clone();patch.opacity=.19
  const bark=surface(0x483b2b),leaves=surface(0x205035),leaf=palm()
  const stand=surface(0x363848),trunk=new T.CylinderGeometry(.63,1,1,8)
  function piece(mat,s,offset,y,w,h,d,geo=block,rotation=0,tilt=0,roll=0){
    const a=course.sample(s,offset)
    dummy.position.set(a.x,a.y+y,a.z)
    dummy.rotation.set(tilt,a.yaw+rotation,roll,'YXZ')
    dummy.scale.set(w,h,d);dummy.updateMatrix()
    if(!pool.has(mat))pool.set(mat,new Map())
    const set=pool.get(mat)
    if(!set.has(geo))set.set(geo,[])
    set.get(geo).push(dummy.matrix.clone())
  }
  for(let i=0;i<98;i++){
    const s=i*course.length/98
    for(const side of [-1,1]){
      const e=side*8.42
      piece(rail,s,e,3.49,.13,7.1,.13)
      piece(rail,s,side*7.42,6.93,2.43,.114,.13,block,0,0,-.18*side)
      piece(white,s,side*6.28,7.06,1.18,.092,.28)
      piece(beam,s,side*6.28,7.02,6.5,6.5,1,plane)
      piece(patch,s,side*5.72,.036,6.9,21,1,plane,0,-pi/2+course.sample(s).slope)
      piece(white,s,e*.946,.57,.08,.28,.19)
      if(i%2===0)piece(walls,s,side*8.38,1.31,9.2,.75,1,plane,-side*pi*.5)
      const inTown=(s>750&&s<1640)||(s>2070&&s<2840)
      if(inTown||side===1&&i%3===0){
        const height=(inTown?12:6)+rand()*(inTown?68:16)
        const off=side*(23+rand()*25)
        piece(building,s,off,height*.5-14,14+rand()*12,height+28,17)
        piece(dark,s,off,-12,28,25,26)
        piece(white,s,off,.48,28.22,.15,26.3)
        piece(stand,s,off,height+.8,13,2.1,14)
        piece(i%3?cyan:orange,s,off,height+1.95,13,.37,14)
        piece(rail,s,off,height+4,.3,6,.3);piece(orange,s,off,height+7,.41,.41,.41)
      }else if(i%4!==1){
        const off=side*(11+rand()*5),height=5+rand()*5
        piece(stand,s,off,-10,5.5,21,5.5)
        piece(rail,s,off,.55,5.83,.15,5.83)
        piece(bark,s,off,height*.5,.28,height,.28,trunk)
        for(let j=0;j<11;j++){
          const theta=j*pi*2/11,scale=.8+.45*rand()
          piece(leaves,s,off,height,scale,scale,scale,leaf,-theta,0,j%2?.44:-.19)
        }
      }
    }
  }
  // Illuminated underpass, with continuous strips along the braking zone.
  for(let j=0;j<=38;j++){
    const s=1828+j*5
    piece(dark,s,0,8.7,21,.84,5.89)
    for(const side of [-1,1]){
      piece(stand,s,9.2*side,4.1,1.1,9,5.9)
      piece(j<24?cyan:orange,s,side*7.5,8.16,.21,.15,5.47)
      piece(j%4===0?white:rail,s,side*8.58,4,.21,7.7,.45)
      piece(white,s,side*3,8.26,1.07,.12,2.65)
    }
  }
  const arrow=painted(canvasTexture(128,128,(c,w,h)=>{
    c.fillStyle='#101722';c.fillRect(0,0,w,h);c.fillStyle='#ffb218';c.beginPath()
    for(const [x,y] of [[0,0],[58,0],[119,64],[58,128],[0,128],[61,64]])c.lineTo(x,y)
    c.fill()
  }))
  for(let s=0;s<course.length;s+=11){
    const p=course.sample(s)
    if(Math.abs(p.bend)<.0065)continue
    const sign=Math.sign(p.bend)
    piece(rail,s,-8.23*sign,1.37,.15,2.8,.15)
    piece(arrow,s,-8.18*sign,2.25,sign*2,2,1,plane,.67*sign)
  }
  const line=painted(canvasTexture(1024,128,(c,w,h)=>{
    for(let i=0;i<32;i++)for(let j=0;j<4;j++){
      c.fillStyle=(i+j)%2?'#eeeae1':'#16181e';c.fillRect(i*32,j*32,32,32)
    }
  }))
  const start=course.sample(0)
  piece(line,0,0,.029,15,1.82,1,plane,0,-pi/2+start.slope,start.bank)
  const flags=[banner('Raipur Rumble','#ff7532',true),...districtNames.map(name=>banner(name,'#51e2ff'))]
  for(const [s,i] of [[0,0],[233,1],[982,2],[2132,3],[2864,0]]){
    for(const side of [-1,1]){
      piece(rail,s,side*8.38,4,.42,8,.52)
      piece(cyan,s,side*8.14,3.63,.043,6.75,.49)
    }
    piece(dark,s,0,7.4,17,2.63,.55)
    piece(flags[i],s,0,7.41,16.91,2.55,1,plane)
    const front=pool.get(flags[i]).get(plane).at(-1)
    front.elements[12]-=course.sample(s).tx*.31;front.elements[14]-=course.sample(s).tz*.31
    piece(flags[i],s,0,7.41,16.91,2.55,1,plane,pi)
    const back=pool.get(flags[i]).get(plane).at(-1)
    back.elements[12]+=course.sample(s).tx*.31;back.elements[14]+=course.sample(s).tz*.31
    for(let j=-3;j<=3;j++)piece(white,s,j*2,5.99,1.43,.17,.46)
  }
  // Four-faced clock tower and a row of civic columns.
  const face=painted(canvasTexture(256,256,c=>{
    c.fillStyle='#2a1e1b';c.fillRect(0,0,256,256);c.fillStyle='#ffe9ab'
    c.beginPath();c.arc(128,128,116,0,pi*2);c.fill()
    c.fillStyle='#192029';c.translate(128,128)
    for(let j=0;j<12;j++){c.rotate(pi/6);c.fillRect(-4,-108,8,17)}
    c.rotate(-1.14);c.fillRect(-6,-88,12,94);c.rotate(2.2);c.fillRect(-7,-61,14,68)
  }))
  piece(concrete,1102,-31,13,6,40,6);piece(dark,1102,-31,34,9,9,9)
  piece(orange,1102,-31,38.68,9.3,.31,9.3)
  piece(stand,1102,-31,42.5,6,7.4,6,new T.ConeGeometry(1,1,4))
  for(let i=0;i<4;i++)piece(face,1102-4.54*Math.cos(i*pi/2),-31+4.54*Math.sin(i*pi/2),34,8.79,8.79,1,plane,i*pi/2)
  for(let j=0;j<20;j++){
    piece(concrete,2412+j*6,-19,4,1.7,28,1.7)
    piece(white,2412+j*6,-18.05,12,.11,11,.15)
    piece(stand,2412+j*6,-23,18,14,1.2,6.55)
  }
  for(const [mat,geos] of pool)for(const [g,matrices] of geos){
    const mesh=new T.InstancedMesh(g,mat,matrices.length)
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m))
    scene.add(mesh)
  }
  return {road,patch}
}
