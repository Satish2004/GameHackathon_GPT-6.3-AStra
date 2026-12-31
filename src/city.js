import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {canvasTexture} from './materials.js'
import {clamp,dist} from './combat.js'

const PI=Math.PI
const boxGeo=new T.BoxGeometry()
const cylinder=new T.CylinderGeometry(1,1,1,16)
const globe=new T.SphereGeometry(1,16,10)
const flat=new T.PlaneGeometry()
function piece(g,geo,material,x,y,z,a,b,c){
  const m=new T.Mesh(geo,material)
  m.position.set(x,y,z);m.scale.set(a,b,c)
  m.receiveShadow=true
  g.add(m)
  return m
}
const block=(p,m,...arr)=>piece(p,boxGeo,m,...arr)
const bar=(p,m,x,y,z,r,h)=>piece(p,cylinder,m,x,y,z,r,h,r)
const panel=(p,m,x,y,z,w,h)=>piece(p,flat,m,x,y,z,w,h,1)
const finish=(color,roughness=.71,metalness=.05)=>new T.MeshStandardMaterial({color,roughness,metalness})
const ink=color=>new T.MeshBasicMaterial({color})
const paint=texture=>new T.MeshBasicMaterial({map:texture})
function label(text,bg,fg,sub=''){
  return paint(canvasTexture(768,152,(c,w,h)=>{
    c.fillStyle=bg;c.fillRect(0,0,w,h)
    c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle'
    c.font='900 '+(sub?78:88)+'px sans-serif'
    c.fillText(text,w/2,sub?57:82,w-24)
    if(sub){c.font='bold 34px sans-serif';c.fillText(sub,w/2,122,w-16)}
    c.strokeStyle=fg;c.strokeRect(6,6,w-12,h-12)
  }))
}

// Batch fixed street furniture by material and district to keep draw calls low.
function batch(g){
  g.updateMatrixWorld(true)
  const inv=g.matrixWorld.clone().invert(),groups=new Map()
  g.traverse(m=>{
    if(!m.isMesh)return
    const list=groups.get(m.material)||[]
    list.push(m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld)))
    groups.set(m.material,list)
  })
  g.clear()
  groups.forEach((geo,mat)=>{
    const obj=new T.Mesh(mergeGeometries(geo),mat)
    obj.receiveShadow=true
    g.add(obj)
    for(const a of geo)a.dispose()
  })
  return g
}
export function city(panos,atlas){
  const graphite=finish(0x1c292f,.43,.58),silver=finish(0x9e9c91,.28,.79),rubber=finish(0x111414)
  const concrete=finish(0x837e70),white=finish(0xded7bf),orange=finish(0xe09b1d)
  const glass=finish(0x263f4e,.14,.75),green=finish(0x116147,.31,.58)
  const warm=ink(0xffde97),lit=ink(0xfff6d7)
  const wood=finish(0xe1ae81),lightWood=finish(0xffdda6),metal=finish(0x853323,.45,.39)
  const colors=[finish(0xae7c61),finish(0x90a39a),finish(0x9c947c),finish(0xb9956d)]
  const shopNames=[
    ['शर्मा चाय','SHARMA CHAI','#6d2412','#ffdb84'],['भारत स्टोर्स','BHARAT STORES','#145275','#f6eee2'],
    ['मोहन स्वीट्स','MOHAN SWEETS','#bb461d','#fff4db'],['रायपुर मोटर्स','RAIPUR MOTORS','#19372e','#b3fdce']
  ].map(([hindi,en,bg,fg])=>label(hindi,bg,fg,en))
  const signs=[label('तेलीबांधा  •  MARINE DRIVE','#104d43','#fffbd7'),label('घड़ी चौक  •  GHADI CHOWK','#104d43','#fffbd7'),label('नया रायपुर  •  NAYA RAIPUR','#104d43','#fffbd7')]
  const glowMap=canvasTexture(128,128,c=>{
    const grad=c.createRadialGradient(64,64,0,64,64,64)
    ;[[0,1],[.09,.64],[.28,.15],[1,0]].forEach(([n,a])=>grad.addColorStop(n,'rgba(255,255,255,'+a+')'))
    c.fillStyle=grad;c.fillRect(0,0,128,128)
  })
  const glowMat=new T.SpriteMaterial({map:glowMap,color:0xffab47,blending:T.AdditiveBlending,transparent:true,opacity:.72,depthWrite:false})
  const hazeMat=new T.MeshBasicMaterial({map:glowMap,transparent:true,opacity:.13,color:0xffb665,depthWrite:false,blending:T.AdditiveBlending})
  const [shopfront,corrugated,plaster,planks]=[0,1,2,3].map(i=>canvasTexture(624,624,c=>{
    c.drawImage(atlas,i%2*627+1,(i>>1)*627+1,624,624,0,0,624,624)
  }))
  const chai=paint(shopfront)
  const shutter=new T.MeshStandardMaterial({map:corrugated,metalness:.28,roughness:.55})
  for(const m of [...colors,concrete,metal,white,orange,green]){
    m.map=plaster
    m.bumpMap=plaster
    m.bumpScale=.0028
  }
  wood.map=lightWood.map=planks
  const warning=paint(canvasTexture(256,256,(c)=>{
    c.fillStyle='#f4cc54';c.fillRect(0,0,256,256)
    c.fillStyle='#201a18';c.font='bold 183px sans-serif';c.textAlign='center';c.fillText('!',128,196)
    c.lineWidth=12;c.strokeStyle='#27221c';c.strokeRect(10,10,236,236)
  }))
  const world=new T.Group(),breakables=[]
  const districts=[]
  for(let i=0;i<3;i++){
    const root=new T.Group(),staticGeo=new T.Group()
    world.add(root);root.add(staticGeo)
    root.position.x=(i-1)*24
    districts.push(root)
    const g=staticGeo
    const w=i===0?35:24.6
    const mural=paint(panos[i].picture)
    mural.fog=false
    const edge=i===0?-2.61:i===1?-1.32:-1.18
    const view=panel(g,mural,i===0?2.75:0,w/6+edge,-14.8,w,w/3)
    view.renderOrder=-1
    const sky=paint(canvasTexture(512,192,(c,w,h)=>{
      // Continue the cloud texture above the scenic plate on tall displays.
      c.save()
      c.translate(0,h)
      c.scale(1,-1)
      const strip=i===1?13:61
      c.drawImage(panos[i].picture.image,0,0,1254,strip,0,0,w,i===1?8:23)
      c.restore()
      const grad=c.createLinearGradient(0,0,0,h)
      const skyColor=['#324558','#142338','#87aec7'][i]
      grad.addColorStop(0,skyColor);grad.addColorStop(i===1?.968:.895,skyColor);grad.addColorStop(1,skyColor+'00')
      c.fillStyle=grad;c.fillRect(0,0,w,h)
    }))
    sky.fog=false
    panel(g,sky,view.position.x,edge+w/3+9.98,-14.8,w,20)
    // Street closures beyond the two ends of the playable boulevard.
    if(i!==1){
      const end=new T.Group()
      end.position.x=i===2?13.15:-13.15
      end.rotation.y=i===2?-PI/2:PI/2
      g.add(end)
      for(let k=-2;k<=2;k++){
        block(end,colors[(k+2)%4],k*5,4.24,-.73,5,8.5,1.4)
        panel(end,k%2===0?shutter:chai,k*5,1.32,0,4.57,2.63)
        panel(end,shopNames[(k+2)%4],k*5,2.94,.12,4.63,.71)
        for(let level=0;level<2;level++){
          block(end,white,k*5,level*2.42+3.54,.15,5,.12,.71)
          for(const side of [-1,1])panel(end,level===0?glass:warm,k*5+side,level*2.42+4.72,0,1.4,1.61)
        }
      }
    }
    // Elevated promenade with cast concrete piers and steel rails.
    block(g,concrete,0,.07,-4.95,24,.14,.62)
    block(g,concrete,0,.08,5.21,24,.16,.56)
    for(const s of [-1,1]){
      for(let k=0;k<32;k++)block(g,k%2?rubber:orange,(k-15.5)*.75,.085,s>0?4.93:-4.63,.75,.169,.068)
    }
    if(!i){
      for(let j=-6;j<=6;j++){
        const x=j*1.95
        block(g,concrete,x,.446,-4.91,.22,.66,.24)
        block(g,graphite,x,.806,-4.91,.25,.054,.28)
        block(g,warm,x,.78,-4.771,.12,.04,.019)
      }
      for(const y of [.31,.49,.64,.828])block(g,silver,0,y,-4.91,24,.033,.041)
    }else{
      block(g,graphite,0,.18,-5.12,24,.09,.14)
      for(let k=-10;k<=10;k++)block(g,white,k*1.17,.011,-2.5,.69,.009,.074)
      for(const x of [-5.4,5.4]){
        for(let k=0;k<9;k++)block(g,white,x,.009,k*.8-3,1.26,.008,.27)
      }
    }
    for(const x of [-10,-4.15,4.15,10]){
      const z=-4.9
      bar(g,graphite,x,.44,z,.12,.83)
      bar(g,graphite,x,1.71,z,.051,3.27)
      for(const y of [.2,.53,.77,2.79,3.1])bar(g,silver,x,y,z,.074,.045)
      for(const d of [-1,1]){
        const lamp=x+.31*d
        bar(g,graphite,lamp,2.98,z,.118,.15)
        block(g,graphite,x+d*.15,2.88,z,.41,.064,.058)
        piece(g,globe,lit,lamp,3.165,z,.124,.2,.124)
        bar(g,graphite,lamp,3.36,z,.164,.048)
        const sprite=new T.Sprite(glowMat)
        root.add(sprite);sprite.position.set(lamp,3.13,z+.12);sprite.scale.setScalar(1.85)
        const shaft=panel(g,hazeMat,lamp,2.28,z+.035,1.37,3.5)
        shaft.rotation.z=-.13*d
      }
      if(x===-10)panel(g,signs[i],x,2.25,z+.1,3,.63)
    }
    for(const side of [-1,1]){
      for(let j=0;j<4;j++){
        if(side===-1&&(j===1||j===2))continue
        const x=(j-1.5)*6, z=side*7.78
        const shop=new T.Group();g.add(shop)
        shop.position.set(x+(i===0&&side<0?Math.sign(x)*1.24:0),0,z);shop.rotation.y=side===1?PI:0
        const floors=2+(i+j)%3
        const height=3.1*floors
        block(shop,colors[(i+j)%4],0,height/2,0,5.95,height,4)
        block(shop,white,0,height,0,6,.2,4.2)
        bar(shop,rubber,.6,height+.59,0,.61,1.18)
        bar(shop,graphite,.6,height+1.17,0,.65,.08)
        for(let f=1;f<floors;f++){
          for(let k=-1;k<2;k++){
            block(shop,white,k*1.73,f*3.1+1.49,2,1.39,1.82,.12)
            block(shop,(k+j+f)%4===1?warm:glass,k*1.73,f*3.1+1.49,2.07,1.24,1.67,.05)
            block(shop,graphite,k*1.73,f*3.1+1.49,2.12,.053,1.71,.05)
          }
          block(shop,white,0,f*3.1,2.29,5.87,.16,.89)
          block(shop,silver,0,f*3.1+.86,2.7,5.87,.05,.05)
          for(let n=0;n<18;n++)bar(shop,graphite,(n-8.5)*.335,f*3.1+.46,2.7,.019,.84)
        }
        block(shop,graphite,0,1.37,2,5.56,2.75,.19)
        if((i+j)%2===0){
          panel(shop,chai,-1.34,1.21,2.105,2.56,2.41)
          panel(shop,shutter,1.34,1.21,2.105,2.56,2.41)
          block(shop,white,0,1.23,2.124,.09,2.41,.12)
        }else panel(shop,shutter,0,1.23,2.102,5.14,2.44)
        panel(shop,shopNames[(i+j)%4],0,2.76,2.19,5.63,.78)
        for(const n of [-1,1])block(shop,concrete,2.79*n,1.46,2.21,.24,2.92,.41)
        block(shop,colors[(i+j+1)%4],0,2.276,2.53,5.47,.12,.81).rotation.x=.16
        block(shop,warm,0,2.14,2.8,4.91,.048,.05)
      }
    }

    // Three-wheeler with fabric hood, split windscreen, chrome rails and lamps.
    const auto=new T.Group();g.add(auto)
    auto.position.set(i===1?-5.55:5.7,0,-3.6)
    auto.rotation.y=i===1?.43:PI-.49
    block(auto,graphite,0,.33,0,2.44,.21,1.28)
    block(auto,green,-.47,.64,0,1.54,.52,1.32)
    block(auto,rubber,-.34,1.04,0,.73,.16,1.14)
    for(const s of [-1,1]){
      block(auto,rubber,-1.12,1.43,.52*s,.25,1.2,.17)
      bar(auto,silver,-.72,1.35,.57*s,.036,1.2)
      bar(auto,graphite,.39,1.27,.58*s,.038,1.5)
      block(auto,orange,-.75,1.85,.589*s,1,.19,.05)
      block(auto,orange,.94,.94,.57*s,.7,.48,.07)
      block(auto,glass,1.02,1.42,0,.08,.99,1.08).rotation.z=.33
      block(auto,orange,1.02,1.42,.57*s,.088,1.04,.088).rotation.z=.33
      block(auto,silver,1.23,.66,.39*s,.19,.078,.31)
      piece(auto,globe,lit,1.25,.789,.39*s,.095,.088,.095)
    }
    block(auto,green,1.15,.692,0,.25,.5,1.19)
    block(auto,orange,1.18,.98,0,.16,.2,1.18)
    block(auto,rubber,-.18,1.96,0,2.3,.18,1.37)
    block(auto,orange,-.15,1.88,0,2.31,.074,1.382)
    for(const [x,z] of [[1.05,0],[-.86,.635],[-.86,-.635]]){
      const tire=bar(auto,rubber,x,.282,z,.285,.185);tire.rotation.x=PI/2
      bar(auto,silver,x,.282,z,.143,.198).rotation.x=PI/2
      bar(auto,graphite,x,.282,z,.091,.214).rotation.x=PI/2
    }

    for(const [x,z,kind] of [[-3.3,-3.42,0],[-3.95,-3.35,1],[3.34,-3.57,1],[6.94,1.45,0],[-6.95,1.19,1],[2.86,3.97,0],[-2.26,3.99,0]]){
      const prop=new T.Group()
      if(kind){
        bar(prop,metal,0,.44,0,.296,.865)
        for(const y of [.042,.265,.631,.86])bar(prop,silver,0,y,0,.305,.043)
        bar(prop,orange,0,.45,0,.3,.154)
        for(const q of [0,PI*.5,PI,PI*1.5]){const mark=panel(prop,warning,.305*Math.sin(q),.46,.305*Math.cos(q),.14,.14);mark.rotation.y=q;mark.rotation.z=PI*.25}
        bar(prop,graphite,.108,.89,0,.054,.025)
      }else{
        block(prop,wood,0,.325,0,.664,.65,.665)
        for(const s of [-1,1]){
          block(prop,lightWood,0,.324,s*.34,.81,.073,.026).rotation.z=s*.76
          for(const t of [-1,1]){
            block(prop,lightWood,s*.318,.32,t*.32,.061,.651,.063)
            block(prop,lightWood,0,.325+t*.282,s*.333,.667,.072,.05)
          }
        }
      }
      batch(prop)
      prop.position.set(x,0,z)
      prop.rotation.y=x*2.37
      root.add(prop)
      breakables.push({obj:prop,kind,x,z,arena:i,broken:false})
    }
    batch(staticGeo)
  }
  return {world,districts,breakables,glowMap}
}

export function constrain(p,objects,explode){
  for(const prop of objects){
    if(prop.broken)continue
    const d=dist(prop,p)
    if(d<.634){
      if(Math.hypot(p.kx,p.kz)>1.42){
        explode(prop)
      }else{
        const k=(.635-d)/Math.max(.001,d)
        p.x+=(p.x-prop.x)*k;p.z+=(p.z-prop.z)*k
      }
    }
  }
  p.z=clamp(p.z,-4,4)
}
