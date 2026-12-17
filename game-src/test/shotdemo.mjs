// 拆除場截圖：node test/shotdemo.mjs 輸出到 /home/user/shots/demo-*.png
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
let chromium; try { ({ chromium } = require('playwright')) } catch { ({ chromium } = createRequire(process.execPath.replace(/bin\/node$/, 'lib/node_modules/'))('playwright')) }
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage()
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto('file://' + new URL('../../public/demolish.html', import.meta.url).pathname)
await p.waitForFunction(() => window.HS && HS.sim && HS.sim.demo && document.getElementById('lobby').hidden, null, { timeout: 240000 })
await p.waitForTimeout(3000)
const shot = async (n, f, wait = 1500) => { if (f) await p.evaluate(f); await p.waitForTimeout(wait); await p.screenshot({ path: `/home/user/shots/demo-${n}.png` }) }
await shot('overview', () => { __dbg.cam.yaw = 2.75; __dbg.cam.pitch = 0.5; __dbg.cam.dist = 30 })
for (const k of ['breaker', 'shear', 'grapple', 'pulverizer']) {
  await shot('tool-' + k, `HS.act('tool:${k}'); __dbg.lock = (() => { const t = HS.sim.exc.parts.K.body.translation(); return [t.x, t.y - 0.8, t.z] })(); __dbg.cam.yaw = 1.75; __dbg.cam.pitch = 0.15; __dbg.cam.dist = 6`, 2500)
}
// 鉗口張開
await p.keyboard.down('z'); await p.waitForTimeout(1500); await p.keyboard.up('z'); await shot('jaw-open')
await p.evaluate(() => { __dbg.lock = null })
// 倒塌：剪斷鋼構四支柱腳、拆磚房前牆底部
await shot('collapse', () => { const D = HS.sim.demo; const st = D.structs.find(s => s.name === '鋼構架'); for (const q of [...st.pieces].filter(q => q.body.translation().y < 1)) { const c = q.body.translation(); D.breakPiece(q, 'cut', { x: c.x, y: 0.6, z: c.z }) } const h = D.structs.find(s => s.name === '磚造平房'); for (const q of [...h.pieces].filter(q => q.body.translation().y < 0.6 && q.body.translation().x < 11.3)) D.breakPiece(q, 'shatter2', q.body.translation()); __dbg.cam.yaw = 2.6; __dbg.cam.pitch = 0.35; __dbg.cam.dist = 26 }, 700)
await shot('collapse2', null, 3000)
await p.evaluate(() => { document.getElementById('panel').hidden = false }); await shot('panel')
console.log(JSON.stringify(await p.evaluate(() => ({ status: document.getElementById('status').textContent, mission: document.getElementById('mission').textContent, pieces: HS.sim.demo.pieces.length }))))
console.log('errors', errs.slice(0, 5))
await b.close()
