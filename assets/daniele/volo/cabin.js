import * as T from './three.min.js';
import { mix, part } from '../kit.js';
import { pi, group, mesh, box, rod, ball, lit, cloth, paint, tube, sides, bake, ease } from './model.js';
import { passenger, ticket } from './daniele.js';

const {sin,cos}=Math;
const pitch=.698;
function seat(p,x,z) {
  const seat=group(p,x,0,z);
  const blue=0x143046, trim=0x537080;
  const back=group(seat,0,1.008,-.199);
  back.rotation.x=-.142;
  box(back,0x354858,0,0,-.091,.646,1.207,.128,.057);
  box(back,blue,0,0,0,.631,1.214,.196,.091);
  box(back,0x0d2438,0,.336,.091,.609,.462,.119,.052);
  box(back,0x1d3c51,0,.333,.097,.603,.441,.125,.061);
  for(const s of sides) {
    box(back,trim,s*.265,.346,.15,.009,.364,.01);
    box(back,0xc99454,s*.27,.345,.148,.004,.364,.009);
    box(back,blue,s*.243,-.141,.089,.129,.59,.131,.064);
    rod(seat,0x747c83,.182*s,0,.014,.182*s,.456,.023,.044);
  }
  box(seat,blue,0,.431,.129,.624,.154,.672,.077);
  box(seat,0x455965,0,.339,.121,.595,.062,.5,.031);
}

function shell(set) {
  const lining=0xc5c1b6, housing=0xeae3d7;
  box(set,0x213341,0,-.035,-1,5.1,.07,17);
  box(set,0x162f3d,0,1.03,-5.5,4.78,2.52,.164);
  box(set,lining,0,2.481,-1,4.9,.063,14);
  box(set,housing,-1.272,1.051,-1,.094,2.632,14);
  // A second bank of seats across the aisle, looking down the same fuselage.
  box(set,lining,2.52,1.072,-1,.21,2.637,15);
  for (let i=0;i<5;i++) {
    box(set,0x243b53,1.976,1.057,-1.02*i-.292,.643,1.235,.19,.09);
    box(set,0x375667,1.976,1.427,-1.02*i-.186,.592,.39,.066,.032);
    box(set,housing,1.977,2.278,-1.02*i-.323,.854,.334,1.014,.054);
    box(set,lit(0xffdfac),1.857,2.095,-1.02*i-.329,.243,.023,.752);
  }
  // Overhead storage, safety lights and air vents.
  for(let i=0;i<8;i++) {
    const z=2.446-i*1.153;
    box(set,0xbbb2a4,-.14,2.351,z,1.807,.454,1.15,.048).rotation.z=.064;
    box(set,housing,-.272,2.132,z,1.593,.109,1.134,.05).rotation.z=.059;
    box(set,0x766f64,.317,2.124,z,.361,.037,.522,.016);
    for(let n=0;n<3;n++) {
      const px=-.821+.241*n;
      rod(set,0x564f49,px,2.016,z,px,2.058,z,.066);
      ball(set,0xc4bdb2,px,2.024,z,.059,.044,.059);
      ball(set,0x343b3e,px,2.004,z,.033,.031,.033);
      rod(set,lit(0xffe6ad),px,2.019,z-.222,px,2.041,z-.222,.047);
    }
    const portal=group(set,-1.217,1.198,z-.421);
    box(portal,0xdbd1be,0,0,0,.164,.775,.584,.081);
    box(portal,0x6a645c,.083,0,0,.046,.68,.481,.024);
    box(portal,0xffedc9,.105,0,0,.02,.65,.454,.009);
    const image=paint(160,240,(c,w,h)=>{
      const sky=c.createLinearGradient(0,0,0,h);
      sky.addColorStop(0,'#52b9ed');sky.addColorStop(.58,'#fff6d2');sky.addColorStop(1,'#ffb053');
      c.fillStyle=sky;c.fillRect(0,0,w,h);
      c.fillStyle='#fffcde';c.beginPath();c.arc(89,139,27,0,pi*2);c.fill();
    });
    box(portal,lit(0xffffff,image),.132,0,0,.082,.611,.416,.041);
  }
  for(const x of [-1.113,.786,1.48]) {
    box(set,lit(0xffdfa0),x,x===-1.113?1.996:2.328,-1,.046,.039,14);
  }
  for(let j=0;j<4;j++) {
    for(let i=-1;i<=1;i++) seat(set,i*pitch,-j*1.06);
    for(let i=-1;i<=2;i++) {
      const x=(i-.5)*pitch;
      box(set,0x8c9295,x,.558,.073-j*1.06,.046,.369,.41,.018);
      box(set,0x354752,x,.739,.088-j*1.06,.071,.074,.511,.034);
      box(set,0x0c2131,x,.779,.071-j*1.06,.068,.018,.446,.008);
    }
  }
  // The key light is motivated by the port windows. Let it through the opaque liner.
  bake(set).castShadow=false;
}

export function cabinSet(root) {
  const fixtures=group(root);
  shell(fixtures);
  const belts=group(root);
  for(const x of [-pitch,0,pitch]) {
    for(const s of sides) {
      tube(belts,0x394751,.032,[[x+.281*s,.5,0],[x+.23*s,.603,.164],[x,.601,.197]],8);
    }
    box(belts,0xb7b9b2,x,.606,.204,.123,.076,.027,.009);
    box(belts,0x727d84,x,.615,.219,.087,.038,.007);
  }
  bake(belts);
  // The next row is only in frame on the wide portrait shot.
  const next=group(root,0,0,1.263);
  for(const x of [-pitch,0,pitch]) box(next,0x142c3e,x,-.044,0,.664,1.394,.209,.093);
  bake(next);
  const sleeper=passenger(root,'cap'), tourist=passenger(root,'blue');
  const stub=ticket(tourist.root);
  return {sleeper,tourist,stub,next};
}

function seated(actor,t,i,opts) {
  actor.root.position.set(i*pitch,0,0);
  actor.root.rotation.y=0;
  actor.act(t,{
    y:.563, lean:-.086, bob:.006*cos(4*t+i), twist:.022*sin(3*t+i),
    feet:sides.map(s=>[s*.139,.104,.431+.049*i*s,0,.122*s]),
    ...opts,
  });
}

export function inCabin(t,bank,press,cast,camera) {
  const {dan,plane,seats:{sleeper,tourist,stub,next}}=cast;
  const p=t*3.1;
  const tap=sin(press*pi);
  const bump=part(t,10.01,10.966);
  const jolt=sin(bump*pi), aftershock=sin(bump*23)*jolt;
  const take=part(t,10.31,11.67);
  const pop=sin(pi*take);
  const pose=ease(t,12.65,14.31);
  const awake=Math.max(ease(t,10.395,10.74),tap);
  const eyes=Math.max(ease(t,10.37,10.49),Math.min(1,2.4*tap));
  const panic=(1-pose)*awake;
  const shake=sin(press*pi*4)*tap+aftershock;
  const lift=Math.max(pop,tap);
  seated(sleeper,t,-1,{
    sleep:1-eyes,open:.145+.082*cos(p)+panic*.44+pose*.18,
    turn:-.53+.538*awake+.428*panic+.092*cos(p)+.184*pose+.205*bank,
    nod:-.143+.1*sin(p)+.266*panic+.091*pose,tilt:.263-.35*awake+.107*sin(p)+.163*shake,
    roll:.088-.118*pose,lean:-.14+.24*awake+.07*panic-.16*pose,
    surprise:panic,smile:pose*.68,gaze:panic*.971+bank*.41,lift:lift*1.17,
    hands:[[-.193,.646+.128*panic,.26], [.198,.667+panic*.426,.314]],
  });
  const stare=ease(t,3.271,3.894)-ease(t,4.53,5.393);
  const right=ease(t,5.078,5.593)-ease(t,8.77,9.79);
  const startled=ease(t,10.333,10.679)-ease(t,12.243,13.07);
  const forward=ease(t,12.154,13.85);
  const arm=[-.141-.092*jolt,.917+.223*jolt+.042*sin(p)+.082*forward,.392+.102*forward];
  seated(dan,t,0,{
    nod:.076+.046*sin(p)-.257*jolt+.153*stare,
    turn:-.759*stare+.819*right-.725*startled+bank*.293,
    gaze:right-stare-.964*startled+.5*bank,tilt:.135*stare-.114*right-.083*pose+.069*shake,
    surprise:stare*.62+right*.713+startled,smile:pose*.981,open:.24*startled+.37*pose,
    lean:-.075+.211*pose+.118*stare+.145*right-.15*shake,
    hands:[arm,[.186,.675+.095*startled,.271]],
  });
  // A bump sends the paper plane past the sleeping passenger's nose.
  const flight=ease(t,10.064,11.034);
  const arc=sin(flight*pi);
  plane.visible=flight<1;
  plane.position.set(arm[0]+.027-.958*flight,arm[1]+.045+.464*arc-.179*flight,arm[2]+.01-.139*flight);
  plane.rotation.set(-.164-.243*arc,-1.26-.223*flight,.124+.831*flight+shake*.29);
  const hello=ease(t,6.259,6.75)-ease(t,7.901,8.56)+pose;
  const hand=[.15+.087*hello,.806+.432*hello+.026*sin(p),.332,-.081,-.93,-.35+sin(t*12)*.317*hello];
  seated(tourist,t,1,{
    turn:-.418+.274*hello+.163*sin(p*.62)-.317*startled+.175*bank,
    gaze:-.34+bank*.56-.56*startled,tilt:-.126+.089*sin(p)+.099*shake,smile:.797+.189*hello,
    nod:.01+.064*cos(p)+.091*startled,open:.197+.261*hello+.155*startled*(1+sin(p*3)),
    surprise:lift,roll:.115*pose,lean:-.112+.211*hello+.128*startled,
    hands:[[-.14,.795+.025*cos(p),.339],hand],wave:hello>.335?1:0,
  });
  stub.position.set(-.15,.794+.025*cos(p),.365);
  stub.rotation.set(-.26,.136,-.108+.045*sin(p));
  // Cut on a glance. Hold the full row before the bump so the flying prop reads in profile.
  const wide=ease(t,7.946,9.428);
  const actor=t<3.006?-1:t<5.965?0:1;
  const inClose=t<3.006?ease(t,.18,2.953):t<5.965?ease(t,3.131,5.929):ease(t,6,8);
  const x=(actor*pitch-.055*sin(p*.38))*(1-wide);
  next.visible=wide>.995;
  camera(x,1.183-.131*wide+.028*shake,0,mix(1.165-.238*inClose,1.693-.144*pose,wide),
    mix(.694,2.306-.238*pose,wide),(.12-.19*inClose)*(1-wide)+.032*sin(.51*t)+.017*bank,
    .048+.027*pose,32,.012*sin(p*.3)+.062*shake);
}
