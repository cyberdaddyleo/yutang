// Paints the welcome fish with the studio's own brush, drops each into the tank and saves its stored picture.
// Needs the dev server (pnpm dev) - the studio only exposes its painter in development.
// usage: node source-art/tank/fish/author.cjs <outDir> [only]      (TANK_URL overrides http://127.0.0.1:5188/)
// Copy <outDir>/<key>.webp to public/assets/tank/fish/ and the printed eye values to STARTERS in src/themes/tank/catalog.js.
const {chromium}=require('@playwright/test');const fs=require('fs');const path=require('path');
const {FISH}=require('./recipes.cjs');const URL=process.env.TANK_URL||'http://127.0.0.1:5188/';
(async()=>{
  const [outDir,only]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
  const browser=await chromium.launch();
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  page.on('pageerror',e=>console.log('PAGEERROR',e.message));
  await page.addInitScript(()=>{localStorage.setItem('mofish-theme',JSON.stringify('tank'));localStorage.setItem('mofish-onboarded','1');localStorage.setItem('fusheng-settings',JSON.stringify({season:'spring',weather:'sunny',day:'day',quality:'high',sound:false,reducedMotion:false}))});
  await page.goto(URL,{waitUntil:'networkidle'});await page.waitForTimeout(1500);
  const meta={};
  for(const [key,spec] of Object.entries(FISH)){
    if(only&&only!==key)continue;
    await page.click(".dock button:has-text('画鱼')");await page.waitForSelector('.tank-board');await page.waitForTimeout(400);
    await page.click(".tank-templates button:has-text('随手画')");
    await page.evaluate(async steps=>{
      const {painter,refresh}=window.__tankStudio;
      const sample=d=>{const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);const L=p.getTotalLength(),pts=[];for(let s=0;s<=L;s+=4){const q=p.getPointAtLength(s);pts.push([q.x,q.y])}const e=p.getPointAtLength(L);pts.push([e.x,e.y]);return pts};
      const smooth=pts=>{if(pts.length<3)return pts;const out=[];for(let i=0;i<pts.length-1;i++){const p0=pts[Math.max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(pts.length-1,i+2)],n=Math.max(2,Math.ceil(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/4));for(let k=0;k<n;k++){const t=k/n,t2=t*t,t3=t2*t;out.push([.5*((2*p1[0])+(-p0[0]+p2[0])*t+(2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t2+(-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t3),.5*((2*p1[1])+(-p0[1]+p2[1])*t+(2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2+(-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3)])}}out.push(pts.at(-1));return out};
      const draw=(pts,tool,color,size,opacity,speed,mode)=>{let time=0;painter.begin(tool,{color,size,opacity},{x:pts[0][0],y:pts[0][1],pressure:0,time});
        for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]),v=Array.isArray(mode)?speed*(1+mode[1]*(i/pts.length)**1.8):speed;time+=d/v*16;painter.move({x:pts[i][0],y:pts[i][1],pressure:0,time})}painter.end()};
      for(const st of steps){
        if(st[0]==='trace')draw(sample(st[1]),st[2],st[3],st[4],st[5],st[6]);
        else if(st[0]==='line')draw(smooth(st[1]),st[2],st[3],st[4],st[5],st[6],st[7]);
        else if(st[0]==='fill'){const r=painter.fill(st[1],st[2],st[3],st[4]);if(r!=='ok')console.log('FILL',r,st[1],st[2])}
      }
      refresh();
    },spec.steps);
    page.on('console',m=>{if(m.text().startsWith('FILL'))console.log(m.text())});
    await page.waitForTimeout(500);await page.screenshot({path:path.join(outDir,`studio-${key}-1.png`)});
    await page.click("button:has-text('画好了')");await page.waitForTimeout(300);
    if(spec.eye){const box=await page.locator('.tank-board').boundingBox();await page.mouse.click(box.x+spec.eye[0]/900*box.width,box.y+spec.eye[1]/600*box.height)}
    await page.click(`.tank-eyes button:has-text('${spec.eyeStyle}')`);
    if(spec.eye)await page.locator('input[aria-label="眼睛大小"]').fill(String(spec.eyeSize));
    await page.locator('input[aria-label="鱼的名字"]').fill(spec.name);
    await page.waitForTimeout(700);await page.screenshot({path:path.join(outDir,`studio-${key}-2.png`)});
    await page.click("button:has-text('放入鱼缸')");await page.waitForTimeout(900);
    const got=await page.evaluate(name=>{const s=JSON.parse(localStorage.getItem('mofish-tank-v1')),f=s.fish.filter(x=>x.name===name).at(-1);return f?{rec:f,url:JSON.parse(localStorage.getItem('mofish-tank-fish-'+f.id))}:null},spec.name);
    if(!got){console.log('NOT ADOPTED',key);continue}
    const m=/^data:image\/(webp|png);base64,(.+)$/.exec(got.url);fs.writeFileSync(path.join(outDir,`${key}.${m[1]}`),Buffer.from(m[2],'base64'));
    meta[key]={eye:got.rec.eye,w:got.rec.w,h:got.rec.h,bytes:m[2].length*3/4|0};console.log(key,JSON.stringify(meta[key]));
  }
  await page.waitForTimeout(2500);await page.screenshot({path:path.join(outDir,'tank-after.png')});
  fs.writeFileSync(path.join(outDir,'meta.json'),JSON.stringify(meta,null,1));
  await browser.close();
})();
