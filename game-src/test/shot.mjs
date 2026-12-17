// 截圖：node test/shot.mjs 輸出到 /home/user/shots
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
let chromium; try { ({ chromium } = require('playwright')) } catch { ({ chromium } = createRequire(process.execPath.replace(/bin\/node$/, 'lib/node_modules/'))('playwright')) }
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage()
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto('file://' + new URL('../../public/index.html', import.meta.url).pathname)
await p.waitForFunction(() => window.HS && !document.getElementById('lobby').hidden, null, { timeout: 240000 })
await p.click('#lbSolo'); await p.evaluate(() => HS.setMode('heavy')); await p.waitForTimeout(4000)
const shot = async (n, f) => { if (f) await p.evaluate(f); await p.waitForTimeout(1500); await p.screenshot({ path: `/home/user/shots/${n}.png` }) }
await shot('h1', () => { __dbg.cam.yaw = 2.4; __dbg.cam.pitch = 0.3; __dbg.cam.dist = 40 })
await shot('h2', () => { __dbg.cam.yaw = -0.9; __dbg.cam.pitch = 0.22; __dbg.cam.dist = 30 })
// 伸臂、起臂
await p.keyboard.down('l'); await p.keyboard.down('i'); await p.waitForTimeout(+(process.env.EXT || 40000)); await p.keyboard.up('l'); await p.keyboard.up('i')
await shot('h3', () => { __dbg.cam.yaw = 2.0; __dbg.cam.pitch = 0.25; __dbg.cam.dist = 70 })
await p.evaluate(() => { document.getElementById('panel').hidden = false }); await shot('h4')
console.log(JSON.stringify(await p.evaluate(() => { const t = HS.sim.telemetry().heavy; return { R: t.radius, L: t.boomLen, rated: t.rated, cw: t.cw, warn: t.warn, status: document.getElementById('status').textContent } })))
console.log('errors', errs.slice(0, 5))
await b.close()
