// 4 人連線測試：自己啟動伺服器，開 5 個瀏覽器（1 台手機畫面），檢查座位、滿房、操作同步、鋼板同步、房主離開接手
// node test/mp.mjs   （需要 playwright；結果寫到 test/mp.json）
import { createRequire } from 'module'; import { spawn } from 'child_process'; import fs from 'fs'
const require = createRequire(import.meta.url)
let chromium; try { ({ chromium } = require('playwright')) } catch { ({ chromium } = createRequire(process.execPath.replace(/bin\/node$/, 'lib/node_modules/'))('playwright')) }
const PORT = 3000 + Math.floor(Math.random() * 2000), URL0 = `http://localhost:${PORT}/`
const srv = spawn(process.execPath, ['server.js'], { cwd: new URL('../../', import.meta.url).pathname, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))
const checks = [], errs = [], ok = (name, pass, detail) => { checks.push({ name, pass: !!pass, detail }); console.log((pass ? 'PASS ' : 'FAIL ') + name + ' — ' + detail) }
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  async function page(name, opts, q = '') {
    const ctx = await b.newContext(opts), p = await ctx.newPage()
    p.on('pageerror', e => errs.push(name + '：' + e.message))
    await p.goto(URL0 + q); await p.waitForFunction(() => window.HS && !document.getElementById('lobby').hidden, null, { timeout: 240000 })
    await p.fill('#lbName', name); return p
  }
  const A = await page('阿明', { viewport: { width: 1280, height: 720 } })
  await A.click('#lbCreate'); await A.waitForFunction(() => HS.NET.online && HS.NET.room, null, { timeout: 15000 })
  const room = await A.evaluate(() => HS.NET.room)
  const B = await page('小美', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }, '?room=' + room + '&touch=1'); await B.click('#lbJoin')
  const C = await page('阿強', { viewport: { width: 1000, height: 600 } }, '?room=' + room); await C.click('#lbJoin')
  const D = await page('老王', { viewport: { width: 1000, height: 600 } }, '?room=' + room); await D.click('#lbJoin')
  await D.waitForFunction(() => HS.NET.players.length === 4, null, { timeout: 20000 })
  const E = await page('第五人', { viewport: { width: 800, height: 600 } }, '?room=' + room); await E.click('#lbJoin'); await E.waitForTimeout(2000)
  ok('第 5 人進不去（每房最多 4 人）', await E.evaluate(() => !document.getElementById('lobby').hidden && !HS.NET.online), '第 5 人回到大廳')
  const P = { A, B, C, D }, seat = {}
  for (const k in P) seat[k] = await P[k].evaluate(() => HS.active)
  ok('座位分配：挖土機／拖車／50 噸吊車／200 噸吊車各一人', ['exc', 'truck', 'crane', 'heavy'].every(s => Object.values(seat).includes(s)), JSON.stringify(seat))
  ok('只有一位房主跑物理', (await Promise.all(Object.values(P).map(p => p.evaluate(() => HS.NET.isHost)))).filter(Boolean).length === 1, '')
  const drv = Object.values(P)[Object.values(seat).indexOf('truck')]
  const trX = p => p.evaluate(() => HS.sim.truck.trailer.body.translation().x)
  const x0 = await trX(A)
  await drv.keyboard.press(' '); await drv.keyboard.down('ArrowUp'); await A.waitForTimeout(12000); await drv.keyboard.up('ArrowUp'); await A.waitForTimeout(1500)
  const xs = await Promise.all(Object.values(P).map(trX))
  ok('拖車司機（非房主也可）的操作送到房主並同步到每個人', xs[0] - x0 > 0.05 && Math.max(...xs) - Math.min(...xs) < 0.5, `房主看到前進 ${(xs[0] - x0).toFixed(2)} m；四人畫面位置 ${xs.map(x => x.toFixed(2)).join(' / ')}`)
  const other = Object.values(P).find(p => p !== drv && p !== A) || C
  await other.evaluate(() => HS.act('plate')); await A.waitForTimeout(5000)
  const pl = await Promise.all(Object.values(P).map(p => p.evaluate(() => HS.NET.plates)))
  ok('動作同步：有人按「加鋼板」，每個人的板車上都多一塊', pl.every(n => n === 1), '鋼板數 ' + pl.join(' / '))
  { const hv = Object.values(P)[Object.values(seat).indexOf('heavy')]
    await hv.evaluate(() => HS.act('cwDown')); await A.waitForTimeout(5000)
    const cw = await Promise.all(Object.values(P).map(p => p.evaluate(() => HS.sim.heavy.cwTarget)))
    ok('200 噸吊車：司機卸配重，每個人畫面的配重都同步', cw.every(x => x === 60000), '配重目標 ' + cw.map(x => x / 1000 + ' t').join(' / ')) }
  await A.context().close(); await B.waitForTimeout(3000)
  const rest = [B, C, D], hosts = await Promise.all(rest.map(p => p.evaluate(() => HS.NET.isHost)))
  const h = rest[hosts.indexOf(true)]
  let alive = false; if (h) { const t0 = await h.evaluate(() => HS.sim.time); await h.waitForTimeout(2000); alive = (await h.evaluate(() => HS.sim.time)) > t0 }
  ok('房主離開：下一位自動接手並繼續跑物理', hosts.filter(Boolean).length === 1 && alive, `新房主 ${hosts.filter(Boolean).length} 位，物理繼續：${alive}`)
  ok('瀏覽器沒有程式錯誤', errs.length === 0, errs.slice(0, 5).join('；') || '無')
} catch (e) { ok('連線測試執行', false, e.message.split('\n')[0]) }
await b.close(); srv.kill()
fs.writeFileSync(new URL('./mp.json', import.meta.url), JSON.stringify(checks, null, 1))
process.exit(checks.every(c => c.pass) ? 0 : 1)
