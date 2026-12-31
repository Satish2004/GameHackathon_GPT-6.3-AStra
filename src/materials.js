import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {clamp} from './combat.js'
export function canvasTexture(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}

export function panorama(image,i){
  const edges=[0,421,848,1254]
  const picture=canvasTexture(1254,414,ctx=>{
    ctx.drawImage(image,0,edges[i]+1,1254,edges[i+1]-edges[i]-2,0,0,1254,414)
  })
  // Map each panorama around the horizon. Convert to scene-linear radiance
  // and expand the bright tail to form a synthetic floating-point sky probe.
  const w=512,h=256
  const ctx=picture.image.getContext('2d')
  const raw=ctx.getImageData(0,0,1254,414).data
  const data=new Uint16Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const v=y/h
    const t=Math.floor(clamp(304-(v-.5)*890,0,413))
    const u=Math.floor((Math.cos(6.28*x/w*2)*.5+.5)*1252)
    const k=(t*1254+u)*4
    const br=(raw[k]+raw[k+1]+raw[k+2])/765
    const exposure=(v<.44?.24:1.25)+Math.pow(br,8)*13
    for(let j=0;j<4;j++)data[(y*w+x)*4+j]=T.DataUtils.toHalfFloat(j===3?1:(raw[k+j]/255)**2.2*exposure)
  }
  const probe=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType)
  probe.mapping=T.EquirectangularReflectionMapping
  probe.needsUpdate=true
  return {picture,probe}
}

export function paving(){
  const N=2048, size=N*N
  const heights=new Float32Array(size), puddle=new Float32Array(size)
  const maps=Array.from({length:3},()=>new Uint8Array(size*4))
  let state=5
  function random(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
  for(let n=4;n<=N;n*=2){
    const grid=Float32Array.from({length:n*n},()=>random()-.5),mask=n-1
    const amp=n<64?.065:n<512?.095:.16
    for(let y=0,k=0;y<N;y++){
      const j=y*n/N,iy=j|0,dy=j-iy,u=iy*n,v=((iy+1)&mask)*n
      for(let x=0;x<N;x++,k++){
        const a=x*n/N,b=a|0,c=(b+1)&mask,dx=a-b
        const h=(grid[u+b]*(1-dx)+grid[u+c]*dx)*(1-dy)+(grid[v+b]*(1-dx)+grid[v+c]*dx)*dy
        heights[k]+=amp*h
        if(n<128)puddle[k]+=h*(5/Math.sqrt(n))
      }
    }
  }
  const [albedo,normal,orm]=maps
  for(let y=0,k=0;y<N;y++)for(let x=0;x<N;x++,k++){
    const b=k*4
    const h=heights[k]
    const wet=clamp(puddle[k]+.5+h*2)
    const grain=random()>.993?35:0
    const value=clamp(83+270*h-20*wet+grain,22,188)
    albedo[b]=value*.94;albedo[b+1]=value;albedo[b+2]=value*1.05
    const m=1.85-1.6*wet
    const dx=(h-heights[y*N+(x+1)%N])*m,dy=(h-heights[((y+1)%N)*N+x])*m
    const l=127/Math.sqrt(dx*dx+dy*dy+1)
    normal[b]=128+l*dx;normal[b+1]=128+l*dy;normal[b+2]=128+l
    orm[b]=clamp(.89+h)*255;orm[b+1]=clamp(.72-.63*wet+h)*255;orm[b+2]=grain?125:9
    albedo[b+3]=normal[b+3]=orm[b+3]=255
  }
  return maps.map((a,i)=>{
    const t=new T.DataTexture(a,N,N)
    t.colorSpace=i===0?T.SRGBColorSpace:T.NoColorSpace
    t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(14,7)
    t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter
    t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true
    return t
  })
}

export function street(maps){
  const [map,normalMap,orm]=maps
  const geo=new T.PlaneGeometry(80,40)
  geo.setAttribute('uv1',geo.attributes.uv)
  const base=new T.Mesh(geo,new T.MeshStandardMaterial({
    map,normalMap,roughnessMap:orm,metalnessMap:orm,aoMap:orm,roughness:.93,metalness:.38
  }))
  base.rotation.x=-Math.PI/2
  base.receiveShadow=true
  const mirror=new Reflector(geo,{textureWidth:640,textureHeight:360,multisample:0,clipBias:.002})
  mirror.rotation.x=-Math.PI/2
  mirror.position.y=.003
  const m=mirror.material
  m.transparent=true
  m.depthWrite=false
  m.uniforms.grain={value:normalMap}
  m.uniforms.pbr={value:orm}
  m.uniforms.wet={value:.48}
  m.vertexShader=`
    uniform mat4 textureMatrix;
    varying vec4 at;
    varying vec2 st;
    void main(){
      at=textureMatrix*vec4(position,1.);
      st=uv*vec2(14.,7.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`
  m.fragmentShader=`
    varying vec4 at;
    varying vec2 st;
    uniform sampler2D tDiffuse,grain,pbr;
    uniform float wet;
    void main(){
      float smoothness=1.-texture2D(pbr,st).g;
      vec2 warp=texture2D(grain,st).xy-.5;
      vec2 u=at.xy/at.w+warp*vec2(.123,.51);
      vec2 v=vec2(0.,.018*(1.-smoothness));
      vec3 light=texture2D(tDiffuse,u).rgb*.5+texture2D(tDiffuse,u+v).rgb*.25+texture2D(tDiffuse,u-v).rgb*.25;
      gl_FragColor=vec4(light,wet*(.085+smoothness*smoothness*.9));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  mirror.renderOrder=1
  return {base,mirror}
}

export function postProcess(){
  const rt=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1)})
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const scene=new T.Scene()
  const u={image:{value:rt.texture},depth:{value:rt.depthTexture},focus:{value:4},blur:{value:0},grain:{value:0},lamps:{value:[new T.Vector3(),new T.Vector3()]},frustum:{value:new T.Vector2()},mist:{value:0}}
  const mat=new T.ShaderMaterial({
    uniforms:u,depthWrite:false,depthTest:false,
    vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D image,depth;
      uniform float focus,blur,grain,mist;
      uniform vec3 lamps[2];
      uniform vec2 frustum;
      float linearZ(vec2 p){return 8./(100.-texture2D(depth,p).r*99.92);}
      void main(){
        float z=linearZ(st);
        float coc=smoothstep(1.6,10.,abs(z-focus))*.00165;
        vec3 rgb=texture2D(image,st).rgb;
        vec2 delta=st-.5;
        vec2 stride=delta*blur;
        float occlusion=0.;
        for(int i=0;i<6;i++){
          float a=float(i)*1.0472;
          vec2 d=vec2(cos(a)*.62,sin(a));
          rgb+=texture2D(image,st+d*coc+stride*(float(i)*.18-.4)).rgb;
          float dz=z-linearZ(st+d*.009);
          occlusion+=smoothstep(.035,.15,dz)*(1.-smoothstep(.16,.78,dz));
        }
        rgb=rgb/7.*(1.-.058*occlusion);
        // Integrate inverse-square scattering along each view ray up
        // to the first opaque surface to keep shafts behind the fighters.
        vec3 ray=vec3(2.*delta*frustum,-1.);
        float lengthToDepth=z*length(ray);
        ray=normalize(ray);
        for(int i=0;i<2;i++){
          float l=dot(lamps[i],ray);
          float h=sqrt(max(.09,dot(lamps[i],lamps[i])-l*l));
          float scattering=(atan((lengthToDepth-l)/h)+atan(l/h))/h;
          rgb += vec3(1.,.5,.145)*scattering*mist;
        }
        rgb*=1.055-.62*dot(delta,delta);
        rgb+=.005*(fract(sin(dot(st+grain,vec2(12.9898,78.233)))*43758.545)-.5);
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
  return {rt,scene,camera,u}
}
