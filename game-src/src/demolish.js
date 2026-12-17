// 拆除物理：五種挖土機前端工具（挖斗、破碎錘、液壓剪、抓斗、粉碎鉗）與可破壞的建築（磚牆、鋼筋混凝土、H 型鋼）
// 每塊牆／柱／樑都是一個 Rapier 剛體：還沒倒的是固定剛體，失去支撐或被打斷後變成動態剛體（真的會掉、會滾、能被抓起來）。
// 破壞判斷依力與能量：
//   挖斗、工具本體撞擊：接觸衝量 × 撞擊速度（功）＋超過材料承壓力的持續推壓
//   破碎錘：每一擊固定打擊能量（2.5 kJ、600 次/分），累積到材料破裂能量就碎
//   液壓剪、粉碎鉗、抓斗：鉗口力 ≥ 材料需要的壓碎／剪斷力才咬得進去，咬穿一定深度就斷；力不夠就「壓不動」，夾得住的就夾起來
// 支撐：每塊固定構件找「往下傳到地面」的路徑；只靠旁邊撐住的懸臂有長度上限（磚 1 塊、RC 與鋼構 3 塊），超過就整段倒下。
// 只依賴 Rapier 與 sim 的公開介面，可在 Node 測試中跑。

const dv = (x = 0, y = 0, z = 0) => ({ x, y, z })
// 工具座標：u 沿工具軸（從快速接頭往刃口）、n 垂直工具軸（鉗口張開方向），都在挖斗剛體的 xy 平面
const AX = (() => { const l = Math.hypot(0.45, 1); return { d: [0.45 / l, -1 / l], n: [1 / l, 0.45 / l] } })()
const P = (u, n) => [u * AX.d[0] + n * AX.n[0], u * AX.d[1] + n * AX.n[1]]
const quad = (u0, u1, n0, n1, n2 = n0, n3 = n1) => [P(u0, n0), P(u1, n2), P(u1, n3), P(u0, n1)]
const V3 = (u, n) => { const [x, y] = P(u, n); return dv(x, y, 0) }

// 材料：密度（H 型鋼用等效密度：H300×300 每米 94 kg）、破裂能量密度 J/m³、鉗口需要的壓碎／剪斷力（每米厚度 N/m）、持續推壓會壓壞的力 N
export const MATS = {
  brick: { name: '磚牆', rho: 1900, frac: 50e3, s: 0.6e6, press: 60e3, mu: 0.65, maxHang: 1 },
  rc: { name: '鋼筋混凝土', rho: 2450, frac: 400e3, s: 2.0e6, press: 350e3, mu: 0.7, maxHang: 3 },
  steel: { name: 'H 型鋼', rho: 1040, frac: 6e6, s: 8.7e6, press: 2.5e6, mu: 0.45, maxHang: 3 },
}
// 五種工具（20 噸級挖土機常見規格，非特定品牌）
// mass kg、com 重心（挖斗剛體座標）、box 慣量用半尺寸、hulls 碰撞形狀（xy 輪廓、z 半厚）、soilPts 接觸土堆的點
// ram：工具本體撞擊的破壞效率；jaw：鉗口（gapMax 最大開口 m、force 鉗口力 N、speed 開合速度 m/s、grab 可夾起的最大質量 kg、eff 各材料咬入速度倍率、mode 斷法）
export const TOOLS = {
  bucket: { name: '挖斗', short: '挖斗', mass: 910, ram: { brick: 1, rc: 0.35, steel: 0 }, tip: V3(1.55, 0), desc: '挖土、推倒磚牆（撞擊與推壓）' },
  breaker: {
    name: '破碎錘（油壓鎚）', short: '破碎錘', mass: 1750, com: V3(0.85, 0), box: [0.65, 0.65, 0.3],
    hulls: [{ pts: quad(-0.05, 1.45, -0.27, 0.27), hz: 0.27 }, { pts: quad(1.45, 2.0, -0.07, 0.07, -0.05, 0.05), hz: 0.07 }],
    soilPts: [V3(2.0, 0), V3(1.4, 0.27), V3(1.4, -0.27)], tip: V3(2.0, 0),
    ram: { brick: 0.5, rc: 0.2, steel: 0 }, blowE: 2.5e3, bpm: 600, recoil: 150, desc: '打碎混凝土：每分鐘 600 擊、每擊 2.5 kJ',
  },
  shear: {
    name: '液壓剪', short: '液壓剪', mass: 2150, com: V3(0.95, -0.05), box: [0.7, 0.7, 0.3],
    hulls: [{ pts: quad(-0.05, 1.1, -0.3, 0.3), hz: 0.3 }, { pts: quad(1.1, 2.05, -0.3, -0.08, -0.2, -0.08), hz: 0.12 }],
    soilPts: [V3(2.05, -0.15), V3(1.1, 0.3), V3(1.1, -0.3)], tip: V3(2.0, -0.1),
    ram: { brick: 0.5, rc: 0.2, steel: 0 },
    jaw: { u0: 1.2, u1: 2.0, n0: -0.08, gapMax: 0.7, force: 3.0e6, speed: 0.45, grab: 1200, eff: { brick: 0.6, rc: 0.4, steel: 1 }, mode: { brick: 'shatter2', rc: 'shatter2', steel: 'cut' }, pivot: 1.1 },
    desc: '剪斷 H 型鋼與鋼筋：剪口力 300 t',
  },
  grapple: {
    name: '抓斗（拆除夾爪）', short: '抓斗', mass: 1250, com: V3(0.85, -0.1), box: [0.65, 0.65, 0.4],
    hulls: [{ pts: quad(-0.05, 0.75, -0.25, 0.25), hz: 0.3 }, { pts: quad(0.75, 1.9, -0.45, -0.3, -0.38, -0.28), hz: 0.4 }],
    soilPts: [V3(1.9, -0.35), V3(0.75, 0.25), V3(0.75, -0.25)], tip: V3(1.85, -0.3),
    ram: { brick: 0.4, rc: 0.1, steel: 0 },
    jaw: { u0: 0.9, u1: 1.85, n0: -0.3, gapMax: 1.1, force: 60e3, speed: 0.6, grab: 3000, eff: { brick: 1, rc: 1, steel: 1 }, mode: {}, pivot: 0.75 },
    desc: '夾起碎塊、鋼樑搬走（夾持力 6 t，最多 3 t）',
  },
  pulverizer: {
    name: '粉碎鉗', short: '粉碎鉗', mass: 1950, com: V3(0.9, -0.05), box: [0.7, 0.7, 0.32],
    hulls: [{ pts: quad(-0.05, 1.0, -0.32, 0.32), hz: 0.32 }, { pts: quad(1.0, 1.95, -0.36, -0.12, -0.3, -0.12), hz: 0.3 }],
    soilPts: [V3(1.95, -0.2), V3(1.0, 0.32), V3(1.0, -0.32)], tip: V3(1.9, -0.15),
    ram: { brick: 0.6, rc: 0.25, steel: 0 },
    jaw: { u0: 1.1, u1: 1.95, n0: -0.12, gapMax: 0.8, force: 1.1e6, speed: 0.4, grab: 1500, eff: { brick: 1, rc: 1, steel: 1 }, mode: { brick: 'crush', rc: 'crush', steel: 'cut' }, pivot: 1.0 },
    desc: '咬碎混凝土與磚：鉗口力 110 t（剪不斷 H 型鋼）',
  },
}
export const TOOL_ORDER = ['bucket', 'breaker', 'shear', 'grapple', 'pulverizer']
export const TOOL_AXIS = AX

export function createDemolition(sim, cfg = {}) {
  const { RAPIER, world, exc, input, math: M } = sim
  const { add, sub, scl, dot, len, norm, qrot, qmul, qconj, clamp } = M
  const I = sim.internals, { G_BLD, G_GROUND, G_EXC, G_TRUCK, G_LOAD, G_CRANE, G_HEAVY } = I.G
  const dt = sim.SPEC.dt, QI = { x: 0, y: 0, z: 0, w: 1 }
  const bG = I.groups(G_BLD, G_GROUND | G_EXC | G_TRUCK | G_LOAD | G_BLD | G_CRANE | G_HEAVY)
  let seed = cfg.seed ?? 12345
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  const pieces = [], byCol = new Map()
  const D = {
    pieces, events: [], structs: [], jaw: { open: 0.6, gap: 0, target: null, bite: 0, stall: false, held: null, joint: null, Freq: 0, t: 0 },
    breaker: { phase: 0, blows: 0, lastHit: null, active: false }, ram: { J: 0, W: 0 },
    stats: { broken: 0, fines: 0, finesV: 0, collapsed: 0, cuts: 0, cleared: 0 }, nextId: 1, MAX: cfg.maxPieces ?? 420,
  }
  const ev = (t, p, mat, extra) => { D.events.push({ t, p: { x: p.x, y: p.y, z: p.z }, mat, time: sim.time, ...extra }); if (D.events.length > 80) D.events.shift() }

  // ---------------- 構件 ----------------
  function mkPiece({ mat, pos, rot = QI, h, fixed, gen = 0, vel, angvel, struct = null, dmg = 0 }) {
    const Mt = MATS[mat], vol = 8 * h[0] * h[1] * h[2], mass = Math.max(5, Mt.rho * vol)
    const d = fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic()
    d.setTranslation(pos.x, pos.y, pos.z).setRotation(rot)
    const body = world.createRigidBody(d)
    const col = world.createCollider(RAPIER.ColliderDesc.cuboid(h[0], h[1], h[2]).setDensity(0).setFriction(Mt.mu).setRestitution(0.05).setCollisionGroups(bG), body)
    const p = { id: D.nextId++, mat, h, vol, mass, body, col, fixed: !!fixed, gen, hp: Mt.frac * vol, dmg, struct, nb: [], born: sim.time, prevV: dv() }
    if (!fixed) makeDynamic(p, vel, angvel)
    pieces.push(p); byCol.set(col.handle, p)
    if (struct) struct.pieces.add(p)
    return p
  }
  function inertia(p) { const [a, b, c] = p.h, m = p.mass; return dv(m / 3 * (b * b + c * c), m / 3 * (a * a + c * c), m / 3 * (a * a + b * b)) }
  function makeDynamic(p, vel, angvel) {
    const b = p.body
    // 原本緊貼的構件一變成動態，側面會互相夾住（摩擦卡在半空）：碰撞外框各縮 4 mm
    if (b.isFixed()) { b.setBodyType(RAPIER.RigidBodyType.Dynamic, true); p.col.setHalfExtents(dv(Math.max(0.01, p.h[0] - 0.004), Math.max(0.01, p.h[1] - 0.004), Math.max(0.01, p.h[2] - 0.004))) }
    b.setAdditionalMassProperties(p.mass, dv(), inertia(p), QI, true)
    b.setLinearDamping(0.05); b.setAngularDamping(0.4); b.enableCcd(p.vol < 0.05)
    if (vel) b.setLinvel(vel, true); if (angvel) b.setAngvel(angvel, true)
    p.fixed = false; p.nb = []; p.fell = p.fell || 0
  }
  function removePiece(p) {
    const i = pieces.indexOf(p); if (i < 0) return
    if (D.jaw.held === p) release()
    crushers.delete(p)
    if (D.jaw.target === p) D.jaw.target = null
    pieces.splice(i, 1); byCol.delete(p.col.handle)
    if (p.struct) p.struct.pieces.delete(p)
    for (const q of p.nb) { const k = q.nb.indexOf(p); if (k >= 0) q.nb.splice(k, 1) }
    // 叫醒附近睡著的碎塊（不然拿掉下面的東西，上面的會浮在空中）
    const c = p.body.translation(), r = Math.max(...p.h) + 1.5
    for (const q of pieces) if (!q.fixed && q.body.isSleeping()) { const t = q.body.translation(); if (Math.abs(t.x - c.x) < r && Math.abs(t.y - c.y) < r + 2 && Math.abs(t.z - c.z) < r) q.body.wakeUp() }
    world.removeRigidBody(p.body)
    p.dead = true
  }
  const aabb = p => { const c = p.body.translation(); return { min: [c.x - p.h[0], c.y - p.h[1], c.z - p.h[2]], max: [c.x + p.h[0], c.y + p.h[1], c.z + p.h[2]] } }
  // 固定構件都是正放（沒有旋轉），用外框判斷相鄰
  function linkNeighbors(list, among) {
    const tol = 0.02
    for (const p of list) {
      const A = aabb(p)
      for (const q of among) {
        if (q === p || !q.fixed || p.nb.includes(q)) continue
        const B = aabb(q); let touch = 0, ok = true
        for (let k = 0; k < 3; k++) { const ov = Math.min(A.max[k], B.max[k]) - Math.max(A.min[k], B.min[k]); if (ov < -tol) { ok = false; break } if (ov > 0.01) touch++ }
        if (ok && touch >= 2) { p.nb.push(q); q.nb.push(p) }
      }
    }
  }
  // 支撐檢查：hang = 從有直接往下支撐的構件算起，橫向懸出幾塊
  function supportCheck() {
    const fixedList = pieces.filter(p => p.fixed), hang = new Map()
    for (const p of fixedList) hang.set(p, aabb(p).min[1] < 0.03 ? 0 : Infinity)
    for (let it = 0; it < 40; it++) {
      let changed = false
      for (const p of fixedList) {
        let best = hang.get(p); if (best === 0) continue
        const A = aabb(p)
        for (const q of p.nb) {
          const hq = hang.get(q); if (hq == null || hq === Infinity) continue
          const B = aabb(q)
          const below = B.max[1] <= A.min[1] + 0.03, above = B.min[1] >= A.max[1] - 0.03
          if (above) continue
          const c = below ? hq : hq + 1
          if (c < best) best = c
        }
        if (best < hang.get(p)) { hang.set(p, best); changed = true }
      }
      if (!changed) break
    }
    const fall = fixedList.filter(p => hang.get(p) > MATS[p.mat].maxHang)
    for (const p of fall) { for (const q of p.nb) { const k = q.nb.indexOf(p); if (k >= 0) q.nb.splice(k, 1) } makeDynamic(p, dv(0, -0.05, 0)); p.fell = 1; D.stats.collapsed++ }
    if (fall.length) { const c = fall[0].body.translation(); ev('collapse', c, fall[0].mat, { n: fall.length }) }
    return fall.length
  }

  // ---------------- 破壞 ----------------
  const queue = []
  function breakPiece(p, mode, at, push) { if (!p.dead && !queue.some(q => q.p === p)) queue.push({ p, mode, at, push }) }
  function doBreak({ p, mode, at, push }) {
    if (p.dead) return
    const b = p.body, c = b.translation(), q = b.rotation(), v = b.isFixed() ? dv() : b.linvel(), w = b.isFixed() ? dv() : b.angvel()
    const wasFixed = p.fixed, h = p.h
    // 太小的碎塊被壓碎／打碎：變成碎石粉（從場上移除，計入碎石量）
    if (mode !== 'cut' && p.vol < 0.02) { D.stats.fines++; D.stats.finesV += p.vol; ev('fines', c, p.mat, { v: p.vol }); removePiece(p); return }
    const kids = []
    if (mode === 'cut') {
      // 沿長軸、在剪口位置切成兩段
      const ax = h[0] >= h[1] && h[0] >= h[2] ? 0 : h[1] >= h[2] ? 1 : 2, L = h[ax]
      if (L < 0.2) { mode = 'shatter2' } else {
        const lp = qrot(qconj(q), sub(at || c, c)), s = clamp([lp.x, lp.y, lp.z][ax], -L + 0.12, L - 0.12)
        // 剪口（kerf）3 cm：兩段之間留縫，不再互相支撐
        for (const [a0, a1] of [[-L, s - 0.015], [s + 0.015, L]]) {
          const hh = h.slice(); hh[ax] = (a1 - a0) / 2; const off = [0, 0, 0]; off[ax] = (a0 + a1) / 2
          kids.push({ h: hh, off: dv(...off), fixed: wasFixed })
        }
        D.stats.cuts++; ev('cut', at || c, p.mat)
      }
    }
    if (mode !== 'cut') {
      // 碎裂：沿最長的一軸（shatter2）或兩軸（crush，2×2）切開，切點隨機
      const order = [0, 1, 2].sort((a, b2) => h[b2] - h[a]), axes = mode === 'crush' || (p.mat === 'rc' && mode === 'blow') ? order.slice(0, 2) : order.slice(0, 1)
      let boxes = [{ lo: [-h[0], -h[1], -h[2]], hi: [h[0], h[1], h[2]] }]
      for (const ax of axes) {
        const nb = []
        for (const bx of boxes) { const f = 0.38 + 0.24 * rnd(), m = bx.lo[ax] + (bx.hi[ax] - bx.lo[ax]) * f; const a = { lo: bx.lo.slice(), hi: bx.hi.slice() }, d2 = { lo: bx.lo.slice(), hi: bx.hi.slice() }; a.hi[ax] = m; d2.lo[ax] = m; nb.push(a, d2) }
        boxes = nb
      }
      for (const bx of boxes) { const hh = [0, 1, 2].map(k => (bx.hi[k] - bx.lo[k]) / 2 * 0.985), off = dv(...[0, 1, 2].map(k => (bx.hi[k] + bx.lo[k]) / 2)); kids.push({ h: hh, off, fixed: false }) }
      D.stats.broken++; ev('break', at || c, p.mat, { n: kids.length })
    }
    const struct = p.struct, gen = p.gen + 1
    removePiece(p)
    const made = []
    for (const k of kids) {
      const pos = add(c, qrot(q, k.off))
      let vel = add(v, w ? M.cross(w, qrot(q, k.off)) : dv())
      if (!k.fixed) { const out = norm(qrot(q, k.off)); vel = add(vel, add(scl(out, 0.35 + 0.3 * rnd()), push ? scl(push, 0.6) : dv())) }
      const kid = mkPiece({ mat: p.mat, pos, rot: q, h: k.h, fixed: k.fixed, gen, vel, angvel: k.fixed ? null : dv((rnd() - 0.5) * 2, (rnd() - 0.5) * 2, (rnd() - 0.5) * 2), struct })
      // 新碎塊可能一出生就和壓著它的工具重疊：先暫時不和挖土機碰撞，離開後才恢復（否則重疊瞬間被彈飛，連手臂一起甩）
      if (!k.fixed) ghost(kid)
      made.push(kid)
    }
    const fixedKids = made.filter(k => k.fixed)
    if (fixedKids.length) linkNeighbors(fixedKids, pieces)
    if (wasFixed) supportCheck()
  }

  const ghostG = I.groups(G_BLD, G_GROUND | G_TRUCK | G_LOAD | G_BLD | G_CRANE | G_HEAVY), ghosts = new Set(), boxShape = new Map()
  function ghost(p) { p.col.setCollisionGroups(ghostG); p.ghostT = sim.time + 0.25; ghosts.add(p) }
  function ghostStep() {
    for (const p of ghosts) {
      if (p.dead) { ghosts.delete(p); continue }
      if (sim.time < p.ghostT) continue
      let hit = false
      const sh = new RAPIER.Cuboid(p.h[0] + 0.01, p.h[1] + 0.01, p.h[2] + 0.01)
      world.intersectionsWithShape(p.body.translation(), p.body.rotation(), sh, () => { hit = true; return false }, undefined, I.groups(0xffff, G_EXC))
      if (hit) p.ghostT = sim.time + 0.1; else { p.col.setCollisionGroups(bG); ghosts.delete(p) }
    }
  }
  // ---------------- 工具 ----------------
  const K = () => exc.parts.K.body
  const tool = () => TOOLS[exc.tool]
  const toolW = (u, n) => sim.toWorld(K(), V3(u, n))
  const axisW = () => norm(sim.dirWorld(K(), dv(AX.d[0], AX.d[1], 0)))
  const nrmW = () => norm(sim.dirWorld(K(), dv(AX.n[0], AX.n[1], 0)))
  const thickness = (p, dirv) => { const q = p.body.rotation(); let t = 0; for (let k = 0; k < 3; k++) { const a = qrot(q, k === 0 ? dv(1, 0, 0) : k === 1 ? dv(0, 1, 0) : dv(0, 0, 1)); t += Math.abs(dot(a, dirv)) * 2 * p.h[k] } return t }
  function setTool(key) {
    if (key === exc.tool) return { ok: false, msg: '已經是' + TOOLS[key].name }
    if (D.jaw.held) return { ok: false, msg: '先放開夾著的東西' }
    if (!sim.setTool(key)) return { ok: false, msg: '斗內還有土，先倒掉再換工具' }
    D.jaw.open = 0.6; D.jaw.target = null; D.jaw.bite = 0; D.jaw.stall = false; D.breaker.phase = 0
    return { ok: true, msg: '快速接頭換上：' + TOOLS[key].name + '（' + TOOLS[key].mass + ' kg）' }
  }
  function release() { const J = D.jaw; if (J.joint) { world.removeImpulseJoint(J.joint, true); J.joint = null } if (J.held && !J.held.dead) J.held.body.wakeUp(); J.held = null }
  function grab(p) {
    const J = D.jaw; if (J.held === p) return
    release()
    const kb = K(), kq = kb.rotation(), pq = p.body.rotation()
    const a1 = qrot(qconj(kq), sub(p.body.translation(), kb.translation())), f1 = qmul(qconj(kq), pq)
    const jd = RAPIER.JointData.fixed(a1, f1, dv(), QI)
    J.joint = world.createImpulseJoint(jd, kb, p.body, true); J.joint.setContactsEnabled(false)
    J.held = p; ev('grab', p.body.translation(), p.mat)
  }
  const jawShape = new Map()
  function jawTarget(T) {
    const j = T.jaw, key = exc.tool
    if (!jawShape.has(key)) jawShape.set(key, new RAPIER.Cuboid((j.u1 - j.u0) / 2, j.gapMax / 2, 0.3))
    const cen = toolW((j.u0 + j.u1) / 2, j.n0 + j.gapMax / 2), kq = K().rotation()
    const rot = qmul(kq, { x: 0, y: 0, z: Math.sin(Math.atan2(AX.d[1], AX.d[0]) / 2), w: Math.cos(Math.atan2(AX.d[1], AX.d[0]) / 2) })
    let best = null, bd = Infinity
    world.intersectionsWithShape(cen, rot, jawShape.get(key), c => { const p = byCol.get(c.handle); if (p) { const d = len(sub(p.body.translation(), cen)); if (d < bd) { bd = d; best = p } } return true }, undefined, I.groups(0xffff, G_BLD))
    return best
  }
  function jawStep(T) {
    const j = T.jaw, J = D.jaw, u = clamp(input.aux || 0, -1, 1)
    let gap = J.open * j.gapMax
    J.stall = false
    if (J.held && (J.held.dead || u > 0.05)) release()
    const tgt = jawTarget(T)
    if (tgt !== J.target) { J.target = tgt; J.bite = 0 }
    J.t = 0; J.Freq = 0
    if (tgt) { J.t = thickness(tgt, nrmW()); J.Freq = MATS[tgt.mat].s * Math.min(J.t, 0.6) }
    const touching = tgt && gap <= J.t + 0.005
    if (u < -0.02 && touching) {
      const canCrush = j.force >= J.Freq && (j.mode[tgt.mat])
      if (canCrush) {
        const rate = -u * j.speed * (j.eff[tgt.mat] ?? 1) * clamp((j.force - J.Freq) / j.force * 2, 0.15, 1)
        J.bite += rate * dt; gap = Math.max(0, J.t - J.bite)
        const need = tgt.mat === 'steel' ? 0.85 : 0.35
        if (J.bite >= J.t * need) { const at = toolW((j.u0 + j.u1) / 2, j.n0 + J.t / 2); if (J.held === tgt) release(); breakPiece(tgt, j.mode[tgt.mat], at, null); J.bite = 0; J.target = null }
        else if (!tgt.fixed && tgt.mass <= j.grab && J.held !== tgt) grab(tgt)
      } else {
        J.stall = true; gap = J.t
        if (!tgt.fixed && tgt.mass <= j.grab) grab(tgt)
      }
    } else if (touching && u <= 0.05 && J.held === tgt) {
      gap = J.t // 夾著不放
    } else {
      gap = clamp(gap + u * j.speed * dt, 0, j.gapMax)
      if (touching && u < -0.02) gap = J.t
    }
    J.gap = gap; J.open = gap / j.gapMax
  }
  const ray = new RAPIER.Ray(dv(), dv())
  function breakerStep(T) {
    const B = D.breaker, u = Math.abs(input.aux || 0)
    B.active = u > 0.3
    if (!B.active) { B.phase = 0; return }
    B.phase += dt * T.bpm / 60
    if (B.phase < 1) return
    B.phase -= 1
    // 鑿子前端 10 cm 內有構件才會打擊（真的破碎錘有空打保護）
    const o = toolW(1.6, 0), d = axisW()
    ray.origin = o; ray.dir = d
    const hit = world.castRay(ray, 0.5, true, undefined, I.groups(0xffff, G_BLD))
    if (!hit) { B.lastHit = null; return }
    const p = byCol.get(hit.collider.handle); if (!p) return
    const at = add(o, scl(d, hit.timeOfImpact))
    B.blows++; p.dmg += T.blowE; B.lastHit = p
    K().applyImpulseAtPoint(scl(d, -T.recoil), at, true)
    if (!p.fixed) p.body.applyImpulseAtPoint(scl(d, T.recoil * 0.8), at, true)
    ev('hit', at, p.mat)
    if (p.dmg >= p.hp) breakPiece(p, p.mat === 'steel' ? 'cut' : 'blow', at, scl(d, 0.5))
  }
  let vTip = dv()
  function pre() {
    const T = tool()
    vTip = sim.internals.velAt(K(), sim.toWorld(K(), T.tip))
    if (T.jaw) jawStep(T); else if (D.jaw.held) release()
    if (T.blowE) breakerStep(T); else D.breaker.active = false
  }
  // 撞擊與推壓：讀這一步工具與構件之間的接觸衝量
  function ramStep() {
    const T = tool(); let Jsum = 0, Wsum = 0
    for (const tc of exc.toolCols) {
      world.contactPairsWith(tc, c2 => {
        const p = byCol.get(c2.handle); if (!p) return
        let J = 0
        world.contactPair(tc, c2, m => { for (let i = 0; i < m.numContacts(); i++) J += m.contactImpulse(i) })
        if (J <= 0) return
        const vRel = len(sub(vTip, p.fixed ? dv() : p.body.linvel()))
        const eff = T.ram[p.mat] ?? 0, F = J / dt, Mt = MATS[p.mat]
        const W = eff * (J * vRel + Math.max(0, F - Mt.press) * 0.02 * dt)
        p.dmg += W; Jsum += J; Wsum += W
        if (p.dmg >= p.hp && eff > 0) breakPiece(p, 'shatter2', p.body.translation(), scl(norm(vTip), Math.min(1, len(vTip))))
      })
    }
    D.ram.J = Jsum; D.ram.W = Wsum
  }
  // 掉落撞擊：碎塊落地瞬間速度驟減，動能的一部分變成破壞
  function fallStep() {
    for (const p of pieces) {
      if (p.fixed || p.body.isSleeping()) { if (!p.fixed) p.prevV = dv(); continue }
      const v = p.body.linvel(), dV = len(sub(v, p.prevV)); p.prevV = { x: v.x, y: v.y, z: v.z }
      if (dV > 3) { p.dmg += 0.25 * p.mass * dV * dV; if (p.dmg >= p.hp && p.vol > 0.02) breakPiece(p, 'shatter2', p.body.translation(), null) }
    }
  }
  // 碎塊太多時，清掉最早、已經停下來的小碎塊（畫面與效能）
  function cleanup() {
    if (pieces.length <= D.MAX) return
    const cand = pieces.filter(p => !p.fixed && p !== D.jaw.held && (p.body.isSleeping() || len(p.body.linvel()) < 0.05) && p.vol < 0.06).sort((a, b) => a.born - b.born)
    for (const p of cand.slice(0, pieces.length - D.MAX)) { D.stats.cleared++; removePiece(p) }
  }
  function post() {
    ramStep(); fallStep(); ghostStep()
    let n = 0; while (queue.length && n++ < 6) doBreak(queue.shift())
    // 掉到地面下太多（例如被擠出場外）就移除
    for (const p of pieces.slice()) if (!p.fixed && p.body.translation().y < -3) removePiece(p)
    cleanup()
  }
  sim.hooks.pre.push(pre); sim.hooks.post.push(post)
  // 履帶壓到碎塊：鬆散的小碎塊被 20 t 機身慢慢壓碎（鋼構件不會）
  const crushers = new Map()
  I.trackRubble = col => {
    const p = byCol.get(col.handle); if (!p) return null
    let c = crushers.get(p); if (!c) crushers.set(p, c = { crush: (fn, h) => { if (p.mat !== 'steel' && !p.fixed && p.vol < 0.06) { p.dmg += fn * 0.02 * h; if (p.dmg >= p.hp) breakPiece(p, 'crush', p.body.translation(), null) } } })
    return c
  }

  // ---------------- 建築 ----------------
  function struct(name, mat) { const s = { name, mat, pieces: new Set(), V0: 0 }; D.structs.push(s); return s }
  function block(s, mat, x0, x1, y0, y1, z0, z1) {
    if (x1 - x0 < 0.05 || y1 - y0 < 0.05 || z1 - z0 < 0.05) return null
    const p = mkPiece({ mat, pos: dv((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), h: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], fixed: true, struct: s })
    s.V0 += p.vol; return p
  }
  // 磚牆（交丁砌）：along = 'x' 或 'z'；openings：[[s0, s1, y0, y1]] 門窗
  function brickWall(s, along, a0, a1, c0, c1, H, rowH = 0.5, L = 1.0, openings = []) {
    for (let y = 0, r = 0; y < H - 1e-6; y += rowH, r++) {
      const y1 = Math.min(H, y + rowH), cuts = new Set([a0, a1])
      for (let a = a0 + (r % 2 ? L / 2 : L); a < a1 - 1e-6; a += L) cuts.add(+a.toFixed(4))
      for (const [o0, o1, oy0, oy1] of openings) if (y < oy1 - 1e-6 && y1 > oy0 + 1e-6) { cuts.add(a0 + o0); cuts.add(a0 + o1) }
      const cs = [...cuts].sort((p, q) => p - q)
      for (let i = 0; i < cs.length - 1; i++) {
        const s0 = cs[i], s1 = cs[i + 1], mid = (s0 + s1) / 2 - a0
        if (openings.some(([o0, o1, oy0, oy1]) => mid > o0 && mid < o1 && y < oy1 - 1e-6 && y1 > oy0 + 1e-6)) continue
        if (along === 'x') block(s, 'brick', s0, s1, y, y1, c0, c1); else block(s, 'brick', c0, c1, y, y1, s0, s1)
      }
    }
  }
  function buildYard(o = {}) {
    const ox = o.x ?? 0, oz = o.z ?? 0
    // 1. 磚造平房 4.5 × 5 m、牆高 2.5 m、牆厚 25 cm，屋頂 15 cm RC 版；正面有窗、側面有門
    { const s = struct('磚造平房', 'brick'), X0 = ox + 11, X1 = ox + 15.5, Z0 = oz - 2.5, Z1 = oz + 2.5, H = 2.5, t = 0.25
      brickWall(s, 'z', Z0, Z1, X0, X0 + t, H, 0.5, 1.0, [[1.0, 2.0, 1.0, 2.0]])
      brickWall(s, 'z', Z0, Z1, X1 - t, X1, H, 0.5, 1.0, [[3.0, 4.0, 1.0, 2.0]])
      brickWall(s, 'x', X0 + t, X1 - t, Z0, Z0 + t, H, 0.5, 1.0, [[1.5, 2.5, 0, 2.0]])
      brickWall(s, 'x', X0 + t, X1 - t, Z1 - t, Z1, H, 0.5, 1.0, [[1.0, 2.0, 1.0, 2.0]])
      for (let x = X0; x < X1 - 1e-6; x += 1.0) for (let z = Z0; z < Z1 - 1e-6; z += 1.0) block(s, 'rc', x, Math.min(X1, x + 1.0), H, H + 0.15, z, Math.min(Z1, z + 1.0))
    }
    // 2. 鋼筋混凝土牆 4 × 3 m、厚 30 cm（現場澆置，分成 1 × 0.75 m 的塊）＋端部柱
    { const s = struct('鋼筋混凝土牆', 'rc'), X0 = ox + 5, Z0 = oz - 6.65
      for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) block(s, 'rc', X0 + i, X0 + i + 1, k * 0.75, k * 0.75 + 0.75, Z0, Z0 + 0.3)
      for (let k = 0; k < 4; k++) block(s, 'rc', X0 + 4, X0 + 4.5, k * 0.75, k * 0.75 + 0.75, Z0 - 0.1, Z0 + 0.4)
    }
    // 3. 鋼構架 3 × 3 m：四支 H300×300 柱（3.6 m，兩段）＋頂部 H300×150 樑
    { const s = struct('鋼構架', 'steel'), cx = [ox + 5.5, ox + 8.5], cz = [oz + 6.5, oz + 9.5], hc = 0.15
      for (const x of cx) for (const z of cz) { block(s, 'steel', x - hc, x + hc, 0, 1.8, z - hc, z + hc); block(s, 'steel', x - hc, x + hc, 1.8, 3.6, z - hc, z + hc) }
      for (const z of cz) { const a = cx[0] + hc, b = cx[1] - hc, m = (a + b) / 2; block(s, 'steel', a, m, 3.3, 3.6, z - 0.075, z + 0.075); block(s, 'steel', m, b, 3.3, 3.6, z - 0.075, z + 0.075) }
      for (const x of cx) { const a = cz[0] + hc, b = cz[1] - hc, m = (a + b) / 2; block(s, 'steel', x - 0.075, x + 0.075, 3.3, 3.6, a, m); block(s, 'steel', x - 0.075, x + 0.075, 3.3, 3.6, m, b) }
    }
    linkNeighbors(pieces.filter(p => p.fixed), pieces)
    const n = supportCheck(); D.stats.collapsed -= n
    return n
  }
  // 測試用：在指定位置放一塊構件
  function addBlock(mat, pos, h, fixed = true, rot = QI) {
    const p = mkPiece({ mat, pos, rot, h, fixed, struct: null })
    if (fixed) linkNeighbors([p], pieces)
    return p
  }
  // 測試用：工具座標 (u, n) 的世界位置、與鉗口對齊的旋轉（本地 x = 鉗口張開方向、y = 工具軸反向、z = 側向）
  function toolFrame(u, n) { const kq = K().rotation(), a = Math.atan2(AX.n[1], AX.n[0]); return { pos: toolW(u, n), rot: qmul(kq, { x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) }), d: axisW(), n: nrmW() } }
  function progress() {
    return D.structs.map(s => { let v = 0; for (const p of s.pieces) if (p.fixed) v += p.vol; return { name: s.name, mat: s.mat, done: s.V0 ? 1 - v / s.V0 : 0 } })
  }
  function tel() {
    const T = tool(), J = D.jaw
    return {
      tool: exc.tool, name: T.name, mass: T.mass, jaw: !!T.jaw, open: J.open, gap: J.gap, jawF: T.jaw ? T.jaw.force : 0,
      target: T.jaw && J.target ? { mat: J.target.mat, name: MATS[J.target.mat].name, t: J.t, Freq: J.Freq, fixed: J.target.fixed, mass: J.target.mass } : null,
      bite: J.bite, stall: J.stall, held: J.held ? { mat: J.held.mat, mass: J.held.mass } : null,
      breaker: !!T.blowE, hammering: D.breaker.active, blows: D.breaker.blows, hitMat: D.breaker.lastHit ? D.breaker.lastHit.mat : null,
      ramJ: D.ram.J, ramW: D.ram.W, pieces: pieces.length, moving: pieces.filter(p => !p.fixed && !p.body.isSleeping()).length,
      stats: D.stats, progress: progress(),
    }
  }
  Object.assign(D, { setTool, buildYard, addBlock, toolFrame, tel, progress, supportCheck, breakPiece, release, MATS, TOOLS, TOOL_ORDER, jawTarget: () => jawTarget(tool()), flush: () => { while (queue.length) doBreak(queue.shift()) } })
  if (cfg.yard !== false) buildYard(cfg.yardAt || {})
  return D
}
