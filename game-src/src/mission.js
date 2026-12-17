// ---------------- 合作任務（單人也能玩：Tab 換車） ----------------
// 單獨 200 噸吊車版（build.mjs 另外打包 crane200.html 時定義 SOLO200）：其他三台車停到 300 m 外霧裡，不參與
const SOLO = typeof SOLO200 !== 'undefined'
// 拆除場單機版（build.mjs 打包 demolish.html 時定義 DEMOLISH）：只有挖土機＋五種工具＋可破壞的建築
const DEMO = typeof DEMOLISH !== 'undefined'
// 連線版用的工地：吊物放在吊車旁邊，不壓在土堆上
const ONLINE_SCENE = DEMO ? {
  craneLoads: [], heavyLoads: [], excStart: { x: 2, y: 0, z: 0 }, trailerX: -300, craneAt: { x: -300, y: 0, z: -60 }, craneStowed: true, heavyAt: { x: -300, y: 0, z: 120 }, heavyStowed: true, demolish: {},
} : SOLO ? {
  craneLoads: [], excStart: { x: -300, y: 0, z: 60 }, trailerX: -300, craneAt: { x: -300, y: 0, z: -60 }, craneStowed: true,
} : {
  craneLoads: [
    { name: '混凝土塊 4.8 t', abs: true, x: 12, z: -8, hx: 1.0, hy: 0.5, hz: 1.0, mass: 4800, color: 0x9a9a94, sling: 3.2 },
    { name: '鋼樑束 2.4 t', abs: true, x: 16, z: -5, hx: 3.0, hy: 0.2, hz: 0.3, mass: 2400, color: 0x5a6670, sling: 4.0 },
    { name: '預力梁 12 t', abs: true, x: 20, z: -22, hx: 0.4, hy: 0.4, hz: 4.0, mass: 12300, color: 0xb0aca2, sling: 5.0 },
  ],
}
const ZONE = { x: 95, z: 0, r: 9 }
// 200 噸吊車任務：把 85 t 變壓器吊到變電站基座（吊車另一側，半徑約 7.5 m）
const BASE200 = { x: 20.4, z: 18.5, half: 2.2 }
const MISSION = { t0: 0, goals: [false, false, false, false], done: false, time: 0, dmg: 0 }
const GOAL_TXT = ['挖土機：把 2 m³ 土（約 3.6 t）倒上板車', '吊車：把混凝土塊吊上板車', '拖車：載著土和混凝土塊開到終點綠圈（停穩）', '200 噸吊車：把 85 t 變壓器吊到黃色基座上放穩']
function restartMission() {
  NET.epoch++; NET.plates = 0
  resetWorld(ONLINE_SCENE)
  Object.assign(MISSION, { t0: sim.time, goals: [false, false, false, false], done: false, time: 0, dmg: 0 })
}
function blockOnDeck() {
  const L = sim.crane.loads.find(l => l.name.startsWith('混凝土')); if (!L || sim.crane.attached === L) return false
  const Tr = sim.truck.trailer.body, q = Tr.rotation(), p0 = Tr.translation(), b = L.rec.body.translation()
  const lp = math.qrot(math.qconj(q), math.sub(b, p0))
  return lp.x > -0.2 && lp.x < 8.8 && Math.abs(lp.z) < 1.8 && lp.y > 0.7 && lp.y < 3
}
function transformerOnBase() {
  const L = sim.loads.find(l => l.name.startsWith('變壓器')); if (!L || sim.heavy.attached === L) return false
  const p = L.rec.body.translation(), v = L.rec.body.linvel()
  return Math.abs(p.x - BASE200.x) < BASE200.half && Math.abs(p.z - BASE200.z) < BASE200.half && p.y < L.dims[1] + 0.3 && Math.hypot(v.x, v.y, v.z) < 0.05
}
// 房主每 0.2 秒更新一次
function missionStep() {
  if (MISSION.done || DEMO) return
  const G = MISSION.goals
  G[0] = sim.dig.onDeck >= 2.0
  G[1] = blockOnDeck()
  const T = sim.truck.trailer.body.translation(), inZone = Math.hypot(T.x + 4 - ZONE.x, T.z - ZONE.z) < ZONE.r
  G[2] = G[0] && G[1] && inZone && Math.abs(sim.truck.speed) < 0.5
  G[3] = G[3] || transformerOnBase()
  MISSION.time = sim.time - MISSION.t0; MISSION.dmg = sim.damage.log.length
  if (SOLO ? G[3] : G[2] && G[3]) { MISSION.done = true; const msg = `任務完成！用時 ${fmtTime(MISSION.time)}${MISSION.dmg ? `，途中損壞 ${MISSION.dmg} 項` : '，車輛完好'}`; toast(msg); NET.event(msg) }
}
const fmtTime = s => `${Math.floor(s / 60)} 分 ${String(Math.floor(s % 60)).padStart(2, '0')} 秒`
function missionState() { return [MISSION.goals.map(g => g ? 1 : 0), R3(MISSION.time), MISSION.done ? 1 : 0, MISSION.dmg] }
function missionApply(m) { if (!m) return; MISSION.goals = m[0].map(Boolean); MISSION.time = m[1]; MISSION.done = !!m[2]; MISSION.dmg = m[3] }
function missionUI() {
  const el = $('mission'); if (!el) return
  if (DEMO) { el.innerHTML = DEMOV.mission(); return }
  if (SOLO) { el.innerHTML = `<b>任務</b>　${fmtTime(MISSION.time)}${MISSION.done ? '　<b style="color:#7fe07f">完成！</b>' : ''}<div class="${MISSION.goals[3] ? 'ok' : ''}">${MISSION.goals[3] ? '✓' : '○'} 把 85 t 變壓器吊到黃色基座上放穩</div>`; return }
  el.innerHTML = `<b>合作任務</b>　${fmtTime(MISSION.time)}${MISSION.done ? '　<b style="color:#7fe07f">完成！</b>' : ''}` + GOAL_TXT.map((t, i) => `<div class="${MISSION.goals[i] ? 'ok' : ''}">${MISSION.goals[i] ? '✓' : '○'} ${t}</div>`).join('') + (MISSION.dmg ? `<div style="color:#ff8a65">損壞 ${MISSION.dmg} 項</div>` : '')
}
