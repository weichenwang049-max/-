// 拆除工具驗收測試（由 run.mjs 載入，編號 33–41）：五種工具換裝、破碎錘、液壓剪、粉碎鉗、抓斗、挖斗撞擊、支撐倒塌、效能
export function demolishTests({ test, mk, run, finite, SPEC, g, kN }) {
  const YARD = { excStart: { x: 2, y: 0, z: 0 }, trailerX: -300, craneAt: { x: -300, y: 0, z: -60 }, craneStowed: true, heavyAt: { x: -300, y: 0, z: 120 }, heavyStowed: true, craneLoads: [], heavyLoads: [] }
  const mkD = (yard = false) => mk({ ...YARD, demolish: { yard } })
  const excMass = sim => sim.bodies.filter(r => r.vehicle === 'exc').reduce((a, r) => a + r.mass, 0)
  const pieceOk = sim => sim.demo.pieces.every(p => { const t = p.body.translation(), v = p.body.linvel(); return [t.x, t.y, t.z, v.x, v.y, v.z].every(Number.isFinite) && Math.hypot(v.x, v.y, v.z) < 25 })
  // 在鉗口中間放一塊構件（與鉗口對齊），先把鉗口開到比構件大一點
  function inJaw(sim, tool, mat, h, fixed = true, open = null) {
    const D = sim.demo, T = D.TOOLS[tool], j = T.jaw
    D.setTool(tool); run(sim, 1.5)
    if (open != null) D.jaw.open = open
    const gap = D.jaw.open * j.gapMax, f = D.toolFrame((j.u0 + j.u1) / 2, j.n0 + Math.min(gap, 2 * h[0] + 0.02) / 2)
    return D.addBlock(mat, f.pos, h, fixed, f.rot)
  }
  test('33. 五種工具換裝：質量、重心改變後挖土機仍然穩定（履帶接地力 = 總重）', () => {
    const sim = mkD(); run(sim, 2); const D = sim.demo, out = []
    let ok = true
    for (const k of ['breaker', 'shear', 'grapple', 'pulverizer', 'bucket']) {
      const r = D.setTool(k); run(sim, 3); const t = sim.telemetry(), W = t.exc.mass * g, N = t.exc.tracks.reduce((s, x) => s + x.normal, 0), e = Math.abs(N - W) / W
      const expect = 21500 - 910 + D.TOOLS[k].mass
      ok = ok && r.ok && Math.abs(t.exc.mass - expect) < 1 && e < 0.015 && t.exc.tilt < 0.05 && finite(sim)
      out.push(`${D.TOOLS[k].short} ${(t.exc.mass / 1000).toFixed(2)} t／接地誤差 ${(e * 100).toFixed(2)}%`)
    }
    return { ok, detail: out.join('；') }
  })
  test('34. 破碎錘：打 RC 塊 0.6 m 立方約 4 秒碎裂；同樣時間打 H 型鋼不會碎', () => {
    const res = {}
    for (const mat of ['rc', 'steel']) {
      const sim = mkD(); run(sim, 1); const D = sim.demo
      D.setTool('breaker'); run(sim, 1.5)
      const f = D.toolFrame(2.0, 0), c = { x: f.pos.x + f.d.x * 0.31, y: f.pos.y + f.d.y * 0.31, z: f.pos.z + f.d.z * 0.31 }
      const p = D.addBlock(mat, c, [0.3, 0.3, 0.3], true)
      sim.input.aux = -1; let t = 0
      for (let i = 0; i < 8 * 120 && !p.dead; i++) { sim.step(); t += 1 / 120 }
      res[mat] = { broke: p.dead, t, blows: D.breaker.blows, kids: D.pieces.length, ok: finite(sim) && pieceOk(sim) }
    }
    return { ok: res.rc.broke && res.rc.t > 1.5 && res.rc.t < 6 && res.rc.kids >= 3 && !res.steel.broke && res.steel.blows > 40 && res.rc.ok && res.steel.ok,
      detail: `RC：${res.rc.broke ? res.rc.t.toFixed(1) + ' s 碎成 ' + res.rc.kids + ' 塊' : '沒碎'}（${res.rc.blows} 擊）；H 型鋼：${res.steel.broke ? '碎了（不應該）' : '打 ' + res.steel.blows + ' 擊沒碎'}` }
  })
  test('35. 液壓剪剪斷 H 型鋼（300 t 剪口力 > 需要 261 t）；粉碎鉗（110 t）壓不動', () => {
    const r = {}
    for (const tool of ['shear', 'pulverizer']) {
      const sim = mkD(); run(sim, 1); const D = sim.demo
      const p = inJaw(sim, tool, 'steel', [0.15, 0.15, 0.9], true, 0.6)
      sim.input.aux = -1; let t = 0, stall = false
      for (let i = 0; i < 6 * 120 && !p.dead; i++) { sim.step(); t += 1 / 120; stall = stall || D.jaw.stall }
      r[tool] = { cut: p.dead, t, n: D.pieces.length, cuts: D.stats.cuts, stall, ok: finite(sim) && pieceOk(sim) }
    }
    return { ok: r.shear.cut && r.shear.cuts === 1 && r.shear.n === 2 && r.shear.t < 4 && !r.pulverizer.cut && r.pulverizer.stall && r.shear.ok && r.pulverizer.ok,
      detail: `液壓剪：${r.shear.cut ? r.shear.t.toFixed(1) + ' s 剪成 ' + r.shear.n + ' 段' : '沒剪斷'}；粉碎鉗：${r.pulverizer.cut ? '剪斷了（不應該）' : r.pulverizer.stall ? '壓不動（鉗口停住）' : '沒碰到'}` }
  })
  test('36. 粉碎鉗咬碎 RC 塊、碎塊再咬變碎石；抓斗咬不碎', () => {
    const r = {}
    for (const tool of ['pulverizer', 'grapple']) {
      const sim = mkD(); run(sim, 1); const D = sim.demo
      const p = inJaw(sim, tool, 'rc', [0.15, 0.25, 0.3], true, 0.45)
      sim.input.aux = -1; let t = 0
      for (let i = 0; i < 3 * 120 && !p.dead; i++) { sim.step(); t += 1 / 120 }
      r[tool] = { broke: p.dead, t, n: D.pieces.length, ok: finite(sim) && pieceOk(sim) }
    }
    // 碎石：小碎塊被粉碎鉗咬到就變碎石粉
    const sim = mkD(); run(sim, 1); const D = sim.demo
    const q = inJaw(sim, 'pulverizer', 'rc', [0.12, 0.12, 0.12], true, 0.35)
    sim.input.aux = -1; run(sim, 2)
    return { ok: r.pulverizer.broke && r.pulverizer.t < 1.5 && r.pulverizer.n >= 4 && !r.grapple.broke && q.dead && D.stats.fines >= 1 && r.pulverizer.ok && r.grapple.ok,
      detail: `粉碎鉗：${r.pulverizer.broke ? r.pulverizer.t.toFixed(2) + ' s 咬成 ' + r.pulverizer.n + ' 塊' : '沒咬碎'}；抓斗：${r.grapple.broke ? '咬碎了（不應該）' : '咬不碎'}；小碎塊 → 碎石 ${D.stats.fines} 次（${(D.stats.finesV * 1000).toFixed(0)} L）` }
  })
  test('37. 抓斗夾起 RC 碎塊、抬臂帶著走、張開放下', () => {
    const sim = mkD(); run(sim, 1); const D = sim.demo
    const p = inJaw(sim, 'grapple', 'rc', [0.15, 0.2, 0.25], false, 0.3)
    sim.input.aux = -1; run(sim, 0.4); sim.input.aux = 0
    const held = D.jaw.held === p, y0 = p.body.translation().y
    sim.input.boom = 1; run(sim, 2); sim.input.boom = 0; run(sim, 0.5)
    const y1 = p.body.translation().y, still = D.jaw.held === p
    sim.input.aux = 1; run(sim, 0.3); sim.input.aux = 0; run(sim, 3)
    const y2 = p.body.translation().y
    return { ok: held && still && y1 - y0 > 0.8 && !D.jaw.held && y2 < 0.5 && finite(sim) && pieceOk(sim),
      detail: `夾住：${held}；抬臂 ${y0.toFixed(2)} → ${y1.toFixed(2)} m（仍夾著：${still}）；張開後落到 ${y2.toFixed(2)} m（${(p.mass).toFixed(0)} kg）` }
  })
  test('38. 挖斗迴轉撞牆：磚塊撞碎，同樣撞 RC 塊不碎', () => {
    const r = {}
    for (const mat of ['brick', 'rc']) {
      const sim = mkD(); run(sim, 1); const D = sim.demo
      const K = sim.exc.parts.K.body, tip = sim.toWorld(K, { x: 0.9, y: -0.7, z: 0 }), sw = sim.exc.parts.S.body.translation()
      const R = Math.hypot(tip.x - sw.x, tip.z - sw.z), a = -0.35, c = { x: sw.x + R * Math.cos(a), y: tip.y, z: sw.z + R * Math.sin(a) }
      const h = mat === 'brick' ? [0.5, 0.25, 0.125] : [0.5, 0.375, 0.15]
      const ang = -a, q = { x: 0, y: Math.sin(ang / 2 + Math.PI / 4), z: 0, w: Math.cos(ang / 2 + Math.PI / 4) }
      const p = D.addBlock(mat, c, h, true, q)
      sim.input.swing = 0.6; let t = 0
      for (let i = 0; i < 3 * 120 && !p.dead; i++) { sim.step(); t += 1 / 120 }
      sim.input.swing = 0; run(sim, 1)
      r[mat] = { broke: p.dead, t, dmg: p.dmg / p.hp, ok: finite(sim) && pieceOk(sim) }
    }
    return { ok: r.brick.broke && !r.rc.broke && r.rc.dmg > 0.01 && r.brick.ok && r.rc.ok, detail: `磚：${r.brick.broke ? r.brick.t.toFixed(2) + ' s 撞碎' : '沒碎'}；RC：${r.rc.broke ? '碎了（不應該）' : '沒碎，損傷 ' + (r.rc.dmg * 100).toFixed(0) + '%'}` }
  })
  test('39. 支撐與倒塌：拆除場初始全部站穩；剪斷鋼構四支柱腳 → 上部整個掉下來；磚牆底下連拆三塊 → 上方磚塊塌落', () => {
    const sim = mkD(true); run(sim, 3); const D = sim.demo
    const start = D.pieces.length, allFixed = D.pieces.every(p => p.fixed)
    const st = D.structs.find(s => s.name === '鋼構架')
    const feet = [...st.pieces].filter(p => p.body.translation().y < 1)
    for (const p of feet) { const c = p.body.translation(); D.breakPiece(p, 'cut', { x: c.x, y: 0.6, z: c.z }) }
    D.flush(); run(sim, 5)
    const top = [...st.pieces].filter(p => !p.fixed), maxY = Math.max(...top.map(p => p.body.translation().y))
    const prog = D.progress().find(s => s.name === '鋼構架').done
    const house = D.structs.find(s => s.name === '磚造平房'), back = [...house.pieces].filter(p => p.mat === 'brick' && p.fixed && p.body.translation().y < 0.3 && Math.abs(p.body.translation().x - 15.375) < 0.01 && Math.abs(p.body.translation().z + 0.5) < 1.6).sort((a, b) => a.body.translation().z - b.body.translation().z)
    const c0 = D.stats.collapsed
    for (const p of back.slice(0, 3)) D.breakPiece(p, 'shatter2', p.body.translation())
    D.flush(); run(sim, 4)
    const fell = D.stats.collapsed - c0
    return { ok: allFixed && start > 140 && top.length >= 12 && maxY < 3.2 && prog > 0.6 && back.length >= 3 && fell >= 1 && pieceOk(sim) && finite(sim),
      detail: `初始 ${start} 塊全部站穩：${allFixed}；鋼構剪斷柱腳後 ${top.length} 塊倒下，最高剩 ${maxY.toFixed(2)} m，拆除 ${(prog * 100).toFixed(0)}%；磚牆底下拆 3 塊 → 上方塌落 ${fell} 塊` }
  })
  test('40. 拆除場效能：整棟磚房倒塌時每步物理時間', () => {
    const sim = mkD(true); run(sim, 1); const D = sim.demo
    const house = D.structs.find(s => s.name === '磚造平房')
    const walls = [...house.pieces].filter(p => p.body.translation().y < 0.3)
    for (const p of walls) D.breakPiece(p, 'shatter2', p.body.translation())
    D.flush()
    let ms = 0, n = 0, peak = 0
    for (let i = 0; i < 6 * 120; i++) { const t0 = performance.now(); sim.step(); const d = performance.now() - t0; ms += d; n++; peak = Math.max(peak, d) }
    const fixedLeft = [...house.pieces].filter(p => p.fixed && p.body.translation().y > 0.6).length
    return { ok: ms / n < 4 && fixedLeft === 0 && pieceOk(sim) && finite(sim), detail: `碎塊 ${D.pieces.length} 塊（倒塌 ${D.stats.collapsed}），平均 ${(ms / n).toFixed(2)} ms/步、最慢 ${peak.toFixed(1)} ms；上方沒倒的固定構件 ${fixedLeft} 塊` }
  })
}
