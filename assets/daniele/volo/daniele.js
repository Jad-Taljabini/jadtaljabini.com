// Three variations of the same passenger. Separate eyebrow, eyelid, lip, pupil and cap controls.
import * as T from './three.min.js';
import { mix } from '../kit.js';
import { group, mesh, cloth, lit, paint, ball, box, rod, loft, tube, bake, pi, up, vec, sides, ease } from './model.js';

const skin = 0xe9a07c, blush = 0xd8876c, hair = 0x251919, rim = 0x131e29;
const amber = 0xf6af28, tee = 0xffe6c6, zip = 0xcaa783, teal = 0x114353;

function complexion(x,y,z,front) {
  const falloff=(u,v)=>Math.exp(-u*u-v*v), a=Math.abs(x);
  const tone=new T.Color(skin);
  tone.lerp(new T.Color(0xd96653),.53*falloff((a-.45)/.2,(y+.26)/.18)*Math.max(0,front));
  tone.lerp(new T.Color(0x9b573d),.63*falloff((a-.33)/.29,(y-.035)/.19)*Math.max(0,front));
  const beard=1-ease(y,-.77+.47*a,-.6+.5*a);
  tone.lerp(new T.Color(0x654738),.54*beard*(1-falloff(x/.4,(y+.525)/.15)));
  tone.lerp(new T.Color(0x995137),.49*ease(y,.43,.85));
  return tone.multiplyScalar(.68+.32*ease(z,-.35,.67));
}

// Taper the ends of each lock, following the arc of the comb.
function lock(p,color,coords,r) {
  const path=new T.CatmullRomCurve3(coords.map(v=>vec(...v)));
  const geo=new T.TubeGeometry(path,12,r,10);
  const v=geo.attributes.position;
  for(let i=0;i<13;i++) {
    const center=path.getPointAt(i/12), thickness=Math.pow(Math.sin(pi*(i+.1)/12.2),.59);
    for(let j=0;j<=10;j++) {
      const k=i*11+j, point=vec().fromBufferAttribute(v,k).lerp(center,1-thickness);
      v.setXYZ(k,point.x,point.y,point.z);
    }
  }
  geo.computeVertexNormals();
  mesh(p,geo,color);
}

function haircut(p,short) {
  ball(p,hair,0,.37,-.24,.878,.78,.785,28);
  for(const s of sides) {
    ball(p,hair,s*.735,.31,-.015,.15,.47,.515).rotation.x=.12;
    ball(p,hair,s*.766,.115,.283,.073,.309,.115).rotation.x=.38;
    for(let j=0;j<5;j++) {
      lock(p,j%2 ? hair:0x301f1b,[[s*.57,.76,-.21+j*.14],[s*.793,.58,-.59+j*.22],[s*.85,.215,-.48+j*.21],[s*.778,.02,-.26+j*.18]],.098);
    }
  }
  if(short) {
    // When the cap flies up its hairline and crown are suddenly visible.
    ball(p,hair,0,.733,-.046,.826,.49,.879,24);
    for(let i=0;i<7;i++) {
      const x=(i-3)*.188;
      lock(p,i%2?hair:0x301f1b,[[x+.08,.83,-.066],[x+.075,1.076-.429*x*x,.349],
        [x,.883,.654-.333*x*x],[x-.117,.592,.851-.62*x*x],[x-.21,.533,.761-.749*x*x]],.144);
    }
    return;
  }
  ball(p,hair,0,.756,.02,.84,.452,.799,28);
  for (let j=0;j<9;j++) {
    const x=(j-4)*.151, curve=.19*Math.sin(j*1.7);
    lock(p,j%3===0 ? 0x35231e:hair,[[x,.8,-.52],[x+.09,1.11-x*x*.38,-.16],[x+curve,1.251-x*x*.35,.27],[x-.03,.89,.56]],.182);
  }
  const waves=[
    [[-.7,.21,.36],[-.834,.61,.41],[-.695,.94,.327],[-.51,1.12,.14]],
    [[-.37,.82,.39],[-.65,1.06,.54],[-.86,.846,.585],[-.773,.53,.42]],
    [[.65,.3,.44],[.832,.665,.31],[.59,.944,.505],[.33,.939,.61]],
    [[.39,.86,.27],[.643,1.16,.33],[.811,.951,.34],[.789,.71,.24]],
    [[.45,.627,.646],[.46,1.057,.643],[.148,1.228,.52],[-.18,.92,.4]],
    [[.523,.99,.43],[.222,1.123,.677],[-.183,.843,.885],[-.645,.78,.632]],
    [[.205,1.127,.439],[-.156,1.17,.584],[-.53,.877,.733],[-.782,.829,.556]],
    [[.421,1.012,.476],[.387,.864,.801],[.066,.673,.864],[-.225,.739,.74]],
    [[-.031,1.15,.42],[-.318,.944,.804],[-.548,.674,.73],[-.745,.603,.459]],
  ];
  for(const [i,line] of waves.entries()) {
    lock(p,[0x281b1a,0x211718,0x301e1a][i%3],line,i<5?.19:.161);
    lock(p,0x452a21,line.map(([x,y,z])=>[x-.032,y+.048,z+.127]),.026);
  }
}

function glasses(p) {
  for (const s of sides) {
    const path=[];
    for(const [x,y,a] of [[.205,.122,0],[-.205,.122,1],[-.205,-.113,2],[.205,-.113,3]]) {
      for(let i=0;i<=4;i++) {
        const angle=(a+i/4)*pi/2;
        const u=x+.083*Math.cos(angle), v=y+.083*Math.sin(angle);
        path.push([s*(.355+u+.15*u*v),v+.017,1.046-.27*u+.115*v]);
      }
    }
    tube(p,rim,.027,[...path,path[0]],42);
    tube(p,rim,.026,[[s*.648,.133,.996],[s*.785,.127,.752],[s*.87,.058,.167],[s*.88,-.093,-.061]]);
    box(p,0xb7b9b1,s*.622,.15,.999,.064,.023,.02);
  }
  tube(p,rim,.028,[[-.081,.067,1.105],[0,.099,1.106],[.081,.067,1.105]]);
}

function baseballCap(parent) {
  const p=group(parent), canvas=0xe3c7a1;
  const rings=[[.445,.971,.993],[.52,.982,1.015],[.81,.928,.97],[1.028,.813,.889],[1.23,.56,.667],[1.34,.33,.365],[1.37,0,0]];
  loft(p,canvas,rings,36);
  for(let i=0;i<6;i++) {
    const a=(i+.5)*pi/3;
    tube(p,0xbd9e77,.011,rings.map(([y,w,d])=>[w*Math.sin(a),y,d*Math.cos(a)]));
    ball(p,0x77533b,.813*Math.sin(a),1.028,.889*Math.cos(a),.034,.027,.039);
  }
  ball(p,canvas,0,1.383,0,.09,.045,.089);
  const visor=ball(p,canvas,0,.455,.985,.953,.057,.75,36);
  visor.rotation.x=.1;
  const pos=visor.geometry.attributes.position;
  for(let i=0;i<pos.count;i++) pos.setY(i,pos.getY(i)-2.38*pos.getX(i)**2);
  visor.geometry.computeVertexNormals();
  const badge=paint(192,144,c=>{
    c.fillStyle='#fffae5';c.font='bold italic 130px Georgia';c.fillText('D',39,117);
  });
  const monogram=mesh(p,new T.PlaneGeometry(.58,.42),new T.MeshBasicMaterial({map:badge,transparent:true}),0,.813,.988);
  monogram.rotation.x=-.3;
  bake(p);
  return p;
}

function portrait(parent,style) {
  const head=group(parent,0,.734,.025);
  head.scale.setScalar(.199);
  const skull=group(head);
  const profile=[
    [-1.025,0,0,.375],[-1.01,.196,.197,.379],[-.953,.352,.408,.284],[-.85,.495,.56,.179],
    [-.682,.625,.676,.103],[-.51,.698,.759,.057],[-.34,.757,.816,.02],[-.21,.789,.833,0],
    [0,.793,.817,-.006],[.161,.805,.848,-.005],[.317,.81,.876,-.013],
    [.574,.8,.864,-.043],[.75,.739,.79,-.062],[.89,.576,.676,-.097],[1.05,0,0,-.132],
  ];
  const rings=[];
  for(let j=0;j<profile.length-1;j++) for(let i=0;i<3;i++) rings.push(profile[j].map((x,k)=>mix(x,profile[j+1][k],i/3)));
  loft(skull,cloth(0xffffff),[...rings,profile.at(-1)],48,complexion);
  // Raised bridge, rounded tip, alae and recessed nostrils.
  loft(skull,skin,[[-.36,.018,.024,.902],[-.302,.104,.172,.935],[-.245,.139,.21,.955],[-.172,.132,.193,.927],
    [-.06,.101,.142,.887],[.152,.08,.102,.794],[.235,.081,.013,.78]]);
  const eyes=[], brows=[];
  for(const s of sides) {
    ball(skull,blush,.118*s,-.266,.911,.083,.061,.092);
    ball(skull,0x723931,.099*s,-.301,.991,.044,.019,.024);
    const ear=group(skull,s*.8,-.145,-.013);
    ear.rotation.z=-s*.23;
    ball(ear,skin,0,0,0,.174,.273,.13);
    ball(ear,0xb55a48,.034*s,.025,.089,.092,.166,.057);
    ball(ear,blush,.005*s,-.031,.127,.078,.099,.034);
    const socket=group(head,s*.329,.006,.745);
    socket.rotation.y=s*.272;
    ball(socket,0xfff3dc,0,0,0,.217,.151,.117,24);
    const iris=group(socket);
    ball(iris,0x351e18,0,0,.103,.096,.112,.031,20);
    ball(iris,0x170f14,0,.007,.12,.064,.079,.023,18);
    ball(iris,lit(0xfffafa),-.029,.053,.141,.024,.024,.008,10);
    ball(iris,lit(0xe4c599),.038,-.023,.142,.01,.011,.005,8);
    tube(socket,0x603329,.014,[[-.211,0,.037],[-.119,.11,.056],[.024,.144,.069],[.159,.088,.05],[.214,.007,.03]]);
    const lid=tube(head,0x603329,.018,[[.146*s,0,.815],[.312*s,-.044,.797],[.519*s,-.009,.678]]);
    eyes.push({socket,iris,lid});
    const brow=group(head,s*.333,.269,.793);
    brow.rotation.y=s*.352;
    const line=[[-.232*s,-.007,.004],[-.18*s,.009,.054],[.063*s,.039,.061],[.216*s,.007,.032],[.29*s,-.055,0]];
    lock(brow,hair,line,.063);
    lock(brow,hair,line.map(([x,y,z])=>[x-.014*s,y-.031,z]),.042);
    bake(brow);
    brows.push(brow);
  }
  haircut(skull,style==='cap');
  if(style!=='blue') glasses(skull);
  const lips=group(head,0,-.547,.816);
  const mouth=mesh(lips,new T.PlaneGeometry(1,1,24,4),cloth(0x4c1c20));
  const teeth=mesh(lips,new T.PlaneGeometry(1,1,24,2),cloth(0xffefcf));
  const lower=mesh(lips,new T.PlaneGeometry(1,1,24,2),cloth(0xc36856));
  function expression(smile,open) {
    for(const layer of [mouth,teeth,lower]) {
      const v=layer.geometry.attributes.position, uv=layer.geometry.attributes.uv;
      const isTeeth=layer===teeth;
      for(let i=0;i<v.count;i++) {
        const a=uv.getX(i)*2-1, x=a*(.234+smile*.078)*(isTeeth?.92:1), b=uv.getY(i);
        const h=Math.sqrt(1-a*a), curve=(smile*.096-.004)*a*a;
        const gap=.036+open*.18;
        const y=layer===lower ? curve+(.01-gap-.055*b)*h : curve+h*(.013-gap*(1-b)*(isTeeth?.46:1));
        v.setXYZ(i,x,y,.02-x*x*.684+(isTeeth?.005:0)+h*(layer===lower?.011:0));
      }
      v.needsUpdate=true;
    }
    teeth.visible=open>.12 && smile>.14;
  }
  bake(skull);
  const cap=style==='cap' ? baseballCap(head) : null;
  const seed=style==='blue'?1.26:cap?.49:0;
  function pose(t,{turn=0,nod=0,tilt=0,gaze=0,look=0,sleep=0,smile=0,open=0,surprise=0,lift=0}) {
    const blink=Math.max(0,1-Math.abs(((t+seed+.67)%3.27)-.12)/.095);
    head.rotation.set(nod+.017*Math.cos(3*t+seed),turn+.024*Math.sin(2.4*t+seed),tilt,'YXZ');
    eyes.forEach(({socket,iris,lid},i)=>{
      const s=i*2-1, close=Math.max(sleep,blink);
      socket.scale.y=Math.max(.038,(1-close)*(.91+.26*surprise-.105*smile));
      socket.visible=close<.92;
      lid.visible=!socket.visible;
      iris.position.set(gaze*.076-.018*s,look*.034,0);
      brows[i].position.y=.257+.099*surprise+.04*smile-.037*sleep;
      brows[i].rotation.z=s*(.13-.19*surprise-.15*smile)+.069*Math.sin(t*2.7+seed);
    });
    expression(smile,open);
    if(cap) {
      cap.position.set(-lift*.21,lift,-.072*lift);
      cap.rotation.set(-.081-.29*lift,.125+.283*lift,.055+.193*lift);
    }
  }
  return {head,pose};
}

function shirt(style) {
  if(style!=='cap') return cloth(style==='blue'?0x71acd1:teal);
  return cloth(0xffffff,paint(512,256,c=>{
    c.fillStyle='#be3534';c.fillRect(0,0,512,256);
    c.fillStyle='#17233d95';
    for(let i=0;i<512;i+=56) {
      c.fillRect(i,0,27,256);c.fillRect(0,i,512,27);
      c.fillRect(i+35,0,2,256);c.fillRect(0,i+35,512,2);
    }
    c.fillStyle='#ffae9255';
    for(let i=0;i<512;i+=56) { c.fillRect(i+18,0,1.5,256);c.fillRect(0,i+18,512,1.5); }
  }));
}

// Fitted open flight jacket over a ribbed collar; two different button-downs in row 12.
function wardrobe(chest,fabric,style) {
  const part=group(chest), jacket=style==='jet';
  loft(part,fabric,[[-.032,.18,.12],[.005,.217,.151],[.055,.231,.169],[.128,.221,.151],[.25,.214,.15],
    [.337,.235,.161],[.417,.246,.142],[.461,.214,.125],[.509,.114,.09],[.51,.05,.06]],28);
  rod(part,blush,0,.423,0,0,.638,-.014,.102,.091,24);
  if(jacket) {
    // Cream shirt panel under the two front edges of the bomber.
    loft(part,tee,[[0,.087,.033,.115],[.042,.118,.043,.129],[.085,.134,.034,.141],[.19,.114,.037,.126],
      [.28,.137,.051,.123],[.378,.141,.04,.13],[.458,.13,.025,.113],[.501,.107,.041,.067]]);
    for(const s of sides) {
      const seam=[[s*.119,0,.137],[s*.128,.076,.152],[s*.112,.241,.15],[s*.127,.382,.15],[s*.138,.445,.113],[s*.093,.51,.034],[s*.05,.507,-.094]];
      tube(part,0x0b3240,.021,seam,20);
      tube(part,zip,.0037,seam.map(([x,y,z])=>[x-.014*s,y,z+.016]),22);
      tube(part,0x102e36,.006,[[s*.21,.198,.064],[s*.174,.124,.116],[s*.15,.073,.152]]);
    }
    tube(part,0xd4b898,.012,[[-.098,.507,.035],[-.046,.463,.121],[.037,.461,.13],[.101,.502,.051]]);
    box(part,zip,-.129,.042,.174,.015,.039,.008,.003);
    box(part,0x102832,.051,.19,-.202,.403,.499,.233,.083);
    box(part,0x233d4b,.043,.135,-.319,.355,.247,.09,.04);
    for(const s of sides) {
      tube(part,0x202c36,.033,[[s*.17,.083,-.211],[s*.203,.218,-.016],[s*.175,.401,.116],[s*.159,.488,.046],[s*.147,.477,-.156]]);
      box(part,0x0c1822,s*.19,.342,.124,.059,.055,.024,.008);
      box(part,0x677482,s*.19,.351,.135,.048,.009,.009);
    }
  } else {
    for(const s of sides) {
      box(part,style==='cap'?0x802534:0x5f93af,s*.092,.446,.113,.091,.114,.034,.012).rotation.z=s*.48;
    }
    tube(part,style==='blue'?0x8cbbca:0x6a2330,.006,[[0,0,.156],[0,.076,.169],[0,.205,.15],[0,.331,.164],[0,.43,.144]]);
    for(let i=0;i<5;i++) ball(part,style==='cap'?0x3c2226:tee,.012,.061+.081*i,i===0||i===3?.168:.154,.011,.011,.006,9);
    if(style==='cap') {
      tube(part,0xb6aaa0,.003,[[-.095,.507,.075],[0,.35,.182],[.095,.507,.075]]);
      box(part,0xddd4bd,0,.315,.18,.013,.072,.012);
      box(part,0xddd4bd,0,.324,.18,.061,.013,.012);
    }
  }
  bake(part);
}

function limb(root,fabric,isLeg,lower) {
  const pivot=group(root);
  const a=isLeg ? (lower?.087:.113) : (lower?.071:.084), b=a*(lower?.7:.84);
  const l=isLeg?.397:.291;
  loft(pivot,fabric,[[-a*.88,0,0],[-a*.74,a*.53,a*.53],[-a*.37,a*.87,a*.87],[0,a,a],
    [l*.23,a*.98,a*1.04],[l*.62,b*1.04,b*1.09],[l*.76,b,b],[l*.82,b*1.048,b*1.048],
    [l*.91,b*.944,b*.945],[l,b,b],[l+b*.61,b*.79,b*.79],[l+b*.96,0,0]],16);
  if(lower) {
    const cuff=isLeg?0x1a2532:fabric.map?0x612134:fabric.color.getHex()===teal?0x0b3140:0x5990ae;
    rod(pivot,cuff,0,l-.039,0,0,l+.012,0,b*1.09,b*.97);
  }
  bake(pivot);
  pivot.userData.length=l;
  return pivot;
}

function shoe(root) {
  const ankle=group(root);
  box(ankle,0xffedd7,0,-.071,.054,.15,.06,.298,.029);
  box(ankle,0xe1d5bd,0,-.017,.06,.144,.101,.267,.045);
  box(ankle,0xeee7d6,0,.017,.007,.148,.113,.162,.04);
  for(const s of sides) box(ankle,teal,.071*s,.01,.006,.008,.04,.094,.003).rotation.x=.42;
  for(let i=0;i<3;i++) tube(ankle,0xfff9df,.006,[[-.054,.031-i*.013,.072+i*.027],[0,.066-i*.016,.078+i*.027],[.054,.031-i*.013,.072+i*.027]],6);
  bake(ankle);
  return ankle;
}

function hand(root,s) {
  const wrist=group(root);
  const palm=group(wrist);
  ball(palm,skin,0,-.012,0,.045,.066,.059);
  for(let i=0;i<4;i++) {
    const z=.042-i*.027;
    ball(palm,skin,-s*.008,-.054+i*.003,z,.042-.002*i,.032,.019,12);
  }
  ball(palm,skin,-s*.032,-.01,.037,.03,.048,.029).rotation.z=-s*.85;
  bake(palm);
  const fingers=group(wrist);
  ball(fingers,skin,0,.026,0,.032,.075,.061);
  for(let i=0;i<4;i++) {
    const z=.044-i*.029, h=[.066,.071,.061,.049][i];
    ball(fingers,skin,0,.083+h*.75,z*1.3,.018,h,.016,12).rotation.x=z*4;
  }
  ball(fingers,skin,0,.038,.071,.023,.058,.025).rotation.x=.84;
  bake(fingers);
  return {wrist,palm,fingers};
}

// Two-bone IK, with a bias vector indicating where a bent elbow or knee should point.
// This keeps the planted shoe at the same place on the floor for the whole support phase.
function reach(top,bottom,from,to,bias) {
  const size=top.userData.length, axis=to.clone().sub(from);
  const d=axis.length();
  axis.normalize();
  const bend= bias.addScaledVector(axis,-axis.dot(bias)).normalize();
  const joint=from.clone().lerp(to,.5).addScaledVector(bend,Math.sqrt(Math.max(0,size*size-d*d*.25)));
  for(const [bone,a,b] of [[top,from,joint],[bottom,joint,to]]) {
    const dir=b.clone().sub(a);
    bone.scale.y=dir.length()/size;
    bone.position.copy(a);
    bone.quaternion.setFromUnitVectors(up,dir.normalize());
  }
}

export function passenger(parent,style='jet') {
  const root=group(parent), chest=group(root);
  const fabric=shirt(style), pants=cloth(0x242f42);
  wardrobe(chest,fabric,style);
  const face=portrait(chest,style);
  const pelvis=box(root,0x263244,0,0,0,.389,.202,.246,.083);
  const links=sides.map(s=>({
    arm:limb(root,fabric,false,false), sleeve:limb(root,fabric,false,true), ...hand(root,s),
    thigh:limb(root,pants,true,false), shin:limb(root,pants,true,true), ankle:shoe(root),
  }));

  function act(t,pose) {
    const {feet,hands,y=.834,bob=0,sway=0,twist=0,lean=0,roll=0,wave=0}=pose;
    pelvis.position.set(sway,y+bob,0);
    chest.position.copy(pelvis.position);
    chest.rotation.set(lean+.009*Math.sin(t*3),twist,roll,'YXZ');
    chest.updateMatrix();
    face.pose(t,pose);
    for(const [i,m] of links.entries()) {
      const s=sides[i];
      const [x,h,z,pitch=0,yaw=0]=feet[i];
      const heel=m.ankle;
      heel.position.set(x,h,z);
      heel.rotation.set(pitch,yaw,0,'YXZ');
      reach(m.thigh,m.shin,vec(s*.109+sway,y+bob,0),heel.position,vec(s*.115,0,1));
      const [u,v,w,a=0,b=0,c=0]=hands[i];
      m.wrist.position.set(u,v,w);
      reach(m.arm,m.sleeve,vec(s*.211,.415,0).applyMatrix4(chest.matrix),m.wrist.position,vec(s*.46,-.85,-.71));
      m.wrist.rotation.set(a,b,c);
      const waving=wave===s;
      m.fingers.visible=waving;
      m.palm.visible=!waving;
    }
  }
  return {root,chest,act,links};
}

export function suitcase(parent) {
  const g=group(parent);
  const caseBody=group(g);
  box(caseBody,amber,0,.344,0,.4,.567,.258,.049);
  box(caseBody,0x2c3032,0,.344,.034,.411,.569,.024,.012);
  for(const s of sides) {
    for(let i=-3;i<=3;i++) box(caseBody,0xffbb29,i*.048,.352,s*.13,.027,.461,.025,.012);
    box(caseBody,0x151f26,0,.629,0,.164,.026,.057,.012);
    rod(caseBody,0xd9d8c6,s*.072,.59,0,s*.072,1.036,0,.009);
    for(const q of sides) {
      box(caseBody,0x1d2528,.149*s,.083,.073*q,.054,.061,.061,.022);
      rod(caseBody,0x19191b,.149*s-.023,.039,.073*q,.149*s+.023,.039,.073*q,.04);
      rod(caseBody,0x757671,.149*s-.024,.039,.073*q,.149*s+.024,.039,.073*q,.019);
    }
  }
  box(caseBody,0x141d2a,0,1.036,0,.189,.041,.045,.013);
  const badge=paint(210,108,c=>{
    c.fillStyle='#fffbec';c.fillRect(0,0,210,108);
    c.fillStyle='#084555';c.font='bold 78px monospace';c.fillText('MXP',33,80);
    c.strokeStyle='#e14324';c.lineWidth=6;c.strokeRect(4,4,202,100);
  });
  mesh(g,new T.PlaneGeometry(.193,.099),cloth(0xffffff,badge),.047,.375,.148).rotation.z=.22;
  bake(caseBody);
  return g;
}

export function ticket(parent) {
  const m=paint(512,216,(c,w,h)=>{
    c.fillStyle='#fff7e2';c.fillRect(0,0,w,h);
    c.fillStyle='#0c3846';c.fillRect(0,0,w,52);
    c.font='bold 28px monospace';c.fillStyle='#fff2cb';c.fillText('DN 003       NICOLIA / D.',20,36);
    c.fillStyle='#132738';c.font='bold 65px monospace';c.fillText('MXP → BCN',17,139);
    c.font='bold 28px monospace';c.fillText('GATE 03       12B',21,189);
    for(let i=0;i<19;i++) c.fillRect(401+5*i,77,1+i%4,116);
  });
  const piece=group(parent);
  mesh(piece,new T.PlaneGeometry(.266,.119),cloth(0xffffff,m),.099,.034,0);
  return piece;
}

export function paperPlane(parent) {
  const plane=group(parent);
  for(const s of sides) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([0,.034,.192, .142*s,.033,-.124, .018*s,.014,-.079, 0,-.061,-.074],3));
    g.setIndex([0,2,1,0,3,2]);
    g.computeVertexNormals();
    mesh(plane,g,0xffedc4);
    rod(plane,0xe89c34,.003*s,.034,.184,.141*s,.034,-.122,.002);
  }
  return plane;
}
