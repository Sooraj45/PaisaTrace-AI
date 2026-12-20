const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

const target = process.argv[2];
if (!target) throw Error('Pass the deployed Operations base URL or the local full-stack URL.');
const base = new URL(target).origin;
const errors = [], attemptedSharedWrites = [];

async function signIn(page, id, password='demo') {
  await page.locator('input[autocomplete=username]').fill(id);
  await page.locator('input[autocomplete=current-password]').fill(password);
  const response = page.waitForResponse(r => new URL(r.url()).pathname === '/api/operations' && r.request().method() === 'POST');
  await page.getByRole('button', {name:/sign in to workspace/i}).click();
  return await response;
}

async function assertIdentity(page, login, actor, access) {
  const expected = {session:'demo',login,actor,access};
  for (const [key,value] of Object.entries(expected)) {
    assert.equal(await page.locator('meta[name="saathi-operations-'+key+'"]').getAttribute('content'),value);
  }
  const name = access === 'super-admin' ? 'Super admin' : actor;
  assert.equal(await page.locator('.ops-current-user').innerText(),name);
  assert.equal(await page.locator('.ops-top select').count(),0);
  assert.equal(await page.getByText('Sales today',{exact:true}).count(),0);
}

async function noHorizontalOverflow(page, view) {
  const dimensions = await page.evaluate(()=>({window:innerWidth,document:document.documentElement.scrollWidth}));
  assert.ok(dimensions.document <= dimensions.window+1,view+' overflows '+JSON.stringify(dimensions));
}

async function checkLoginForm(page, view) {
  const form=page.locator('#form');
  assert.ok(await form.isVisible(),view+' should open directly to the sign-in form');
  assert.ok(await form.getByLabel(/Login ID/i).isEditable());
  assert.ok(await form.locator('[autocomplete="current-password"]').isEditable());
  assert.ok(await form.getByRole('button',{name:/sign in to workspace/i}).isEnabled());
  await noHorizontalOverflow(page,view);
}

async function checkMobileLanding(page, viewport) {
  await page.setViewportSize(viewport);
  await page.goto(base+'/saathi-login.html',{waitUntil:'domcontentloaded'});
  const label=viewport.width+'×'+viewport.height+' illustrated sign-in';
  await checkLoginForm(page,label);
  assert.equal(await page.evaluate(()=>window.scrollY),0, label+' must begin at the top');
  for (const selector of ['#email','#password','#go']) {
    const box=await page.locator(selector).boundingBox();
    assert.ok(box && box.width>0 && box.height>0 && box.x>=-1 && box.y>=-1 &&
      box.x+box.width<=viewport.width+1 && box.y+box.height<=viewport.height+1,
      label+' should show the complete '+selector+' without scrolling: '+JSON.stringify(box));
  }
  const stage=await page.locator('#stage').boundingBox();
  assert.ok(stage,label+' should show the market immediately');
  const visibleWidth=Math.min(stage.x+stage.width,viewport.width)-Math.max(stage.x,0);
  const visibleHeight=Math.min(stage.y+stage.height,viewport.height)-Math.max(stage.y,0);
  assert.ok(visibleWidth>=viewport.width*0.75 && visibleHeight>=96,
    label+' should show the market artwork alongside the form: '+JSON.stringify(stage));
  assert.equal(await page.getByRole('button',{name:/Explore the demo market/i}).count(),0);
}

async function checkMarket(page, ctx, checkRepair=false) {
  const stage=page.locator('#stage');
  const pay=stage.getByRole('button',{name:/send a payment/i});
  const total=stage.locator('#tot');
  await pay.waitFor();
  const loginURL=page.url();
  const originalTotal=await total.innerText();
  let signInRequests=0;
  const watch=request=>{
    if (new URL(request.url()).pathname==='/api/operations' && request.method()==='POST') signInRequests++;
  };
  page.on('request',watch);
  try {
    await pay.click();
    await page.waitForFunction(old=>document.querySelector('#tot')?.innerText!==old,originalTotal);
    const breakPayment=stage.getByRole('button',{name:/break one/i});
    assert.ok(await breakPayment.isVisible());
    if (checkRepair) {
      const originalFixes=Number(await stage.locator('#fx').innerText());
      await breakPayment.click();
      await page.waitForFunction(old=>Number(document.querySelector('#fx').innerText)>old,originalFixes);
    }
    assert.equal(page.url(),loginURL,'The market should stay on the sign-in page');
    assert.equal(signInRequests,0,'The market should work without signing in');
    assert.ok(!(await ctx.cookies()).some(cookie=>cookie.name==='saathi_operations' && cookie.value));
  } finally {
    page.off('request',watch);
  }
}

async function run() {
  const browser = await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL || 'msedge'});
  try {
    const ctx = await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'no-preference',serviceWorkers:'block'});
    await ctx.route('**/api/**', async route=>{
      const request=route.request(), path=new URL(request.url()).pathname;
      if (['/api/tickets','/api/clients'].includes(path) && !['GET','HEAD'].includes(request.method())) {
        attemptedSharedWrites.push(request.method()+' '+path);
        return route.abort();
      }
      return route.continue();
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(25000);
    page.on('pageerror',e=>errors.push(e.message));
    const nav=page.getByRole('navigation',{name:'Operations navigation'});
    await page.goto(base+'/operations',{waitUntil:'domcontentloaded'});
    await checkLoginForm(page,'desktop illustrated sign-in');
    await page.locator('#email').fill('admin@demo');
    await checkMarket(page,ctx);
    assert.equal(await page.locator('#email').inputValue(),'admin@demo');
    const bad=await signIn(page,'farah@demo','wrong-demo-password');
    assert.equal(bad.status(),401);
    await page.getByText('Check your login ID and password.',{exact:true}).waitFor();

    const signedAdmin=await signIn(page,'admin@demo');
    assert.equal(signedAdmin.status(),200);
    await page.getByRole('heading',{level:1,name:'Operations overview'}).waitFor();
    await assertIdentity(page,'admin@demo','Supervisor','super-admin');
    await noHorizontalOverflow(page,'desktop overview');
    await nav.getByRole('button',{name:'Saathi AI'}).click();
    await page.getByRole('heading',{name:/Hello, Super admin!/i}).waitFor();
    await nav.getByRole('button',{name:/Ticket queue/}).click();
    const table=page.getByRole('table',{name:'Tickets'});
    await table.waitFor();
    const openRows=table.getByRole('row').filter({has:page.locator('input[type="checkbox"]:enabled')});
    const targetRow=openRows.filter({has:page.getByRole('button',{name:/Open ticket /})}).filter({hasNot:page.locator('.oq-agent').getByText('Farah',{exact:true})}).first();
    const openButton=targetRow.getByRole('button',{name:/Open ticket /});
    const ticket=(await openButton.getAttribute('aria-label')).replace(/^Open ticket /,'');
    await openButton.click();
    await page.getByRole('combobox',{name:'Assigned agent'}).selectOption({label:'Farah'});
    await page.getByRole('button',{name:'Assign agent',exact:true}).click();
    await page.locator('.oc-timeline').getByText('Assigned to Farah',{exact:true}).last().waitFor();
    console.log('PASS desktop super admin sign-in, fixed identity, overview, ticket queue, Saathi greeting, and demo assignment for '+ticket+'.');

    await page.getByRole('button',{name:'Log out',exact:true}).click();
    await page.locator('input[autocomplete=username]').waitFor();
    await page.emulateMedia({reducedMotion:'reduce'});
    await checkMobileLanding(page,{width:320,height:568});
    await checkMarket(page,ctx);
    await checkMobileLanding(page,{width:390,height:844});
    await checkMarket(page,ctx,true);
    const view=page.locator('#view-toggle');
    await view.click();
    await checkLoginForm(page,'compact mobile sign-in');
    assert.equal(new URL(page.url()).searchParams.get('view'),'simple');
    assert.equal(await page.locator('#stage').isVisible(),false);
    assert.equal(await page.getByRole('button',{name:/send a payment|break one|explore the demo market/i}).count(),0);
    assert.equal(await view.innerText(),'Illustrated view');
    await view.click();
    assert.equal(new URL(page.url()).searchParams.has('view'),false);
    assert.ok(await page.locator('#stage').isVisible());
    await view.click();
    await page.reload({waitUntil:'domcontentloaded'});
    await checkLoginForm(page,'direct simple sign-in');
    assert.equal(await page.locator('#stage').isVisible(),false);
    console.log('PASS mobile market and sign-in in the initial 320×568 and 390×844 viewports, simulated payment and repair, and compact sign-in.');
    const signedAgent=await signIn(page,'farah@demo');
    assert.equal(signedAgent.status(),200);
    await page.getByRole('heading',{level:1,name:'Support dashboard'}).waitFor();
    await page.setViewportSize({width:1366,height:900});
    await assertIdentity(page,'farah@demo','Farah','agent');
    assert.equal(await nav.getByRole('button',{name:/Ticket queue|Team|Pilot results|Refund register|Activity log/}).count(),0);
    await nav.getByRole('button',{name:'My tickets',exact:true}).click();
    await page.getByRole('heading',{name:'Assigned to Farah',exact:true}).waitFor();
    await page.getByRole('button',{name:'Open ticket '+ticket,exact:true}).click();
    const reply='Farah reviewed this demo case in her own workspace.';
    await page.getByLabel('Message to merchant').fill(reply);
    await page.getByRole('button',{name:'Send reply'}).click();
    await page.locator('.oc-timeline').getByText(reply,{exact:true}).waitFor();
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('.oc-timeline').getByText(reply,{exact:true}).waitFor();
    console.log('PASS Farah sees the newly assigned ticket after signing in on the same tab, replies, and reloads the saved conversation.');

    await page.goto(base+'/operations#/ops/team',{waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{level:1,name:'Support dashboard'}).waitFor();
    await page.setViewportSize({width:390,height:844});
    await noHorizontalOverflow(page,'mobile inbox');
    await page.getByRole('button',{name:'Open navigation'}).click();
    await page.getByRole('dialog',{name:'Operations menu'}).waitFor();
    await nav.getByRole('button',{name:'Saathi AI'}).click();
    await page.getByRole('heading',{name:/Hello, Farah!/}).waitFor();
    assert.equal(await page.getByRole('dialog',{name:'Operations menu'}).count(),0);
    await page.getByRole('group').getByRole('button',{name:'My tickets',exact:true}).click();
    await page.getByRole('log').locator('.osa-answer-body p').waitFor();
    const link=page.getByRole('log').getByRole('link',{name:'My tickets',exact:true});
    await link.waitFor();
    assert.ok(!(await page.getByRole('log').innerText()).match(/my tickets for (?:Diya|Neha|Amit)/i));
    await noHorizontalOverflow(page,'mobile Saathi AI');
    await link.click();
    await page.getByRole('heading',{name:'Assigned to Farah',exact:true}).waitFor();
    await page.getByRole('button',{name:'Open navigation'}).click();
    await page.getByRole('button',{name:'Log out',exact:true}).click();
    await page.locator('input[autocomplete=username]').waitFor();
    await page.goto(base+'/operations',{waitUntil:'domcontentloaded'});
    await page.locator('input[autocomplete=username]').waitFor();
    console.log('PASS restricted team link returns to the support dashboard, mobile navigation and Saathi AI open for Farah, an answer links to her inbox, and logout ends the session.');
    assert.deepEqual(attemptedSharedWrites,[],'Public demo attempted shared writes');
    assert.deepEqual(errors,[],'Browser errors');
    console.log('Verified '+base+' with public demo credentials. Shared writes: 0.');
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
