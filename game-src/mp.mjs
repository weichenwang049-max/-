import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright')
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const errs = []
async function page(name, opts = {}, q = '') {
  const ctx = await b.newContext(opts), p = await ctx.newPage()
  p.on('pageerror', e => errs.push(name + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(name + ' console: ' + m.text()) })
  await p.goto('http://localhost:3311/' + q); await p.waitForSelector('#lobby:not([hidden])', { timeout: 240000 })
  await p.fill('#lbName', name); return p
}
const A = await page('阿明', { viewport: { width: 1280, height: 720 } })
await A.click('#lbCreate'); await A.waitForFunction(() => HS.NET.online && HS.NET.room, null, { timeout: 10000 })
const room = await A.evaluate(() => HS.NET.room); console.log('room', room)
const B = await page('小美', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }, '?room=' + room + '&touch=1')
await B.click('#lbJoin'); await B.waitForFunction(() => HS.NET.online && HS.NET.players.length === 2)
const C = await page('阿強', { viewport: { width: 1000, height: 600 } }, '?room=' + room); await C.click('#lbJoin')
const D = await page('老王', { viewport: { width: 1000, height: 600 } }, '?room=' + room); await D.click('#lbJoin')
await D.waitForFunction(() => HS.NET.players.length === 4)
const E = await page('第五人', { viewport: { width: 800, height: 600 } }, '?room=' + room); await E.click('#lbJoin'); await E.waitForTimeout(1500)
console.log('5th lobby shown:', await E.evaluate(() => !document.getElementById('lobby').hidden && !HS.NET.online))
for (const [n, p] of [['A', A], ['B', B], ['C', C], ['D', D]]) console.log(n, await p.evaluate(() => ({ host: HS.NET.isHost, active: HS.active, seats: HS.NET.seats })))
await A.waitForTimeout(3000)
// B drives truck via keyboard-equivalent: simulate input packet by key? use keyboard
const seatB = await B.evaluate(() => HS.active)
console.log('B seat', seatB)
const pos = p => p.evaluate(() => { const t = HS.sim.truck.trailer.body.translation(), u = HS.sim.exc.parts.U.body.translation(); return { tr: [t.x.toFixed(2), t.z.toFixed(2)], ex: [u.x.toFixed(2), u.z.toFixed(2)] } })
console.log('before host', await pos(A), 'client', await pos(C))
// whoever has truck drives forward with W
const who = { A, B, C, D }
let drv = null; for (const k in who) if (await who[k].evaluate(() => HS.active) === 'truck') drv = who[k]
const st0 = await A.evaluate(() => HS.sim.time); await drv.keyboard.press(' '); await drv.keyboard.down('ArrowUp'); await A.waitForTimeout(5000); await drv.keyboard.up('ArrowUp'); console.log('host sim sec per 5s', (await A.evaluate(() => HS.sim.time) - st0).toFixed(2), 'truck park', await A.evaluate(() => HS.sim.input.park))
let ex = null; for (const k in who) if (await who[k].evaluate(() => HS.active) === 'exc') ex = who[k]
await ex.keyboard.down('q'); await A.waitForTimeout(2000); await ex.keyboard.up('q')
await A.waitForTimeout(800)
console.log('after host', await pos(A), 'clientC', await pos(C), 'clientB', await pos(B))
console.log('swing host/client', await A.evaluate(() => HS.sim.exc.parts.U.body.rotation().y.toFixed(3)), await C.evaluate(() => HS.sim.exc.parts.U.body.rotation().y.toFixed(3)))
// action from client: plate
await (drv === A ? C : drv).evaluate(() => HS.act('plate')); await A.waitForTimeout(4000)
console.log('plates host', await A.evaluate(() => HS.NET.plates), 'client', await C.evaluate(() => HS.NET.plates), 'clientB', await B.evaluate(() => HS.NET.plates))
await B.screenshot({ path: '/tmp/mp-phone.png' }); await C.screenshot({ path: '/tmp/mp-pc.png' })
// host leaves
await A.context().close(); await B.waitForTimeout(2500)
for (const [n, p] of [['B', B], ['C', C], ['D', D]]) console.log('after leave', n, await p.evaluate(() => ({ host: HS.NET.isHost, n: HS.NET.players.length, active: HS.active })))
const t1 = await B.evaluate(() => HS.sim.truck.trailer.body.translation().x); await B.waitForTimeout(1500)
console.log('sim alive on new host', await D.evaluate(() => HS.sim.truck.trailer.body.translation().x.toFixed(2)), t1.toFixed(2))
await D.screenshot({ path: '/tmp/mp-after.png' })
console.log('errors', errs.slice(0, 10))
await b.close()
