// 物理異常巡檢（隨機操作壓力測試）：node test/soak.mjs  [SEEDS=1,2,3 SEC=60]
// 用固定亂數種子產生「像玩家一樣」平滑變化的操作，三台車各自與一起亂開，逐步檢查：
// NaN／數值爆掉、飛車（速度不合理）、異常旋轉、掉到地底（穿模）、每步正負跳動（Nyquist 抖動）、放手後還在漂移、效能。
import RAPIER from '@dimforge/rapier3d-compat'
import fs from 'fs'
import { createSim } from '../src/sim.js'
await RAPIER.init()
const SEEDS = (process.env.SEEDS || '1,2,3').split(',').map(Number), SEC = +(process.env.SEC || 60)
const LIM = { exc: { v: 4, w: 2.5 }, excArm: { v: 10, w: 4 }, truck: { v: 26, w: 3 }, crane: { v: 22, w: 2.5 }, heavy: { v: 22, w: 2.5 }, load: { v: 15, w: 8 } }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }
// 平滑隨機搖桿：每 0.5–3 秒換一次目標，以有限速率靠過去（玩家不會每步瞬間打滿）
function stick(R, rate = 2.5) { let v = 0, tgt = 0, t = 0; return dt => { t -= dt; if (t <= 0) { t = 0.5 + R() * 2.5; tgt = R() < 0.25 ? 0 : (R() * 2 - 1) } v += Math.max(-rate * dt, Math.min(rate * dt, tgt - v)); return v } }
const kindOf = rec => /吊鉤$/.test(rec.name) ? 'load' : rec.vehicle === 'exc' && /大臂|小臂|挖斗/.test(rec.name) ? 'excArm' : rec.vehicle || 'load'

function scenario(name, seed, drive, opts) {
  const R = rng(seed * 7919 + name.length), sim = createSim(RAPIER, opts), dt = 1 / 120, I = sim.input
  const issues = [], hist = new Map(), seen = new Set()
  const flag = (type, rec, msg) => { const k = type + '|' + (rec ? rec.name : ''); if (seen.has(k)) return; seen.add(k); issues.push({ type, body: rec ? rec.name : '', t: +sim.time.toFixed(2), msg }) }
  const ctl = drive(sim, R)
  const steps = Math.round(SEC * 120); let ms = 0
  for (let i = 0; i < steps + 600; i++) {
    const rest = i >= steps   // 最後 5 秒：放開所有操作、拉駐車，看會不會自己動
    if (!rest) ctl(dt, i); else if (i === steps) { zero(I); I.park = true; I.craneDrive.park = true; I.heavyDrive.park = true }
    const t0 = performance.now(); sim.step(); ms += performance.now() - t0; globalThis.__SOAK_HOOK && globalThis.__SOAK_HOOK(sim, i, name)
    if (sim.demo) for (const p of sim.demo.pieces) {
      const t = p.body.translation(), v = p.body.linvel(), rec = { name: '碎塊（' + sim.demo.MATS[p.mat].name + '）' }
      if (![t.x, t.y, t.z, v.x, v.y, v.z].every(Number.isFinite)) flag('NaN', rec, '碎塊位置或速度變成 NaN')
      else if (Math.hypot(v.x, v.y, v.z) > 25) flag('飛車', rec, `碎塊速度 ${Math.hypot(v.x, v.y, v.z).toFixed(1)} m/s`)
      else if (t.y < -0.6) flag('穿地', rec, `碎塊掉到地面下 ${(-t.y).toFixed(2)} m`)
    }
    for (const rec of sim.bodies) {
      const b = rec.body; if (b.isFixed()) continue
      const p = b.translation(), v = b.linvel(), w = b.angvel(), k = kindOf(rec), L = LIM[k] || LIM.load
      if (![p.x, p.y, p.z, v.x, v.y, v.z, w.x, w.y, w.z].every(Number.isFinite)) { flag('NaN', rec, '位置或速度變成 NaN／無限大'); continue }
      const sp = Math.hypot(v.x, v.y, v.z), ws = Math.hypot(w.x, w.y, w.z)
      if (sp > L.v) flag('飛車', rec, `速度 ${sp.toFixed(1)} m/s 超過合理上限 ${L.v}`)
      if (ws > L.w * 2.5) flag('異常旋轉', rec, `角速度 ${ws.toFixed(1)} rad/s`)
      if (p.y < -0.6) flag('穿地', rec, `掉到地面下 ${(-p.y).toFixed(2)} m`)
      // Nyquist 抖動：垂直速度每步正負反轉且幅度大
      let h = hist.get(rec); if (!h) hist.set(rec, h = { last: v.y, dv: 0, flips: [] })
      const dv = v.y - h.last; if (dv * h.dv < 0 && Math.abs(dv) > 0.04) h.flips.push(i); h.dv = dv; h.last = v.y
      while (h.flips.length && h.flips[0] < i - 60) h.flips.shift()
      if (h.flips.length > 40) flag('抖動', rec, `0.5 秒內垂直速度正負反轉 ${h.flips.length} 次（數值不穩）`)
      const hs = Math.hypot(v.x, v.z)
      if (rest && i > steps + 480 && rec.vehicle && k !== 'load' && hs > 0.08 && !((rec.vehicle === 'crane' || rec.vehicle === 'heavy') && /deploying|retracting/.test(sim[rec.vehicle].outrig))) flag('漂移', rec, `放開操作、拉駐車 4 秒後還在水平移動 ${hs.toFixed(2)} m/s`)
    }
  }
  return { name, seed, issues, msPerStep: ms / (steps + 600) }
}
function zero(I) { for (const k of ['travel', 'turn', 'swing', 'boom', 'arm', 'bucket', 'aux', 'throttle', 'brake', 'steer']) I[k] = 0; for (const k in I.crane) I.crane[k] = 0; for (const k in I.heavy) I.heavy[k] = 0; for (const D of [I.craneDrive, I.heavyDrive]) { D.throttle = D.steer = 0; D.brake = 1 } }

const excDrive = (sim, R) => { const I = sim.input, s = ['travel', 'turn', 'swing', 'boom', 'arm', 'bucket'].map(k => [k, stick(R)]); return dt => { for (const [k, f] of s) I[k] = f(dt) } }
const truckDrive = (sim, R) => { const I = sim.input, th = stick(R, 1), st = stick(R, 1.5); I.park = false; return (dt, i) => { const a = th(dt); I.throttle = Math.max(0, a); I.brake = Math.max(0, -a); I.steer = st(dt); if (i % 2400 === 1200) I.reverse = !I.reverse } }
const craneDrive = (sim, R, cr = sim.crane) => {
  const C = cr.ci, D = cr.di, cs = ['swing', 'luff', 'tele', 'hoist'].map(k => [k, stick(R)]), th = stick(R, 1), st = stick(R, 1.5)
  let phase = 'lift'
  return (dt, i) => {
    const t = i / 120
    if (phase === 'lift' && t > SEC * 0.4) { for (const k in C) C[k] = 0; if (cr.C.cwMax && cr.cwTarget > 0) { sim.craneCounterweight(cr, -1); return } if (Math.abs(cr.swingAng) < 0.05 && cr.luffAng < 0.2 && (!cr.C.cwMax || cr.cw <= cr.C.cwDriveMax)) { sim.craneOutriggers(cr); phase = 'stow' } else { C.swing = Math.max(-1, Math.min(1, -cr.swingAng * 4)); C.luff = -1; C.tele = -1 } return }
    if (phase === 'lift') { for (const [k, f] of cs) C[k] = f(dt); if (cr.C.cwMax && i % 1200 === 600 && R() < 0.5) sim.craneCounterweight(cr, R() < 0.5 ? 1 : -1); return }
    if (phase === 'stow' && cr.outrig === 'stowed') { phase = 'drive'; D.park = false }
    if (phase === 'drive') { if (t > SEC * 0.85) { D.throttle = 0; D.brake = 1; if (Math.abs(cr.drv.speed) < 0.1) { sim.craneOutriggers(cr); phase = 'set' } return } const a = th(dt); D.throttle = Math.max(0, a) * 0.6; D.brake = Math.max(0, -a); D.steer = st(dt) }
  }
}
const heavyDrive = (sim, R) => craneDrive(sim, R, sim.heavy)
const allDrive = (sim, R) => { const a = excDrive(sim, R), b = truckDrive(sim, R), c = craneDrive(sim, R); return (dt, i) => { a(dt, i); b(dt, i); c(dt, i) } }

// 拆除場：挖土機亂操作＋鉗口／破碎錘亂按，每 8 秒換一種工具（五種輪流）
const DEMO = { excStart: { x: 2, y: 0, z: 0 }, trailerX: -300, craneAt: { x: -300, y: 0, z: -60 }, craneStowed: true, heavyAt: { x: -300, y: 0, z: 120 }, heavyStowed: true, craneLoads: [], heavyLoads: [], demolish: {} }
const demoDrive = (sim, R) => { const a = excDrive(sim, R), aux = stick(R, 4), order = ['breaker', 'shear', 'grapple', 'pulverizer', 'bucket']; let k = 0; return (dt, i) => { a(dt, i); sim.input.aux = aux(dt); if (i % 960 === 959) { sim.input.aux = 0; sim.demo.setTool(order[k++ % 5]) } } }
const out = []
for (const seed of SEEDS) for (const [n, f, o] of [['挖土機亂操作', excDrive], ['拖車亂開', truckDrive], ['吊車吊臂亂操作後收腳行駛', craneDrive], ['200 噸吊車亂操作（含加卸配重）後收腳行駛', heavyDrive], ['三台同時亂開（含互撞）', allDrive], ['拆除場：五種工具輪流亂操作', demoDrive, DEMO]]) {
  if (process.env.SC && !n.includes(process.env.SC)) continue
  const r = scenario(n, seed, f, o); out.push(r)
  console.log(`${r.issues.length ? 'FAIL' : 'PASS'} [種子 ${seed}] ${n}：${r.issues.length ? r.issues.map(x => `${x.type}@${x.t}s ${x.body} ${x.msg}`).join('；') : '沒有異常'}（${r.msPerStep.toFixed(3)} ms/步）`)
}
fs.writeFileSync(new URL('./soak.json', import.meta.url), JSON.stringify(out, null, 1))
const bad = out.filter(r => r.issues.length).length
console.log(`\n${out.length - bad}/${out.length} 情境沒有異常`)
process.exit(bad ? 1 : 0)
