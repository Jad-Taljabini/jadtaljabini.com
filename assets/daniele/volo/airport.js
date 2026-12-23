// The gate, moving stairs, landing gear and runway share the actual aircraft from the chase shot.
import * as T from './three.min.js';
import { mix, clamp, part } from '../kit.js';
import { vec, pi, tau, group, mesh, box, rod, lit, cloth, paint, shadow, sides, bake, ease } from './model.js';
import { passenger, ticket, suitcase, paperPlane } from './daniele.js';
import { cabinSet, inCabin } from './cabin.js';

const navy=0x102f44, yellow=0xffb131, silver=0x91a3ae;
const {sin,cos}=Math;
const badge=(root,x,y,z,w,h,write)=>{
  const panel=group(root,x,y,z);
  box(panel,navy,0,0,0,w+.047,h+.047,.075,.028);
  mesh(panel,new T.PlaneGeometry(w,h),lit(0xffffff,paint(1200,Math.round(1200*h/w),write)),0,0,.039);
  return panel;
};

function terminalSet(root) {
  const signs=group(root);
  for(const [x,w,label] of [[1.45,3.8,'MILANO MALPENSA'],[7.1,3.07,'03    BARCELONA'],[12.7,3.07,'03    BARCELONA']]) {
    const sign=badge(signs,x,2.25,-1.03,w,.51,(c,W,H)=>{
      c.fillStyle='#102639';c.fillRect(0,0,W,H);
      c.fillStyle='#ffbd30';c.fillRect(0,0,.121*W,H);
      c.fillStyle='#111f31';c.font='bold 99px sans-serif';c.fillText(x===1.45?'✈':'➜',27,H/2+32);
      c.font='bold 96px sans-serif';c.fillStyle='#fffcde';c.fillText(label,194,H/2+35,965);
    });
    for(const s of sides) rod(sign,0x41444a,s*w*.42,.23,0,s*w*.42,2,0,.018);
  }
  for(const x of [-2.4,4.35,9.96,15.61]) {
    rod(signs,0xd3dadb,x,0,-2.36,x,5,-2.36,.149);
    rod(signs,silver,x,0,-2.36,x,1.04,-2.36,.166);
    box(signs,navy,x,1.5,-2.187,.289,.491,.04);
    box(signs,yellow,x,1.324,-2.16,.27,.078,.04);
  }
  for(const x of [-2.4,1.3,5.08,9,12.95]) {
    for(let i=0;i<4;i++) {
      const px=x+.476*i;
      box(signs,navy,px,.426,-2.02,.446,.09,.486,.044);
      box(signs,navy,px,.67,-2.249,.446,.482,.069,.032).rotation.x=-.19;
      rod(signs,0x566579,px,0,-2.1,px,.4,-2.1,.033);
    }
    box(signs,silver,x+.724,.354,-2.15,1.849,.064,.05);
    shadow(root,x+.66,-2,3.1,1.3,.46);
  }
  // Queue stanchions go past in the near field as he runs to the gate.
  for(let i=0;i<6;i++) {
    const x=6.9+i*1.6; // foreground queue
    rod(signs,silver,x,0,1.1,x,.91,1.1,.031);
    rod(signs,navy,x,0,1.1,x,.047,1.1,.189,.108);
    rod(signs,navy,x,.84,1.1,x,.968,1.1,.048);
    box(signs,0x264f68,x+.8,.908,1.1,1.6,.062,.007);
  }
  bake(signs);
}

const steps=15, rise=.206, tread=.334, deck=steps*rise, door=-12.87, run=8;
function stairSet(root) {
  const g=group(root,door,0,run);
  for(let i=1;i<=steps;i++) {
    box(g,0xe6e1d7,0,i*rise-.105,-i*tread,1.409,.21,tread+.004,.014);
    box(g,yellow,0,i*rise-.017,-i*tread+.166,1.414,.035,.038);
  }
  box(g,0xe6e1d7,0,deck-.098,-5.58,1.52,.194,1.029);
  for(const s of sides) {
    const x=s*.698;
    for(let j=0;j<=5;j++) {
      const z=-tread*(3*j-.28), y=3*j*rise;
      rod(g,silver,x,y-.031,z,x,y+.978,z,.028);
    }
    for(const y of [.04,.56,1]) {
      const m=y===1?0xf9aa25:0x778893;
      rod(g,m,x,y,.094,x,deck+y,-steps*tread+.094,.034);
      rod(g,m,x,deck+y,-steps*tread+.094,x,deck+y,-6.087,.034);
    }
    box(g,0xacb9bc,x,deck*.5,-steps*tread*.5,.087,.291,5.998).rotation.x=Math.atan(rise/tread);
    box(g,silver,x,deck*.45,-4.973,.063,deck*1.1,.082);
  }
  for (const z of [-1.4,-3.65,-5.22]) {
    const height= Math.min(deck,-z*rise/tread)-.129;
    for(const s of sides) {
      rod(g,silver,.556*s,0,z,.556*s,height,z,.046);
      rod(g,navy,.479*s,.135,z,.637*s,.135,z,.141);
      rod(g,0x667387,.556*s,.256,z,.556*s,height,z-.6,.024);
    }
  }
  const framing=group(g,0,deck+1.04,-6.051);
  box(framing,0x83949e,0,0,0,1.076,2.177,.086,.04);
  box(framing,lit(0x102433),0,0,.035,.919,2.055,.052,.025);
  box(framing,lit(0xffda9b),0,.955,.064,.696,.026,.008);
  box(framing,0xfffcf5,-.995,0,-.013,.92,2.06,.124,.061).rotation.y=-.12;
  box(framing,navy,-.991,.47,.057,.197,.256,.04,.019);
  box(framing,yellow,-.991,-.64,.077,.898,.18,.042);
  bake(g);
}

function landingGear(plane) {
  const struts=[];
  for(const [x,z,r] of [[-11.56,0,.35],[2.25,-3.44,.505],[2.25,3.44,.505]]) {
    const joint=group(plane,x,-1.389,z);
    const y=1.389-(deck+1.06)+r;
    rod(joint,silver,0,0,0,0,y,0,.133,.086);
    rod(joint,0x475465,.91,-.1,0,0,y*.746,0,.067);
    rod(joint,0xdfe2df,-.082,-.323,0,-.082,y*.62,0,.063);
    for(const s of sides) {
      rod(joint,0x232527,0,y,.054*s,0,y,.35*s,r,r,30);
      rod(joint,0x8e9ba8,0,y,.349*s,0,y,.372*s,r*.593,r*.593,22);
      rod(joint,0x4a5565,0,y,.372*s,0,y,.389*s,r*.21);
    }
    bake(joint);
    struts.push(joint);
  }
  return struts;
}

function runwaySet(root) {
  const tar=paint(1024,512,(c,w,h)=>{
    c.fillStyle='#565865';c.fillRect(0,0,w,h);
    let seed=127;
    const random=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<15000;i++) {
      c.fillStyle=i%2?'#ffffff0d':'#0607120f';
      c.fillRect(random()*w,random()*h,random()*10,random()*2);
    }
    for(let i=0;i<14;i++) { c.fillStyle='#18171e30';c.fillRect(0,173+random()*183,w,random()*13); }
    c.fillStyle='#fef2c8';c.fillRect(112,252,512,9);c.fillRect(0,9,w,5);c.fillRect(0,497,w,5);
    c.fillStyle='#ffb020';c.fillRect(0,23,w,3);c.fillRect(0,483,w,3);
  });
  tar.wrapS=T.RepeatWrapping;
  tar.repeat.x=10;
  mesh(root,new T.PlaneGeometry(648,39),cloth(0xffffff,tar)).rotation.x=-pi/2;
  const lights=group(root);
  for(const s of sides) for(let j=-12;j<=12;j++) {
    box(lights,0x323944,j*13,.157,s*19,.269,.291,.291);
    box(lights,lit(0xfffdd3),j*13,.331,s*19,.322,.127,.319);
  }
  bake(lights);
  const shade=shadow(root,0,0,39,7.6,.8);
  const wing=shadow(root,0,0,7.4,29,.63);
  return (scroll,alt)=>{
    tar.offset.x=-scroll/64.8;
    lights.position.x=scroll%13;
    for(const o of [shade,wing]) {
      o.material.opacity=.61*(1-ease(alt,0,8));
      o.position.x=alt*.55+1;
    }
  };
}

// Phase is measured in steps. While one leg supports the body its world position stays fixed.
// On the stairs the toe rises clear of the next tread before translating forward.
function gait(stepsTaken,stride,stair=false,run=0,energy=1) {
  const feet=sides.map((s,i)=>{
    const cycle=(stepsTaken+2-i)%2, swing=clamp(cycle-1);
    const lift=sin(swing*pi), reach=2*ease(swing,.085,.982)+.5-cycle;
    const advance=stride*(reach-.116*lift)*energy;
    const a=lift*(.139+.104*run)*energy;
    const stairLift=stair ? rise*(2*ease(swing,0,.65)+.5-cycle)-.069 : 0;
    return [.113*s,.101+a+stairLift,advance,(lift*(.71-.62*swing)+.3*run*lift)*energy,.06*s];
  });
  const bounce=sin(stepsTaken*tau-pi/2);
  return {feet,bob:energy*(bounce*(.023+.026*run)-.014)-(stair?.064:0),
    sway:.027*cos(stepsTaken*pi)*energy,twist:.088*sin(stepsTaken*pi)*energy,roll:-.045*cos(stepsTaken*pi)*energy};
}

function concourse(t,bank,press,cast,camera) {
  const {dan,bag,pass}=cast;
  const sprint=ease(t,5.55,6.17), stop=ease(t,2.25,3.12)-sprint, motion=1-stop;
  const phase=2.24*Math.min(t,2.4)+.74*ease(t,2.35,3.01)+3.43*Math.max(0,t-5.55)*(.42+.58*sprint);
  const x=.554*Math.min(6.116,phase)+.782*Math.max(0,phase-6.116);
  const hop=Math.max(0,4*press*(1-press));
  const check=ease(t,2.18,3.14)-ease(t,5.1,5.81);
  const rush=ease(t,4.14,4.4)-ease(t,5.93,6.51);
  const stride=gait(phase,mix(.554,.782,sprint),false,sprint,motion);
  const step=Math.sin(phase*pi), wave=step*motion;
  const arm=[-.288+.15*check,.875+.411*check+.205*sprint+.139*wave*(1+sprint)+.41*hop,
    .08+.325*check+.315*wave+.146*sprint+.151*hop,.17-.932*check-.36*sprint,.36,.19*wave];
  const tilt=.403*motion+.065*wave+.13*sprint;
  const roller=[.367,1.036*cos(tilt)+.026,-.355-.061*wave];
  dan.root.position.set(x,.375*hop,0);
  dan.root.rotation.y=pi/2-.23*stop;
  dan.act(t,{...stride,hands:[arm,roller],lean:.083+.197*sprint-.078*stop,turn:-.095-.199*check-.15*rush-.3*hop+bank*.35,
    nod:.403*check-.505*rush-.191*sprint-.161*hop,tilt:-.116*check+.085*wave,look:rush-check,gaze:bank*.76,
    surprise:rush+hop,smile:.22+.55*sprint+.21*hop,open:.35*rush+.18*sprint+.33*hop});
  pass.position.set(arm[0],arm[1],arm[2]+.025);
  pass.rotation.set(.33-.753*check+.194*wave,-.34,.19+.26*wave);
  bag.position.set(roller[0],.024+.375*hop*.17,roller[2]-1.036*sin(tilt));
  bag.rotation.set(tilt,.02*wave,-.022*wave);
  // From wheel height to a tracking wide, cut in on the double take, then break into a run.
  if(t<2.8) {
    const wide=ease(t,-.31,1.54);
    camera(x+.12-.38*wide,.57+.696*wide,0,.969+2.503*wide,.931+.794*wide,1.16-.766*wide,-.128+.104*wide,36,-.018+.026*wide);
  } else if(t<5.53) {
    const punch=ease(t,4.128,4.464);
    camera(x+.15,1.351+.121*punch,.028,1.167-.323*punch,.83-.113*punch,.864-.202*check+.16*punch,.019,29,.029-.067*punch);
  } else {
    const widen=ease(t,5.52,6.74), end=ease(t,8.35,9);
    camera(x+.16-.65*end,1.22-.221*widen,0,1.43+1.611*widen,1.178+.49*widen,.612-.49*widen-.43*end,-.117,37,-.071-.029*wave);
  }
  return vec(x,.9,0);
}

function boarding(t,bank,cast,camera) {
  const {dan,bag}=cast;
  const step=Math.min(15,Math.max(0,t-.11)*2.561);
  const walk=ease(t,5.84,7.36);
  const z=run-step*tread-1.2*walk, h=step*rise;
  const pose=gait(step,tread,true,0,1-ease(t,5.48,6.04));
  const glance=ease(t,2.37,3.22)-ease(t,3.93,4.68);
  const direction=-pi+.153*glance;
  const wave=Math.sin(step*pi);
  dan.root.position.set(door,h,z);
  dan.root.rotation.y=direction;
  if(step>=15) {
    const stride=gait(2.4*walk,.5,false,0,1-ease(t,6.64,7.2));
    pose.feet=stride.feet;
    pose.bob=mix(pose.bob,stride.bob,ease(t,5.97,6.35));
  }
  const grip=[.396,.875+.045*wave-.069*glance,.02-.108*wave];
  dan.act(t,{...pose,hands:[[-.336-.052*glance,1.151+.065*wave+.342*glance,.209-.102*wave-.55*glance,
      -.186,-1.092,.23*glance*sin(14*t)],grip],
    lean:.14-.144*glance,twist:-.634*glance+.093*wave,turn:-1.095*glance+.129*bank,
    nod:-.297+.318*glance,smile:.19+.651*glance,open:glance*.4,wave:glance>.6?-1:0});
  bag.position.set(grip[0],grip[1]-.792,grip[2]-.069);
  bag.scale.y=.74;
  bag.rotation.set(.094,.057,-.027);
  const near=ease(t,0,2.95)-ease(t,4.26,6.77);
  camera(door+.785*(1-near),h+1.128,z,4.785-2.45*near,2.395-.99*near,1.003+.595*near,.026+.263*near,40,.023*sin(t));
  return vec(door,h+1,z);
}

function runway(t,landing,camera,plane,track,gear) {
  // Rotate about the main wheels during pitch-up. Unload the struts before retraction.
  const pitch=landing ? .094*(1-ease(t,1.41,2.551)) : .181*ease(t,2.311,4.91);
  const alt=landing ? 2.891*(1-clamp(t/1.53))+.137*sin(pi*part(t,1.53,2.04))
    : .869*Math.max(0,t-3.63)**2;
  const folding=landing?0:ease(t,5.074,6.97);
  gear.forEach((g,i)=> {
    g.rotation.set(i ? (i===1?-1:1)*folding*1.41:0,0,i?0:folding*1.479);
    g.position.y=-1.389+.968*folding;
    g.visible=folding<.99;
  });
  const height=deck+1.06+alt+2.25*Math.sin(pitch);
  plane.rotation.set(.022*sin(t*4)*ease(alt,0,6),0,-pitch);
  plane.position.y=height;
  track(landing?74*t-3.4*t*t:18*t+4.855*t*t,alt);
  if(landing) {
    const wide=ease(t,1.56,4.87);
    camera(mix(-1.6,-4.06,wide),mix(2.32,4.56,wide),1.2,7.79+16.14*wide,10.33+20*wide,-.382-.751*wide,.038+.015*wide,38,.012);
  } else {
    const p=ease(t,.131,6.663), q=ease(t,3.15,7.5);
    camera(-10.38+10*p, height+.464+.918*p,0,13+17.27*p,11.42+23.2*p,-1.088+.751*p+.724*q,-.027+.087*p-.106*q,33,-.105*q);
  }
}

function flock(root) {
  return Array.from({length:7},(_,i)=>{
    const bird=group(root);
    const g=group(bird);
    const color=i%2 ? 0x85909b:0x9ca3a2;
    rod(g,0xe17a54,-.025,.001,0,-.021,.067,0,.009);
    rod(g,0xe17a54,.025,.001,0,.021,.067,0,.009);
    const oval=(m,x,y,z,a,b,c)=>{
      const o=mesh(g,new T.SphereGeometry(1,12,8),m,x,y,z);
      o.scale.set(a,b,c);
      return o;
    };
    oval(color,0,.095,0,.066,.07,.111);
    oval(0x244653,0,.147,.079,.047,.072,.054);
    oval(0x435264,0,.201,.094,.045,.045,.045);
    rod(g,0xd39845,0,.202,.125,0,.191,.17,.019,.001);
    for(const s of sides) oval(0x141c24,.039*s,.21,.105,.009,.009,.009);
    box(g,0x394252,0,.105,-.121,.089,.021,.113).rotation.x=.255;
    bake(g);
    const wings=sides.map(s=>{
      const wing=group(bird,s*.035,.124,0);
      for(let j=0;j<5;j++) {
        const feather=box(wing,j<3?color:0x455362,s*.102,0,.048-.026*j,.216-.016*j,.014,.032,.006);
        feather.rotation.y=s*(.22+.121*j);
      }
      bake(wing);
      return wing;
    });
    const shade=shadow(root,0,0,.41,.38);
    return t=>{
      const start=.29+.217*i, fly=Math.max(0,t-start);
      const s=i%2?1:-1;
      bird.position.set(s*(.19+.362*(i%4)+fly*.879),fly*(.715+.545*fly)+.026*sin(t*16),.605+.221*i+fly*.52);
      bird.rotation.y=s*(1.71-.541*ease(fly,0,.8));
      bird.rotation.x=-.324*ease(fly,0,.8)+.188*cos(t*9+i);
      bird.visible=fly<2.1;
      shade.position.set(bird.position.x,.008,bird.position.z);
      shade.material.opacity=.45*(1-ease(fly,0,.48));
      wings.forEach((wing,j)=>{
        wing.rotation.z=sides[j]*sin(fly*27)*1.04;
        wing.rotation.y=sides[j]*(1.172*(1-ease(fly,0,.171)));
      });
    };
  });
}

function barcelona(t,bank,press,cast,camera,acting) {
  const {dan,bag,plane,birds}=cast;
  birds.forEach(fly=>fly(t));
  const stop=ease(t,2.18,3.126);
  const phase=2.241*Math.min(t,2.18)+.708*stop;
  const z=-2.816+.505*phase;
  const gate=gait(phase,.505,false,0,1-stop);
  const launch=ease(t,5.466,6.114), shoot=part(t,5.897,7.364);
  const tap=sin(press*pi), hello=ease(t,3.056,3.59)-ease(t,4.963,5.472)+ease(t,7.101,7.643);
  const look=ease(t,1.81,2.392)-ease(t,2.691,3.293);
  const windup=ease(t,4.464,5.791)-launch;
  dan.root.position.set(.079,0,z);
  dan.root.rotation.y=-.115*stop;
  const hand=[-.209-.205*windup+.116*launch,1.089+.053*sin(t*4)+.357*windup+.186*launch,.326-.285*windup+.169*launch];
  const wave=Math.max(hello,tap);
  const grip=[.389+.058*wave,1.048+.414*wave,.049-.316*(1-stop)+.232*wave,-.131,-1.132,-.49+wave*(sin(t*12)*.389+.114)];
  const own={...gate,lean:.058+.148*launch-.181*windup,turn:-1.028*look-.186*windup+.155*shoot+.402*bank,
    nod:-.362*look-.114*launch+.091*wave+.061*sin(t*3),tilt:-.098*stop-.139*tap+.066*sin(t*2.7),
    hands:[hand,grip],wave:wave>.189?1:0,smile:.582+.417*stop,open:.23+.163*stop+.27*tap,
    surprise:look+.73*windup,gaze:.779*bank-.639*look+.39*shoot};
  dan.act(t,acting?.pose?.(own)??own);
  bag.position.set(.39,.012,-.713*(1-stop)+.058);
  bag.rotation.set(.401*(1-stop),-.063,.012*sin(t*14)*(1-stop));
  plane.position.set(hand[0]+.021+.211*shoot+.16*sin(shoot*pi),hand[1]+.042+.321*sin(pi*shoot)+.133*shoot,hand[2]+2.7*shoot);
  plane.rotation.set(-.164+.414*shoot,.312-.374*shoot,.172*sin(3*t)+.578*sin(shoot*tau));
  plane.visible=shoot<.985;
  const close=ease(t,1.926,5.821), last=ease(t,6.733,8.898);
  camera(.043,1.064+.316*close-.492*last,z,2.882-1.566*close+1.452*last,1.719-.703*close+.12*last,
    -.379+.417*close+.081*last,-.076+.124*close-.075*last,32,.027*sin(t*.71));
  return vec(.1,1,z);
}

// The scene uses one GL context for the entire film. Only the current set is visible.
export function stage(scene,eye,plane,sun,rim,sky) {
  const terminal=group(scene), stair=group(scene), strip=group(scene), cabin=group(scene), square=group(scene);
  terminalSet(terminal);
  stairSet(stair);
  const track=runwaySet(strip);
  const gear=landingGear(plane);
  const dan=passenger(scene);
  const cast={dan,pass:ticket(dan.root),bag:suitcase(dan.root),plane:paperPlane(dan.root),birds:flock(square),seats:cabinSet(cabin)};
  const soles=shadow(dan.root,0,0,1.034,.718,.67);
  const wheels=shadow(cast.bag,0,0,.739,.442);
  const floor=mesh(scene,new T.PlaneGeometry(50,38),new T.ShadowMaterial({opacity:.284,transparent:true}));
  floor.receiveShadow=true;
  floor.rotation.x=-pi/2;
  scene.add(sun.target);
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.bias=-.00026;
  sun.shadow.normalBias=.007;

  const camera=(x,y,z,vertical,horizontal,yaw,angle,fov,tilt)=>{
    const height=Math.max(vertical,horizontal/eye.aspect);
    const range=.5*height/Math.tan(fov*pi/360);
    eye.fov=fov;
    eye.position.set(x+range*sin(yaw)*cos(angle),y+range*sin(angle),z+range*cos(yaw)*cos(angle));
    eye.lookAt(x,y,z);
    eye.rotateZ(tilt);
  };
  // When he gets out of the film the suitcase stays in the square, and so does its shadow.
  const body=dan.root.children.filter(part=>![cast.pass,cast.bag,cast.plane].includes(part));
  let gone=false;
  return (name,t,bank,press,acting)=>{
    const inAir=name==='cielo'||name==='costa', onStrip=name==='decollo'||name==='atterraggio';
    terminal.visible=name==='malpensa';
    stair.visible=name==='imbarco';
    strip.visible=onStrip;
    cabin.visible=name==='fila-12';
    square.visible=name==='barcellona';
    plane.visible=onStrip||inAir||stair.visible;
    dan.root.visible=!onStrip&&!inAir;
    cast.pass.visible=terminal.visible;
    cast.bag.visible=dan.root.visible&&!cabin.visible;
    cast.bag.scale.y=1;
    cast.plane.visible=false;
    soles.visible=wheels.visible=floor.visible=terminal.visible||square.visible;
    const shadows=dan.root.visible;
    sun.castShadow=shadows;
    sky.intensity=cabin.visible?1.54:inAir?1.46:1.55;
    rim.intensity=shadows?3.02:2;
    sun.intensity=cabin.visible?1.992:shadows?2.19:2.32;
    sun.color.set(shadows?0xffe2b9:0xffdfae);
    sky.groundColor.set(shadows?0xd9b7ac:0x98b1d6);
    sky.color.set(shadows?0xf9f4ff:0xe4eeff);
    scene.fog.density=inAir?.004*Math.min(1,eye.aspect/1.5):onStrip?.0041:0;
    plane.position.set(0,stair.visible?deck+1.06:0,0);
    plane.rotation.set(0,0,0);
    for(const leg of gear) {
      leg.visible=stair.visible;
      leg.position.y=-1.389;
      leg.rotation.set(0,0,0);
    }
    let focus=vec(0,0,0);
    if(terminal.visible) focus=concourse(t,bank,press,cast,camera);
    if(stair.visible) focus=boarding(t,bank,cast,camera);
    if(onStrip) runway(t,name==='atterraggio',camera,plane,track,gear);
    if(cabin.visible) {
      inCabin(t,bank,press,cast,camera);
      focus=vec(0,1.12,0);
    }
    if(square.visible) focus=barcelona(t,bank,press,cast,camera,acting);
    if(gone!==!!(square.visible&&acting?.away)) {
      gone=!gone;
      for(const part of body) part.visible=!gone;
    }
    if(gone) soles.visible=false;
    if(square.visible&&acting&&!acting.away) {
      // Where his feet and his head are on the screen, from 0 to 1, for whoever takes his place.
      eye.updateProjectionMatrix();
      eye.updateMatrixWorld();
      dan.root.updateWorldMatrix(true,false);
      acting.marks=[0,1.8].map(y=>vec(0,y,0).applyMatrix4(dan.root.matrixWorld).project(eye)).map(({x,y})=>({x:(1+x)/2,y:(1-y)/2}));
      const view=eye.position.clone().sub(dan.root.position);
      acting.yaw=dan.root.rotation.y-Math.atan2(view.x,view.z);
    }
    if(shadows) {
      const r=stair.visible?3.6:2.34;
      Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.5,far:23});
      sun.shadow.camera.updateProjectionMatrix();
    }
    sun.target.position.copy(focus);
    sun.position.copy(focus).add(cabin.visible?vec(-6,2.8,4.8):shadows?vec(-3.3,4.6,4.8):vec(-7,4.4,1.5));
    rim.position.set(shadows?-3:3,4.6,-5.7);
  };
}
