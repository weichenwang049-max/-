// 200 噸全地形吊車 AT-200 驗收測試（由 run.mjs 載入，編號 25–31）
import { makeOps } from './craneops.mjs'
export function heavyTests({ test, mk, run, finite, SPEC, g, kN }) {
  const H = SPEC.heavy
  const hMass = sim => sim.bodies.filter(r => r.vehicle === 'heavy').reduce((a, r) => a + r.mass, 0)
  const hPads = sim => sim.heavy.pads.reduce((a, p) => a + p.fn, 0)
  const t1 = v => (v / g / 1000).toFixed(1)
  function liftH(sim, name, extraUp = 2.5, tele = 0) {
    const h = sim.heavy, o = makeOps(sim, h), L = sim.loads.find(l => l.name.startsWith(name)), lp = L.rec.body.translation(), hy = L.dims[1]
    if (tele) o.teleTo(tele)
    o.hookOver(lp); o.hookToHeight(lp.y + hy + L.slingL * 0.75)
    const r = sim.craneHook(h); if (!r.ok) throw new Error(r.msg)
    o.hookToHeight(lp.y + hy + L.slingL * 0.75 + extraUp); o.run(15)
    return { o, L, h }
  }
  test('25. 200 噸吊車靜態：四支支撐腳負荷合計 = 吊車重量（含 72 t 配重）', () => {
    const sim = mk(); run(sim, 5); const W = hMass(sim) * g, F = hPads(sim), e = Math.abs(F - W) / W
    const cw = sim.heavy.parts.Up.mass - H.upperMass
    return { ok: e < 0.005 && Math.abs(cw - H.cwMax) < 1 && Math.abs(hMass(sim) - (H.carrierMass + H.upperMass + H.boomMass + H.teleMass + H.hookMass + H.cwMax)) < 1, detail: `吊車 ${(hMass(sim) / 1000).toFixed(1)} t（配重 ${(cw / 1000).toFixed(0)} t），支撐腳合計 ${t1(F)} t（${sim.heavy.pads.map(p => t1(p.fn)).join(' / ')}），誤差 ${(e * 100).toFixed(2)}%` }
  })
  test('26. 200 噸吊車起吊 85 t 變壓器：鋼索張力 = 吊物＋吊鉤、支撐腳合計 = 吊車＋吊物、吊物不彈跳', () => {
    const sim = mk(); run(sim, 2); const { o, L, h } = liftH(sim, '變壓器', 3.5)
    let Ts = 0, Fs = 0, n = 0, yMin = 9, yMax = -9; const y0 = L.rec.body.translation().y
    o.run(5, () => { Ts += h.T; Fs += hPads(sim); n++; const y = L.rec.body.translation().y; yMin = Math.min(yMin, y); yMax = Math.max(yMax, y) })
    const T = Ts / n, F = Fs / n, Texp = (L.mass + H.hookMass) * g, Fexp = (hMass(sim) + L.mass) * g, e1 = Math.abs(T - Texp) / Texp, e2 = Math.abs(F - Fexp) / Fexp
    return { ok: e1 < 0.01 && e2 < 0.01 && y0 > L.dims[1] + 1 && yMax - yMin < 0.03 && h.ratio < 1, detail: `半徑 ${h.radius.toFixed(2)} m 吊起 ${L.name} 離地 ${(y0 - L.dims[1]).toFixed(2)} m；鋼索 ${t1(T)} t／應為 ${t1(Texp)} t（${(e1 * 100).toFixed(2)}%）；支撐腳 ${t1(F)} t／應為 ${t1(Fexp)} t（${(e2 * 100).toFixed(2)}%）；5 秒內上下晃動 ${((yMax - yMin) * 1000).toFixed(0)} mm；額定 ${h.rated.toFixed(1)} t、負荷率 ${(h.ratio * 100).toFixed(0)}%` }
  })
  test('27. 200 噸滿載：半徑 3.5 m 吊 160 t 試重塊，16 股鋼索、變幅油缸不超壓、支撐腳全著地', () => {
    const sim = mk({ heavyLoads: [{ name: '試重塊 160 t', x: 0, z: 3.5, hx: 1.1, hy: 1.0, hz: 0.75, mass: 160000, color: 0x777777, sling: 3.0, surf: 'steel' }] })
    run(sim, 2); const { o, L, h } = liftH(sim, '試重塊', 2.5)
    let pMax = 0, Ts = 0, n = 0; o.run(6, () => { pMax = Math.max(pMax, h.luff.p); Ts += h.T; n++ })
    const T = Ts / n, Texp = (L.mass + H.hookMass) * g, padsOn = h.pads.every(p => p.fn > H.padOff), y = L.rec.body.translation().y - L.dims[1]
    return { ok: Math.abs(T - Texp) / Texp < 0.01 && pMax <= H.reliefPa * 1.001 && padsOn && y > 0.8 && h.ratio < 1.05 && finite(sim), detail: `半徑 ${h.radius.toFixed(2)} m、仰角 ${(h.luffAng * 57.3).toFixed(0)}°：鋼索 ${t1(T)} t（每股 ${t1(T / H.parts)} t，上限 ${(H.lineMax / g / 1000).toFixed(1)} t）；變幅油缸最高 ${(pMax / 1e6).toFixed(1)} MPa（溢流 32）；額定 ${h.rated.toFixed(0)} t、負荷率 ${(h.ratio * 100).toFixed(0)}%；離地 ${y.toFixed(2)} m；支撐腳 ${h.pads.map(p => t1(p.fn)).join(' / ')} t` }
  })
  test('28. 配重：裝卸配重時上車質量與支撐腳負荷跟著變，額定吊重隨配重減少', () => {
    const sim = mk(), h = sim.heavy; run(sim, 3); const o = makeOps(sim, h)
    o.luffTo(0.7); o.teleTo(15); o.swingTo(Math.PI / 2); o.run(3)
    const st = () => ({ r: h.rated, e: Math.abs(hPads(sim) - hMass(sim) * g) / (hMass(sim) * g), cw: h.parts.Up.mass - H.upperMass, M: hMass(sim) })
    const a = st()
    for (let k = 0; k < 4; k++) sim.craneCounterweight(h, -1); run(sim, 25); const b = st()
    for (let k = 0; k < 2; k++) sim.craneCounterweight(h, -1); run(sim, 15); const c = st()
    return { ok: a.r > b.r && b.r > c.r && Math.abs(b.cw - 24000) < 1 && Math.abs(c.cw) < 1 && Math.max(a.e, b.e, c.e) < 0.01 && finite(sim), detail: `半徑 ${h.radius.toFixed(1)} m、側方：額定 72 t 配重 ${a.r.toFixed(1)} t → 24 t ${b.r.toFixed(1)} t → 0 t ${c.r.toFixed(1)} t；吊車重 ${(a.M / 1000).toFixed(0)} → ${(b.M / 1000).toFixed(0)} → ${(c.M / 1000).toFixed(0)} t，支撐腳合計誤差 ${[a, b, c].map(x => (x.e * 100).toFixed(2) + '%').join(' / ')}` }
  })
  test('29. 200 噸力矩限制器：吊 40 t 鋼箱梁趴臂伸臂，到額定被鎖住、支撐腳全著地', () => {
    const sim = mk(); run(sim, 2); const { o, L, h } = liftH(sim, '鋼箱梁', 2, 8)
    const C = h.ci; let maxRatio = 0, firstBlock = null
    const watch = () => { maxRatio = Math.max(maxRatio, h.ratio); if (h.ratio >= 1 && firstBlock === null) firstBlock = h.radius }
    const keepUp = () => { const y = L.rec.body.translation().y; C.hoist = Math.max(-1, Math.min(1, (4 - y) * 2)) }
    C.luff = -0.3; C.tele = 1; o.run(120, () => { keepUp(); watch() }); C.luff = 0; C.tele = 0; C.hoist = 0; o.run(8, watch)
    const padsOn = h.pads.every(p => p.fn > H.padOff), yEnd = L.rec.body.translation().y
    return { ok: firstBlock !== null && maxRatio < 1.12 && padsOn && yEnd > 1, detail: `在半徑 ${firstBlock?.toFixed(2)} m 負荷率到 100% 被鎖住，之後最高 ${(maxRatio * 100).toFixed(0)}%；吊物離地 ${(yEnd - L.dims[1]).toFixed(1)} m；支撐腳全部著地：${padsOn}` }
  })
  test('30. 200 噸傾翻：配重只裝 24 t、關閉限制器超載時翻倒（翻倒點在負荷率 100% 以上）', () => {
    const sim = mk({ heavyCw: 24000 }); run(sim, 3); const { o, L, h } = liftH(sim, '變壓器', 1.5)
    h.lmiOn = false; const C = h.ci; let lifted = null, maxTilt = 0
    C.luff = -0.3; o.run(90, () => { const y = L.rec.body.translation().y; C.hoist = Math.max(-1, Math.min(1, (3.5 - y) * 2)); if (lifted === null && h.pads.some(p => p.fn < H.padOff)) lifted = { R: h.radius, ratio: h.ratio }; maxTilt = Math.max(maxTilt, sim.telemetry().heavy.tilt) })
    return { ok: lifted !== null && lifted.ratio > 1.0 && finite(sim), detail: lifted ? `半徑 ${lifted.R.toFixed(2)} m、負荷率 ${(lifted.ratio * 100).toFixed(0)}% 時支撐腳離地開始傾翻（額定＝傾翻吊重 85%）；最大傾斜 ${(maxTilt * 57.3).toFixed(1)}°` : '沒有翻倒' }
  })
  test('31. 200 噸行駛：重量在 12 顆輪胎、直線不偏、轉彎、煞車；配重太重不能收腳；撐腳後裝滿配重', () => {
    const sim = mk({ heavyStowed: true }), h = sim.heavy, D = sim.input.heavyDrive, Cb = h.parts.Cr.body
    run(sim, 3)
    const tires = h.drv.wheels.reduce((a, w) => a + w.fz, 0) / g / 1000, M = hMass(sim) / 1000
    const yaw = () => { const q = Cb.rotation(); return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) }
    const y0 = yaw(), p0 = Cb.translation()
    D.park = false; D.throttle = 0.6; run(sim, 8); const v = h.drv.speed * 3.6, drift = Math.abs(yaw() - y0) * 57.3, dz = Math.abs(Cb.translation().z - p0.z)
    D.steer = 1; run(sim, 4); const turned = Math.abs(yaw() - y0) * 57.3; D.steer = 0
    D.throttle = 0; D.brake = 1; run(sim, 8); const vStop = Math.abs(h.drv.speed)
    D.brake = 0; D.park = true; sim.craneOutriggers(h); run(sim, 12)
    for (let k = 0; k < 6; k++) sim.craneCounterweight(h, 1); run(sim, 22)
    const pads = hPads(sim) / g / 1000, refuse = sim.craneOutriggers(h), still = h.outrig === 'set'
    return { ok: Math.abs(tires - M) < 1 && v > 8 && drift < 1 && dz < 0.3 && turned > 15 && vStop < 0.1 && still && /太重/.test(refuse) && Math.abs(pads - (M + 72)) < 1.5 && finite(sim), detail: `收腳無配重 ${M.toFixed(1)} t，輪胎合計 ${tires.toFixed(1)} t（每軸約 ${(tires / 6).toFixed(1)} t）；8 秒到 ${v.toFixed(0)} km/h，直線偏航 ${drift.toFixed(2)}°、側移 ${dz.toFixed(2)} m；轉彎 4 秒 ${turned.toFixed(0)}°；煞車後 ${vStop.toFixed(2)} m/s；撐腳裝滿配重後支撐腳 ${pads.toFixed(1)} t；想收腳：「${refuse}」` }
  })
  test('32. 合作任務：200 噸吊車把 85 t 變壓器從一側吊過車身、放到另一側黃色基座', () => {
    const BASE = { x: 20.4, z: 18.5, half: 2.2 }
    const sim = mk(), h = sim.heavy; run(sim, 2); const { o, L } = liftH(sim, '變壓器', 4.5)
    const target = { x: BASE.x, y: 0, z: BASE.z }
    o.hookOver({ x: target.x, y: L.rec.body.translation().y, z: target.z }, 3)
    let maxRatio = 0; const y0 = L.dims[1] + 0.05
    o.run(1, () => { maxRatio = Math.max(maxRatio, h.ratio) })
    o.hookToHeight(h.parts.Hk.body.translation().y - (L.rec.body.translation().y - y0) - 0.3, 60); o.run(5)
    sim.craneHook(h); o.run(5)
    const p = L.rec.body.translation(), v = L.rec.body.linvel(), on = Math.abs(p.x - BASE.x) < BASE.half && Math.abs(p.z - BASE.z) < BASE.half && p.y < L.dims[1] + 0.3 && Math.hypot(v.x, v.y, v.z) < 0.05
    return { ok: on && h.pads.every(q => q.fn > H.padOff) && finite(sim), detail: `變壓器放下位置距基座中心 ${Math.hypot(p.x - BASE.x, p.z - BASE.z).toFixed(2)} m（容許 ${BASE.half} m 方框）、離地 ${(p.y - L.dims[1]).toFixed(2)} m；支撐腳全著地：${h.pads.every(q => q.fn > H.padOff)}` }
  })
}
