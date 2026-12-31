import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {canvasTexture} from './materials.js'
import {clamp,lerp} from './combat.js'

const pi=Math.PI
const cube=new T.BoxGeometry(),sheet=new T.PlaneGeometry()
const paint=(color,metalness=.4,roughness=.31)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
const lamp=(color,strength=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(strength),side:T.DoubleSide})
function add(group,geo,mat,x=0,y=0,z=0,w=1,h=1,l=1){
  const mesh=new T.Mesh(geo,mat)
  mesh.position.set(x,y,z);mesh.scale.set(w,h,l)
  group.add(mesh);return mesh
}
const box=(group,mat,...a)=>add(group,cube,mat,...a)
function bar(group,mat,a,b,r){
  const u=new T.Vector3(...a),v=new T.Vector3(...b),d=u.distanceTo(v)
  const m=add(group,new T.CylinderGeometry(r,r,d,8),mat)
  m.position.copy(u).lerp(v,.5)
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize())
  return m
}
export function consolidate(group){
  const list=new Map()
  group.updateMatrixWorld(true)
  const inv=group.matrixWorld.clone().invert()
  group.traverse(m=>{
    if(!m.isMesh)return
    const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()
    g.applyMatrix4(inv.clone().multiply(m.matrixWorld))
    if(!list.has(m.material))list.set(m.material,[])
    list.get(m.material).push(g)
  })
  group.clear()
  for(const [mat,geos] of list){
    const g=mergeGeometries(geos)
    add(group,g,mat)
    for(const a of geos)a.dispose()
  }
}
// Sculpt a continuous panel along longitudinal body sections. Split the
// normals at hard seams and weld the highlights through the curved wings.
function panel(root,mat,sections){
  const points=[],indices=[],n=sections[0].length
  sections.forEach((row,i)=>row.forEach(([x,y,z],j)=>{
    points.push(x,y,z)
    if(i&&j){
      const k=i*n+j
      indices.push(k-n-1,k-1,k,k-n-1,k,k-n)
    }
  }))
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2))
  g.setIndex(indices);g.computeVertexNormals();add(root,g,mat)
}
function wheel(tyre,metal,dark,rim,disc){
  const g=new T.Group()
  const core=(r,depth,x,m)=>add(g,new T.CylinderGeometry(r,r,depth,40),m,x).rotation.z=pi/2
  const ring=(r,thickness,x,m)=>add(g,new T.TorusGeometry(r,thickness,8,44),m,x).rotation.y=pi/2
  core(.345,.235,0,tyre);ring(.304,.042,.104,tyre);ring(.304,.042,-.104,tyre)
  core(.247,.021,.127,dark);core(.196,.014,.14,disc)
  ring(.248,.012,.147,rim);ring(.23,.009,.149,metal)
  for(let i=0;i<10;i++){
    const a=i*pi/5
    const spoke=box(g,metal,.154,.134*Math.cos(a),.134*Math.sin(a),.018,.206,i%2?.017:.032)
    spoke.rotation.x=a+.21
    bar(g,dark,[.166,.08*Math.cos(a),.08*Math.sin(a)],[.167,.207*Math.cos(a+.15),.207*Math.sin(a+.15)],.005)
  }
  core(.059,.035,.157,metal);core(.042,.014,.178,dark);core(.018,.016,.186,rim)
  consolidate(g)
  return g
}
export function vehicle(id,glow){
  const group=new T.Group(),body=new T.Group(),fixed=new T.Group()
  group.add(body);body.add(fixed)
  const color=id?0xf63814:0x008ef4
  const base=new T.MeshPhysicalMaterial({color,metalness:.54,roughness:.21,clearcoat:1,clearcoatRoughness:.12,side:T.DoubleSide})
  const glass=paint(0x122637,.64,.13),rubber=paint(0x101216,.02,.84),trim=paint(0x19212c,.63,.32)
  const alloy=paint(0x8e9aa8,.88,.21),brushed=paint(0x59626b,.58,.42)
  const accent=paint(id?0xff9a34:0x67e8ff,.42,.19)
  const black=lamp(0x06090c),tail=lamp(0xff1008,2.4),head=lamp(0xe5faff,4)
  const back=id?2.29:2.23
  // z, half-width, shoulder, centre of bonnet/deck
  const form=[
    [-2.27,.77,.454,.48],[-2.21,.93,.513,.55],[-1.98,.99,.627,.603],[-1.53,1.017,.742,.659],
    [-1.22,1.016,.749,.692],[-.97,1.002,.73,.724],[-.53,.957,.728,.766],[.18,.948,.732,.774],
    [.72,.993,.785,.79],[1.27,1.037,.853,.838],[1.6,1.044,.856,.832],[2.04,1.02,.812,.796],[back,.943,.773,.762]]
  const half=sign=>form.slice(1).flatMap((b,i)=>{
    const a=form[i],n=Math.ceil((b[0]-a[0])/.043)
    return Array.from({length:n+Number(i===form.length-2)},(_,j)=>{
      const [z,w,y,h]=b.map((v,k)=>lerp(a[k],v,j/n))
      const dist=Math.abs(z)-1.423
      const arch= Math.abs(dist)<.396?.348+Math.sqrt(.396**2-dist**2):.167
      const top=Math.max(arch+.049,y),x=w*sign
      return [[x*.946,arch,z],[x*.988,arch+.01,z],[x,lerp(arch,top,.68),z],[x*.977,top-.031,z],[x*.917,top,z],[x*.779,lerp(top,h,.55),z],[x*.62,h,z],[0,h+.013,z]]
    })
  })
  // The cockpit glass sits inside a painted perimeter and pillars.
  const roof=[[-1.04,.761,.724,.745],[-.88,.764,.736,.847],[-.38,.705,.754,1.123],[-.17,.682,.762,1.187],
    [.13,.685,.766,1.207],[.51,.68,.781,1.187],[.79,.694,.798,1.117],[1.37,.761,.838,.911],[1.66,.798,.838,.844]]
  const bulbs=[]
  function glowAt(x,y,z,c,size,opacity){
    const f=new T.Sprite(new T.SpriteMaterial({map:glow,color:c,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity}))
    f.position.set(x,y,z);f.scale.set(size,size*.54,1)
    body.add(f);return f
  }
  for(const s of [-1,1]){
    const sections=half(s)
    panel(fixed,base,sections)
    panel(fixed,glass,roof.map(([z,w,y,h])=>[[s*w*1.09,y-.021,z],[s*w,h-.058,z],[s*w*.86,h-.013,z],[0,h+.025,z]]))
    panel(fixed,base,roof.slice(2,6).map(([z,w,y,h])=>[[s*w*1.014,h-.067,z],[s*w*.84,h+.006,z],[0,h+.038,z]]))
    for(const [a,b] of [[0,2],[2,3],[3,5],[5,6],[6,8]]){
      const pos=i=>[s*roof[i][1]*1.012,roof[i][3]-.044,roof[i][0]]
      bar(fixed,base,pos(a),pos(b),a===6?.054:.031)
    }
    bar(fixed,trim,[.82*s,.786,.41],[.685*s,1.154,.43],.035)
    bar(fixed,base,[.82*s,.76,-.982],[.86*s,.82,1.35],.038)
    bar(fixed,trim,[s*.84,.78,-.57],[s*1.065,.86,-.56],.019)
    add(fixed,new T.SphereGeometry(1,16,8),base,s*1.067,.864,-.575,.129,.058,.085)
    box(fixed,trim,s*1.062,.87,-.516,.167,.06,.018)
    box(fixed,trim,s*.942,.139,.02,.117,.102,2.13)
    box(fixed,accent,s*1.006,.173,.008,.009,.018,1.91)
    box(fixed,trim,s*.953,.648,.347,.018,.027,.167)
    bar(fixed,trim,[s*.964,.19,-.84],[s*.977,.68,-.63],.009)
    bar(fixed,trim,[s*.974,.18,.76],[s*.987,.71,.587],.009)
    for(const j of [-1,1]){
      // Form a separate flared lip over each tyre.
      panel(fixed,base,Array.from({length:30},(_,i)=>{
        const theta=i*pi/29,z=1.423*j+.395*Math.cos(theta),y=.346+.395*Math.sin(theta)
        const x=s*(j<0?1.012:1.038)
        return [[x,y,z],[x*1.011,y+.018,z],[x*.949,y+.049,z]]
      }))
    }
    box(fixed,trim,s*.641,.419,-2.244,.47,.133,.087).rotation.z=.1*s
    for(let j=0;j<2;j++)box(fixed,head,s*.636,.418+j*.041,-2.292,.398,.017,.02).rotation.z=.099*s
    glowAt(s*.647,.44,-2.319,0xceeaff,1.56,.68)
    box(fixed,black,s*.664,.626,back+.017,.505,.145,.035).rotation.z=s*.065
    for(let j=0;j<2;j++){
      const y=.601+.056*j
      box(fixed,tail,s*.665,y,back+.059,.428,.024,.035).rotation.z=s*.065
    }
    bulbs.push(glowAt(s*.652,.633,back+.105,0xff1907,1.33,.64))
    box(fixed,trim,s*.759,.38,back+.018,.287,.174,.033)
    for(let j=-2;j<=2;j++)box(fixed,black,s*.759,.38+j*.029,back+.041,.245,.012,.018)
    for(let j=0;j<=1;j++){
      const x=s*(.654+j*.153)
      const pipe=new T.CylinderGeometry(.073,.073,.2,24)
      add(fixed,pipe,alloy,x,.219,back+.031).rotation.x=pi/2
      add(fixed,new T.CylinderGeometry(.057,.057,.018,20),black,x,.219,back+.13).rotation.x=pi/2
    }
    if(id){
      bar(fixed,trim,[s*.53,.795,1.975],[s*.53,1.005,2.125],.034)
      box(fixed,base,s*.941,1.015,2.13,.023,.169,.36)
    }
  }
  // Bumpers, splitter, side intakes, diffuser, rear light strip and number plate.
  box(fixed,trim,0,.217,0,1.72,.172,4.42)
  box(fixed,base,0,.342,-2.173,1.715,.288,.189)
  box(fixed,black,0,.274,-2.28,.954,.184,.035)
  for(let side of [-1,1]){
    box(fixed,black,side*.696,.275,-2.277,.271,.136,.027)
    for(let j=0;j<3;j++)box(fixed,trim,side*.696,.232+j*.04,-2.301,.253,.019,.021)
    bar(fixed,trim,[side*.28,.57,-2.073],[side*.42,.713,-1.225],.019)
  }
  for(let i=-7;i<=7;i++)box(fixed,trim,i*.06,.276,-2.305,.015,.163,.022).rotation.z=i*.027
  box(fixed,trim,0,.156,-2.154,1.826,.073,.322)
  box(fixed,base,0,.469,back-.097,1.884,.604,.198)
  box(fixed,trim,0,.214,back-.026,1.901,.233,.159)
  for(let i=-3;i<=3;i++)box(fixed,black,i*.147,.158,back+.061,.027,.152,.195).rotation.x=-.32
  box(fixed,trim,0,.629,back+.014,1.62,.125,.036)
  box(fixed,tail,0,.641,back+.035,1.18,.016,.018)
  box(fixed,tail,0,.818,back+.012,.442,.021,.045)
  box(fixed,trim,0,.801,back-.081,1.88,.049,.16)
  if(id)box(fixed,trim,0,1.02,2.135,1.9,.046,.242).rotation.x=-.1
  const plate=new T.MeshBasicMaterial({map:canvasTexture(384,96,(c,w,h)=>{
    c.fillStyle='#eaf1e6';c.fillRect(0,0,w,h);c.fillStyle='#0b1423';c.textAlign='center';c.font='900 64px sans-serif'
    c.fillText(id?'AKHIL':'SATISH',202,73);c.fillStyle='#1359a6';c.fillRect(0,0,34,h)
  })})
  add(fixed,sheet,plate,0,.446,back+.027,.527,.134)
  consolidate(fixed)
  const wheels=[],jets=[]
  for(const side of [-1,1]){
    for(const axle of [-1,1]){
      const hub=new T.Group(),w=wheel(rubber,alloy,trim,accent,brushed)
      hub.position.set(side*(axle<0?.864:.883),.348,axle*1.423)
      hub.rotation.y=side<0?pi:0;hub.add(w);group.add(hub)
      wheels.push({hub,w,side,axle})
    }
    const flame=new T.Group()
    body.add(flame);flame.position.set(side*.73,.221,back+.153)
    for(const [width,len,c] of [[.127,1.05,0x00acff],[.081,.77,0xccffff]]){
      const mat=lamp(c,2)
      Object.assign(mat,{transparent:true,blending:T.AdditiveBlending,opacity:.77,depthWrite:false})
      add(flame,new T.ConeGeometry(width,len,12),mat,0,0,len/2).rotation.x=pi/2
    }
    jets.push([flame,glowAt(side*.72,.23,back+.41,0x0bbcff,2.95,1)])
  }
  const shadow=new T.MeshBasicMaterial({map:canvasTexture(128,256,(c,w,h)=>{
    for(let i=0;i<32;i++){
      c.fillStyle='rgba(0,0,0,.10)'
      c.beginPath()
      c.roundRect(i,1.42*i,w-2*i,h-2.84*i,30-i*.5);c.fill()
    }
  }),transparent:true,opacity:.84,depthWrite:false})
  add(group,sheet,shadow,0,.044,0,2.77,5.43).rotation.x=-pi/2
  function animate(p,t){
    for(const {hub,w,side,axle} of wheels){
      hub.rotation.y=(side<0?pi:0)-(axle<0?p.steer*.34:0)
      w.rotation.x=p.spin*side
    }
    body.rotation.x=clamp(p.accel*.002,-.034,.026)
    body.rotation.z=p.steer*clamp(p.speed/40)*.022
    tail.color.set(0xff1707).multiplyScalar(p.brake?8:2.4)
    for(const b of bulbs)b.material.opacity=p.brake?1:.44
    for(const [jet,light] of jets){
      jet.visible=light.visible=p.boost
      jet.scale.z=.78+Math.sin(t*45)*.15+Math.cos(t*73)*.19
    }
  }
  return {group,animate}
}
