// Smoke test: node _tools/apartment/check.cjs [base=http://localhost:8790] [screenshot dir]
// Loads /apartment/ at desktop and iPhone sizes, screenshots the dollhouse, starts the tour,
// presses Next stop, and prints the stop counter. Expect "stop 2 of 10" and "no errors".
const { chromium, devices } = require('playwright');
(async () => {
  const base = process.argv[2] || 'http://localhost:8790';
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const out = process.argv[3] || require('os').tmpdir() + '/';
  const errs = [];
  for (const [name, opts] of [['desk', { viewport: { width: 1440, height: 860 } }], ['phone', devices['iPhone 13']]]) {
    const p = await b.newPage(opts);
    p.on('pageerror', e => errs.push(name + ' PAGEERR ' + e.message)); p.on('console', m => { if (m.type()==='error') errs.push(name + ' ' + m.text()); });
    p.on('response', r => { if (r.status() >= 400) errs.push(name + ' ' + r.status() + ' ' + r.url()); });
    await p.goto(base + '/apartment/'); await p.waitForTimeout(10000);
    await p.screenshot({ path: out + 's2_' + name + '_doll.png' });
    await p.click('#modes button[data-m=tour]'); await p.waitForTimeout(3000);
    await p.click('#tnext'); await p.waitForTimeout(6000);
    console.log(name, await p.textContent('#tk'), '|', await p.textContent('#tcap b'), '| hash', await p.evaluate('location.hash'));
    await p.screenshot({ path: out + 's2_' + name + '_tour.png' });
    await p.close();
  }
  console.log(errs.filter(e => !/FRAMEBUFFER|GPU stall|cloudflareinsights|TUNNEL/.test(e)).join('\n') || 'no errors');
  await b.close();
})();
