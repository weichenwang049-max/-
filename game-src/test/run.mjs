// 自動驗收測試：node test/run.mjs  （輸出 test/report.md）
import RAPIER from '@dimforge/rapier3d-compat'
import fs from 'fs'
import { createSim, SPEC } from '../src/sim.js'
import { makeOps } from './craneops.mjs'
import { makeTutor, TUTOR_SCENES } from '../src/tutor.js'
import { heavyTests } from './heavy.mjs'
import { demolishTests } from './demolish.mjs'
await RAPIER.init()
const g = SPEC.g, kN = v => (v / 1000).toFixed(1)
const results = []
function test(name, fn) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name.split('.')[0])) return
  const t0 = Date.now(); let ok = false, detail = '', err = null
  try { const r = fn(); ok = r.ok; detail = r.detail } catch (e) { err = e; detail = 'Error: ' + e.message }
  results.push({ name, ok, detail, sec: (Date.now() - t0) / 1000 })
  console.log((ok ? 'PASS ' : 'FAIL ') + name + ' — ' + detail)
}
const mk = o => createSim(RAPIER, o)
const run = (sim, sec, each) => { for (let i = 0; i < Math.round(sec * 120); i++) { each && each(sim); sim.step() } }
const finite = sim => sim.bodies.every(r => { const p = r.body.translation(), v = r.body.linvel(); return [p.x, p.y, p.z, v.x, v.y, v.z].every(Number.isFinite) })
const sumAxles = t => Object.values(t.truck.axles).reduce((a, b) => a + b, 0)
const rampGround = sim => sim.truck.ramps.length * SPEC.truck.rampMass * g // 爬梯一端靠地
function loadExcavator(sim, onMax) {
  const I = sim.input
  I.boom = 1; run(sim, 3); I.boom = 0; I.arm = 1; run(sim, 2); I.arm = 0
  I.travel = 1
  for (let i = 0; i < 40 * 120; i++) { sim.step(); onMax && onMax(sim); if (sim.exc.parts.U.body.translation().x > 3.4) break }
  I.travel = 0; run(sim, 6, onMax)
}
const trackPenMax = sim => Math.max(0, ...sim.exc.tracks.flatMap(t => t.pts.filter(p => p.hit).map(p => p.pen)))

test('1. 靜態重量：履帶接地力 = 挖土機重量', () => {
  const sim = mk(); run(sim, 4); const t = sim.telemetry()
  const W = t.exc.mass * g, N = t.exc.tracks.reduce((s, x) => s + x.normal, 0), err = Math.abs(N - W) / W
  return { ok: err < 0.01 && Math.abs(t.exc.mass - 21500) < 1, detail: `質量 ${t.exc.mass} kg，重量 ${kN(W)} kN，接地合力 ${kN(N)} kN，誤差 ${(err * 100).toFixed(2)}%` }
})
test('2. 靜態重量：各軸負荷合計 = 拖車＋板車重量', () => {
  const sim = mk(); run(sim, 4); const t = sim.telemetry()
  const W = t.truck.mass * g, A = sumAxles(t), expect = W - rampGround(sim) / 2, err = Math.abs(A - expect) / W
  return { ok: err < 0.02, detail: `重量 ${kN(W)} kN，輪胎合計 ${kN(A)} kN（爬梯約一半重量靠地），誤差 ${(err * 100).toFixed(2)}%；` + Object.entries(t.truck.axles).map(([a, f]) => `${a} ${(f / g / 1000).toFixed(2)} t`).join('、') }
})
test('3. 重心：挖土機重心依質量分布計算且落在履帶範圍內', () => {
  const sim = mk(); run(sim, 2); const t = sim.telemetry(), U = sim.exc.parts.U.body.translation()
  const dx = t.exc.cog.x - U.x
  // 抬臂後重心應往前、往上移
  sim.input.boom = 1; run(sim, 3); sim.input.boom = 0; run(sim, 1); const t2 = sim.telemetry()
  return { ok: Math.abs(dx) < 1.9 && t.exc.cog.y > 0.9 && t.exc.cog.y < 1.9 && t2.exc.cog.y > t.exc.cog.y, detail: `重心距機體中心 ${dx.toFixed(2)} m，高 ${t.exc.cog.y.toFixed(2)} m；抬臂後高 ${t2.exc.cog.y.toFixed(2)} m` }
})
test('4. 負載測試：挖土機開上板車，板車依重量下沉、各軸重新分配', () => {
  const sim = mk(); run(sim, 3); const t0 = sim.telemetry(); let pen = 0
  loadExcavator(sim, s => { pen = Math.max(pen, trackPenMax(s)) })
  const t = sim.telemetry(), onDeck = t.exc.tracks.every(x => x.surf === 'deck' && x.contacts >= 7)
  const total = sumAxles(t), expect = (t.truck.mass + t.exc.mass) * g - rampGround(sim) / 2, err = Math.abs(total - expect) / expect
  const susp0 = t0.truck.wheels.slice(10).reduce((s, w) => s + w.susp, 0) / 12, susp1 = t.truck.wheels.slice(10).reduce((s, w) => s + w.susp, 0) / 12
  const defl0 = t0.truck.wheels.slice(10).reduce((s, w) => s + w.defl, 0) / 12, defl1 = t.truck.wheels.slice(10).reduce((s, w) => s + w.defl, 0) / 12
  const moved = Math.abs(sim.truck.trailer.body.translation().x)
  return { ok: onDeck && err < 0.02 && susp1 - susp0 > 0.01 && defl1 > defl0 && moved < 0.05, detail: `履帶全在板車上：${onDeck}；總輪荷 ${kN(total)} / 應為 ${kN(expect)} kN（誤差 ${(err * 100).toFixed(2)}%）；板車懸吊 ${(susp0 * 1000).toFixed(0)}→${(susp1 * 1000).toFixed(0)} mm；輪胎變形 ${(defl0 * 1000).toFixed(0)}→${(defl1 * 1000).toFixed(0)} mm；板車三軸 ${(t0.truck.trailerAxles / g / 1000).toFixed(1)}→${(t.truck.trailerAxles / g / 1000).toFixed(1)} t；板車被推動 ${(moved * 100).toFixed(1)} cm` }
})
test('5. 碰撞測試：上板車全程挖土機實體不穿透爬梯與板車', () => {
  const sim = mk(); run(sim, 2); let pen = 0, solid = -1, nC = 0
  const exColl = []; for (const n of ['U', 'S', 'B', 'A', 'K']) { const b = sim.exc.parts[n].body; for (let i = 0; i < b.numColliders(); i++) exColl.push(b.collider(i)) }
  loadExcavator(sim, s => {
    pen = Math.max(pen, trackPenMax(s))
    for (const c of exColl) s.world.contactPairsWith(c, o => s.world.contactPair(c, o, m => { for (let i = 0; i < m.numContacts(); i++) { nC++; solid = Math.max(solid, -m.contactDist(i)) } }))
  })
  return { ok: solid < 0.03 && pen < 0.07, detail: (solid > 0 ? `實體碰撞體最大互相穿入 ${(solid * 1000).toFixed(1)} mm（上限 30 mm）` : `實體碰撞體沒有穿入，最小間隙 ${(-solid * 1000).toFixed(1)} mm`) + `；履帶板彈性壓縮最大 ${(pen * 1000).toFixed(1)} mm（履帶架離地 70 mm，未觸底）；共檢查 ${nC} 個實體接觸點` }
})
test('6. 爬坡測試：挖土機爬上 15° 水泥坡並在坡上停穩', () => {
  const sim = mk({ excStart: { x: -18, y: 0, z: 14 }, excYaw: Math.PI }); run(sim, 1)
  sim.input.boom = 1; run(sim, 2.5); sim.input.boom = 0
  sim.input.travel = 1; let topY = 0
  for (let i = 0; i < 30 * 120; i++) { sim.step(); if (sim.exc.parts.U.body.translation().x < -30.5) break }
  sim.input.travel = 0; run(sim, 2); const p0 = sim.exc.parts.U.body.translation(), t = sim.telemetry(); run(sim, 10); const p1 = sim.exc.parts.U.body.translation()
  const drift = Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z)
  sim.input.travel = 1
  for (let i = 0; i < 30 * 120; i++) { sim.step(); const p = sim.exc.parts.U.body.translation(); topY = Math.max(topY, p.y); if (p.x < -36.5) break }
  return { ok: topY > 2.5 && drift < 0.02, detail: `最高到達 ${topY.toFixed(2)} m（坡頂 2.95 m）；坡中段（15°）停車 10 秒滑動 ${(drift * 1000).toFixed(1)} mm；傾斜 ${(t.exc.tilt * 57.3).toFixed(1)}°` }
})
test('7. 輪胎變形：變形量 = 荷重 / 胎剛度，洩氣後變形變大、爆胎後胎壁塌陷且荷重轉給其他輪胎', () => {
  const sim = mk(); run(sim, 3); const w = sim.truck.wheels[0] // 前軸單胎（雙胎的另一顆會分擔荷重，輪圈不一定著地）
  const ratio = w.defl / (w.fz / w.kt), f0 = w.fz
  const d0 = w.defl; w.p = w.pNom * 0.3; run(sim, 3); const d1 = w.defl; w.p = 0; run(sim, 3); const d2 = w.defl, f2 = w.fz
  return { ok: Math.abs(ratio - 1) < 0.02 && d1 > d0 * 1.5 && d2 >= w.sec * 0.5 && f2 < f0 * 0.5 && finite(sim), detail: `前軸左胎荷重 ${kN(f0)} kN 時變形 ${(d0 * 1000).toFixed(1)} mm；胎壓 30% 變形 ${(d1 * 1000).toFixed(1)} mm；爆胎變形 ${(d2 * 1000).toFixed(0)} mm、剩餘荷重 ${kN(f2)} kN（輪圈極限 ${(w.sec * 850).toFixed(0)} mm）` }
})
test('8. 液壓：壓力不超過溢流閥、油缸不超過行程', () => {
  const sim = mk(); run(sim, 1); let pMax = 0, angMax = -9
  const watch = s => { for (const c of Object.values(s.exc.cyl)) pMax = Math.max(pMax, c.p); angMax = Math.max(angMax, s.exc.cyl.boom.ang) }
  sim.input.boom = 1; run(sim, 6, watch); sim.input.boom = 0; sim.input.arm = 1; run(sim, 5, watch); sim.input.arm = 0
  return { ok: pMax <= SPEC.excavator.reliefPa * 1.001 && angMax <= 1.05 + 0.03, detail: `最高壓力 ${(pMax / 1e6).toFixed(1)} MPa（溢流 34.3 MPa）；大臂最大角 ${angMax.toFixed(3)} rad（限位 1.05）` }
})
test('9. 液壓反作用力：挖斗往地面壓，車身前端被撐起', () => {
  const sim = mk(); run(sim, 2); const t0 = sim.telemetry()
  sim.input.boom = -1; run(sim, 7); const t = sim.telemetry(), U = sim.exc.parts.U.body
  const fwd = sim.dirWorld(U, { x: 1, y: 0, z: 0 })
  const pitch = Math.asin(fwd.y) * 57.3, Nf = t.exc.tracks.reduce((s, x) => s + x.normal, 0)
  return { ok: pitch > 1.5 && Nf < t0.exc.tracks.reduce((s, x) => s + x.normal, 0) * 0.95, detail: `車身前端仰起 ${pitch.toFixed(1)}°；履帶接地力 ${kN(t0.exc.tracks.reduce((s, x) => s + x.normal, 0))} → ${kN(Nf)} kN（挖斗承擔其餘）；大臂油缸 ${(t.exc.cyl[0].p / 1e6).toFixed(1)} MPa` }
})
test('10. 履帶獨立驅動：原地左轉時左右履帶反向', () => {
  const sim = mk(); run(sim, 1); sim.input.turn = 1; run(sim, 4); const t = sim.telemetry(), w = sim.exc.parts.U.body.angvel().y
  sim.input.turn = 0
  return { ok: t.exc.tracks[0].vBelt * t.exc.tracks[1].vBelt < 0 && Math.abs(w) > 0.1, detail: `履帶速度 ${t.exc.tracks.map(x => x.vBelt.toFixed(2)).join(' / ')} m/s，轉向角速度 ${w.toFixed(2)} rad/s` }
})
test('11. 拖車：起步、轉彎側向力、煞車停止、過減速丘懸吊壓縮回彈', () => {
  const sim = mk(); run(sim, 2); const I = sim.input
  // 低速過減速丘：前輪懸吊壓縮後回彈
  let maxS = 0, minS = 9; const front = sim.truck.wheels[0]
  I.park = false; I.throttle = 0.25
  for (let i = 0; i < 30 * 120; i++) { sim.step(); if (front.contact) { maxS = Math.max(maxS, front.susp); minS = Math.min(minS, front.susp) }; if (sim.truck.tractor.body.translation().x > 44) break }
  // 全油門起步加速
  I.throttle = 1; run(sim, 8); const v = sim.truck.speed
  I.throttle = 0.3; I.steer = 0.3; let fy = 0; run(sim, 3, s => { fy = Math.max(fy, ...s.truck.wheels.map(w => Math.abs(w.fy))) }); I.steer = 0; run(sim, 2)
  const v2 = sim.truck.speed
  I.throttle = 0; I.brake = 1; let n = 0; while (Math.abs(sim.truck.speed) > 0.05 && n < 20 * 120) { sim.step(); n++ }
  return { ok: v > 8 && v < 26 && fy > 2000 && maxS > 0.11 && n < 20 * 120 && finite(sim), detail: `過減速丘前輪懸吊 ${(minS * 1000).toFixed(0)}–${(maxS * 1000).toFixed(0)} mm（靜態約 95 mm）；全油門 8 秒 ${(v * 3.6).toFixed(1)} km/h；轉彎最大側向力 ${kN(fy)} kN；從 ${(v2 * 3.6).toFixed(0)} km/h 全煞 ${(n / 120).toFixed(1)} 秒停止` }
})
test('12. 綁鏈：載運急煞時綁鏈受力、挖土機不滑動', () => {
  const sim = mk(); run(sim, 2); loadExcavator(sim); sim.tieDown(true); run(sim, 1)
  const rel0 = sim.exc.parts.U.body.translation().x - sim.truck.trailer.body.translation().x
  const I = sim.input; I.park = false; I.throttle = 1; run(sim, 8); const v = sim.truck.speed; I.throttle = 0; I.brake = 1; let Tmax = 0
  run(sim, 6, s => { Tmax = Math.max(Tmax, ...s.truck.chains.map(c => c.T)) })
  const rel1 = sim.exc.parts.U.body.translation().x - sim.truck.trailer.body.translation().x
  return { ok: Math.abs(rel1 - rel0) < 0.05 && Tmax > 0, detail: `煞車前車速 ${(v * 3.6).toFixed(1)} km/h；綁鏈最大張力 ${kN(Tmax)} kN；挖土機相對板車移動 ${((rel1 - rel0) * 100).toFixed(1)} cm` }
})
test('13. 長時間穩定：載運綁鏈停放 10 分鐘', () => {
  const sim = mk(); run(sim, 2); loadExcavator(sim); sim.tieDown(true); run(sim, 2)
  const p0 = sim.exc.parts.U.body.translation(), q0 = sim.truck.trailer.body.translation(); let vmax = 0
  for (let i = 0; i < 600 * 120; i++) { sim.step(); if (i % 600 === 0) for (const r of sim.bodies) { const v = r.body.linvel(); vmax = Math.max(vmax, Math.hypot(v.x, v.y, v.z)) } }
  const p1 = sim.exc.parts.U.body.translation(), q1 = sim.truck.trailer.body.translation()
  const d = Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z), dq = Math.hypot(q1.x - q0.x, q1.y - q0.y, q1.z - q0.z)
  return { ok: finite(sim) && d < 0.01 && dq < 0.01 && vmax < 0.02, detail: `72,000 步後挖土機位移 ${(d * 1000).toFixed(2)} mm、板車位移 ${(dq * 1000).toFixed(2)} mm，最大殘餘速度 ${(vmax * 1000).toFixed(2)} mm/s，數值皆有限` }
})

// ---------------- 吊車 ----------------
const padSum = sim => sim.crane.pads.reduce((a, p) => a + p.fn, 0)
const craneMass = sim => sim.bodies.filter(r => r.vehicle === 'crane').reduce((a, r) => a + r.mass, 0)
function liftLoad(sim, idx, extraUp = 2.5) {
  const o = makeOps(sim), cr = sim.crane, L = cr.loads[idx], lp = L.rec.body.translation(), hy = L.rec.shapes[0].dims[1]
  o.hookOver(lp); o.hookToHeight(lp.y + hy + L.slingL * 0.75)
  const r = sim.craneHook(); if (!r.ok) throw new Error(r.msg)
  o.hookToHeight(lp.y + hy + L.slingL * 0.75 + extraUp); o.run(15)
  return { o, L }
}
test('15. 吊車靜態：四支支撐腳負荷合計 = 吊車重量', () => {
  const sim = mk(); run(sim, 4); const W = craneMass(sim) * g, F = padSum(sim)
  return { ok: Math.abs(F - W) / W < 0.005, detail: `吊車 ${(craneMass(sim) / 1000).toFixed(2)} t，重量 ${kN(W)} kN，支撐腳合計 ${kN(F)} kN（${sim.crane.pads.map(p => kN(p.fn)).join(' / ')}），誤差 ${(Math.abs(F - W) / W * 100).toFixed(2)}%` }
})
test('16. 起吊：鋼索張力 = 吊物＋吊鉤重量，支撐腳合計 = 吊車＋吊物', () => {
  const sim = mk(); run(sim, 2); const { o, L } = liftLoad(sim, 0)
  let Ts = 0, Fs = 0, n = 0, y0 = L.rec.body.translation().y; o.run(4, () => { Ts += sim.crane.T; Fs += padSum(sim); n++ })
  const T = Ts / n, F = Fs / n, Texp = (L.mass + SPEC.crane.hookMass) * g, Fexp = (craneMass(sim) + L.mass) * g
  const e1 = Math.abs(T - Texp) / Texp, e2 = Math.abs(F - Fexp) / Fexp
  return { ok: e1 < 0.01 && e2 < 0.01 && y0 > 1.5, detail: `吊起 ${L.name} 離地 ${(y0 - 0.5).toFixed(2)} m；鋼索張力 ${kN(T)} kN／應為 ${kN(Texp)} kN（誤差 ${(e1 * 100).toFixed(2)}%）；支撐腳合計 ${kN(F)} kN／應為 ${kN(Fexp)} kN（誤差 ${(e2 * 100).toFixed(2)}%）；力矩限制器量到 ${(sim.crane.load / 1000).toFixed(2)} t` }
})
test('17. 單擺：吊物擺動週期 = 2π√(L/g)', () => {
  const sim = mk(); run(sim, 2); const { o, L } = liftLoad(sim, 0)
  const cr = sim.crane, P = cr.parts
  // 推一下吊物，量水平擺動的過零週期
  L.rec.body.applyImpulse({ x: 0, y: 0, z: 2000 }, true)
  const tip = () => sim.toWorld(P.Tl.body, SPEC.crane.tip)
  let last = null, cross = [], t = 0
  o.run(20, () => { t += SPEC.dt; const d = L.rec.body.worldCom().z - tip().z; if (last !== null && last < 0 && d >= 0) cross.push(t); last = d })
  const per = cross.length > 2 ? (cross[cross.length - 1] - cross[0]) / (cross.length - 1) : 0
  const Lp = tip().y - L.rec.body.worldCom().y, Tth = 2 * Math.PI * Math.sqrt(Lp / g)
  return { ok: per > 0 && Math.abs(per - Tth) / Tth < 0.08, detail: `擺長 ${Lp.toFixed(2)} m（臂頭到吊物重心），理論週期 ${Tth.toFixed(2)} s，模擬週期 ${per.toFixed(2)} s（差 ${(Math.abs(per - Tth) / Tth * 100).toFixed(1)}%；吊帶與吊鉤使擺長略有不同）` }
})
test('18. 力矩限制器：超過額定時禁止伸臂與趴臂，負荷率不再增加', () => {
  const sim = mk(); run(sim, 2); const { o, L } = liftLoad(sim, 2, 1.5)
  const cr = sim.crane, C = sim.input.crane
  let maxRatio = 0, firstBlock = null
  const watch = () => { maxRatio = Math.max(maxRatio, cr.ratio); if (cr.ratio >= 1 && firstBlock === null) firstBlock = cr.radius }
  const keepUp = () => { const y = L.rec.body.translation().y; C.hoist = Math.max(-1, Math.min(1, (4 - y) * 2)) }
  C.luff = -0.25; C.tele = 1; o.run(90, () => { keepUp(); watch() }); C.luff = 0; C.tele = 0; C.hoist = 0; o.run(8, watch)
  const yEnd = L.rec.body.translation().y
  const padsOn = cr.pads.every(p => p.fn > 1000)
  return { ok: firstBlock !== null && maxRatio < 1.12 && padsOn && yEnd > 1, detail: `吊 ${L.name}（全程吊在空中，離地 ${(yEnd - 0.4).toFixed(1)} m）：在半徑 ${firstBlock?.toFixed(2)} m 時負荷率到 100% 被鎖住；之後最高 ${(maxRatio * 100).toFixed(0)}%（擺動造成短暫超出）；支撐腳全部著地：${padsOn}` }
})
test('19. 傾翻：關閉力矩限制器並超載時吊車翻倒（對側支撐腳離地）', () => {
  const sim = mk(); run(sim, 2); const { o, L } = liftLoad(sim, 2, 1.5)
  const cr = sim.crane, C = sim.input.crane; cr.lmiOn = false
  let lifted = null, maxTilt = 0
  C.luff = -0.25; C.tele = 1; o.run(100, () => { const y = L.rec.body.translation().y; C.hoist = Math.max(-1, Math.min(1, (4 - y) * 2)); if (lifted === null && cr.pads.some(p => p.fn < 1000)) lifted = { R: cr.radius, ratio: cr.ratio }; maxTilt = Math.max(maxTilt, sim.telemetry().crane.tilt) })
  return { ok: lifted !== null && lifted.ratio > 1.0 && finite(sim), detail: lifted ? `半徑 ${lifted.R.toFixed(2)} m、負荷率 ${(lifted.ratio * 100).toFixed(0)}% 時支撐腳離地開始傾翻（額定表有安全係數，所以翻倒點高於 100%）；最大傾斜 ${(maxTilt * 57.3).toFixed(1)}°` : '沒有翻倒' }
})
test('20. 吊車行駛：收支撐腳後重量轉到輪胎、直線行駛不偏、轉彎、煞車停住、再撐腳', () => {
  const sim = mk({ craneStowed: true }), cr = sim.crane, D = sim.input.craneDrive, Cb = cr.parts.Cr.body
  run(sim, 2)
  const tires = cr.drv.wheels.reduce((a, w) => a + w.fz, 0) / g / 1000
  const yaw = () => { const q = Cb.rotation(); return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) }
  const y0 = yaw(), p0 = Cb.translation()
  D.park = false; D.throttle = 0.6; run(sim, 8); const v = cr.drv.speed * 3.6, drift = Math.abs(yaw() - y0) * 57.3, dz = Math.abs(Cb.translation().z - p0.z)
  D.steer = 1; run(sim, 4); const turned = Math.abs(yaw() - y0) * 57.3; D.steer = 0
  D.throttle = 0; D.brake = 1; run(sim, 6); const vStop = Math.abs(cr.drv.speed)
  D.brake = 0; D.park = true; sim.craneOutriggers(); run(sim, 12)
  const pads = cr.pads.reduce((a, p) => a + p.fn, 0) / g / 1000
  return { ok: Math.abs(tires - 51.45) < 1 && v > 8 && drift < 1 && dz < 0.3 && turned > 15 && vStop < 0.1 && cr.outrig === 'set' && Math.abs(pads - 51.45) < 1.5, detail: `收腳後輪胎合計 ${tires.toFixed(1)} t；8 秒加速到 ${v.toFixed(0)} km/h，直線偏航 ${drift.toFixed(2)}°、側移 ${dz.toFixed(2)} m；打方向 4 秒轉 ${turned.toFixed(0)}°；煞車後 ${vStop.toFixed(2)} m/s；再撐腳後支撐腳合計 ${pads.toFixed(1)} t` }
})
test('21. 挖土：斗齒切進土堆、斗內土重加到挖斗、土堆體積守恆', () => {
  const sim = mk(TUTOR_SCENES.exc), tut = makeTutor(sim), V0 = sim.soil.volume()
  const gen = tut.lessons.exc.demo(() => {})
  let maxV = 0, maxF = 0, kMass = 0
  for (let i = 0; i < 120 * 120; i++) { if (gen.next().done) break; sim.step(); if (sim.dig.V > maxV) { maxV = sim.dig.V; kMass = sim.exc.parts.K.mass } maxF = Math.max(maxF, sim.dig.force) }
  const V1 = sim.soil.volume(), moved = V0 - V1, cons = Math.abs(moved - sim.dig.onDeck - sim.dig.V - sim.dig.spilled)
  return { ok: maxV > 0.6 && Math.abs(kMass - 910 - maxV * 1800) < 40 && sim.dig.onDeck > 0.5 && cons < 0.02 && finite(sim), detail: `斗內最多 ${maxV.toFixed(2)} m³，挖斗質量 ${kMass.toFixed(0)} kg（空斗 910＋土 ${(maxV * 1800).toFixed(0)}）；最大土壤阻力 ${kN(maxF)} kN；倒到板車 ${sim.dig.onDeck.toFixed(2)} m³；土堆少了 ${moved.toFixed(3)} m³ = 板車＋斗內＋灑落（誤差 ${cons.toFixed(4)} m³）` }
})
test('22. 倒土上車：板車質量增加、輪胎荷重增加量 = 土重', () => {
  const sim = mk(TUTOR_SCENES.exc), tut = makeTutor(sim)
  run(sim, 2); const f0 = sim.truck.wheels.reduce((a, w) => a + w.fz, 0)
  const gen = tut.lessons.exc.demo(() => {}); for (let i = 0; i < 120 * 120; i++) { if (gen.next().done) break; sim.step() }
  run(sim, 4); const f1 = sim.truck.wheels.reduce((a, w) => a + w.fz, 0), soilKg = sim.dig.onDeck * 1800, dF = (f1 - f0) / g
  return { ok: Math.abs(dF - soilKg) < 0.08 * soilKg + 60 && sim.truck.trailer.mass > 12000 + soilKg - 25, detail: `板車上土 ${soilKg.toFixed(0)} kg，輪胎荷重合計增加 ${dF.toFixed(0)} kg，板車質量 ${sim.truck.trailer.mass.toFixed(0)} kg` }
})
test('23. 超載損壞：額定內行駛不損壞；超載 50% 上路出現爆胎／彈簧斷／車架變形', () => {
  const a = mk(), ta = makeTutor(a)
  for (let k = 0; k < 5; k++) { a.addPlate(5000); run(a, 1.2) }
  const ga = ta.truckDrive(8.5, 200, () => {}); for (let i = 0; i < 120 * 60; i++) { if (ga.next().done) break; a.step() }
  const okRated = a.damage.log.length === 0, maxDmgA = Math.max(...a.truck.wheels.map(w => w.dmg))
  const b = mk(), tb = makeTutor(b), gb = tb.lessons.truck.demo(() => {})
  for (let i = 0; i < 120 * 120; i++) { if (gb.next().done) break; b.step() }
  const kinds = new Set(b.damage.log.map(e => e.msg.split('：')[0]))
  return { ok: okRated && b.damage.log.length >= 3 && finite(b), detail: `載 25 t（83%）跑 200 m：無損壞（最大胎損 ${(maxDmgA * 100).toFixed(0)}%）；載 45 t（150%）跑到第 ${b.damage.log[0]?.t.toFixed(0)} 秒開始損壞，類型：${[...kinds].join('、')}，前三項：${b.damage.log.slice(0, 3).map(e => e.msg).join('；')}` }
})
test('24. 教學示範：三台的自動示範都能完成目標', () => {
  const out = []
  for (const key of ['exc', 'crane', 'truck']) {
    const sim = mk(TUTOR_SCENES[key]), tut = makeTutor(sim), gen = tut.lessons[key].demo(() => {})
    let i = 0; for (; i < 120 * 400; i++) { if (gen.next().done) break; sim.step() }
    const goal = key === 'exc' ? sim.dig.onDeck > 0.5 : key === 'crane' ? sim.damage.payload >= 4800 && sim.crane.outrig === 'set' : sim.damage.log.length > 0
    out.push({ key, goal, sec: i / 120, ok: goal && finite(sim) })
  }
  return { ok: out.every(o => o.ok), detail: out.map(o => `${{ exc: '挖土機', crane: '吊車', truck: '拖車' }[o.key]} ${o.ok ? '完成' : '失敗'}（${o.sec.toFixed(0)} 秒）`).join('；') }
})
heavyTests({ test, mk, run, finite, SPEC, g, kN })
demolishTests({ test, mk, run, finite, SPEC, g, kN })
test('14. 效能：每步物理運算時間', () => {
  const sim = mk(); run(sim, 1); const t0 = performance.now(); run(sim, 10); const ms = (performance.now() - t0) / 1200
  return { ok: ms < 2, detail: `平均 ${ms.toFixed(3)} ms / 步（120 Hz 下佔 ${(ms * 120 / 10).toFixed(1)}% 單核 CPU）` }
})

const pass = results.filter(r => r.ok).length
let md = `# 物理核心驗收測試報告\n\n執行時間：${new Date().toISOString()}\n\n結果：**${pass} / ${results.length} 通過**\n\n| # | 測試 | 結果 | 數據 |\n|---|---|---|---|\n`
for (const r of results) md += `| ${r.name.split('.')[0]} | ${r.name.split('. ')[1]} | ${r.ok ? '✅ 通過' : '❌ 未通過'} | ${r.detail.replace(/\|/g, '/')} |\n`
fs.writeFileSync(new URL('./report.md', import.meta.url), md)
console.log(`\n${pass}/${results.length} passed`)
process.exit(pass === results.length ? 0 : 1)
