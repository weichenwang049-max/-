// 吊車自動操作（測試與示範用）：用簡單比例控制把吊鉤送到目標
export function makeOps(sim) {
  const C = sim.input.crane, cr = sim.crane
  const run = (sec, f) => { for (let i = 0; i < Math.round(sec * 120); i++) { f && f(); sim.step() } }
  const sat = v => Math.max(-1, Math.min(1, v))
  function swingTo(ang, maxSec = 40) { run(maxSec, () => { const e = ang - cr.swingAng; C.swing = Math.abs(e) < 0.004 ? 0 : sat(e * 4) }); C.swing = 0; run(3) }
  function luffTo(ang, maxSec = 40) { run(maxSec, () => { const e = ang - cr.luffAng; C.luff = Math.abs(e) < 0.003 ? 0 : sat(e * 12) }); C.luff = 0; run(1) }
  function teleTo(ext, maxSec = 70) { run(maxSec, () => { const e = ext - cr.teleExt; C.tele = Math.abs(e) < 0.02 ? 0 : sat(e * 3) }); C.tele = 0; run(1) }
  function hookToHeight(y, maxSec = 60) { run(maxSec, () => { const e = y - cr.parts.Hk.body.translation().y; C.hoist = Math.abs(e) < 0.02 ? 0 : sat(e * 2) }); C.hoist = 0; run(2) }
  // 目標半徑：用變幅角換算
  function radiusTo(R) { const P = sim.SPEC.crane; const L = P.tip.x + cr.teleExt, px = P.boomPivot.x; const c = (R - px) / L; luffTo(Math.acos(Math.max(-1, Math.min(1, c)))) }
  // 把吊鉤移到目標正上方：依吊鉤實際位置反覆修正（等擺動停下）
  function hookOver(p, tries = 4) {
    const sl = () => cr.parts.Up.body.translation()
    let angT = -Math.atan2(p.z - sl().z, p.x - sl().x), RT = Math.hypot(p.z - sl().z, p.x - sl().x)
    for (let k = 0; k < tries; k++) {
      swingTo(angT); radiusTo(RT); run(10)
      const h = cr.parts.Hk.body.translation(), s0 = sl()
      const aH = -Math.atan2(h.z - s0.z, h.x - s0.x), rH = Math.hypot(h.z - s0.z, h.x - s0.x)
      const aP = -Math.atan2(p.z - s0.z, p.x - s0.x), rP = Math.hypot(p.z - s0.z, p.x - s0.x)
      angT += aP - aH; RT += rP - rH
      if (Math.abs(aP - aH) * rP < 0.08 && Math.abs(rP - rH) < 0.08) break
    }
  }
  return { run, swingTo, luffTo, teleTo, hookToHeight, radiusTo, hookOver }
}
