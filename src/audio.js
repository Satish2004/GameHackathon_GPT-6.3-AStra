// Real-time game feedback. A short noise impulse plus a pitched transient
// follows the movement of a punch, block or impact.
export function soundEffects(opt){
  let ctx,master,noise,weather,motor,exhaust,rubber
  const revs=[]
  function initialize(){
    if(!window.AudioContext)return
    if(ctx){ctx.resume();return}
    ctx=new AudioContext()
    master=ctx.createGain();master.connect(ctx.destination)
    master.gain.value=opt.sound?.52:0
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const data=noise.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    const rain=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
    weather=ctx.createGain()
    weather.gain.value=0;rain.buffer=noise;rain.loop=true
    filter.frequency.value=1500
    rain.connect(filter).connect(weather).connect(master);rain.start()
    motor=ctx.createGain();motor.gain.value=0
    exhaust=ctx.createBiquadFilter();exhaust.frequency.value=220
    exhaust.connect(motor).connect(master)
    for(const multiple of [1,2.01,3.99]){
      const src=ctx.createOscillator()
      src.type=multiple===1?'sawtooth':'triangle'
      src.connect(exhaust);src.start()
      revs.push({src,multiple})
    }
    const slip=ctx.createBiquadFilter()
    slip.type='bandpass';slip.frequency.value=1200;slip.Q.value=4
    rubber=ctx.createGain();rubber.gain.value=0
    rain.connect(slip).connect(rubber).connect(master)
  }
  function play(type,name){
    if(!ctx||!opt.sound)return
    const now=ctx.currentTime
    function hit(hz,to,amp,t,texture=false,delay=0){
      const a=now+delay,env=ctx.createGain()
      let src,osc
      if(texture){
        src=ctx.createBufferSource();src.buffer=noise
        osc=ctx.createBiquadFilter();osc.type='lowpass';src.connect(osc)
      }else{
        src=osc=ctx.createOscillator();src.type='sine'
      }
      osc.frequency.setValueAtTime(hz,a)
      osc.frequency.exponentialRampToValueAtTime(to,a+t)
      env.gain.setValueAtTime(.0001,a)
      env.gain.exponentialRampToValueAtTime(amp,a+.009)
      env.gain.exponentialRampToValueAtTime(.0001,a+t)
      osc.connect(env).connect(master)
      src.start(a);src.stop(a+t+.02)
    }
    switch(type){
      case 'walk':
      case 'pyro':
        hit(125,31,1.1,1.2);hit(8300,210,.72,1.64,true)
        for(let j=0;j<3;j++)hit(2200,450,.31,1.7,true,.16*j)
        break
      case 'tick':hit(462,452,.23,.27);break
      case 'go':hit(924,900,.32,.63);hit(135,42,.61,.53);break
      case 'nitro':hit(540,7200,.45,.9,true);hit(64,130,.58,.59);break
      case 'bump':hit(131,34,.94,.48);hit(5100,91,1,.53,true);break
      case 'boom': hit(170,24,1.5,.99);hit(4800,90,1.9,1.32,true);break
      case 'smash': hit(3300,150,.94,.48,true);break
      case 'block': hit(400,90,.43,.22);hit(7600,1600,.91,.18,true);break
      case 'hit': hit(195,39,1.12,.32);hit(7700,80,1.23,.31,true);hit(178,52,.52,.48,false,.042);break
      case 'swing': hit(250,2300,.32,name==='kick'?.58:.32,true);break
      case 'start': hit(950,230,.24,.19);hit(120,44,.75,.69);break
      case 'bell': for(let i=0;i<3;i++)hit(614+i*431,612+i*431,.18,.98-i*.12);break
      case 'finish': hit(108,26,1,1.5);hit(5500,90,.71,1.45,true);break
      case 'click': hit(450,200,.23,.09);break
    }
  }
  function volume(wet,car,preview=0){
    if(!ctx)return
    master.gain.setTargetAtTime(opt.sound?.52:0,ctx.currentTime,.045)
    weather.gain.setTargetAtTime(wet*.08,ctx.currentTime,.23)
    const rpm=car?car.rpm+preview:0
    motor.gain.setTargetAtTime(car?.14:0,ctx.currentTime,.045)
    rubber.gain.setTargetAtTime(car?(car.drift*.45+car.speed*.0017):0,ctx.currentTime,.06)
    if(car){
      for(const {src,multiple} of revs)src.frequency.setTargetAtTime(multiple*rpm/48,ctx.currentTime,.036)
      exhaust.frequency.setTargetAtTime(95+rpm*.097+(car.boost?370:0),ctx.currentTime,.08)
    }
  }
  return {play,initialize,volume}
}
