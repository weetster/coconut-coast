// Smoke test: loads the real index.html in headless Chrome, checks the world and drives a race. Run: cd test && npm install && npm test
// The game runs on a fake clock that the test steps by hand, so it's fast and the same every time. three.js comes from node_modules, fonts are skipped.
import {createServer} from 'node:http';
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const here=p=>fileURLToPath(new URL(p,import.meta.url));
const html=readFileSync(process.argv[2]||here('../index.html'),'utf8');
const exe=process.env.CHROME||['/opt/pw-browsers/chromium','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
let failed=0,browser;
const check=(name,bad)=>{const ok=!bad||bad.length===0;if(!ok)failed++;console.log(`${ok?'ok  ':'FAIL'} ${name}${ok?'':': '+(Array.isArray(bad)?bad.join('; '):bad)}`);};

setTimeout(()=>{console.log('FAIL timed out after 90 s');browser?.close();process.exit(1);},90000).unref();
const srv=createServer((q,r)=>{if(q.url!=='/')return r.writeHead(204).end();r.setHeader('content-type','text/html');r.end(html);});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));
browser=await chromium.launch({...(exe?{executablePath:exe}:{channel:'chrome'}),args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try{
  const page=await browser.newPage({viewport:{width:480,height:270}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());}); // three.js reports shader compile errors here
  const version=JSON.parse(readFileSync(here('node_modules/three/package.json'))).version,cdn=`https://unpkg.com/three@${version}/`;
  await page.route(u=>u.hostname!=='127.0.0.1',r=>{
    const url=r.request().url();
    if(url.startsWith(cdn))return r.fulfill({path:here('node_modules/three/'+url.slice(cdn.length)),contentType:'text/javascript'});
    if(/^https:\/\/fonts\./.test(url))return r.fulfill({body:'',contentType:'text/css'});
    errors.push(`unexpected request: ${url} (is three in test/package.json the version in the import map?)`);return r.abort();
  });
  await page.addInitScript(()=>{
    let now=0,queue=[];performance.now=()=>now;window.requestAnimationFrame=f=>queue.push(f);
    // software rendering is slow, so only every 50th frame is really drawn; the rest of the game runs on every step
    let n=0;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
      const p=WebGL2RenderingContext.prototype,f=p[k];p[k]=function(...a){if(n%50===1)f.apply(this,a);};}
    window.step=()=>{n++;now+=1000/30;const q=queue;queue=[];for(const f of q)f(now);};
  });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`);
  let booted=false;
  for(const end=Date.now()+30000;!booted&&!errors.length&&Date.now()<end;await new Promise(r=>setTimeout(r,100)))booted=await page.evaluate(()=>window.__game?.state==='title');
  check('loads and reaches the title screen',booted?[]:[errors.length?'stopped by the errors below':'still not there after 30 s']);

  if(booted){
    const world=await page.evaluate(()=>{
      const {P,gates,stars,obstacles,terrainH,WORLD_R}=window.__game,wet=(x,z)=>terrainH(x,z)<-.6;
      const hit=(x,z)=>obstacles.find(o=>Math.hypot(o.x-x,o.z-z)<o.r+1.1),at=(x,z)=>`(${x.toFixed(0)}, ${z.toFixed(0)})`;
      const badStars=stars.filter(s=>!wet(s.x,s.z)||hit(s.x,s.z)).map(s=>`${s.id} ${at(s.x,s.z)}`);
      const badGates=gates.flatMap((g,i)=>!wet(g.x,g.z)||hit(g.x,g.z)?[`gate ${i} ${at(g.x,g.z)}`]:[]);
      // flood-fill the open water from the start, on a 3-unit grid
      const S=3,N=Math.ceil(WORLD_R/S)*2+1,c=(N-1)/2,open=new Uint8Array(N*N);
      for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=(i-c)*S,z=(j-c)*S;if(Math.hypot(x,z)<WORLD_R&&wet(x,z))open[j*N+i]=1;}
      for(const o of obstacles){const r=o.r+1.1,a=v=>Math.ceil((v-r)/S)+c,b=v=>Math.floor((v+r)/S)+c;
        for(let j=a(o.z);j<=b(o.z);j++)for(let i=a(o.x);i<=b(o.x);i++)if(Math.hypot((i-c)*S-o.x,(j-c)*S-o.z)<r)open[j*N+i]=0;}
      const flood=(k,mark)=>{const todo=[k];let n=0;open[k]=mark;while(todo.length){const q=todo.pop();n++;for(const d of [1,-1,N,-N])if(open[q+d]===1){open[q+d]=mark;todo.push(q+d);}}return n;};
      const cell=(x,z)=>(Math.round(z/S)+c)*N+Math.round(x/S)+c,cut=[];flood(cell(P.x,P.z),2);
      for(let k=0;k<open.length;k++)if(open[k]===1){const n=flood(k,3);if(n>=20)cut.push(`${n*S*S} sq units at ${at((k%N-c)*S,(Math.floor(k/N)-c)*S)}`);} // smaller gaps are just nooks between rocks
      // golden coconuts over water must be in the same open water as the start (the rest sit on land); they're picked up from about 3 units away
      const lostCocos=window.__game.cocos.filter(c=>wet(c.x,c.z)&&![0,S,-S].some(dx=>[0,S,-S].some(dz=>open[cell(c.x+dx,c.z+dz)]===2))).map(c=>`${c.id} ${at(c.x,c.z)}`);
      return {badStars,badGates,cut,lost:stars.filter(s=>open[cell(s.x,s.z)]===3).map(s=>s.id),lostCocos};
    });
    check('stars are over open water',world.badStars);
    check('gates are over open water',world.badGates);
    check('no water is cut off from the start',world.cut);
    check('every star can be reached',world.lost);
    check('golden coconuts over water can be reached',world.lostCocos);

    const race=await page.evaluate(()=>{
      const G=window.__game,{P}=G,held={},TAU=Math.PI*2;
      const key=(code,on)=>{if(!!held[code]!==on){held[code]=on;dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}));}};
      const bad=()=>['x','y','z','vx','vz','h','speed'].filter(k=>!Number.isFinite(P[k]));
      for(let i=0;i<10;i++)step();
      G.startGame();let n=0,started=false,flew=false,next=0,since=0;
      for(;n<6000&&!bad().length;n++){
        const g=G.gates[G.race.next],e=((Math.atan2(g.x+g.dx*3-P.x,g.z+g.dz*3-P.z)-P.h+Math.PI)%TAU+TAU)%TAU-Math.PI;
        key('KeyW',true);key('KeyA',!P.air&&e>.06);key('KeyD',!P.air&&e<-.06);step();
        started||=G.race.active;flew||=P.air;if(started&&!G.race.active)break;
        if(G.race.next!==next){next=G.race.next;since=n;}else if(n-since>600)break; // stuck for 20 s of game time
      }
      for(const c in held)key(c,false);
      const {active,lap,best,laps}=G.race;
      for(let t=0;t<3;t++){G.setTOD(t);for(let i=0;i<75;i++)step();} // long enough to fade all the way
      return {done:started&&!active&&lap>laps&&best>0,where:`lap ${lap}, next gate ${G.race.next}, frame ${n}`,best,flew,nan:bad()};
    });
    check('autopilot finishes a 3-lap race'+(race.done?` (${race.best.toFixed(1)} s)`:''),race.done?[]:[race.where]);
    check('ramps launch the ski',race.flew?[]:['never left the water']);
    check('player state stays finite',race.nan);
  }
  check('no page or console errors',errors);
}finally{await browser.close();srv.close();}
process.exit(failed?1:0);
