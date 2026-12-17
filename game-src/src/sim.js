// 重型機械 1:1 物理核心（單位：kg、N、m、s；重力 9.81 m/s²）
// 只依賴 Rapier，不依賴畫面，可在瀏覽器與 Node 測試中共用。
import { createDemolition, TOOLS } from './demolish.js'
export { TOOLS }
export const SPEC = {
  dt: 1 / 120,
  g: 9.81,
  // 地面材質：摩擦係數 mu、滾動阻力係數 crr
  surfaces: {
    asphalt: { name: '柏油', mu: 0.8, crr: 0.007, color: 0x3b3f44 },
    concrete: { name: '水泥', mu: 0.75, crr: 0.008, color: 0x9a9a94 },
    gravel: { name: '砂石', mu: 0.6, crr: 0.02, color: 0x8d8170 },
    dirt: { name: '泥土', mu: 0.5, crr: 0.05, color: 0x6e5236 },
    steel: { name: '鋼板', mu: 0.45, crr: 0.006, color: 0x6f7a80 },
    ramp: { name: '爬梯鋼板（防滑條）', mu: 0.6, crr: 0.006, color: 0x4a4f52 },
    deck: { name: '板車木地板', mu: 0.55, crr: 0.01, color: 0x6b4a2f },
  },
  // 20 噸級油壓挖土機（典型規格，非特定品牌）
  excavator: {
    mass: { under: 8600, upper: 9050, boom: 1900, arm: 1040, bucket: 910 },
    trackGauge: 2.39, trackLength: 4.46, shoe: 0.6,
    reliefPa: 34.3e6, pumpFlow: 2 * 220 / 60000, pumpPowerW: 110e3,
    boomCyl: { bore: 0.12, rod: 0.085, n: 2 },
    armCyl: { bore: 0.14, rod: 0.1, n: 1 },
    bucketCyl: { bore: 0.12, rod: 0.085, n: 1, lever: 0.5 },
    swingTorqueMax: 68e3, swingBrakeTorque: 110e3, swingSpeedMax: 1.15,
    travelSpeedMax: 1.53, tractiveMaxPerSide: 100e3, parkBrakePerSide: 160e3, travelAccel: 0.8,
    contactK: 2.5e6, contactC: 5e4, tangK: 3e5, tangC: 1.5e4,
  },
  // 6x4 拖車頭 + 三軸低床板車
  truck: {
    tractorMass: 9000, trailerMass: 12000, rampMass: 260,
    // 額定：板車載重 30 t；每顆輪胎額定荷重（kg）
    ratedPayload: 30000, tireRated: { tractor: 3550, drive: 2800, trailer: 2500 },
    enginePowerW: 330e3, tractiveMax: 95e3,
  },
  // 可挖的土堆：高度場（每格 0.5 m），鬆土密度 1800 kg/m³
  soil: { cx: -11, cz: -10, nx: 36, nz: 24, cell: 0.5, base: 0.01, density: 1800, repose: 36,
    mounds: [{ x: -6.5, z: -11, h: 1.6, r: 4.0 }, { x: -13.5, z: -11, h: 1.2, r: 4.0 }] },
  bucketCap: 0.9,
  // 50 噸級汽車吊車（典型規格，非特定品牌）：支撐腳全伸 7.2 m × 9.2 m
  crane: {
    carrierMass: 26000, upperMass: 15500, boomMass: 5200, teleMass: 4300, hookMass: 450,
    pads: [[4.6, 3.6], [4.6, -3.6], [-4.6, 3.6], [-4.6, -3.6]], padK: 3e6, padC: 4e4,
    slew: -1.2, boomPivot: { x: -1.0, y: 1.45, z: 0 }, tip: { x: 11.8, y: 0.05, z: 0 },
    luffBase: { x: 0.9, y: 0.35, z: 0 }, luffRod: { x: 4.0, y: -0.5, z: 0 }, luffBore: 0.30, luffRodD: 0.22, reliefPa: 32e6, luffSpeed: 0.06,
    teleMax: 27, teleSpeed: 0.45, teleForce: 420e3,
    swingSpeed: 0.2, swingTorque: 140e3, swingBrake: 260e3,
    drive: { tractiveMax: 120e3, enginePowerW: 280e3, steerMax: 0.55, vMax: 13 },
    parts: 8, ropeEA: 1.6e7, lineMax: 55e3, hoistSpeed: 0.22, twoBlock: 1.1,
    // 額定吊重表（作業半徑 m, 噸）
    chart: [[3, 50], [4, 40], [5, 33], [6, 27], [7, 23], [8, 20], [10, 15], [12, 12], [14, 9.5], [16, 7.8], [18, 6.4], [20, 5.3], [24, 3.8], [28, 2.7], [32, 1.9], [36, 1.3]],
    loads: [
      { name: '混凝土塊 4.8 t', x: 8.5, z: 4.5, hx: 1.0, hy: 0.5, hz: 1.0, mass: 4800, color: 0x9a9a94, sling: 3.2 },
      { name: '鋼樑束 2.4 t', x: 2, z: 8.5, hx: 3.0, hy: 0.2, hz: 0.3, mass: 2400, color: 0x5a6670, sling: 4.0 },
      { name: '預力梁 12 t', x: -8.5, z: 0, hx: 0.4, hy: 0.4, hz: 4.0, mass: 12300, color: 0xb0aca2, sling: 5.0 },
    ],
  },
  // 200 噸級全地形吊車（6 軸 12×6、典型規格，非特定品牌）：主臂 13.8–72.2 m（六節伸縮），配重 0–72 t，支撐腳 8.7 m × 8.7 m
  heavy: {
    carrierMass: 46000, upperMass: 21000, boomMass: 9500, teleMass: 13500, hookMass: 4000,
    // 支撐腳（底盤座標 x）；橫樑 z = 收起 1.35 m＋伸出 3.0 m；油壓腳行程 0.6 m
    pads: [[2.75, 4.35], [2.75, -4.35], [-5.95, 4.35], [-5.95, -4.35]], padK: 1.2e7, padC: 1.5e5, padTK: 6e6, padTC: 1.2e5,
    padY: 1.05, beamIn: 1.35, beamOut: 3.0, jackBase: 0.55, jackStroke: 0.6, padOff: 5000,
    slew: -1.6, slewY: 1.75, boomPivot: { x: -1.4, y: 1.9, z: 0 }, tip: { x: 13.8, y: 0.05, z: 0 },
    luffBase: { x: 1.6, y: 0.45, z: 0 }, luffRod: { x: 6.2, y: -0.75, z: 0 }, luffBore: 0.5, luffRodD: 0.36, reliefPa: 32e6, luffSpeed: 0.045, luffMax: 1.43, luffGain: 0.1,
    teleMax: 58.4, teleSpeed: 0.5, teleForce: 2.4e6, teleCom: 7.5, teleCtlCap: 1,
    swingSpeed: 0.15, swingTorque: 900e3, swingBrake: 1.6e6,
    drive: { tractiveMax: 300e3, enginePowerW: 450e3, steerMax: 0.5, vMax: 13 },
    parts: 16, ropeEA: 3.2e7, lineMax: 135e3, hoistSpeed: 0.2, twoBlock: 1.6, ropeMax: 85, hookTop: 0.65, hookBot: -0.62, loadDamp: 0.25,
    // 配重：12 t 一塊、最多 6 塊；上車座標的重心位置；行駛時最多 24 t（軸重）
    cwMax: 72000, cwStep: 12000, cwRate: 4000, cwCom: { x: -4.6, y: 0.9, z: 0 }, cwDriveMax: 24000,
    // 額定吊重表（滿配重 72 t、支撐腳全伸；作業半徑 m, 噸）；實際額定再與穩定度（傾翻力矩 85%）取小
    chart: [[3, 200], [3.5, 180], [4, 165], [5, 140], [6, 120], [7, 105], [8, 92], [9, 82], [10, 74], [12, 61], [14, 51], [16, 43], [18, 37], [20, 32], [22, 28], [24, 24.5], [28, 19], [32, 15], [36, 12], [40, 9.6], [44, 7.8], [48, 6.3], [52, 5.1], [56, 4.1], [60, 3.3], [64, 2.6], [68, 2.0], [72, 1.5]],
    loads: [
      { name: '變壓器 85 t', x: 0, z: 7.6, hx: 1.6, hy: 1.4, hz: 1.2, mass: 85000, color: 0x5f7f6a, sling: 4.5, surf: 'steel' },
      { name: '鋼箱梁 40 t', x: -9.5, z: 9.0, hx: 6.0, hy: 0.6, hz: 1.0, mass: 40000, color: 0x5a6670, sling: 7.0, surf: 'steel' },
    ],
  },
}

const V = (x = 0, y = 0, z = 0) => ({ x, y, z })
const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z)
const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z)
const scl = (a, s) => V(a.x * s, a.y * s, a.z * s)
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z
const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
const len = a => Math.hypot(a.x, a.y, a.z)
const norm = a => { const l = len(a) || 1; return scl(a, 1 / l) }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
function qrot(q, v) {
  const { x, y, z, w } = q
  const ix = w * v.x + y * v.z - z * v.y, iy = w * v.y + z * v.x - x * v.z, iz = w * v.z + x * v.y - y * v.x, iw = -x * v.x - y * v.y - z * v.z
  return V(ix * w - iw * x - iy * z + iz * y, iy * w - iw * y - iz * x + ix * z, iz * w - iw * z - ix * y + iy * x)
}
const qconj = q => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w })
const qmul = (a, b) => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
})
const qaxis = (ax, ang) => { const s = Math.sin(ang / 2); return { x: ax.x * s, y: ax.y * s, z: ax.z * s, w: Math.cos(ang / 2) } }
const QI = { x: 0, y: 0, z: 0, w: 1 }
export const math = { V, add, sub, scl, dot, cross, len, norm, qrot, qmul, qaxis, qconj, clamp }

const G_GROUND = 1, G_EXC = 2, G_TRUCK = 4, G_CRANE = 8, G_LOAD = 16, G_SOIL = 32, G_HEAVY = 64, G_BLD = 128 // G_BLD：拆除場的牆、柱、樑與碎塊
const groups = (member, filter) => (member << 16) | filter

export function createSim(RAPIER, opts = {}) {
  const S = SPEC, E = S.excavator
  const world = new RAPIER.World(V(0, -S.g, 0))
  world.timestep = S.dt
  world.integrationParameters.numSolverIterations = 8
  world.integrationParameters.maxCcdSubsteps = 2
  const surfOf = new Map() // collider handle -> surface key
  const bodies = [] // { body, name, vehicle, mass, inertia, shapes:[{type,dims,offset,rot,color}] }
  let time = 0

  function makeBody({ name, vehicle, pos, rot = QI, mass, com, inertia, fixed = false, ccd = true }) {
    const d = fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic()
    d.setTranslation(pos.x, pos.y, pos.z).setRotation(rot)
    if (!fixed) d.setAdditionalMassProperties(mass, com, inertia, QI).setCcdEnabled(ccd).setCanSleep(false)
    const body = world.createRigidBody(d)
    const rec = { body, name, vehicle, mass: mass || 0, com: com || V(), inertia: inertia || V(), shapes: [] }
    bodies.push(rec)
    return rec
  }
  function boxInertia(m, hx, hy, hz) { return V(m / 3 * (hy * hy + hz * hz), m / 3 * (hx * hx + hz * hz), m / 3 * (hx * hx + hy * hy)) }
  function addBox(rec, hx, hy, hz, off, { surf, group, color, rot = QI, round = 0 }) {
    const cd = (round ? RAPIER.ColliderDesc.roundCuboid(hx - round, hy - round, hz - round, round) : RAPIER.ColliderDesc.cuboid(hx, hy, hz))
      .setTranslation(off.x, off.y, off.z).setRotation(rot).setDensity(0).setCollisionGroups(group)
      .setFriction(surf ? S.surfaces[surf].mu : 0.5)
    const c = world.createCollider(cd, rec.body)
    if (surf) surfOf.set(c.handle, surf)
    rec.shapes.push({ type: 'box', dims: [hx, hy, hz], offset: off, rot, color })
    return c
  }
  function addHull(rec, pts2d, hz, { surf, group, color }) {
    const arr = []
    for (const [x, y] of pts2d) arr.push(x, y, -hz, x, y, hz)
    const cd = RAPIER.ColliderDesc.convexHull(new Float32Array(arr)).setDensity(0).setCollisionGroups(group).setFriction(surf ? S.surfaces[surf].mu : 0.5)
    const c = world.createCollider(cd, rec.body)
    if (surf) surfOf.set(c.handle, surf)
    rec.shapes.push({ type: 'hull', pts: pts2d, hz, color })
    return c
  }
  const toWorld = (b, p) => add(b.translation(), qrot(b.rotation(), p))
  const dirWorld = (b, d) => qrot(b.rotation(), d)
  const velAt = (b, p) => { if (!b || b.isFixed()) return V(); return b.velocityAtPoint(p) }

  // ---------------- 地面與測試場 ----------------
  const ground = makeBody({ name: 'ground', vehicle: 'world', pos: V(0, 0, 0), fixed: true })
  const gGroup = groups(G_GROUND, 0xffff)
  addBox(ground, 400, 1, 400, V(0, -1, 0), { surf: 'asphalt', group: gGroup, color: S.surfaces.asphalt.color })
  const pads = [
    ['gravel', V(-14, 0, 0), 9, 6], ['steel', V(-2.4, 0, 0), 1.6, 3],
    ['concrete', V(-14, 0, 14), 9, 6],
  ]
  for (const [s, c, hx, hz] of pads) {
    const h = s === 'steel' ? 0.0125 : 0.0025
    addBox(ground, hx, h, hz, V(c.x, h, c.z), { surf: s, group: gGroup, color: S.surfaces[s].color })
  }
  // 15° 水泥坡道（爬坡測試）
  {
    const run = 11, rise = run * Math.tan(15 * Math.PI / 180), top = 6
    const x0 = -24, pts = [[x0, 0], [x0 - run, rise], [x0 - run - top, rise], [x0 - run - top, 0]]
    const hz = 3.2, z0 = 14, arr = []
    for (const [x, y] of pts) arr.push(x, y, z0 - hz, x, y, z0 + hz)
    const c = world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(arr)).setCollisionGroups(gGroup).setFriction(0.75), ground.body)
    surfOf.set(c.handle, 'concrete')
    ground.shapes.push({ type: 'prism', pts, z0, hz, color: S.surfaces.concrete.color })
  }
  // 減速丘（懸吊測試）
  {
    const c = world.createCollider(RAPIER.ColliderDesc.roundCuboid(0.15, 0.02, 3.5, 0.06).setTranslation(36, 0.02, 0).setCollisionGroups(gGroup).setFriction(0.8), ground.body)
    surfOf.set(c.handle, 'asphalt')
    ground.shapes.push({ type: 'box', dims: [0.21, 0.08, 3.56], offset: V(36, 0.02, 0), rot: QI, color: 0xd8c040 })
  }

  // ---------------- 挖土機 ----------------
  const exc = { parts: {}, joints: {}, cyl: {}, tracks: [], start: opts.excStart || V(-9, 0, 0), yaw: opts.excYaw || 0 }
  {
    const p0 = exc.start, q0 = qaxis(V(0, 1, 0), exc.yaw)
    const eG = groups(G_EXC, G_GROUND | G_TRUCK | G_CRANE | G_HEAVY | G_LOAD | G_SOIL | G_BLD), eGa = groups(G_EXC, G_GROUND | G_TRUCK | G_CRANE | G_HEAVY | G_LOAD | G_BLD), m = E.mass
    const at = p => add(p0, qrot(q0, p))
    const U = makeBody({ name: '下部行走體', vehicle: 'exc', pos: at(V(0, 0.004, 0)), rot: q0, mass: m.under, com: V(0, 0.5, 0), inertia: boxInertia(m.under, 2.23, 0.5, 1.5) })
    for (const z of [-1, 1]) {
      const prof = [[-1.88, 0.07], [1.88, 0.07], [2.23, 0.45], [2.23, 0.55], [1.9, 0.9], [-1.9, 0.9], [-2.23, 0.55], [-2.23, 0.45]]
      const arr = []; for (const [x, y] of prof) arr.push(x, y, z * E.trackGauge / 2 - 0.3, x, y, z * E.trackGauge / 2 + 0.3)
      world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(arr)).setDensity(0).setCollisionGroups(eG).setFriction(0.4), U.body)
      U.shapes.push({ type: 'hullz', pts: prof, z0: z * E.trackGauge / 2, hz: 0.3, color: 0x2b2d2f })
    }
    addBox(U, 1.25, 0.28, 0.95, V(0, 0.72, 0), { group: eG, color: 0x34383b })
    const upRot = qmul(q0, QI)
    const Sb = makeBody({ name: '上部旋轉體', vehicle: 'exc', pos: at(V(0, 1.0, 0)), rot: upRot, mass: m.upper, com: V(-0.65, 0.55, 0), inertia: boxInertia(m.upper, 2.3, 0.65, 1.4) })
    addBox(Sb, 1.85, 0.5, 1.4, V(-0.75, 0.55, 0), { group: eG, color: 0xf2a900 })
    addBox(Sb, 0.42, 0.5, 1.35, V(-2.55, 0.45, 0), { group: eG, color: 0x2b2d2f })
    addBox(Sb, 0.48, 0.72, 0.46, V(0.72, 1.12, 0.78), { group: eG, color: 0x3a5864 })
    // 大臂、小臂、挖斗：各自剛體，以銷軸（旋轉關節）連接
    const boomPin = V(0.45, 0.85, 0), b0 = opts.boom0 ?? 0.5, a0 = opts.arm0 ?? -1.25, k0 = opts.bucket0 ?? -0.4
    const qB = qmul(upRot, qaxis(V(0, 0, 1), b0)), qA = qmul(qB, qaxis(V(0, 0, 1), a0)), qK = qmul(qA, qaxis(V(0, 0, 1), k0))
    const pB = add(at(V(0, 1.0, 0)), qrot(upRot, boomPin)), pA = add(pB, qrot(qB, V(5.7, 0, 0))), pK = add(pA, qrot(qA, V(2.9, 0, 0)))
    const B = makeBody({ name: '大臂', vehicle: 'exc', pos: pB, rot: qB, mass: m.boom, com: V(2.7, 0.4, 0), inertia: boxInertia(m.boom, 2.9, 0.45, 0.3) })
    addHull(B, [[-0.25, -0.3], [-0.25, 0.3], [2.6, 1.2], [3.0, 1.2], [5.85, 0.25], [5.85, -0.25], [2.8, 0.45]], 0.28, { group: eGa, color: 0xf2a900 })
    const A = makeBody({ name: '小臂', vehicle: 'exc', pos: pA, rot: qA, mass: m.arm, com: V(1.0, 0.05, 0), inertia: boxInertia(m.arm, 1.8, 0.3, 0.2) })
    addHull(A, [[-0.75, 0.55], [-0.75, 0.1], [0, -0.3], [3.0, -0.18], [3.0, 0.18], [0.3, 0.42]], 0.2, { group: eGa, color: 0xf2a900 })
    const K = makeBody({ name: '挖斗', vehicle: 'exc', pos: pK, rot: qK, mass: m.bucket, com: V(0.55, -0.45, 0), inertia: boxInertia(m.bucket, 0.6, 0.6, 0.55) })
    exc.toolCols = [addHull(K, [[-0.12, 0.2], [0.5, 0.25], [1.0, -0.2], [1.2, -0.8], [1.05, -1.12], [0.3, -0.75], [-0.15, -0.2]], 0.55, { surf: 'steel', group: eGa, color: 0x3d3b38 })]
    exc.toolGroup = eGa; exc.tool = 'bucket'
    exc.parts = { U, S: Sb, B, A, K }
    const J = (a, b, pa, pb, axis, lim) => {
      const jd = RAPIER.JointData.revolute(pa, pb, axis)
      const j = world.createImpulseJoint(jd, a.body, b.body, true)
      j.setLimits(lim[0], lim[1]); j.setContactsEnabled(false); j.lim = lim
      return j
    }
    // 迴旋軸承沒有角度限制
    exc.joints.swing = world.createImpulseJoint(RAPIER.JointData.revolute(V(0, 1.0, 0), V(0, 0, 0), V(0, 1, 0)), U.body, Sb.body, true)
    exc.joints.boom = J(Sb, B, boomPin, V(), V(0, 0, 1), [-0.6, 1.05])
    exc.joints.arm = J(B, A, V(5.7, 0, 0), V(), V(0, 0, 1), [-2.6, -0.55])
    exc.joints.bucket = J(A, K, V(2.9, 0, 0), V(), V(0, 0, 1), [-2.3, 0.9])
    const area = c => ({ ap: c.n * Math.PI * c.bore ** 2 / 4, ar: c.n * Math.PI * (c.bore ** 2 - c.rod ** 2) / 4 })
    // 油缸：底座在父件、活塞桿端在子件；挖斗用連桿等效力臂
    exc.cyl.boom = { name: '大臂油缸', parent: Sb, child: B, pin: boomPin, base: V(0.95, 0.3, 0), rod: V(2.2, -0.35, 0), ...area(E.boomCyl), qmax: E.pumpFlow, joint: 'boom', ang: b0 }
    exc.cyl.arm = { name: '小臂油缸', parent: B, child: A, pin: V(5.7, 0, 0), base: V(2.7, 1.25, 0), rod: V(-0.6, 0.45, 0), ...area(E.armCyl), qmax: E.pumpFlow, joint: 'arm', ang: a0 }
    exc.cyl.bucket = { name: '挖斗油缸', parent: A, child: K, pin: V(2.9, 0, 0), lever: -E.bucketCyl.lever, ...area(E.bucketCyl), qmax: E.pumpFlow / 2, joint: 'bucket', ang: k0 }
    for (const c of Object.values(exc.cyl)) Object.assign(c, { tau: 0, force: 0, p: 0, q: 0, u: 0, L: 0, Lmin: Infinity, Lmax: -Infinity })
    exc.swing = { tau: 0, u: 0, p: 0, q: 0 }
    // 履帶接地點：每側 9 點
    for (const side of [-1, 1]) {
      const pts = []
      for (let i = 0; i < 9; i++) pts.push({ o: V(-1.8 + i * 0.45, 0.55, side * E.trackGauge / 2), dir: V(0, -1, 0), rest: 0.55, x: -1.8 + i * 0.45, z: side * E.trackGauge / 2, d: { x: 0, y: 0 }, fn: 0, hit: false, ft: 0, fl: 0, surf: null })
      for (const sx of [-1, 1]) { const n = norm(V(0.45 * sx, -0.35, 0)); pts.push({ o: add(V(2.065 * sx, 0.225, side * E.trackGauge / 2), scl(n, -0.45)), dir: n, rest: 0.45, x: 2.0 * sx, z: side * E.trackGauge / 2, d: { x: 0, y: 0 }, fn: 0, hit: false, ft: 0, fl: 0, surf: null, idler: true }) }
      exc.tracks.push({ side, pts, vBelt: 0, vCmd: 0, fSide: 0, normal: 0, slip: 0, name: side < 0 ? '右履帶' : '左履帶' })
    }
    // 預先計算油缸長度範圍（依關節限制）
    for (const c of Object.values(exc.cyl)) if (c.base) {
      const lim = exc.joints[c.joint].lim
      const Lat = th => { const r = qrot(qaxis(V(0, 0, 1), th), c.rod); return len(sub(add(c.pin, r), c.base)) }
      if (lim) { c.Lmin = Math.min(Lat(lim[0]), Lat(lim[1])); c.Lmax = Math.max(Lat(lim[0]), Lat(lim[1])) }
    }
  }

  // ---------------- 拖車頭、板車、爬梯 ----------------
  let tire
  const truck = { wheels: [], chains: [], steer: 0, throttle: 0, brake: 0, park: true, reverse: false, speed: 0, rpm: 700, airBleed: 0 }
  {
    const T = S.truck, tG = groups(G_TRUCK, G_GROUND | G_EXC | G_CRANE | G_HEAVY | G_LOAD | G_SOIL | G_BLD)
    const trailerX = opts.trailerX ?? 0
    const Tr = makeBody({ name: '板車', vehicle: 'truck', pos: V(trailerX, 0, 0), mass: T.trailerMass, com: V(5.6, 0.85, 0), inertia: boxInertia(T.trailerMass, 6.5, 0.45, 1.4) })
    addBox(Tr, 4.25, 0.1, 1.5, V(4.25, 0.9, 0), { surf: 'deck', group: tG, color: S.surfaces.deck.color })
    addBox(Tr, 4.25, 0.18, 0.5, V(4.25, 0.62, 0), { group: tG, color: 0x22272b })
    addBox(Tr, 2.25, 0.3, 1.25, V(10.75, 1.3, 0), { surf: 'steel', group: tG, color: 0x22272b })
    addBox(Tr, 0.12, 0.35, 1.5, V(8.55, 1.25, 0), { group: tG, color: 0x22272b })
    const kingTr = V(12.5, 1.25, 0)
    const tractorX = trailerX + 12.5 - 0.35
    const Tc = makeBody({ name: '拖車頭', vehicle: 'truck', pos: V(tractorX, 0, 0), mass: T.tractorMass, com: V(2.4, 1.05, 0), inertia: boxInertia(T.tractorMass, 3, 0.9, 1.2) })
    addBox(Tc, 0.95, 0.95, 1.25, V(4.35, 2.05, 0), { group: tG, color: 0xb3261e })
    addBox(Tc, 3.3, 0.18, 0.45, V(1.6, 1.0, 0), { group: tG, color: 0x22272b })
    addBox(Tc, 0.6, 0.06, 0.9, V(0.35, 1.2, 0), { surf: 'steel', group: tG, color: 0x444b50 })
    // 牽引座：允許轉向與俯仰，鎖住側傾（第五輪盤承受側傾力矩）
    const jd = RAPIER.JointData.generic(V(0.35, 1.25, 0), kingTr, V(1, 0, 0), RAPIER.JointAxesMask.LinX | RAPIER.JointAxesMask.LinY | RAPIER.JointAxesMask.LinZ | RAPIER.JointAxesMask.AngX)
    truck.fifth = world.createImpulseJoint(jd, Tc.body, Tr.body, true)
    truck.fifth.setContactsEnabled(false)
    truck.tractor = Tc; truck.trailer = Tr; truck.chassis = Tc
    // 爬梯：兩片，以鉸鏈接在板車尾端，自由端靠在地上
    truck.ramps = []; truck.rampState = 'down'
    const rampAng = Math.asin(1.0 / 3.3)
    for (const z of [-1.195, 1.195]) {
      const q = qaxis(V(0, 0, 1), rampAng)
      const hinge = V(trailerX, 1.0, z)
      const R = makeBody({ name: '爬梯', vehicle: 'truck', pos: hinge, rot: q, mass: T.rampMass, com: V(-1.65, -0.06, 0), inertia: boxInertia(T.rampMass, 1.65, 0.06, 0.38) })
      // 前端（爬梯腳）削成 6 mm 薄唇＋斜面，像真的爬梯一樣；原本 25 mm 直角端面倒車拖到鋼板邊（也是 25 mm）會整片卡死、一步內轉速爆到 12 rad/s
      { const prof = [[0, 0], [-3.3, 0], [-3.3, -0.006], [-3.0, -0.0345], [0, -0.13]], arr = []
        for (const [x, y] of prof) arr.push(x, y, -0.38, x, y, 0.38)
        const c = world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(arr)).setDensity(0).setCollisionGroups(tG).setFriction(S.surfaces.ramp.mu), R.body)
        surfOf.set(c.handle, 'ramp'); R.shapes.push({ type: 'hullz', pts: prof, z0: 0, hz: 0.38, color: 0x4a4f52 }) }
      const rj = RAPIER.JointData.revolute(V(0, 1.0, z), V(0, 0, 0), V(0, 0, 1))
      const j = world.createImpulseJoint(rj, Tr.body, R.body, true)
      j.setLimits(-1.45, 0.7); j.setContactsEnabled(false)
      truck.ramps.push({ body: R, joint: j, ang: rampAng })
    }
    // 輪胎：每顆獨立（雙胎各算一顆）
    tire = (o) => Object.assign({ omega: 0, d: { x: 0, y: 0 }, fz: 0, defl: 0, susp: 0, fx: 0, fy: 0, slip: 0, alpha: 0, contact: false, surf: null, prevComp: 0, leak: 0, dmg: 0, burst: false, springBroken: false, springHit: 0, loadRatio: 0 }, o)
    const tractorTire = { R: 0.536, w: 0.315, pNom: 900e3, ktNom: 1.15e6, kWall: 3e4, sec: 0.25, I: 18 }
    const driveTire = { R: 0.52, w: 0.295, pNom: 850e3, ktNom: 1.0e6, kWall: 2.8e4, sec: 0.235, I: 16 }
    const trailerTire = { R: 0.39, w: 0.235, pNom: 850e3, ktNom: 0.95e6, kWall: 2.6e4, sec: 0.176, I: 8 }
    for (const z of [-1, 1]) truck.wheels.push(tire({ body: Tc, axle: '前軸', mount: V(3.9, 1.0, z * 1.03), ...tractorTire, rated: T.tireRated.tractor, ks: 3.2e5, ksBump: 4e6, travel: 0.11, c: 2.2e4, steer: true, drive: false, brakeMax: 14e3, L0: 1.0 - 0.536 + 0.095 }))
    for (const [ax, x] of [['驅動前軸', 0.68], ['驅動後軸', -0.68]]) for (const z of [-1.12, -0.78, 0.78, 1.12])
      truck.wheels.push(tire({ body: Tc, axle: ax, mount: V(x, 1.0, z), ...driveTire, rated: T.tireRated.drive, ks: 2.6e5, ksBump: 4e6, travel: 0.12, c: 1.4e4, steer: false, drive: true, brakeMax: 11e3, L0: 1.0 - 0.52 + 0.05 }))
    for (const [ax, x] of [['板車第一軸', 3.82], ['板車第二軸', 2.51], ['板車第三軸', 1.2]]) for (const z of [-0.95, -0.62, 0.62, 0.95])
      truck.wheels.push(tire({ body: Tr, axle: ax, mount: V(trailerX * 0 + x, 0.85, z), ...trailerTire, rated: T.tireRated.trailer, ks: 8e5, ksBump: 6e6, travel: 0.08, c: 2.4e4, steer: false, drive: false, brakeMax: 8e3, L0: 0.85 - 0.39 + 0.025 }))
    for (const w of truck.wheels) w.p = w.pNom
    // 每顆輪胎耐受度略有不同（製造差異、胎齡），不會全部同時爆
    truck.wheels.forEach((w, i) => { w.tol = 0.75 + 0.5 * ((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1 })
  }

  // ---------------- 吊車（50 噸級 TC-50 與 200 噸級 AT-200 共用同一套建構與物理） ----------------
  const input = { travel: 0, turn: 0, swing: 0, boom: 0, arm: 0, bucket: 0, aux: 0, throttle: 0, brake: 0, steer: 0, park: true, reverse: false, crane: { swing: 0, luff: 0, tele: 0, hoist: 0 }, craneDrive: { throttle: 0, brake: 0, steer: 0, park: true, reverse: false },
    heavy: { swing: 0, luff: 0, tele: 0, hoist: 0 }, heavyDrive: { throttle: 0, brake: 0, steer: 0, park: true, reverse: false } }
  const loads = [] // 兩台吊車共用的吊物清單
  const lG = groups(G_LOAD, G_GROUND | G_EXC | G_TRUCK | G_LOAD | G_CRANE | G_HEAVY | G_SOIL | G_BLD)
  const mkLoad = (name, p, hx, hy, hz, mass, color, slingL, surf = 'concrete') => {
    const r = makeBody({ name, vehicle: 'load', pos: V(p.x, (p.y ?? 0) + hy + 0.003, p.z), rot: qaxis(V(0, 1, 0), p.yaw || 0), mass, com: V(), inertia: boxInertia(mass, hx, hy, hz) })
    addBox(r, hx, hy, hz, V(), { surf, group: lG, color })
    r.body.setAngularDamping(0.8)
    const ix = Math.min(hx * 0.8, hx - 0.15)
    loads.push({ rec: r, name, mass, dims: [hx, hy, hz], points: [[-ix, hy, -hz * 0.7], [ix, hy, -hz * 0.7], [-ix, hy, hz * 0.7], [ix, hy, hz * 0.7]].map(a => V(...a)), slingL })
    return r
  }
  // C：規格；o：{ vehicle, names, group, base, yaw, stowed, luff0, axles, tire, ci, di }
  function buildCrane(C, o) {
    const cr = { C, vehicle: o.vehicle, ci: o.ci, di: o.di, loads, slings: [], lmiOn: true, warn: [], pads: [], L0: 4, T: 0, teleExt: 0, luffAng: 0, swingAng: 0, attached: null, stall: false, cw: 0, cwTarget: 0 }
    const N = o.names, cG = o.group, q0 = qaxis(V(0, 1, 0), o.yaw || 0), base = o.base
    const at = p => add(base, qrot(q0, p))
    const padY = C.padY ?? 1.0, bIn = C.beamIn ?? 1.3, bOut = C.beamOut ?? 2.3
    const Cr = makeBody({ name: N.Cr, vehicle: o.vehicle, pos: at(V(0, 0, 0)), rot: q0, mass: C.carrierMass, com: o.carCom, inertia: boxInertia(C.carrierMass, ...o.carI) })
    for (const [hx, hy, hz, off] of o.carBoxes) addBox(Cr, hx, hy, hz, off, { group: cG, color: o.color })
    cr.beamCols = C.pads.map(([x, z]) => ({ x, zs: Math.sign(z), c: addBox(Cr, 0.3, 0.12, Math.abs(z) / 2, V(x, padY - 0.05, z / 2), { group: cG, color: o.color }) }))
    cr.pads = C.pads.map(([x, z]) => ({ x, z, zs: Math.sign(z), o: V(x, padY, z), fn: 0, d: { x: 0, y: 0 }, hit: false }))
    cr.beam = o.stowed ? 0 : 1; cr.jack = o.stowed ? 0 : 1; cr.outrig = o.stowed ? 'stowed' : 'set'
    cr.drv = { wheels: [], chassis: Cr, steer: 0, speed: 0, rpm: 700, park: true, brake: 0, reverse: false, airBleed: 0 }
    for (const [ax, x, sk, dr] of o.axles) for (const z of [-o.track, o.track])
      cr.drv.wheels.push(tire({ body: Cr, axle: ax, mount: V(x, o.mountY, z), ...o.tire, steer: sk > 0, steerK: sk, drive: dr }))
    for (const w of cr.drv.wheels) w.p = w.pNom
    const sl = C.slew, sy = C.slewY ?? 1.6
    const Up = makeBody({ name: N.Up, vehicle: o.vehicle, pos: at(V(sl, sy, 0)), rot: q0, mass: C.upperMass, com: o.upCom, inertia: boxInertia(C.upperMass, ...o.upI) })
    for (const [hx, hy, hz, off, col] of o.upBoxes) addBox(Up, hx, hy, hz, off, { group: cG, color: col ?? o.color })
    cr.upBase = { m: C.upperMass, com: o.upCom, I: boxInertia(C.upperMass, ...o.upI) }
    const pivot = C.boomPivot, l0 = o.luff0 ?? 0.6
    const qB = qmul(q0, qaxis(V(0, 0, 1), l0)), pW = add(at(V(sl, sy, 0)), qrot(q0, pivot))
    const Bm = makeBody({ name: N.Bm, vehicle: o.vehicle, pos: pW, rot: qB, mass: C.boomMass, com: o.bmCom, inertia: boxInertia(C.boomMass, ...o.bmI) })
    for (const [hx, hy, hz, off] of o.bmBoxes) addBox(Bm, hx, hy, hz, off, { group: cG, color: o.color })
    const Tl = makeBody({ name: N.Tl, vehicle: o.vehicle, pos: pW, rot: qB, mass: C.teleMass, com: o.tlCom, inertia: boxInertia(C.teleMass, ...o.tlI) })
    for (const [hx, hy, hz, off, col] of o.tlBoxes) addBox(Tl, hx, hy, hz, off, { group: cG, color: col ?? o.color })
    cr.tlBase = { m: C.teleMass, com: o.tlCom, I: boxInertia(C.teleMass, ...o.tlI) }; cr.tlComExt = 0
    const tip0 = add(pW, qrot(qB, C.tip))
    const hG = groups(G_LOAD, G_GROUND | G_EXC | G_TRUCK | G_LOAD | G_SOIL)
    const hkTop = C.hookTop ?? 0.45, drop = o.hookDrop ?? 4.2
    const Hk = makeBody({ name: N.Hk, vehicle: o.vehicle, pos: add(tip0, V(0, -drop, 0)), mass: C.hookMass, com: V(0, -0.1, 0), inertia: boxInertia(C.hookMass, ...o.hkI) })
    addBox(Hk, ...o.hkBox, V(0, 0, 0), { group: hG, color: 0xd8a000 })
    Hk.body.setLinearDamping(o.hookDamp ?? 0.12); Hk.body.setAngularDamping(1.0) // 空氣阻力與鋼索內摩擦（大吊鉤組鋼索股數多，阻尼較大）
    cr.L0 = drop - hkTop
    // 關節：迴轉（無限位）、變幅（-2°～上限）、伸縮（0～teleMax）
    cr.jSwing = world.createImpulseJoint(RAPIER.JointData.revolute(V(sl, sy, 0), V(0, 0, 0), V(0, 1, 0)), Cr.body, Up.body, true); cr.jSwing.setContactsEnabled(false)
    cr.jLuff = world.createImpulseJoint(RAPIER.JointData.revolute(pivot, V(0, 0, 0), V(0, 0, 1)), Up.body, Bm.body, true); cr.jLuff.setLimits(-0.03, C.luffMax ?? 1.40); cr.jLuff.setContactsEnabled(false)
    cr.jTele = world.createImpulseJoint(RAPIER.JointData.prismatic(V(0, 0, 0), V(0, 0, 0), V(1, 0, 0)), Bm.body, Tl.body, true); cr.jTele.setLimits(0, C.teleMax); cr.jTele.setContactsEnabled(false)
    cr.parts = { Cr, Up, Bm, Tl, Hk }
    cr.luff = { tau: 0, force: 0, p: 0 }; cr.swing = { tau: 0 }; cr.tele = { f: 0 }
    cr.slewW = at(V(sl, 0, 0)); cr.q0 = q0
    return cr
  }

  // 50 噸級汽車吊車 TC-50（支撐腳全伸、停放作業；可收腳行駛）
  const crane = buildCrane(S.crane, {
    vehicle: 'crane', names: { Cr: '吊車底盤', Up: '吊車上車', Bm: '吊臂基節', Tl: '吊臂伸縮節', Hk: '吊鉤' },
    group: groups(G_CRANE, G_GROUND | G_EXC | G_TRUCK | G_HEAVY | G_LOAD | G_SOIL), color: 0xf2a900,
    base: opts.craneAt || V(6, 0, -14), yaw: opts.craneYaw || 0, stowed: opts.craneStowed, luff0: opts.luff0, ci: input.crane, di: input.craneDrive,
    carCom: V(0.4, 1.15, 0), carI: [6, 0.8, 1.3], carBoxes: [[6.2, 0.42, 1.25, V(0, 1.08, 0)], [0.8, 0.85, 1.25, V(5.5, 2.35, 0)]],
    // 五軸全地形吊車：前三軸轉向、後兩軸驅動（每輪彈簧依 10 輪分攤，車高與四軸時相同）
    axles: [['吊車一軸', 3.9, 1, false], ['吊車二軸', 2.45, 0.78, false], ['吊車三軸', 1.0, 0.55, false], ['吊車四軸', -1.9, 0, true], ['吊車五軸', -3.35, 0, true]], track: 1.0, mountY: 1.0,
    tire: { R: 0.56, w: 0.38, pNom: 900e3, ktNom: 1.6e6, kWall: 4e4, sec: 0.26, I: 30, ks: 0.88e6, ksBump: 6.4e6, travel: 0.1, c: 3.6e4, brakeMax: 22e3, L0: 0.40 },
    upCom: V(-1.7, 0.7, 0), upI: [2.4, 0.8, 1.3], upBoxes: [[2.0, 0.5, 1.2, V(-1.2, 0.55, 0)], [0.6, 0.6, 1.2, V(-3.2, 0.7, 0), 0x2b2d2f]],
    bmCom: V(5.4, 0, 0), bmI: [5.6, 0.4, 0.45], bmBoxes: [[5.6, 0.42, 0.45, V(5.6, 0, 0)]],
    tlCom: V(7.5, 0, 0), tlI: [4.5, 0.3, 0.32], tlBoxes: [[4.6, 0.3, 0.32, V(7.2, 0, 0)], [0.35, 0.4, 0.3, V(11.6, 0, 0), 0x2b2d2f]],
    hkI: [0.3, 0.45, 0.25], hkBox: [0.28, 0.4, 0.22], hookDrop: 4.2,
  })
  for (const L of opts.craneLoads || S.crane.loads) mkLoad(L.name, L.abs ? V(L.x, 0, L.z) : add(crane.slewW, qrot(crane.q0, V(L.x, 0, L.z))), L.hx, L.hy, L.hz, L.mass, L.color, L.sling, L.surf)
  // 挖土機也可以吊（吊點在履帶架四角）
  loads.push({ rec: exc.parts.U, name: '挖土機', mass: E.mass.under + E.mass.upper + E.mass.boom + E.mass.arm + E.mass.bucket, points: [V(-1.9, 0.75, -1.2), V(1.9, 0.75, -1.2), V(-1.9, 0.75, 1.2), V(1.9, 0.75, 1.2)], slingL: 7.5 })
  crane.mkLoad = mkLoad

  // 200 噸級全地形吊車 AT-200：6 軸 12 輪（前三軸轉向、後三軸驅動），六節伸縮主臂，可加減配重
  const heavy = buildCrane(S.heavy, {
    vehicle: 'heavy', names: { Cr: '重吊底盤', Up: '重吊上車', Bm: '重吊基節', Tl: '重吊伸縮節', Hk: '重吊吊鉤' },
    group: groups(G_HEAVY, G_GROUND | G_EXC | G_TRUCK | G_CRANE | G_LOAD | G_SOIL), color: 0xc8141e,
    base: opts.heavyAt || V(22, 0, 26), yaw: opts.heavyYaw || 0, stowed: opts.heavyStowed, luff0: opts.heavyLuff0 ?? 0.75, ci: input.heavy, di: input.heavyDrive,
    carCom: V(0.6, 1.2, 0), carI: [8, 1.6, 3.0], carBoxes: [[7.9, 0.45, 1.45, V(0.7, 1.15, 0)], [0.85, 0.9, 1.4, V(7.75, 2.5, 0)]],
    axles: [['重吊一軸', 6.1, 1, false], ['重吊二軸', 4.5, 0.82, false], ['重吊三軸', 1.1, 0.35, false], ['重吊四軸', -0.5, 0, true], ['重吊五軸', -3.0, 0, true], ['重吊六軸', -4.6, 0, true]], track: 1.1, mountY: 1.12,
    tire: { R: 0.68, w: 0.52, pNom: 900e3, ktNom: 3.0e6, kWall: 8e4, sec: 0.32, I: 60, ks: 1.7e6, ksBump: 12e6, travel: 0.12, c: 7e4, brakeMax: 45e3, L0: 0.40, cs: 25000 },
    upCom: V(-1.2, 0.8, 0), upI: [3.2, 1.0, 1.5], upBoxes: [[2.6, 0.55, 1.45, V(-1.4, 0.6, 0)], [0.9, 0.7, 1.45, V(-4.6, 0.95, 0), 0x2b2d2f]],
    bmCom: V(6.8, 0, 0), bmI: [7.0, 0.6, 0.6], bmBoxes: [[6.9, 0.62, 0.6, V(6.9, 0, 0)]],
    tlCom: V(S.heavy.teleCom, 0, 0), tlI: [6.5, 0.45, 0.45], tlBoxes: [[6.0, 0.45, 0.45, V(7.6, 0, 0)], [0.5, 0.55, 0.45, V(13.4, 0, 0), 0x2b2d2f]],
    hkI: [0.45, 0.6, 0.35], hkBox: [0.45, 0.6, 0.35], hookDrop: 6.0, hookDamp: 0.4,
  })
  for (const L of opts.heavyLoads || S.heavy.loads) mkLoad(L.name, L.abs ? V(L.x, 0, L.z) : add(heavy.slewW, qrot(heavy.q0, V(L.x, 0, L.z))), L.hx, L.hy, L.hz, L.mass, L.color, L.sling, L.surf)
  heavy.mkLoad = mkLoad
  { const cw0 = opts.heavyCw ?? (opts.heavyStowed ? 0 : S.heavy.cwMax); heavy.cw = heavy.cwTarget = cw0; if (cw0) setMassRaw(heavy.parts.Up, heavy.upBase, cw0, S.heavy.cwCom) }
  const cranes = [crane, heavy]

  // ---------------- 土堆（高度場，可挖、可倒） ----------------
  const soil = (() => {
    const SO = S.soil, nx = SO.nx, nz = SO.nz, cs = SO.cell, x0 = SO.cx - nx * cs / 2, z0 = SO.cz - nz * cs / 2
    const h = new Float32Array((nx + 1) * (nz + 1)), id = (ix, iz) => ix * (nz + 1) + iz
    for (let ix = 0; ix <= nx; ix++) for (let iz = 0; iz <= nz; iz++) {
      const x = x0 + ix * cs, z = z0 + iz * cs; let v = 0
      for (const m of SO.mounds) { const q = Math.max(0, 1 - ((x - m.x) ** 2 + (z - m.z) ** 2) / (m.r * m.r)); v = Math.max(v, m.h * q * q * (3 - 2 * q)) }
      if (ix === 0 || iz === 0 || ix === nx || iz === nz) v = 0
      h[id(ix, iz)] = v < 0.02 ? 0 : v
    }
    // 不用 Rapier 高度場（射線在格點上會漏接），履帶、輪胎、支撐腳的射線直接對高度函數求交點
    let version = 0, dirty = true, timer = 0
    function rebuild() { dirty = false; version++ }
    function heightAt(x, z) {
      const fx = (x - x0) / cs, fz = (z - z0) / cs
      if (fx < 0 || fz < 0 || fx >= nx || fz >= nz) return null
      const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz
      return SO.base + h[id(ix, iz)] * (1 - tx) * (1 - tz) + h[id(ix + 1, iz)] * tx * (1 - tz) + h[id(ix, iz + 1)] * (1 - tx) * tz + h[id(ix + 1, iz + 1)] * tx * tz
    }
    // 在 (x,z) 加入或挖掉 dV 立方公尺，分散到附近 3×3 個格點；回傳實際移動的體積
    function addAt(x, z, dV) {
      const fx = Math.round((x - x0) / cs), fz = Math.round((z - z0) / cs)
      if (fx < 1 || fz < 1 || fx >= nx || fz >= nz) return 0
      const W = [[1, 2, 1], [2, 4, 2], [1, 2, 1]], A = cs * cs
      let moved = 0
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const ix = fx + a, iz = fz + b; if (ix < 1 || iz < 1 || ix >= nx || iz >= nz) continue
        let dh = dV * W[a + 1][b + 1] / 16 / A
        if (dh < 0) dh = Math.max(dh, -h[id(ix, iz)])
        h[id(ix, iz)] += dh; moved += dh * A
      }
      if (moved) dirty = true
      return moved
    }
    // 安息角：坡太陡的鬆土會往下滑
    function relax(iters = 2) {
      const lim = Math.tan(SO.repose * Math.PI / 180) * cs
      for (let it = 0; it < iters; it++) for (let ix = 1; ix < nx; ix++) for (let iz = 1; iz < nz; iz++) {
        const i = id(ix, iz)
        for (const j of [id(ix + 1, iz), id(ix, iz + 1)]) {
          const d = h[i] - h[j]; if (Math.abs(d) <= lim) continue
          const m = (Math.abs(d) - lim) / 4 * Math.sign(d)
          if ((j >= id(nx, 0)) || (j % (nz + 1)) === nz) continue
          h[i] -= m; h[j] += m; dirty = true
        }
      }
    }
    function ray(o, d, maxT) {
      const f = t => { const y = heightAt(o.x + d.x * t, o.z + d.z * t); return y == null ? null : o.y + d.y * t - y }
      let f0 = f(0)
      const inX = q => q.x >= x0 && q.x <= x0 + nx * cs && q.z >= z0 && q.z <= z0 + nz * cs
      if (!inX(o) && !inX(add(o, scl(d, maxT)))) return null
      let ta = 0, tb = -1
      if (f0 != null && f0 <= 0) tb = 0
      // 每 5 cm 往下找一次，最後一定要檢查 maxT 本身：土面只比硬地高 5 mm 時，原本會跳過土面打到下面的砂石，履帶每一步在兩個高度間換來換去
      else for (let t = Math.min(0.05, maxT); ; t = Math.min(t + 0.05, maxT)) { const v = f(t); if (v != null && v <= 0) { tb = t; break } ta = t; if (t >= maxT) break }
      if (tb < 0) return null
      if (tb > 0) for (let k = 0; k < 6; k++) { const m = (ta + tb) / 2, v = f(m); if (v != null && v <= 0) tb = m; else ta = m }
      const p = add(o, scl(d, tb)), e = 0.15
      const hx = (heightAt(p.x + e, p.z) ?? p.y) - (heightAt(p.x - e, p.z) ?? p.y), hz = (heightAt(p.x, p.z + e) ?? p.y) - (heightAt(p.x, p.z - e) ?? p.y)
      return { toi: tb, normal: norm(V(-hx / (2 * e), 1, -hz / (2 * e))), collider: null, body: ground.body, surf: 'dirt' }
    }
    function volume() { let v = 0; for (const x of h) v += x; return v * cs * cs }
    function update(dt) { timer -= dt; if (dirty && timer <= 0) { relax(2); rebuild(); timer = 0.2 } }
    rebuild()
    return { h, nx, nz, cs, x0, z0, heightAt, addAt, relax, volume, update, rebuild, ray, get version() { return version } }
  })()

  // ---------------- 挖斗裝土、倒土 ----------------
  const dig = { V: 0, mass: 0, onDeck: 0, deckSoil: [], spilled: 0, cut: 0, force: 0, massShown: 0 }
  const BK = { tip: V(1.08, -1.12, 0), tooth: norm(V(-0.15, -0.32, 0)), open: norm(V(-0.59, -0.81, 0)), com: V(0.62, -0.5, 0),
    pts: [V(1.08, -1.12, 0), V(1.22, -0.8, 0), V(1.0, -0.25, 0)] }
  function setMass(rec, base, baseCom, baseI, extra, extraCom) {
    const m = base + extra, c = scl(add(scl(baseCom, base), scl(extraCom, extra)), 1 / m), k = m / base
    rec.mass = m; rec.com = c; rec.inertia = scl(baseI, k)
    rec.body.setAdditionalMassProperties(m, c, rec.inertia, QI, true)
  }
  const kBase = { m: E.mass.bucket, com: V(0.55, -0.45, 0), I: boxInertia(E.mass.bucket, 0.6, 0.6, 0.55) }
  // 快速接頭換工具：換掉挖斗剛體的碰撞形狀、質量、重心（工具規格在 demolish.js 的 TOOLS）
  const BK0 = { pts: BK.pts.slice() }
  function setTool(key) {
    const T = TOOLS[key]; if (!T || key === exc.tool) return false
    if (dig.V > 0.01 && key !== 'bucket') return false // 斗內還有土
    const rec = exc.parts.K
    // 換工具瞬間質量改變：把三支油缸控制器已經建好的扭力，照工具重量對各銷軸的力矩差一起修正（否則輕工具換上時手臂會被舊的扭力甩上去）
    const gTq = () => { const W = V(0, -S.g * rec.mass, 0), cp = rec.body.worldCom(); return Object.values(exc.cyl).map(c => { const pb = c.parent.body, pin = toWorld(pb, c.pin), ax = dirWorld(pb, V(0, 0, 1)); return dot(cross(sub(cp, pin), W), ax) }) }
    const tq0 = gTq()
    for (const c of exc.toolCols) { surfOf.delete(c.handle); world.removeCollider(c, true) }
    exc.toolCols = []; rec.shapes = []
    if (key === 'bucket') exc.toolCols.push(addHull(rec, [[-0.12, 0.2], [0.5, 0.25], [1.0, -0.2], [1.2, -0.8], [1.05, -1.12], [0.3, -0.75], [-0.15, -0.2]], 0.55, { surf: 'steel', group: exc.toolGroup, color: 0x3d3b38 }))
    else for (const h of T.hulls) exc.toolCols.push(addHull(rec, h.pts, h.hz, { surf: 'steel', group: exc.toolGroup, color: 0x3d3b38 }))
    if (key === 'bucket') { kBase.m = E.mass.bucket; kBase.com = V(0.55, -0.45, 0); kBase.I = boxInertia(E.mass.bucket, 0.6, 0.6, 0.55) }
    else { kBase.m = T.mass; kBase.com = T.com; kBase.I = boxInertia(T.mass, ...T.box) }
    BK.pts = key === 'bucket' ? BK0.pts.slice() : T.soilPts
    setMass(rec, kBase.m, kBase.com, kBase.I, dig.mass, BK.com)
    const tq1 = gTq(); Object.values(exc.cyl).forEach((c, i) => { c.tau -= tq1[i] - tq0[i] })
    exc.tool = key
    return true
  }
  const trBase = { m: S.truck.trailerMass, com: V(5.6, 0.85, 0), I: boxInertia(S.truck.trailerMass, 6.5, 0.45, 1.4) }
  function digStep(dt) {
    const K = exc.parts.K.body, SO = S.soil
    const vMax = S.bucketCap
    let fTot = 0, cut = 0
    // 顯式阻尼要守 c·dt/m < 1：所有接觸點的阻尼合計不超過 0.5·m/dt，否則挖斗在土裡每步正負跳
    const cCap = 0.5 * (kBase.m + dig.mass) / dt / (BK.pts.length * 3)
    // 斗底、斗背、刃口接觸土堆：支撐力＋切削阻力（與入土深度成正比）
    for (const pl of BK.pts) for (const z of [-0.45, 0, 0.45]) {
      const p = toWorld(K, V(pl.x, pl.y, z)), sy = soil.heightAt(p.x, p.z)
      if (sy == null) continue
      const d = sy - p.y; if (d <= 0) continue
      const v = velAt(K, p), c = Math.min(1.2e4, cCap, 1.2e5 * d), kN = Math.min(6e3, 1e5 * d) // 鬆土承載力有上限：壓太大會陷進去
      const f = add(V(0, kN, 0), scl(v, -c)); forceAt(K, f, p); fTot += len(f)
    }
    dig.force = fTot
    const tip = toWorld(K, BK.tip), sy = soil.heightAt(tip.x, tip.z), toothW = dirWorld(K, BK.tooth), openW = dirWorld(K, BK.open)
    const vT = velAt(K, tip), vCut = dot(vT, toothW)
    const depth = sy == null ? 0 : sy - tip.y
    // 刃口往前切：切下的土進斗（寬 1.0 m × 入土深度 × 切削距離）
    if (exc.tool === 'bucket' && depth > 0.02 && vCut > 0.03 && dig.V < vMax * 1.1) {
      let want = Math.min(vMax * 1.1 - dig.V, 1.0 * Math.min(depth, 0.5) * vCut * dt)
      let got = 0
      for (const z of [-0.35, 0, 0.35]) { const q = toWorld(K, V(BK.tip.x, BK.tip.y, z)); got -= soil.addAt(q.x, q.z, -want / 3) }
      dig.V += got; cut = got / dt
    }
    dig.cut = cut
    // 斗口朝下就倒土：能裝的量隨斗口角度變少，多出來的從刃口落下
    const cap = vMax * clamp((openW.y + 0.35) / 0.85, 0, 1)
    if (dig.V > cap && depth <= 0.02) {
      const dV = Math.min(dig.V - cap, 1.2 * dt); dig.V -= dV
      const hit = castDown(tip, V(0, -1, 0), 12, G_GROUND | G_TRUCK | G_SOIL)
      if (hit && hit.body === truck.trailer.body) {
        const lp = qrot(qconj(truck.trailer.body.rotation()), sub(add(tip, V(0, -hit.toi, 0)), truck.trailer.body.translation()))
        let pile = dig.deckSoil.find(q => Math.hypot(q.x - lp.x, q.z - lp.z) < 0.9)
        if (!pile) { pile = { x: lp.x, z: lp.z, V: 0 }; dig.deckSoil.push(pile) }
        pile.V += dV; dig.onDeck += dV
      } else if (hit) { const p = add(tip, V(0, -hit.toi, 0)); if (!soil.addAt(p.x, p.z, dV)) dig.spilled += dV }
    }
    // 質量跟著變：斗內土重加到挖斗、甲板上的土加到板車（重心跟著移動）
    dig.mass = dig.V * SO.density
    if (Math.abs(dig.mass - (exc.parts.K.mass - kBase.m)) > 10) setMass(exc.parts.K, kBase.m, kBase.com, kBase.I, dig.mass, BK.com)
    const deckM = dig.onDeck * SO.density
    if (Math.abs(deckM - dig.massShown) > 20) {
      let cx = 0, cz = 0; for (const q of dig.deckSoil) { cx += q.x * q.V; cz += q.z * q.V }
      const vs = dig.onDeck || 1, hh = Math.min(1.2, Math.sqrt(dig.onDeck) * 0.5)
      setMass(truck.trailer, trBase.m, trBase.com, trBase.I, deckM, V(cx / vs, 1.0 + hh / 3, cz / vs)); dig.massShown = deckM
    }
    soil.update(dt)
  }

  // ---------------- 拖車超載損壞：爆胎、彈簧斷、車架變形 ----------------
  const damage = { log: [], frame: 0, frameBent: false, payload: 0, ratio: 0, t: 0 }
  function dmgEvent(msg) { damage.log.push({ t: time, msg }); if (damage.log.length > 30) damage.log.shift() }
  function payloadOnDeck() {
    const Tr = truck.trailer.body, q = qconj(Tr.rotation()), p0 = Tr.translation(), v0 = Tr.linvel()
    let m = dig.onDeck * S.soil.density
    for (const L of loads) {
      if (cranes.some(c => c.attached === L)) continue
      const b = L.rec.body, lp = qrot(q, sub(b.translation(), p0)), dv = len(sub(b.linvel(), v0))
      if (lp.x > -0.2 && lp.x < 8.8 && Math.abs(lp.z) < 1.8 && lp.y > 0.7 && lp.y < 4 && dv < 0.8) m += L.mass
    }
    return m
  }
  function damageStep(dt) {
    damage.t -= dt
    if (damage.t <= 0) { damage.t = 0.1; damage.payload = payloadOnDeck(); damage.ratio = damage.payload / S.truck.ratedPayload }
    const v = Math.abs(truck.speed || 0)
    if (!damage.frameBent && damage.ratio > 1.3) {
      damage.frame += dt * (damage.ratio - 1.3) * (0.03 + v / 40)
      if (damage.frame >= 1) { damage.frameBent = true; dmgEvent('板車車架嚴重超載變形（中段下彎），之後限速 20 km/h') }
    }
  }
  // ---------------- 每一步的物理 ----------------
  const ray = new RAPIER.Ray(V(), V())
  function castDown(origin, dir, maxLen, filter, exclude) {
    ray.origin = origin; ray.dir = dir
    const hit = world.castRayAndGetNormal(ray, maxLen, true, undefined, groups(0xffff, filter), undefined, exclude)
    const sh = (filter & G_SOIL) && soil ? soil.ray(origin, dir, hit ? hit.timeOfImpact : maxLen) : null
    if (sh) return sh
    if (!hit) return null
    const c = hit.collider
    return { toi: hit.timeOfImpact, normal: hit.normal, collider: c, body: c.parent(), surf: surfOf.get(c.handle) || 'asphalt' }
  }
  const forceAt = (b, f, p) => b.addForceAtPoint(f, p, true)

  function subtreeInertia(list, pin, axis) {
    let I = 0
    for (const rec of list) {
      const b = rec.body, q = b.rotation(), aL = qrot(qconj(q), axis), c = b.worldCom()
      I += rec.inertia.x * aL.x * aL.x + rec.inertia.y * aL.y * aL.y + rec.inertia.z * aL.z * aL.z
      const r = sub(c, pin), rp = sub(r, scl(axis, dot(r, axis)))
      I += rec.mass * dot(rp, rp)
    }
    return I
  }
  const relAngle = (pb, cb) => { const q = qmul(qconj(pb.rotation()), cb.rotation()); return 2 * Math.atan2(q.z, q.w) }
  const TRACK_HARD = +(globalThis.TRACK_HARD ?? 3)
  let trackRubble = null
  const EXC_DTAU = +(globalThis.EXC_DTAU || 0.03)
const BETA = 0.35

  function hydraulics(dt) {
    const P = exc.parts, cyl = exc.cyl
    const subtree = { boom: [P.B, P.A, P.K], arm: [P.A, P.K], bucket: [P.K] }
    // 流量分配：泵流量與引擎功率上限
    const dem = { boom: Math.abs(input.boom) * cyl.boom.qmax, arm: Math.abs(input.arm) * cyl.arm.qmax, bucket: Math.abs(input.bucket) * cyl.bucket.qmax, swing: Math.abs(input.swing) * E.pumpFlow / 2 }
    const travelQ = (Math.abs(exc.tracks[0].vCmd) + Math.abs(exc.tracks[1].vCmd)) / E.travelSpeedMax * E.pumpFlow / 2
    const total = dem.boom + dem.arm + dem.bucket + dem.swing + travelQ
    let share = total > E.pumpFlow ? E.pumpFlow / total : 1
    const powerUsed = Object.values(cyl).reduce((s, c) => s + Math.abs(c.p * c.q), 0) + Math.abs(exc.swing.p * exc.swing.q)
    if (powerUsed > E.pumpPowerW) share *= E.pumpPowerW / powerUsed
    exc.flowShare = share; exc.pumpFlow = Math.min(total, E.pumpFlow) * share / (total > E.pumpFlow ? E.pumpFlow / total : 1); exc.hydPower = powerUsed
    for (const [k, c] of Object.entries(cyl)) {
      const u = clamp(input[k], -1, 1), pb = c.parent.body, cb = c.child.body
      const axis = dirWorld(pb, V(0, 0, 1)), pin = toWorld(pb, c.pin)
      c.ang = relAngle(pb, cb)
      let dLdth, dir, basePt, rodPt
      if (c.base) {
        basePt = toWorld(pb, c.base); rodPt = toWorld(cb, c.rod)
        const L = sub(rodPt, basePt); c.L = len(L); dir = norm(L)
        dLdth = dot(dir, cross(axis, sub(rodPt, pin)))
      } else { dLdth = c.lever; c.L = 0 }
      // 指令：u>0 伸出，伸出用活塞面積、縮回用環形面積
      const area = u >= 0 ? c.ap : c.ar
      c.q = u * c.qmax * share
      const vCmd = c.q / area
      const omegaCmd = Math.abs(dLdth) > 1e-3 ? vCmd / dLdth : 0
      const omegaRel = dot(sub(cb.angvel(), pb.angvel()), axis)
      const I = subtreeInertia(subtree[k], pin, axis)
      // 溢流閥：力量上限 = 壓力 × 面積
      const fMax = E.reliefPa * c.ap, fMin = -E.reliefPa * c.ar
      const tLo = Math.min(fMax * dLdth, fMin * dLdth), tHi = Math.max(fMax * dLdth, fMin * dLdth)
      // 反作用力也推動上車與整台機器（等效慣量比子樹小），所以限制每步建壓速度，避免每步正負跳動
      const dMax = EXC_DTAU * Math.max(-tLo, tHi)
      c.tau += clamp(BETA * I * (omegaCmd - omegaRel) / dt, -dMax, dMax)
      c.tau = clamp(c.tau, tLo, tHi)
      // 油缸到底（關節限位）且沒有操作時，洩掉頂住限位的多餘壓力
      const lj = exc.joints[c.joint].lim
      if (Math.abs(u) < 0.02 && lj) { const atMin = c.ang <= lj[0] + 0.01, atMax = c.ang >= lj[1] - 0.01; if ((atMin && c.tau < 0) || (atMax && c.tau > 0)) c.tau *= 0.97 }
      c.dLdth = dLdth; c.force = Math.abs(dLdth) > 1e-4 ? c.tau / dLdth : 0
      c.p = c.force >= 0 ? c.force / c.ap : -c.force / c.ar
      c.u = u; c.vRod = omegaRel * dLdth
      if (c.base) { const f = scl(dir, c.force); forceAt(cb, f, rodPt); forceAt(pb, scl(f, -1), basePt) }
      else { const t = scl(axis, c.tau); cb.addTorque(t, true); pb.addTorque(scl(t, -1), true) }
    }
    // 迴旋馬達與迴旋煞車
    {
      const U = P.U.body, Sb = P.S.body, axis = dirWorld(U, V(0, 1, 0)), u = clamp(input.swing, -1, 1)
      const omegaCmd = u * E.swingSpeedMax * share, omegaRel = dot(sub(Sb.angvel(), U.angvel()), axis)
      const I = subtreeInertia([P.S, P.B, P.A, P.K], Sb.translation(), axis)
      const sw = exc.swing
      sw.tau += BETA * I * (omegaCmd - omegaRel) / dt
      const lim = Math.abs(u) > 0.02 ? E.swingTorqueMax : E.swingBrakeTorque
      sw.tau = clamp(sw.tau, -lim, lim)
      sw.q = Math.abs(u) * E.pumpFlow / 2 * share; sw.p = Math.abs(sw.tau) / E.swingTorqueMax * E.reliefPa * 0.8; sw.omega = omegaRel
      const t = scl(axis, sw.tau); Sb.addTorque(t, true); U.addTorque(scl(t, -1), true)
    }
  }

  function tracks(dt) {
    const U = exc.parts.U.body, up = dirWorld(U, V(0, 1, 0)), fwd = dirWorld(U, V(1, 0, 0))
    const cmdL = clamp(input.travel - input.turn, -1, 1), cmdR = clamp(input.travel + input.turn, -1, 1)
    for (const tr of exc.tracks) {
      const cmd = tr.side > 0 ? cmdL : cmdR
      tr.vCmd = cmd * E.travelSpeedMax * Math.min(1, exc.flowShare ?? 1)
      tr.vBelt += clamp(tr.vCmd - tr.vBelt, -E.travelAccel * dt, E.travelAccel * dt)
      let fSide = 0, nSide = 0, slipSum = 0, n = 0
      const contacts = []
      for (const c of tr.pts) {
        const o = toWorld(U, c.o), down = dirWorld(U, c.dir)
        const h = castDown(o, down, c.rest + 0.3, G_GROUND | G_TRUCK | G_SOIL | G_BLD)
        c.hit = false
        if (!h || h.toi > c.rest) { c.d.x = c.d.y = 0; c.fn = 0; c.ft = c.fl = 0; continue }
        const pen = c.rest - h.toi, p = add(o, scl(down, h.toi)), nrm = h.normal
        // 拆除碎塊：履帶壓上去當成地面（碎塊很輕，把履帶的硬彈簧反作用力加給它會違反 ωdt<1），改成被履帶慢慢壓碎
        const rub = h.collider && trackRubble ? trackRubble(h.collider) : null
        const other = !rub && h.body && !h.body.isFixed() ? h.body : null
        const vRel = sub(velAt(U, p), velAt(other, p))
        const vn = dot(vRel, nrm)
        // 履帶板與鋼板接觸：超過 15 mm（橡膠墊／履帶板彈性）後剛度提高 4 倍，模擬鋼對鋼硬接觸（再硬會超過 120 Hz 的穩定極限 ωdt<1，車身被撐起只剩後端著地時會每步跳）
        const fn = Math.max(0, E.contactK * pen + TRACK_HARD * E.contactK * Math.max(0, pen - 0.015) - E.contactC * vn)
        let t = sub(fwd, scl(nrm, dot(fwd, nrm))); t = norm(t); const l = cross(nrm, t)
        const st = dot(vRel, t) - tr.vBelt, sl = dot(vRel, l)
        c.d.x += st * dt; c.d.y += sl * dt
        let fx = -E.tangK * c.d.x - E.tangC * st, fy = -E.tangK * c.d.y - E.tangC * sl
        const mu = S.surfaces[h.surf].mu, fmax = mu * fn, ft = Math.hypot(fx, fy)
        if (ft > fmax && ft > 0) { const k = fmax / ft; fx *= k; fy *= k; c.d.x = -(fx + E.tangC * st) / E.tangK; c.d.y = -(fy + E.tangC * sl) / E.tangK }
        c.hit = true; c.fn = fn; c.surf = h.surf; c.p = p; c.pen = pen
        if (rub) rub.crush(fn, dt)
        contacts.push({ c, p, nrm, t, l, fn, fx, fy, other, st })
        fSide += fx; nSide += fn; slipSum += Math.abs(st); n++
      }
      // 行走馬達扭力上限 / 停車煞車上限
      const parked = Math.abs(tr.vCmd) < 0.01 && Math.abs(tr.vBelt) < 0.02
      const lim = parked ? E.parkBrakePerSide : E.tractiveMaxPerSide
      let scale = 1
      if (Math.abs(fSide) > lim) scale = lim / Math.abs(fSide)
      tr.fSide = 0
      for (const k of contacts) {
        const fx = k.fx * scale
        if (scale < 1) { k.c.d.x = -(fx + E.tangC * k.st) / E.tangK; if (!parked) tr.vBelt += (k.st * (1 - scale)) * 0.02 }
        const F = add(add(scl(k.nrm, k.fn), scl(k.t, fx)), scl(k.l, k.fy))
        forceAt(U, F, k.p); if (k.other) forceAt(k.other, scl(F, -1), k.p)
        k.c.ft = fx; k.c.fl = k.fy; tr.fSide += fx
      }
      tr.normal = nSide; tr.slip = n ? slipSum / n : 0; tr.torque = tr.fSide * 0.36; tr.tension = 45e3 + Math.abs(tr.fSide)
      tr.vGround = dot(U.linvel(), fwd)
    }
  }

  function wheels(dt, veh = truck, inp = input, P = S.truck) {
    const Tc = veh.chassis.body
    // 轉向、油門、煞車
    const steerTarget = clamp(inp.steer, -1, 1) * (P.steerMax ?? 0.6)
    veh.steer += clamp(steerTarget - veh.steer, -0.6 * dt, 0.6 * dt)
    const fwdT = dirWorld(Tc, V(1, 0, 0)), vT = dot(Tc.linvel(), fwdT)
    veh.speed = vT
    if (inp.reverse !== veh.reverse && Math.abs(vT) < 0.3) veh.reverse = inp.reverse
    const wasBraking = veh.brake > 0.05 || veh.park
    veh.park = inp.park; veh.brake = clamp(inp.brake, 0, 1)
    if (wasBraking && !(veh.brake > 0.05 || veh.park)) veh.airBleed = 1
    veh.airBleed = Math.max(0, veh.airBleed - dt * 2)
    const thr = veh.park ? 0 : clamp(inp.throttle, 0, 1)
    const nDrive = veh.wheels.filter(w => w.drive).length
    const vWheel = veh.wheels.filter(w => w.drive).reduce((s, w) => s + Math.abs(w.omega) * w.R, 0) / nDrive
    const vLim = veh === truck && damage.frameBent ? 5.6 : (P.vMax ?? 25)
    const vEng = Math.max(Math.abs(vT), vWheel, 0.8), governor = vEng > vLim ? Math.max(0, 1 - (vEng - vLim) / 2) : 1
    const fAvail = thr * governor * Math.min(P.tractiveMax, P.enginePowerW / vEng) * (veh.reverse ? -0.5 : 1)
    veh.rpm = 650 + Math.min(1, thr * 0.5 + Math.abs(vT) % 3.2 / 3.2 * 0.6) * 1300
    const SUB = 4, h = dt / SUB
    for (const w of veh.wheels) {
      const b = w.body.body, up = dirWorld(b, V(0, 1, 0)), down = scl(up, -1)
      const m = toWorld(b, w.mount)
      const hit = castDown(m, down, w.L0 + w.R + 0.05, G_GROUND | G_EXC | G_SOIL)
      w.p = Math.max(0, w.p - w.leak * dt)
      const kt = w.ktNom * (w.p / w.pNom) + w.kWall
      const heading0 = dirWorld(b, V(1, 0, 0)), steerAng = w.steer ? veh.steer * (w.steerK ?? 1) : 0
      const heading = steerAng ? qrot(qaxis(up, steerAng), heading0) : heading0
      w.steerAng = steerAng
      if (!hit || hit.toi > w.L0 + w.R) {
        w.contact = false; w.fz = 0; w.defl = 0; w.susp = 0; w.fx = w.fy = 0; w.d.x = w.d.y = 0
        w.center = add(m, scl(down, w.L0)); w.omega *= 0.995; w.surf = null; w.prevComp = 0
        continue
      }
      const comp = w.L0 + w.R - hit.toi
      const compRate = (comp - w.prevComp) / dt; w.prevComp = comp
      // 懸吊彈簧與輪胎串聯；超過行程撞到緩衝塊
      const inv = 1 / w.ks + 1 / kt
      let F = comp / inv
      if (F / w.ks > w.travel) { const xb = w.travel * w.ks * inv; F = w.travel * w.ks + (comp - xb) / (1 / w.ksBump + 1 / kt) }
      // 胎壁壓到底（爆胎）時輪圈接觸
      let defl = F / kt
      const rimLimit = w.sec * 0.85
      if (defl > rimLimit) { const extra = comp - (F / w.ks) - rimLimit; defl = rimLimit; F = Math.max(F, kt * rimLimit + Math.max(0, extra) * 8e6) }
      const suspRate = compRate * (kt / (w.ks + kt))
      F = Math.max(0, F + w.c * suspRate)
      w.fz = F; w.defl = Math.min(rimLimit, F / kt); w.susp = Math.min(F / w.ks, w.travel + 0.02)
      if (w.rated) {
        const rr = F / (w.rated * 9.81), vv = Math.abs(dot(velAt(b, m), heading))
        w.loadRatio += (rr - w.loadRatio) * Math.min(1, dt / 0.5)
        if (!w.burst) {
          if (w.loadRatio > 1.05) w.dmg += dt * 0.15 * (w.tol ?? 1) * (w.loadRatio - 1.05) ** 1.5 * (0.1 + vv / 8)
          if (rr > 4 && w.loadRatio > 1.1 && vv > 2) w.dmg += dt * 3 * (rr - 4) // 超載時再受衝擊（過減速丘、坑洞）
          if (w.dmg >= 1) { w.dmg = 1; w.burst = true; w.p = 0; w.leak = 0; dmgEvent(`爆胎：${w.axle}${w.mount.z > 0 ? '左' : '右'}${Math.abs(w.mount.z) > 0.9 ? '外' : '內'}（長時間超載 ${(w.loadRatio * 100).toFixed(0)}%）`) }
        }
        if (!w.springBroken && F / w.ks >= w.travel && rr > 3.2 && vv > 2) { w.springHit += dt; if (w.springHit > 0.04) { w.springBroken = true; w.ks *= 0.3; dmgEvent(`鋼板彈簧斷裂：${w.axle}（衝擊荷重 ${(rr * w.rated / 1000).toFixed(1)} t）`) } }
      }
      const p = add(m, scl(down, hit.toi)), nrm = hit.normal
      w.center = add(p, scl(nrm, w.R - w.defl)); w.contactPt = p
      const other = hit.body && !hit.body.isFixed() ? hit.body : null
      const vc = sub(velAt(b, p), velAt(other, p))
      let t = norm(sub(heading, scl(nrm, dot(heading, nrm)))); const l = cross(nrm, t)
      const vx = dot(vc, t), vy = dot(vc, l)
      const surf = S.surfaces[hit.surf], mu = surf.mu * (w.p < 0.2 * w.pNom ? 0.8 : 1)
      const Reff = w.R - w.defl / 3
      const crr = surf.crr * (1 + 1.5 * Math.max(0, 1 - w.p / w.pNom))
      const Cx = 2.5e5, Cy = 1.8e5, relax = 0.45
      let fxSum = 0, fySum = 0
      for (let s = 0; s < SUB; s++) {
        const sx = vx - w.omega * Reff, sy = vy
        w.d.x += sx * h; w.d.y += sy * h
        const roll = Math.abs(w.omega * Reff) + Math.abs(vx) * 0.5
        w.d.x -= w.d.x * Math.min(1, roll * h / relax); w.d.y -= w.d.y * Math.min(1, roll * h / relax)
        const cs = w.cs ?? 1500; let fx = -Cx * w.d.x - cs * sx, fy = -Cy * w.d.y - cs * sy
        const fmax = mu * F, ft = Math.hypot(fx, fy)
        if (ft > fmax && ft > 0) { const k = fmax / ft; fx *= k; fy *= k; w.d.x = -fx / Cx; w.d.y = -fy / Cy }
        // 輪胎轉動：驅動扭力、煞車、滾動阻力、地面反力
        const tDrive = w.drive ? fAvail * w.R / nDrive : 0
        const tBrake = (veh.park ? w.brakeMax * 1.2 : veh.brake * w.brakeMax)
        let dom = (tDrive - fx * Reff - Math.sign(w.omega) * crr * F * Reff) / w.I * h
        const om1 = w.omega + dom, bStep = tBrake / w.I * h
        w.omega = Math.abs(om1) <= bStep ? 0 : om1 - Math.sign(om1) * bStep
        fxSum += fx; fySum += fy
      }
      fxSum /= SUB; fySum /= SUB
      w.fx = fxSum; w.fy = fySum; w.slip = vx !== 0 || w.omega !== 0 ? (w.omega * Reff - vx) / Math.max(0.5, Math.abs(vx)) : 0
      w.alpha = Math.atan2(vy, Math.max(0.5, Math.abs(vx))); w.contact = true; w.surf = hit.surf
      w.patch = 2 * Math.sqrt(Math.max(0, 2 * w.R * w.defl - w.defl * w.defl)); w.kt = kt
      const Fv = add(add(scl(nrm, F), scl(t, fxSum)), scl(l, fySum))
      forceAt(b, Fv, p); if (other) forceAt(other, scl(Fv, -1), p)
    }
  }

  function chains() {
    for (const ch of truck.chains) {
      const a = toWorld(ch.a.body, ch.pa), b = toWorld(ch.b.body, ch.pb), d = sub(b, a), L = len(d)
      const stretch = L - ch.L0, v = dot(sub(velAt(ch.b.body, b), velAt(ch.a.body, a)), norm(d))
      ch.T = stretch > 0 ? Math.max(0, ch.k * stretch + 2e4 * v) : 0
      ch.L = L
      if (ch.T > 0) { const f = scl(norm(d), ch.T); forceAt(ch.a.body, f, a); forceAt(ch.b.body, scl(f, -1), b) }
    }
  }
  function tieDown(on) {
    truck.chains = []
    if (!on) return false
    const U = exc.parts.U, Tr = truck.trailer
    for (const [x, z] of [[-2.1, -1.5], [-2.1, 1.5], [2.1, -1.5], [2.1, 1.5]]) {
      const pa = V(x * 1.0, 0.45, z * 0.82)
      const wa = toWorld(U.body, pa)
      // 板車上的綁點：在挖土機綁點外側斜下方
      const out = V(Math.sign(x) * 0.9, 0, 0)
      const wb = add(add(wa, qrot(Tr.body.rotation(), out)), V(0, -0.3, 0))
      const pb = qrot(qconj(Tr.body.rotation()), sub(wb, Tr.body.translation()))
      const L0 = len(sub(wb, wa)) - 0.01 // 收緊器預拉
      truck.chains.push({ a: U, pa, b: Tr, pb, L0, k: 2.0e6, T: 0, L: L0 })
    }
    return true
  }

  // 爬梯收放：以油壓／彈簧輔助扭力把爬梯立起（約 -77°），放下時緩降到地面後放鬆
  function rampAngle(r) { const q = qmul(qconj(truck.trailer.body.rotation()), r.body.body.rotation()); return 2 * Math.atan2(q.z, q.w) }
  function setRamps(up) {
    truck.rampState = up ? 'raising' : 'lowering'
    for (const r of truck.ramps) r.joint.configureMotorPosition(up ? -1.35 : 0.6, 1.2e4, 2.2e4)
    return truck.rampState
  }
  function rampsUpdate() {
    for (const r of truck.ramps) r.ang = rampAngle(r)
    if (truck.rampState === 'raising' && truck.ramps.every(r => r.ang < -1.2)) truck.rampState = 'up'
    if (truck.rampState === 'lowering' && truck.ramps.every(r => r.ang > 0.27)) { truck.rampState = 'down'; for (const r of truck.ramps) r.joint.configureMotorPosition(0, 0, 0) }
  }
  // ---------------- 吊車物理 ----------------
  function ratedLoad(tb, R) { if (R <= tb[0][0]) return tb[0][1]; for (let i = 1; i < tb.length; i++) if (R <= tb[i][0]) { const [r0, a] = tb[i - 1], [r1, b] = tb[i]; return a + (b - a) * (R - r0) / (r1 - r0) } return 0 }
  function setMassRaw(rec, b, extra, extraCom) { setMass(rec, b.m, b.com, b.I, extra, extraCom) }
  // 穩定度：以支撐面（支撐腳或輪胎）的每一條邊當傾翻軸，算吊車自重的穩定力矩 ÷ 吊點力臂 = 傾翻吊重（kg）
  function tippingLoad(cr, tip) {
    const C = cr.C, Cb = cr.parts.Cr.body, inv = qconj(Cb.rotation()), o = Cb.translation(), loc = p => qrot(inv, sub(p, o))
    let x0, x1, z0, z1
    if (cr.outrig === 'set') { x0 = Math.min(...cr.pads.map(p => p.x)); x1 = Math.max(...cr.pads.map(p => p.x)); z1 = (C.beamIn ?? 1.3) + (C.beamOut ?? 2.3) * cr.beam; z0 = -z1 }
    else { const ws = cr.drv.wheels; x0 = Math.min(...ws.map(w => w.mount.x)); x1 = Math.max(...ws.map(w => w.mount.x)); z1 = Math.max(...ws.map(w => w.mount.z)) + ws[0].w / 2; z0 = -z1 }
    const parts = []
    for (const r of bodies) if (r.vehicle === cr.vehicle) { const c = loc(r.body.worldCom()); parts.push([r.mass, c.x, c.z]) }
    const t = loc(tip)
    let best = Infinity
    for (const [nx, nz, d] of [[1, 0, x1], [-1, 0, -x0], [0, 1, z1], [0, -1, -z0]]) {
      const arm = t.x * nx + t.z * nz - d; if (arm < 0.05) continue
      let M = 0; for (const [m, x, z] of parts) M += m * (d - (x * nx + z * nz))
      best = Math.min(best, Math.max(0, M) / arm)
    }
    return best
  }
  function craneStep(cr, dt) {
    const C = cr.C, P = cr.parts, ci = cr.ci
    const Cr = P.Cr.body, Up = P.Up.body, Bm = P.Bm.body, Tl = P.Tl.body, Hk = P.Hk.body
    const padY = C.padY ?? 1.0, bIn = C.beamIn ?? 1.3, bOut = C.beamOut ?? 2.3, jB = C.jackBase ?? 0.5, jS = C.jackStroke ?? 0.56
    const tK = C.padTK ?? 1e6, tC = C.padTC ?? 2e4
    // 支撐腳：鋼板墊與地面的彈簧阻尼接觸＋靜摩擦
    const up = dirWorld(Cr, V(0, 1, 0)), down = scl(up, -1)
    for (const pd of cr.pads) {
      pd.o = V(pd.x, padY, pd.zs * (bIn + bOut * cr.beam)); const rest = jB + jS * cr.jack
      const o = toWorld(Cr, pd.o), h = castDown(o, down, rest + 0.3 + (padY - 1.0), G_GROUND | G_TRUCK | G_SOIL)
      pd.hit = false; pd.fn = 0
      if (!h || h.toi > rest) { pd.d.x = pd.d.y = 0; continue }
      const pen = rest - h.toi, p = add(o, scl(down, h.toi)), nrm = h.normal, v = velAt(Cr, p), vn = dot(v, nrm)
      const fn = Math.max(0, C.padK * pen - C.padC * vn)
      const t1 = norm(cross(nrm, V(0, 0, 1))), t2 = cross(nrm, t1), vt1 = dot(v, t1), vt2 = dot(v, t2)
      pd.d.x += vt1 * dt; pd.d.y += vt2 * dt
      let f1 = -tK * pd.d.x - tC * vt1, f2 = -tK * pd.d.y - tC * vt2
      const fm = 0.6 * fn, ft = Math.hypot(f1, f2); if (ft > fm && ft > 0) { f1 *= fm / ft; f2 *= fm / ft; pd.d.x = -f1 / tK; pd.d.y = -f2 / tK }
      forceAt(Cr, add(add(scl(nrm, fn), scl(t1, f1)), scl(t2, f2)), p); pd.fn = fn; pd.hit = true; pd.pen = pen
    }
    // 支撐腳收放：放下＝先伸橫樑再放油壓腳；收起＝先收腳再收橫樑
    if (cr.outrig === 'deploying') { if (cr.beam < 1) cr.beam = Math.min(1, cr.beam + dt / 4); else { cr.jack = Math.min(1, cr.jack + dt / 5); if (cr.jack >= 1) cr.outrig = 'set' } }
    if (cr.outrig === 'retracting') { if (cr.jack > 0) cr.jack = Math.max(0, cr.jack - dt / 5); else { cr.beam = Math.max(0, cr.beam - dt / 4); if (cr.beam <= 0) cr.outrig = 'stowed' } }
    // 支撐腳橫樑碰撞體跟著伸縮
    if (cr.beamShown !== cr.beam) { cr.beamShown = cr.beam; const zL = bIn + bOut * cr.beam
      for (const b of cr.beamCols) { b.c.setHalfExtents(V(0.3, 0.12, zL / 2)); b.c.setTranslationWrtParent(V(b.x, padY - 0.05, b.zs * zL / 2)) } }
    // 配重：每秒裝／卸 cwRate 公斤（上車質量與重心跟著變）
    if (C.cwMax && cr.cw !== cr.cwTarget) {
      cr.cw += clamp(cr.cwTarget - cr.cw, -C.cwRate * dt, C.cwRate * dt)
      if (Math.abs(cr.cw - (P.Up.mass - cr.upBase.m)) > 60 || cr.cw === cr.cwTarget) setMassRaw(P.Up, cr.upBase, cr.cw, C.cwCom)
    }
    // 伸縮臂：各節依序伸出，伸縮節的重心只走伸出量的 60%（五節平均）
    if (C.teleCom != null && Math.abs(cr.teleExt - cr.tlComExt) > 0.25) { cr.tlComExt = cr.teleExt; const b = cr.tlBase; P.Tl.com = V(C.teleCom - 0.4 * cr.teleExt, 0, 0); P.Tl.mass = b.m; P.Tl.body.setAdditionalMassProperties(b.m, P.Tl.com, b.I, QI, true) }
    // 量測：作業半徑、吊重（由鋼索張力換算，像實車力矩限制器）
    const hkTop = C.hookTop ?? 0.45
    const tip = toWorld(Tl, C.tip), hookTop = toWorld(Hk, V(0, hkTop, 0))
    const slew = toWorld(Up, V(0, 0, 0)), upC = dirWorld(Cr, V(0, 1, 0))
    const rv = sub(tip, slew), R = len(sub(rv, scl(upC, dot(rv, upC))))
    cr.radius = R; cr.teleExt = cr.jTele ? dot(sub(Tl.translation(), Bm.translation()), dirWorld(Bm, V(1, 0, 0))) : 0
    cr.boomLen = C.tip.x + cr.teleExt; cr.luffAng = relAngle(Up, Bm)
    // 力矩限制器的吊重量測有 0.8 秒低通濾波（實車也會濾掉擺動造成的跳動）
    cr.loadF = (cr.loadF ?? 0) + (Math.max(0, cr.T / S.g - C.hookMass) - (cr.loadF ?? 0)) * Math.min(1, dt / 0.8)
    cr.load = cr.loadF
    if (C.cwMax) {
      // 200 噸級：額定 = min(吊重表 × 配重比例上限, 傾翻吊重 × 85%（支撐腳）／75%（輪胎）)
      cr.stabT = (cr.stabT ?? 0) - dt
      if (cr.stabT <= 0) { cr.stabT = 0.1; cr.tipLoad = tippingLoad(cr, tip) }
      const set = cr.outrig === 'set'
      cr.rated = Math.min(ratedLoad(C.chart, R) * (set ? 1 : 0.2), cr.tipLoad / 1000 * (set ? 0.85 : 0.75))
    } else {
      // 沒撐支撐腳（輪胎上作業）額定只剩 25%
      cr.rated = ratedLoad(C.chart, R) * (cr.outrig === 'set' ? 1 : 0.25)
    }
    cr.ratio = (cr.load / 1000) / Math.max(0.05, cr.rated)
    const lmiBlock = cr.lmiOn && cr.ratio >= 1.0
    const ropeD = len(sub(tip, hookTop)), twoBlock = ropeD < C.twoBlock
    cr.warn = []
    if (lmiBlock) cr.warn.push('力矩限制器：超過額定，禁止起升／伸臂／趴臂')
    else if (cr.ratio > 0.9) cr.warn.push('接近額定負荷 ' + (cr.ratio * 100).toFixed(0) + '%')
    if (twoBlock) cr.warn.push('過捲防止：吊鉤太靠近臂頭')
    const padsOff = cr.pads.filter(p => p.fn < (C.padOff ?? 1000)).length
    if (cr.outrig === 'set' && padsOff) cr.warn.push(`有 ${padsOff} 支支撐腳離地，吊車正在傾翻！`)
    if (cr.outrig !== 'set') cr.warn.push(cr.outrig === 'stowed' ? (C.cwMax ? '支撐腳已收起：可行駛，只能輪胎上輕吊' : '支撐腳已收起：可行駛，吊重只剩 25%') : '支撐腳收放中…')
    if (C.cwMax && cr.cw !== cr.cwTarget) cr.warn.push(`配重${cr.cwTarget > cr.cw ? '安裝' : '拆卸'}中… ${(cr.cw / 1000).toFixed(0)} t`)
    // 指令限制（力矩限制器與過捲）
    // 比例閥：操作桿到油缸速度有斜率限制（約 0.5 秒全開），避免衝擊
    const vs = cr.valve || (cr.valve = { hoist: 0, tele: 0, luff: 0, swing: 0 })
    for (const k of ['hoist', 'tele', 'luff', 'swing']) vs[k] += clamp(clamp(ci[k], -1, 1) - vs[k], -2 * dt, 2 * dt)
    let uH = vs.hoist, uT = vs.tele, uL = vs.luff
    if (lmiBlock) { if (uH > 0) uH = 0; if (uT > 0) uT = 0; if (uL < 0) uL = 0 }
    if (twoBlock) { if (uH > 0) uH = 0; if (uT > 0) uT = 0 }
    cr.cmd = { hoist: uH, tele: uT, luff: uL }
    // 捲揚機：鋼索長度改變（力量超過最大拉力時失速）
    const lineMax = C.lineMax * C.parts
    cr.stall = uH > 0 && cr.T > lineMax
    if (!cr.stall) cr.L0 = clamp(cr.L0 - uH * C.hoistSpeed * dt, 1.0, C.ropeMax ?? 60)
    // 鋼索：多股鋼索等效彈簧（只受拉）
    // 真實剛度 n·EA/L；為了 120 Hz 顯式積分穩定，上限設為吊鉤質量可承受的值（伸長量仍只有數公分）
    const kRope = Math.min(C.parts * C.ropeEA / Math.max(1, cr.L0), 5000 * C.hookMass)
    const dVec = sub(hookTop, tip), d = len(dVec), dir = scl(dVec, 1 / Math.max(d, 1e-6))
    const vRel = dot(sub(velAt(Hk, hookTop), velAt(Tl, tip)), dir)
    const mEff = C.hookMass + (cr.attached ? cr.attached.mass : 0)
    const cRope = 0.5 * Math.sqrt(kRope * C.hookMass)
    let T = kRope * (d - cr.L0) + cRope * vRel
    T = Math.max(0, d > cr.L0 ? T : 0)
    cr.T = T; cr.ropeLen = d
    if (T > 0) { forceAt(Hk, scl(dir, -T), hookTop); forceAt(Tl, scl(dir, T), tip) }
    // 吊帶：吊鉤到吊點（只受拉）
    const hkBot = C.hookBot ?? -0.42
    for (const s of cr.slings) {
      const a = toWorld(Hk, V(0, hkBot, 0)), b = toWorld(s.load.rec.body, s.pt), v = sub(b, a), L = len(v), n = scl(v, 1 / Math.max(L, 1e-6))
      const vr = dot(sub(velAt(s.load.rec.body, b), velAt(Hk, a)), n)
      const kS = 800 * C.hookMass, cS = 0.9 * Math.sqrt(kS * C.hookMass)
      s.T = L > s.L0 ? Math.max(0, kS * (L - s.L0) + cS * vr) : 0
      if (s.T > 0) { forceAt(Hk, scl(n, s.T), a); forceAt(s.load.rec.body, scl(n, -s.T), b) }
    }
    // 大吊車：捲揚機油壓馬達與制動器吸收吊物上下彈跳（臂頭↔吊物沿鋼索方向的阻尼，阻尼比 loadDamp）
    // 吊鉤很輕，阻尼不能全放在吊鉤上（c·dt/m<1），所以直接作用在吊物與臂頭之間
    if (C.loadDamp && cr.attached && T > 0 && cr.slings.some(s => s.T > 0)) {
      const Lb = cr.attached.rec.body, pL = Lb.worldCom(), kS4 = 4 * 800 * C.hookMass, kSer = 1 / (1 / kRope + 1 / kS4)
      const cL = 2 * C.loadDamp * Math.sqrt(kSer * cr.attached.mass)
      const vr = dot(sub(Lb.linvel(), velAt(Tl, tip)), dir), F = scl(dir, -cL * vr)
      forceAt(Lb, F, pL); forceAt(Tl, scl(F, -1), tip)
    }
    // 變幅油缸
    {
      const pb = Up, cb = Bm, axis = dirWorld(pb, V(0, 0, 1)), pin = toWorld(pb, C.boomPivot)
      const basePt = toWorld(pb, C.luffBase), rodPt = toWorld(cb, C.luffRod), Lv = sub(rodPt, basePt), cdir = norm(Lv)
      const dLdth = dot(cdir, cross(axis, sub(rodPt, pin)))
      const ap = Math.PI * C.luffBore ** 2 / 4, ar = Math.PI * (C.luffBore ** 2 - C.luffRodD ** 2) / 4
      const omegaCmd = uL * C.luffSpeed, omegaRel = dot(sub(cb.angvel(), pb.angvel()), axis)
      // 吊物掛在鋼索上（不是剛性連接），不能算進等效慣量，否則伸臂時控制會震盪
      const I = subtreeInertia([P.Bm, P.Tl], pin, axis) + C.hookMass * len(sub(tip, pin)) ** 2
      const lf = cr.luff
      const tA = C.reliefPa * ap * dLdth, tB = -C.reliefPa * ar * dLdth
      // 油壓建壓有速度限制（閥與油的可壓縮性），避免每步正負跳動
      const dMax = 0.04 * Math.abs(tA)
      lf.tau += clamp((C.luffGain ?? 0.25) * I * (omegaCmd - omegaRel) / dt, -dMax, dMax)
      lf.tau = clamp(lf.tau, Math.min(tA, tB), Math.max(tA, tB))
      lf.force = lf.tau / dLdth; lf.p = lf.force >= 0 ? lf.force / ap : -lf.force / ar; lf.L = len(Lv)
      const f = scl(cdir, lf.force); forceAt(cb, f, rodPt); forceAt(pb, scl(f, -1), basePt)
    }
    // 伸縮油缸
    {
      const ax = dirWorld(Bm, V(1, 0, 0)), vRelT = dot(sub(Tl.linvel(), Bm.velocityAtPoint(Tl.translation())), ax)
      const te = cr.tele
      // 控制等效質量：吊物掛在鋼索上，只算一部分（大吊車設上限，守 ωdt<1）
      const mCtl = C.teleMass + Math.min(0.3 * mEff, (C.teleCtlCap ?? Infinity) * C.teleMass)
      te.f += BETA * mCtl * (uT * C.teleSpeed - vRelT) / dt
      te.f = clamp(te.f, -C.teleForce, C.teleForce)
      const at = toWorld(Tl, V(1.5, 0, 0)); forceAt(Tl, scl(ax, te.f), at); forceAt(Bm, scl(ax, -te.f), at)
    }
    // 迴轉馬達與迴轉煞車
    {
      const axis = dirWorld(Cr, V(0, 1, 0)), u = vs.swing
      const omegaRel = dot(sub(Up.angvel(), Cr.angvel()), axis)
      // 迴轉馬達夾在上車與底盤之間：有效慣量是兩邊串聯（底盤沒被地面鎖死時，用上車慣量會讓控制震盪）
      const Iu = subtreeInertia([P.Up, P.Bm, P.Tl], Up.translation(), axis), Ic = subtreeInertia([P.Cr], Up.translation(), axis)
      const I = Iu * Ic / (Iu + Ic)
      const sw = cr.swing
      sw.tau += clamp(BETA * I * (u * C.swingSpeed - omegaRel) / dt, -0.05 * C.swingTorque, 0.05 * C.swingTorque)
      const lim = Math.abs(u) > 0.02 ? C.swingTorque : C.swingBrake
      sw.tau = clamp(sw.tau, -lim, lim); sw.omega = omegaRel
      const t = scl(axis, sw.tau); Up.addTorque(t, true); Cr.addTorque(scl(t, -1), true)
      cr.swingAng = relAngleY(Cr, Up)
    }
  }
  const relAngleY = (pb, cb) => { const q = qmul(qconj(pb.rotation()), cb.rotation()); return 2 * Math.atan2(q.y, q.w) }
  function craneOutriggers(cr = crane) {
    if (cr.outrig === 'set' || cr.outrig === 'deploying') {
      if (cr.C.cwMax && Math.max(cr.cw, cr.cwTarget) > cr.C.cwDriveMax) return `配重 ${(Math.max(cr.cw, cr.cwTarget) / 1000).toFixed(0)} t 太重，先卸到 ${(cr.C.cwDriveMax / 1000).toFixed(0)} t 以下才能收支撐腳`
      cr.outrig = 'retracting'; return '收起支撐腳'
    }
    if (Math.abs(cr.drv.speed) > 0.2) return '先停車才能放支撐腳'
    cr.outrig = 'deploying'; return '放下支撐腳'
  }
  // 配重：dir = +1 加一塊、-1 卸一塊（只有支撐腳撐好時可以裝卸）
  function craneCounterweight(cr = heavy, dir = 1) {
    const C = cr.C; if (!C.cwMax) return '這台吊車沒有可拆配重'
    if (cr.outrig !== 'set') return '支撐腳撐好才能裝卸配重'
    const t = clamp(cr.cwTarget + dir * C.cwStep, 0, C.cwMax)
    if (t === cr.cwTarget) return dir > 0 ? `配重已滿 ${(C.cwMax / 1000).toFixed(0)} t` : '配重已全部卸下'
    cr.cwTarget = t; return `${dir > 0 ? '安裝' : '拆卸'}配重 → ${(t / 1000).toFixed(0)} t`
  }
  // 掛上／解開吊帶：吊鉤要在吊物上方、吊帶長度範圍內
  function craneHook(cr = crane) {
    if (cr.slings.length) { cr.slings = []; cr.attached = null; return { ok: true, msg: '已解開吊帶' } }
    const Hk = cr.parts.Hk.body, a = toWorld(Hk, V(0, cr.C.hookBot ?? -0.42, 0))
    let best = null
    for (const L of loads) {
      const b = L.rec.body, pts = L.points.map(p => toWorld(b, p)), dmax = Math.max(...pts.map(p => len(sub(p, a))))
      if (dmax <= L.slingL + 0.2 && (!best || dmax < best.d)) best = { L, d: dmax }
    }
    if (!best) return { ok: false, msg: '吊鉤附近沒有吊物（吊鉤要放到吊物正上方，吊帶長度內）' }
    cr.slings = best.L.points.map(pt => ({ load: best.L, pt, L0: best.L.slingL, T: 0 }))
    cr.attached = best.L
    return { ok: true, msg: '已掛上：' + best.L.name }
  }
  let stepMs = 0
  const hooks = { pre: [], post: [] }
  function step() {
    const t0 = (typeof performance !== 'undefined' ? performance : Date).now()
    for (const r of bodies) if (!r.body.isFixed()) { r.body.resetForces(true); r.body.resetTorques(true) }
    hydraulics(S.dt); tracks(S.dt); wheels(S.dt); chains(); rampsUpdate(); for (const cr of cranes) craneStep(cr, S.dt); digStep(S.dt); damageStep(S.dt)
    for (const f of hooks.pre) f(S.dt)
    for (const cr of cranes) { const di = cr.di; if (cr.outrig !== 'stowed') { di.throttle = 0; di.park = true }; wheels(S.dt, cr.drv, di, cr.C.drive) }
    world.step()
    for (const f of hooks.post) f(S.dt)
    time += S.dt
    stepMs = stepMs * 0.95 + ((typeof performance !== 'undefined' ? performance : Date).now() - t0) * 0.05
  }

  function vehicleCog(veh) {
    let M = 0, c = V()
    for (const r of bodies) if (r.vehicle === veh) { M += r.mass; c = add(c, scl(r.body.worldCom(), r.mass)) }
    return { mass: M, cog: scl(c, 1 / (M || 1)) }
  }
  function telemetry() {
    const ex = vehicleCog('exc'), tk = vehicleCog('truck')
    const axles = {}
    for (const w of truck.wheels) axles[w.axle] = (axles[w.axle] || 0) + w.fz
    const trailerAxles = (axles['板車第一軸'] || 0) + (axles['板車第二軸'] || 0) + (axles['板車第三軸'] || 0)
    return {
      time, stepMs,
      exc: {
        mass: ex.mass, cog: ex.cog,
        tracks: exc.tracks.map(t => ({ name: t.name, normal: t.normal, traction: t.fSide, torque: t.torque, tension: t.tension, slip: t.slip, vBelt: t.vBelt, contacts: t.pts.filter(p => p.hit).length, surf: t.pts.find(p => p.hit)?.surf })),
        cyl: Object.values(exc.cyl).map(c => ({ name: c.name, p: c.p, force: c.force, L: c.L, stroke: c.base ? (c.L - c.Lmin) / (c.Lmax - c.Lmin) : null, q: c.q, ang: c.ang })),
        swing: { tau: exc.swing.tau, omega: exc.swing.omega || 0 },
        pumpFlow: exc.pumpFlow || 0, hydPower: exc.hydPower || 0,
        tilt: Math.acos(clamp(dirWorld(exc.parts.U.body, V(0, 1, 0)).y, -1, 1)),
      },
      truck: {
        mass: tk.mass, cog: tk.cog, speed: truck.speed, rpm: truck.rpm, steer: truck.steer, park: truck.park, brake: truck.brake, reverse: truck.reverse,
        axles, trailerAxles,
        wheels: truck.wheels.map(w => ({ axle: w.axle, fz: w.fz, defl: w.defl, susp: w.susp, p: w.p, slip: w.slip, alpha: w.alpha, fx: w.fx, fy: w.fy, contact: w.contact, surf: w.surf, patch: w.patch || 0, dmg: w.dmg, burst: w.burst, springBroken: w.springBroken, loadRatio: w.loadRatio, rated: w.rated })),
        payload: damage.payload, payloadRatio: damage.ratio, frame: damage.frame, frameBent: damage.frameBent, damageLog: damage.log,
        chains: truck.chains.map(c => c.T), rampState: truck.rampState, rampAng: truck.ramps.map(r => r.ang),
        deckTilt: Math.acos(clamp(dirWorld(truck.trailer.body, V(0, 1, 0)).y, -1, 1)),
      },
      soil: { bucketV: dig.V, bucketMass: dig.mass, onDeck: dig.onDeck, deckMass: dig.onDeck * S.soil.density, cut: dig.cut, force: dig.force, spilled: dig.spilled, pile: soil.volume() },
      crane: craneTel(crane), heavy: craneTel(heavy),
    }
  }
  function craneTel(cr) {
    return {
        mass: vehicleCog(cr.vehicle).mass, radius: cr.radius, boomLen: cr.boomLen, luffAng: cr.luffAng, swingAng: cr.swingAng, teleExt: cr.teleExt,
        load: cr.load, rated: cr.rated, ratio: cr.ratio, T: cr.T, ropeLen: cr.L0, lmiOn: cr.lmiOn, stall: cr.stall,
        pads: cr.pads.map(p => p.fn), luffP: cr.luff.p, luffF: cr.luff.force, teleF: cr.tele.f, swingTau: cr.swing.tau,
        attached: cr.attached ? cr.attached.name : null, slings: cr.slings.map(s => s.T), warn: cr.warn,
        tilt: Math.acos(clamp(dirWorld(cr.parts.Cr.body, V(0, 1, 0)).y, -1, 1)), outrig: cr.outrig, beam: cr.beam, jack: cr.jack,
        speed: cr.drv.speed, park: cr.drv.park, reverse: cr.drv.reverse, rpm: cr.drv.rpm, wheels: cr.drv.wheels.map(w => ({ axle: w.axle, fz: w.fz, defl: w.defl, p: w.p })),
        cw: cr.cw, cwTarget: cr.cwTarget, tipLoad: cr.tipLoad ?? null,
    }
  }

  // 載重測試：在板車甲板上放一塊鋼板（真的剛體，會壓輪胎，也能用吊車吊走）
  let plates = 0
  function addPlate(mass = 5000) {
    const Tr = truck.trailer.body, k = plates++, hy = 0.07 + 0.01 * (mass / 5000 - 1)
    const p = add(Tr.translation(), qrot(Tr.rotation(), V(5.2 - (k % 3) * 0.2, 1.15 + 0.2 * k, 0)))
    const r = crane.mkLoad(`鋼板 ${(mass / 1000).toFixed(0)} t #${k + 1}`, V(p.x, p.y - hy - 0.003, p.z), 1.2, hy, 1.0, mass, 0x4a5055, 3.0, 'steel')
    r.body.setRotation(Tr.rotation(), true)
    if (onSpawn) onSpawn(r)
    return r
  }
  let onSpawn = null
  function repairTruck() {
    for (const w of truck.wheels) { w.dmg = 0; w.springHit = 0; if (w.burst) { w.burst = false; w.p = w.pNom } if (w.springBroken) { w.springBroken = false; w.ks /= 0.3 } }
    damage.frame = 0; damage.frameBent = false; damage.log.length = 0
  }
  const api = { RAPIER, world, bodies, exc, truck, input, step, setTool, hooks, internals: { set trackRubble(f) { trackRubble = f }, boxInertia, groups, G: { G_GROUND, G_EXC, G_TRUCK, G_CRANE, G_LOAD, G_SOIL, G_HEAVY, G_BLD }, castDown, velAt },  telemetry, tieDown, setRamps, crane, heavy, cranes, loads, craneHook, craneOutriggers, craneCounterweight, surfOf, soil, dig, damage, addPlate, repairTruck, set onSpawn(f) { onSpawn = f }, get time() { return time }, toWorld, dirWorld, math, SPEC }
  if (opts.demolish) api.demo = createDemolition(api, opts.demolish)
  return api
}
