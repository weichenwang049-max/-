// 單獨 200 噸吊車版檢查＋匯出 GLB：node test/solo200.mjs（截圖與 GLB 輸出到 /home/user/shots）
import fs from 'fs'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
let chromium; try { ({ chromium } = require('playwright')) } catch { ({ chromium } = createRequire(process.execPath.replace(/bin\/node$/, 'lib/node_modules/'))('playwright')) }
const out = process.env.OUT || '/home/user/shots'
// GLTFExporter 是 ES module，改寫成可直接塞進頁面的腳本（用頁面裡的 THREE）
const jsm = p => fs.readFileSync(new URL('../node_modules/three/examples/jsm/' + p, import.meta.url), 'utf8')
const unmod = s => s.replace(/import\s*\{([^}]*)\}\s*from\s*'three';/g, (_, n) => `const {${n}} = THREE;`).replace(/import[^;]*from[^;]*;/g, '').replace(/^export \{[^}]*\};?$/gm, '').replace(/^export /gm, '')
const exporterSrc = 'var decompress=(function(){' + unmod(jsm('utils/TextureUtils.js')) + ';return decompress})();(function(){' + unmod(jsm('exporters/GLTFExporter.js')) + ';window.GLTFExporter=GLTFExporter})()'

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage()
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto('file://' + new URL('../../public/crane200.html', import.meta.url).pathname)
await p.waitForFunction(() => window.HS && window.__dbg && HS.active === 'heavy', null, { timeout: 240000 })
await p.waitForTimeout(5000)
const info = await p.evaluate(() => ({ title: document.title, lobby: document.getElementById('lobby').hidden, mode: document.getElementById('mode').textContent, mission: document.getElementById('mission').textContent, others: HS.sim.bodies ? null : null }))
console.log(JSON.stringify(info))
const shot = async (n, f) => { if (f) await p.evaluate(f); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${n}.png` }) }
await shot('solo1', () => { __dbg.cam.yaw = 2.4; __dbg.cam.pitch = 0.3; __dbg.cam.dist = 42 })
// 實際操作：伸臂＋起臂 15 秒，再試按 Tab（不應換車）
await p.keyboard.down('l'); await p.keyboard.down('i'); await p.waitForTimeout(15000); await p.keyboard.up('l'); await p.keyboard.up('i')
await p.keyboard.press('Tab')
const t = await p.evaluate(() => { const t = HS.sim.telemetry(); return { active: HS.active, L: t.heavy.boomLen, luff: t.heavy.luffAng, cw: t.heavy.cw, stepMs: t.time && HS.sim.telemetry().stepMs } })
console.log(JSON.stringify(t))
await shot('solo2', () => { __dbg.cam.yaw = 2.0; __dbg.cam.pitch = 0.25; __dbg.cam.dist = 60 })

// 匯出 GLB：只收 200 噸吊車的網格（車體、上車、吊臂、吊鉤、輪胎、變幅油缸、鋼索），以底盤位置為原點
await p.addScriptTag({ content: exporterSrc })
const b64 = await p.evaluate(async () => {
  const T = THREE, v = __dbg.viz(), sim = HS.sim, hw = new Set(sim.heavy.drv.wheels)
  const objs = [...v.meshes.filter(m => m.rec.vehicle === 'heavy').map(m => m.g), ...v.wheelViz.filter(w => hw.has(w.w)).map(w => w.pos),
    ...v.cylViz.filter(c => c.c.name === '重吊變幅油缸').flatMap(c => c.parts.flatMap(q => [q.a, q.b])), ...v.craneViz.heavy.ropes, ...v.craneViz.heavy.slings].filter(o => o.visible)
  const base = sim.heavy.parts.Cr.body.translation(), off = new T.Matrix4().makeTranslation(-base.x, 0, -base.z)
  const root = new T.Group(); root.name = 'AT-200 200噸全地形吊車'
  for (const o of objs) { o.updateWorldMatrix(true, true); const c = o.clone(true); new T.Matrix4().multiplyMatrices(off, o.matrixWorld).decompose(c.position, c.quaternion, c.scale); root.add(c) }
  const buf = await new GLTFExporter().parseAsync(root, { binary: true, maxTextureSize: 1024 })
  let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000))
  return btoa(s)
})
fs.writeFileSync(`${out}/AT-200.glb`, Buffer.from(b64, 'base64'))
console.log('glb bytes', Buffer.from(b64, 'base64').length)
console.log('errors', errs.slice(0, 5))
await b.close()
