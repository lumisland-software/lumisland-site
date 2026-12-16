// Browser checks against the local Horizonte preview. All non-local requests blocked.
const assert = require('node:assert/strict');
const { chromium } = require(require.resolve('playwright', {paths:[process.env.LUMISLAND_TEST_MODULES || process.cwd()]}));
const origin = 'http://127.0.0.1:4179';

async function test(browser, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? {width:390,height:844} : {width:1440,height:900},
    hasTouch:mobile, isMobile:mobile
  });
  const errors = [];
  page.on('pageerror',err => errors.push(err.message));
  page.setDefaultTimeout(9000);
  await page.route('**/*',r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
  await page.goto(origin+'/');
  await page.locator('[data-consent="rejected"]').click();
  const title = () => page.locator('.sky-word.current').innerText();
  const click = selector => page.locator(selector).click();
  const pause = page.locator('.motion-toggle');
  assert.equal(await title(),'Lumisland');
  assert.equal(await page.locator('.sound-toggle').getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('.night-toggle').getAttribute('aria-pressed'),'true');
  await click('.motion-toggle');
  await click('.night-toggle');
  assert.equal(await page.locator('.studio-hero.night').count(),0);
  await click('.night-toggle');
  assert.equal(await pause.getAttribute('aria-pressed'),'true');
  await page.locator('.studio-hero.night').waitFor();
  if (mobile) {
    const client = await page.context().newCDPSession(page);
    const swipe = async points => {
      for (const [i,point] of points.entries()) {
        await client.send('Input.dispatchTouchEvent',{
          type: i ? 'touchMove' : 'touchStart', touchPoints: [point]
        });
      }
      await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    await swipe([{x:276,y:300},{x:170,y:290},{x:84,y:290}]);
    assert.equal(await title(),'Oficina');
    await swipe([{x:180,y:370},{x:174,y:310},{x:174,y:214}]);
    await page.waitForFunction(()=>window.scrollY>35);
    assert.equal(await title(),'Oficina');
    await client.detach();
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  } else {
    const island = await page.locator('.isle[data-place=here] .terrain').boundingBox();
    await page.mouse.move(island.x+island.width/2,island.y+island.height/2);
    await page.mouse.down();
    await page.mouse.move(island.x+island.width/4,island.y+island.height/2,{steps:10});
    await page.mouse.up();
    assert.equal(page.url(),origin+'/');
    assert.equal(await title(),'Oficina');
    await page.keyboard.press('ArrowRight');
    assert.equal(await title(),'TVDE');
    await page.keyboard.press('ArrowLeft');
    await click('.sound-toggle');
    await page.locator('.sound-toggle[aria-pressed=true]').waitFor();
  }
  for(const name of ['oficina','tvde','aurea']) {
    assert.equal(await page.locator('.isle[data-place=here]').getAttribute('href'),'/'+name+'/');
    assert.equal(await page.locator('.destination:visible a').getAttribute('href'),'/'+name+'/');
    await click('.next-isle');
  }
  assert.equal(await title(),'Oficina');
  await click('.motion-toggle');
  await page.evaluate(()=>document.querySelector('#portfolio').scrollIntoView({behavior:'instant'}));
  await page.locator('.past-coast').waitFor({state:'attached'});
  assert.equal(await page.locator('.sound-toggle').getAttribute('aria-pressed'),'false');
  for(const app of ['aurea','oficina','tvde']) {
    const gallery = page.locator('.screens[data-app="'+app+'"]');
    await gallery.locator('.screen-slide:visible').click();
    const image = page.locator('.viewer-stage img');
    for(let n=1;n<=3;n++) {
      if(n>1) {
        if (mobile) await click('.viewer-next');
        else await page.keyboard.press('ArrowRight');
      }
      await image.evaluate(img=>img.decode());
      assert.equal(await image.getAttribute('src'),origin+'/assets/screens/'+app+'-'+n+'.png');
      assert(await image.evaluate(img=>img.naturalWidth>800));
    }
    await click('.viewer-zoom');
    assert(await page.locator('.viewer-stage').evaluate(el=>el.scrollHeight>el.clientHeight || el.scrollWidth>el.clientWidth));
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({state:'hidden'});
    assert.equal(await title(),'Oficina');
    await gallery.locator('.screen-next').click();
    assert.equal(await gallery.locator('.screen-slide:visible').getAttribute('href'),'/assets/screens/'+app+'-1.png');
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const name of ['aurea','oficina','tvde']) {
    await page.goto(origin+'/');
    const link = page.locator('.isle[href="/'+name+'/"] .terrain');
    if (mobile) await link.tap();
    else await link.click();
    await page.waitForURL(origin+'/'+name+'/');
    await page.locator('h1').first().waitFor();
    await click('.screen-next');
    await click('.screen-slide:visible');
    await page.locator('.viewer-stage img').evaluate(img=>img.decode());
    assert.equal(await page.locator('.viewer-stage img').getAttribute('src'),origin+'/assets/screens/'+name+'-2.png');
    await click('.viewer-close');
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log((mobile?'Mobile':'Desktop')+' passed');
}

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    await test(browser,false);
    await test(browser,true);
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
