import * as T from 'three'
import {clamp,lerp,moves} from './combat.js'

const V=(...a)=>new T.Vector3(...a)
const down=V(0,-1,0), PI=Math.PI
function link(parent,x=0,y=0,z=0){
  const bone=new T.Group()
  parent.add(bone)
  bone.position.set(x,y,z)
  return bone
}
function mesh(parent,g,m,x=0,y=0,z=0){
  const part=new T.Mesh(g,m)
  part.position.set(x,y,z)
  part.castShadow=true
  part.receiveShadow=true
  parent.add(part)
  return part
}
// Horizontal cross sections trace the anatomy. Each section has a distinct
// UV span so the joint can rotate independently of the adjoining section.
function surface(parent,mat,rows,detail=24,shape=null){
  const pos=[],uv=[],index=[],color=[],side=[]
  if(rows[0][0]>rows[rows.length-1][0])rows.reverse()
  rows.forEach(([y,rx,rz,z,c,t,w,x=0],j)=>{
    for(let i=0;i<=detail;i++){
      const angle=i*2*PI/detail, sx=Math.sin(angle),sz=Math.cos(angle)
      const v={x:x+sx*rx,y,z:z+sz*rz,u:c+w*sx,v:t,sideU:0,sideV:0,blend:0,ao:1}
      if(shape)shape(v,sx,sz,j,i)
      pos.push(v.x,v.y,v.z);uv.push(v.u/1254,1-v.v/1254)
      side.push(v.sideU/1254,1-v.sideV/1254,v.blend)
      color.push(v.ao,v.ao,v.ao)
      if(j&&i){
        const k=j*(detail+1)+i,a=k-detail-2
        index.push(a,a+1,k-1,k-1,a+1,k)
      }
    }
  })
  // Close both ends, including the underside of a lifted boot and the
  // shoulder cap exposed by a high guard. Keep the rim normals continuous.
  const end=(rows.length-1)*(detail+1)
  for(let i=1;i<detail-1;i++){
    index.push(0,i+1,i,end,end+i,end+i+1)
  }
  const g=new T.BufferGeometry()
  for(const [name,array,n] of [['position',pos,3],['uv',uv,2],['color',color,3],['sideMap',side,3]])g.setAttribute(name,new T.Float32BufferAttribute(array,n))
  g.setIndex(index)
  g.computeVertexNormals()
  // Weld shading normals across the texture seam.
  const normal=g.attributes.normal
  for(let j=0;j<rows.length;j++){
    const k=j*(detail+1),avg=V().fromBufferAttribute(normal,k).add(V().fromBufferAttribute(normal,k+detail)).normalize()
    for(const i of [k,k+detail])normal.setXYZ(i,avg.x,avg.y,avg.z)
  }
  return mesh(parent,g,mat)
}

function clothing(v,s,c,j,i){
  const fold=Math.sin(j*4.1+s*2+c*2.5)*.004+Math.cos(7*s-j)*.002
  v.z+=c*fold;v.x+=s*fold
  v.ao=.94+fold*10
}
function face(parent,material,villain){
  const head=link(parent,0,.637,.049)
  // Each profile slice stores the occipital and facial contours, measured
  // against the profile atlas, as well as the width in the front projection.
  const profile=villain?[
    [1051,1152,1184,23,193],[1031,1110,1206,39,187],[1002,1069,1210,51,178],
    [961,1016,1210,60,164],[945,932,1208,68,159],[929,885,1213,72,152],
    [898,866,1218,78,141],[887,866,1235,79,137],[874,864,1240,80,133],
    [855,864,1230,81,126],[830,864,1216,82,116],[803,864,1210,81,105],
    [789,864,1223,83,100],[766,863,1218,84,92],[716,875,1203,83,77],
    [670,892,1190,78,55],[628,930,1154,68,40],[596,966,1110,43,26],[586,1024,1048,5,22]
  ]:[
    [451,1141,1172,18,184],[440,1108,1184,33,181],[416,1058,1193,49,173],
    [387,894,1193,61,164],[369,870,1214,67,155],[352,858,1204,70,149],
    [340,854,1221,73,144],[331,854,1231,74,141],[320,854,1228,75,136],
    [294,854,1211,76,123],[271,854,1204,76,112],[254,854,1214,78,106],
    [233,854,1209,80,98],[199,867,1201,85,83],[164,892,1201,94,69],
    [122,917,1220,99,53],[94,944,1223,94,43],[65,980,1191,82,33],
    [42,1010,1150,62,25],[30,1055,1128,33,19],[25,1083,1090,4,17]
  ]
  const base=villain?829:283,scale=villain?.00061:.000681
  const rows=profile.map(([t,a,b,w,y])=>[(base-t)*scale,w*.00128,(b-a)*scale*.5,((a+b)*.5-1040)*scale,villain?623:214,y,w*.57])
  surface(head,material,rows,64,(v,s,c,j,i)=>{
    const [t,a,b]=profile[j]
    const nose=clamp((b-1210)/27)
    if(c>0)v.z-=nose*.022*(1-Math.exp(-s*s*44))*c
    const scalp=t<(villain?684:184)||c<-.55
    if(scalp){
      const r=.0025*Math.sin(i*5+j*2)+.0018*Math.cos(i*2+j)
      v.x+=r*s;v.z+=r*c
    }
    v.sideU=clamp(1040+v.z/scale,a+1,b-1)
    v.sideV=t
    v.blend=1-T.MathUtils.smoothstep(c,.48,.84)
    v.ao=.97
  })
  if(villain){
    const gold=new T.MeshStandardMaterial({color:0xffbd44,metalness:.75,roughness:.22})
    for(const sign of [-1,1])mesh(head,new T.TorusGeometry(.0105,.0024,6,16),gold,sign*.102,-.026,-.023).rotation.y=PI/2
  }
  return head
}

function textile(texture){
  const mat=new T.MeshStandardMaterial({map:texture,vertexColors:true,roughness:.67,metalness:.025})
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 sideMap; varying vec3 vProfile;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvProfile = sideMap;')
    shader.fragmentShader='varying vec3 vProfile;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 texel = texture2D(map,vMapUv);
      if(vProfile.z>0.0)texel=mix(texel,texture2D(map,vProfile.xy),vProfile.z);
      diffuseColor*=texel;
    `).replace('#include <opaque_fragment>',`
      // Warm backscatter on skin and a cool wet rim on the cloth.
      float rim = pow(max(0., 1. - abs(dot(normal,normalize(vViewPosition)))), 3.);
      float skin = smoothstep(.015,.18,diffuseColor.r-diffuseColor.b);
      outgoingLight += rim * mix(vec3(.038,.066,.087),vec3(.25,.091,.044),skin);
      #include <opaque_fragment>`)
  }
  return mat
}
export class Actor{
  constructor(texture,enemy){
    this.foe=enemy
    this.group=new T.Group()
    this.root=link(this.group)
    this.mat=textile(texture)
    const b=enemy,C=b?623:213
    const bulk=b?1.13:1.065
    const part=(parent,rows,n,fn)=>surface(parent,this.mat,rows,n,fn)
    const body=this.body=link(this.root)
    const torso=[
      [-.066,.153,.099,0,535,103],[-.035,.17,.112,0,517,101],
      [0,.167,.115,0,494,100],[.034,.184,.125,0,479,98],
      [.075,.171,.112,0,454,94],[.135,.166,.108,.003,413,91],
      [.19,.17,.115,.004,385,91],[.26,.188,.125,.005,344,96],
      [.31,.203,.14,.005,315,103],[.365,.21,.149,.006,279,107],
      [.414,.22,.135,.005,250,110],[.46,.206,.114,0,223,106],
      [.485,.166,.096,0,204,85],[.513,.103,.082,.002,186,54],
      [.528,.074,.07,0,180,39],[.535,.02,.02,0,179,12]
    ]
    this.shirt=part(body,torso.map(([y,x,d,z,t,w])=>[y,x*bulk,d*bulk,z,C,t+(b?14:0),w]),40,(v,s,c,j,i)=>{
      clothing(v,s,c,j,i)
      if(c<0&&j>6){
        v.u=C+(b?1:1)*(s*65)
        v.v=(b?394:411)-j*3
      }
    })
    this.hems=this.shirt.geometry.attributes.position.array.slice()
    part(body,[[.456,.104,.102,0,C,197,30],[.505,.095,.085,.005,C,194,28],[.54,.078,.077,.009,C,193,26],[.57,.072,.077,.021,C,190,25],[.626,.068,.079,.029,C,186,25]],22,(v,s,c)=>{
      v.u=b?490+s*15:211+s*9
      v.v=b?268+c*18:211+c*12
      v.ao=.61
    })
    this.head=face(body,this.mat,b)
    if(!b){
      part(body,[[.48,.104,.091,0,301,237,15],[.52,.095,.089,0,310,226,17],[.539,.091,.084,0,310,221,14],[.541,.083,.079,0,311,220,9]],32,(v,s,c)=>{v.y-=Math.max(0,c)**6*.073})
    }
    this.hips=link(this.root)
    part(this.hips,[
      [-.199,.008,.016,0,C,587,2],[-.167,.123,.092,-.015,C,583,78],
      [-.128,.166,.114,-.015,C,566,91],[-.08,.18,.124,-.012,C,542,100],
      [-.035,.177,.119,-.008,C,b?526:521,99],[.006,.16,.105,0,C,b?519:507,96],[.023,.08,.06,0,C,501,46]
    ],32,clothing)
    this.limbs=[]
    for(const s of [-1,1]){
      // Arms are articulated from shoulder to elbow to wrist. Rounded end
      // sections overlap inside the joints to maintain a continuous silhouette.
      const arm=link(body,s*.199*bulk,.411,0),fore=link(arm,0,-.326,0),hand=link(fore,0,-.272,0)
      const a=(y,r,t,w,offset,rz=r)=>{
        // Trace each rolled sleeve and bare forearm separately. Stay inside
        // the edge of the fabric even when mipmaps sample across the seam.
        const dx=b?(t<300?2:t<365?7:t<405?13:t<568?16:5):
          t<365?-11:t<417?-9:t<501?-7:t<565?-3:-5
        const half=Math.min(w*.79,t>486&&t<572?12:22)
        return [y,r*bulk,rz*bulk,0,C+s*(offset+dx),t,s*half]
      }
      part(arm,[
        a(.087,.018,247,8,119),a(.076,.054,255,17,123),a(.035,.083,263,24,121),
        a(-.02,.091,282,26,126),a(-.075,.087,296,35,127),a(-.122,.072,314,30,134),
        a(-.184,.074,342,31,142,.084),a(-.245,.069,365,28,148,.075),
        a(-.3,.055,391,24,156),a(-.339,.054,404,23,158),a(-.374,.029,416,14,159)
      ],24,b?null:clothing)
      part(fore,[
        a(.059,.023,375,13,156),a(.03,.054,391,22,157),a(-.01,.059,408,24,162),
        a(-.052,.063,428,24,166),a(-.096,.06,444,22,173),a(-.16,.052,474,20,172),
        a(-.211,.043,501,13,178),a(-.219,.045,525,14,175),
        a(-.232,.046,530,13,175),a(-.27,.042,544,17,173),a(-.29,.027,550,13,173)
      ],24)
      if(!b)part(fore,[
        a(.025,.057,374,26,149),a(.004,.071,383,30,151),a(-.01,.065,398,31,153),
        a(-.022,.074,402,32,155),a(-.048,.07,412,29,156),a(-.058,.058,415,25,156)
      ],26,clothing)
      part(hand,[
        a(.025,.04,532,17,174),a(-.008,.046,545,18,174,.042),
        a(-.045,.061,565,16,172,.046),a(-.082,.063,592,23,170,.053),
        a(-.117,.058,610,21,170,.048),a(-.139,.041,618,16,170,.032),
        a(-.145,.006,622,3,170)
      ],24,(v,s,c,j)=>{v.y+=.002*Math.cos(s*11)*clamp(1-j/4)})
      const thumb=link(hand,-s*.039,-.045,.019)
      thumb.rotation.z=s*.35
      part(thumb,[a(.015,.015,570,6,161),a(-.021,.025,590,10,158),a(-.057,.022,602,9,156),a(-.07,.008,605,5,158)],12)

      const leg=link(this.hips,s*.097,-.1,0),shin=link(leg,0,-.434,0),boot=link(shin,0,-.422,0)
      const l=(y,r,t,w,z=0,d=r)=>[y,r*bulk,d*bulk,z,C+s*(b?65+(t-560)*.11:55+(t-560)*.121),t,w*s*.81]
      part(leg,[
        l(.091,.047,540,24),l(.054,.078,554,42),l(0,.094,589,51,0,.103),
        l(-.065,.099,624,51,0,.108),l(-.14,.093,664,48,.005,.103),
        l(-.205,.083,702,43,.006,.093),l(-.275,.078,738,39,.004,.081),
        l(-.34,.067,765,35),l(-.405,.067,806,33,.005),
        l(-.437,.062,828,32,.009),l(-.485,.037,845,22)
      ],24,clothing)
      part(shin,[
        l(.05,.046,785,21),l(.01,.068,811,32),l(-.032,.07,830,33),
        l(-.065,.064,853,32),l(-.11,.073,880,32,-.007,.081),
        l(-.16,.071,906,32,-.013,.078),l(-.215,.066,940,30,-.014),
        l(-.285,.061,974,29,-.012),l(-.317,.067,995,30,-.007),
        l(-.35,.071,1012,33),l(-.369,.055,1024,25),l(-.416,.047,1050,21),
      ],24,clothing)
      const shoe=(y,r,d,z,t,w)=>[y,r,d,z,C+s*(b?124+Math.max(t-1100,0)*.18:109+Math.max(t-1100,0)*.22)+(b?0:-5),t,w*s*.67]
      part(boot,[
        shoe(.09,.05,.061,0,1045,19),shoe(.056,.058,.069,0,1059,21),
        shoe(.003,.06,.081,.009,1090,25),shoe(-.02,.065,.095,.022,1105,25),
        shoe(-.044,.069,.134,.051,1130,29),shoe(-.054,.072,.159,.079,1146,30),
        shoe(-.069,.074,.166,.084,1165,33),shoe(-.089,.078,.166,.084,1179,34),
        shoe(-.092,.08,.169,.084,1186,34),shoe(-.118,.08,.17,.084,1193,34),
        shoe(-.121,.012,.02,.068,1195,13)
      ],28,(v,s,c)=>{v.z+=.009*Math.sign(c)*Math.sqrt(Math.abs(c))
        const back=1-T.MathUtils.smoothstep(c,-.1,.49)
        v.u=lerp(v.u,C+s*(b?127:110)-4+v.x*193,back)
        v.v=lerp(v.v,1094-v.y*423,back)
        v.ao=(v.y<-.089?.26:.91)*(1-.57*back)})
      this.limbs.push({s,arm,fore,hand,leg,shin,boot,sole:link(boot,0,-.11,.05)})
    }
    if(b)this.group.scale.setScalar(1.024)
    this.swing=0
    this.fabricVelocity=0
  }

  pose(p,time,dt,free=false,range=1.28){
    const id=p.id?-1:1, d=p.fall,walk=p.walk,gait=p.gait
    const hit=clamp(p.stun*4), bob=Math.sin(time*5.3+id)*.014
    const type=p.attack
    const m=moves[type]
    const wind=m?clamp(p.age/m.hit):0
    const extend=m?Math.pow(Math.sin(PI*.5*(wind<1?wind:clamp(1-(p.age-m.hit)/(m.duration-m.hit)))),2.4):0
    const kick=type==='kick'?extend:0
    const punch=type!=='kick'?extend:0
    const lead=type==='jab'
    const uppercut=type==='fury'?Math.sin(PI*wind):0
    const twist=(lead?1:-1)*punch
    const evade=Math.sin(clamp(p.dodge/.34)*PI)
    const guard=p.guard
    const stand=free&&!type&&!p.dodge?1:0
    this.group.position.set(p.x,0,p.z)
    this.group.rotation.y=p.yaw
    const hipHeight=1.015+bob*.66+Math.cos(2*gait)*walk*.031+stand*.088-.157*uppercut-.129*guard-.268*evade-.064*hit
    this.root.position.set(0,lerp(hipHeight,.162,d*d),-.32*d-.082*hit)
    this.root.rotation.x=-d*1.54
    this.hips.rotation.y=id*(-.25+.18*stand+.15*Math.sin(gait)*walk-.56*kick)
    this.body.rotation.set(.196-.149*stand-.21*hit+.21*uppercut+.125*punch+.28*evade-.50*kick+.16*guard,
      id*(-.49+.45*stand-.69*twist+.13*Math.sin(gait)*walk-.51*kick),id*(.17*hit-.16*kick+evade*.18),'YXZ')
    this.body.position.z=.04*punch
    this.head.rotation.set(-.081+.15*guard-.35*hit,-this.body.rotation.y*.93,hit*id*.16)
    if(p.pose){
      this.body.rotation.x-=p.pose*.13
      this.head.rotation.x+=p.pose*.075
      this.head.rotation.y+=p.pose*.44*Math.sin(time*2.45)
    }
    this.mat.emissive.setRGB(p.flash*1.1,p.flash*.33,p.flash*.08)
    // Damped cloth response to turns, impacts and stride.
    const drive=twist*.09+evade*.045+hit*.065+Math.sin(gait)*walk*.024+bob*.25
    this.fabricVelocity+=((drive-this.swing)*160-this.fabricVelocity*17)*Math.min(.04,dt)
    this.swing+=this.fabricVelocity*Math.min(.04,dt)
    const pos=this.shirt.geometry.attributes.position
    for(let i=0;i<41*7;i++){
      const idx=i*3
      const w=clamp(1-Math.abs(this.hems[idx+1]-.045)*7)
      pos.setZ(i,this.hems[idx+2]+Math.abs(this.swing)*w*Math.cos(i%41*PI/20)*.58)
      pos.setY(i,this.hems[idx+1]+this.swing*w*Math.sin(i%41*PI/10)*.34)
    }
    pos.needsUpdate=true

    for(const {s,arm,fore,hand,leg,shin,boot} of this.limbs){
      const front=s===id
      const step=walk*Math.sin(gait)*s
      const up=walk*Math.max(0,Math.cos(gait)*s)
      const thrust=front?0:kick
      // Analytic two-link IK, ankle targets stay on the street while the
      // pelvis bobs. The kick is driven through a bent knee before extension.
      const raise=type==='kick'&&!front?Math.sin(Math.PI*p.age/m.duration):0
      const stride=step*p.forward*.274
      const foot=V(s*(.213-.09*stand)+p.side*step*.255,
        .122-hipHeight+.144*up+.065*raise+1.03*thrust,
        (front?.329:-.366)*(1-stand)+stride+.09*evade)
      foot.z=lerp(foot.z,Math.min(.869,range-.19),thrust)
      foot.x=lerp(foot.x,s*.15,d)
      foot.z=lerp(foot.z,0,d)
      foot.y=lerp(foot.y,-.92,d)
      foot.x=lerp(foot.x,s*.15,thrust)
      foot.applyAxisAngle(V(0,1,0),-this.hips.rotation.y).sub(leg.position)
      const length=clamp(foot.length(),.12,.8558)
      const axis=foot.normalize()
      const flex=Math.acos(clamp((length**2-.434**2-.422**2)/(2*.434*.422),-1,1))
      const knee=V(s*.22,0,1)
      knee.addScaledVector(axis,-knee.dot(axis)).normalize()
      const offset=Math.atan2(.422*Math.sin(flex),.434+.422*Math.cos(flex))
      const upper=axis.clone().multiplyScalar(Math.cos(offset)).addScaledVector(knee,Math.sin(offset))
      const lower=axis.clone().multiplyScalar(length).addScaledVector(upper,-.434).normalize()
      leg.quaternion.setFromUnitVectors(down,upper)
      const q=new T.Quaternion().setFromUnitVectors(down,lower)
      shin.quaternion.copy(leg.quaternion).invert().multiply(q)
      boot.quaternion.copy(q).invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(.14*up-.96*thrust,-this.hips.rotation.y+s*(front?.03:.52)*(1-stand),0)))
      const driveArm=front===lead?punch:0
      // Targets are expressed in upper-body space.
      const other=front!==lead?punch:0
      const aim=V((front?.13:.08)*id,-.262+.12*guard,.203-(front?0:.087)-.135*guard)
      aim.z+=.052*bob+step*.05
      aim.x+=s*(.065+other*.06)
      aim.x+=-s*.04*guard
      aim.addScaledVector(V(0,-.2,.13),kick)
      aim.lerp(V(.06*s,-.29,-step*.19),stand)
      aim.lerp(V(s*.067,-.24,.23),hit)
      aim.lerp(V(.23*s,-.12,.14),d)
      const wrist=V(id*(front?.205:.236)-s*.093,front?.122:.157,front?.396:.219)
      wrist.x-=id*.079*guard
      wrist.y+=.048*guard+.012*Math.cos(time*6+s)
      wrist.z+=guard*(front?-.178:-.087)
      wrist.lerp(V(s*.082,-.555,-step*.25),stand)
      if(p.pose){
        // Satish salutes the crowd. Akhil spreads both arms.
        const salute=p.id||s===-1
        aim.lerp(V(s*.33,salute?.12:-.32,-.03),p.pose)
        wrist.lerp(salute?(p.id?V(s*.51,.23,.12):V(s*.19,.553,.13)):V(-s*.14,-.1,.288),p.pose)
      }
      wrist.lerp(V(s*.138,-.17,.373),hit)
      wrist.lerp(V(s*.422,-.257,.02),d)
      const straight=V(-Math.sin(this.body.rotation.y),.27,Math.cos(this.body.rotation.y)).normalize()
      // Drive across the sternum, so the fist ends in the centre of the target.
      straight.x-=.135*s
      wrist.lerp(straight.multiplyScalar(clamp(range-(front?.56:.47),.325,.61)),driveArm)
      if(!front){wrist.y-=uppercut*.28;wrist.z+=uppercut*.13}
      const wd=clamp(wrist.length(),.075,.597)
      const direction=wrist.normalize()
      const tangent=aim.addScaledVector(direction,-aim.dot(direction)).normalize()
      const proj=(.326**2+wd**2-.272**2)/(2*wd)
      const elbow=direction.clone().multiplyScalar(proj).addScaledVector(tangent,Math.sqrt(Math.max(0,.326**2-proj**2)))
      const fist=direction.clone().multiplyScalar(wd).sub(elbow).normalize()
      arm.quaternion.setFromUnitVectors(down,elbow.normalize())
      fore.quaternion.copy(arm.quaternion).invert().multiply(new T.Quaternion().setFromUnitVectors(down,fist))
      hand.rotation.set(-.26*(1-driveArm)*(1-stand),s*.23,0)
    }
  }
}
