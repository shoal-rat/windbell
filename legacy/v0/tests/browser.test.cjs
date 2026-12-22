/* Optional test dependency: Playwright + Chromium. Runtime game has none. */
const {chromium,devices}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const target=process.argv[2]||path.join(__dirname,'..','index.html');
const url=pathToFileURL(path.resolve(target)).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const error=[];page.on('pageerror',e=>error.push(String(e)));
  await page.goto(url);
  await page.getByRole('heading',{name:'风铃结界'}).waitFor();
  await page.screenshot({path:'/tmp/windbell-title.png'});
  await page.getByRole('button',{name:'轻松模式'}).click();
  await page.locator('#hud').waitFor();
  assert.match(await page.locator('#hp').getAttribute('aria-label'), /7 \/ 7/);
  const alt=Number(await page.locator('#alt').innerText());
  await page.keyboard.down('Space');
  await page.waitForFunction(a=>Number(document.querySelector('#alt').textContent)>a+4,alt);
  await page.keyboard.up('Space');
  await page.keyboard.down('KeyW');
  await page.locator('#bossbar').waitFor({timeout:38000});
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyZ');
  await page.waitForFunction(()=>Number(document.querySelector('.track').getAttribute('aria-valuenow'))<99);
  await page.keyboard.up('KeyZ');
  await page.screenshot({path:'/tmp/windbell-fight.png'});
  await page.keyboard.press('Escape');
  await page.getByRole('heading',{name:'歇一会儿'}).waitFor();
  await page.getByRole('button',{name:'继续飞行'}).click();
  await page.locator('#bossbar').waitFor();
  assert.deepEqual(error,[]);
  const mobile=await browser.newPage({...devices['iPhone 13']});
  const mobileErrors=[];mobile.on('pageerror',e=>mobileErrors.push(String(e)));
  await mobile.goto(url);
  await mobile.getByRole('button',{name:/起飞/}).tap();
  await mobile.locator('#touch').waitFor();
  await mobile.locator('#touch button').filter({hasText:'闪'}).tap();
  await mobile.screenshot({path:'/tmp/windbell-mobile.png'});
  assert.deepEqual(mobileErrors,[]);
  console.log('PASS: offline desktop title and keyboard 3D flight, encounter/UI, sustained shots damage boss, pause/resume, mobile layout and touch dash input. No uncaught JS errors.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
