// 教學：三台車各有「自動示範」與「換你操作」兩段
// 示範用的是和玩家一樣的操作輸入（搖桿量），由簡單的回授控制器去推，物理完全一樣
export const TUTOR_SCENES = {
  exc: { excStart: { x: -3.5, y: 0, z: -4.5 }, excYaw: 0 },
  crane: { craneAt: { x: 22, y: 0, z: -14 }, craneYaw: Math.PI, craneStowed: true, luff0: 0.08,
    craneLoads: [
      { name: '混凝土塊 4.8 t', abs: true, x: 6, z: -8, hx: 1.0, hy: 0.5, hz: 1.0, mass: 4800, color: 0x9a9a94, sling: 3.2 },
      { name: '鋼樑束 2.4 t', abs: true, x: 16, z: -6, hx: 3.0, hy: 0.2, hz: 0.3, mass: 2400, color: 0x5a6670, sling: 4.0 },
    ] },
  truck: {},
}

export function makeTutor(sim) {
  const I = sim.input, ex = sim.exc, cr = sim.crane, tk = sim.truck, SP = sim.SPEC
  const sat = v => Math.max(-1, Math.min(1, v))
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  const yawOf = b => { const q = b.rotation(); return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) }
  const pos = b => b.translation()
  function* wait(sec, f) { for (let i = 0; i < Math.round(sec * 120); i++) { if (f && f() === true) return; yield } }
  const zeroExc = () => { for (const k of ['boom', 'arm', 'bucket', 'swing', 'travel', 'turn']) I[k] = 0 }

  // ---------- 挖土機：用逆運動學把斗尖送到目標（半徑 r、世界高度 y、挖斗角 φ） ----------
  const L1 = 5.7, L2 = 2.9, PIN = { x: 0.45, y: 0.85 }, TIP = { x: 1.08, y: -1.12 }
  const rot = (a, p) => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) })
  function fk() {
    const b = ex.cyl.boom.ang, a = b + ex.cyl.arm.ang, k = a + ex.cyl.bucket.ang, t = rot(k, TIP)
    return { r: PIN.x + L1 * Math.cos(b) + L2 * Math.cos(a) + t.x, y: PIN.y + L1 * Math.sin(b) + L2 * Math.sin(a) + t.y + pos(ex.parts.S.body).y, phi: k }
  }
  function ik(r, yW, phi) {
    const t = rot(phi, TIP), wx = r - t.x - PIN.x, wy = yW - pos(ex.parts.S.body).y - t.y - PIN.y
    const d2 = wx * wx + wy * wy, c = Math.max(-1, Math.min(1, (d2 - L1 * L1 - L2 * L2) / (2 * L1 * L2)))
    const arm = -Math.acos(c), boom = Math.atan2(wy, wx) - Math.atan2(L2 * Math.sin(arm), L1 + L2 * Math.cos(arm))
    return { boom, arm, bucket: phi - boom - arm }
  }
  function hold(tg) {
    let e2 = 0
    for (const k of ['boom', 'arm', 'bucket']) {
      const c = ex.cyl[k], lim = ex.joints[k].lim, tgt = Math.max(lim[0] + 0.02, Math.min(lim[1] - 0.02, tg[k])), e = tgt - c.ang
      I[k] = Math.abs(e) < 0.006 ? 0 : sat(e * 7 * Math.sign(c.dLdth || 1)); e2 = Math.max(e2, Math.abs(e))
    }
    return e2
  }
  const swingYaw = () => yawOf(ex.parts.S.body)
  // 迴轉：照能煞得住的速度下指令（迴轉慣性很大，太晚放搖桿會轉過頭）
  const swingCmd = e => { const w = ex.parts.S.body.angvel().y - ex.parts.U.body.angvel().y, vt = Math.sign(e) * Math.min(1.0, Math.sqrt(2 * 0.35 * Math.abs(e))); return Math.abs(e) < 0.008 ? 0 : sat(vt / 1.15 + (vt - w) * 0.8) }
  const yawTo = p => { const s = pos(ex.parts.S.body); return Math.atan2(-(p.z - s.z), p.x - s.x) }
  const distTo = p => { const s = pos(ex.parts.S.body); return Math.hypot(p.x - s.x, p.z - s.z) }
  // 平滑移動：起點→終點，y 可以是函數（沿地面挖）
  function* excMove(to, sec, swingTarget) {
    const from = fk(), n = Math.round(sec * 120)
    for (let i = 0; i <= n + 240; i++) {
      const s = Math.min(1, i / n), e = s * s * (3 - 2 * s)
      const r = from.r + (to.r - from.r) * e, phi = from.phi + (to.phi - from.phi) * e
      const y = typeof to.y === 'function' ? to.y(r, e) : from.y + (to.y - from.y) * e
      const err = hold(ik(r, y, phi))
      if (swingTarget != null) I.swing = swingCmd(wrap(swingTarget - swingYaw())); else I.swing = 0
      if (i >= n && err < 0.03) break
      yield
    }
  }
  function* excSwing(target, keep) {
    for (let i = 0; i < 120 * 20; i++) {
      const es = wrap(target - swingYaw()); I.swing = swingCmd(es)
      if (keep) hold(keep)
      if (Math.abs(es) < 0.02 && Math.abs(ex.parts.S.body.angvel().y - ex.parts.U.body.angvel().y) < 0.05) break
      yield
    }
    I.swing = 0
  }
  const groundAt = (yaw, r) => { const s = pos(ex.parts.S.body), x = s.x + r * Math.cos(yaw), z = s.z - r * Math.sin(yaw); return sim.soil.heightAt(x, z) ?? 0 }
  const deckPoint = () => { const T = tk.trailer.body, p = pos(T); const q = T.rotation(); const v = sim.math.qrot(q, { x: 3.2, y: 1.0, z: 0 }); return { x: p.x + v.x, y: p.y + v.y, z: p.z + v.z } }
  function* excDigCycle(mound, say) {
    const yawM = yawTo(mound), rM = Math.min(8.4, distTo(mound) + 0.8)
    say('把上部迴轉朝向土堆，大臂抬高、小臂伸出')
    yield* excMove({ r: rM, y: groundAt(yawM, rM) + 1.6, phi: -0.2 }, 3, yawM)
    yield* excSwing(yawM, ik(fk().r, fk().y, fk().phi))
    say('放下大臂，斗齒插進土裡（看監控面板的切削阻力）')
    yield* excMove({ r: rM, y: groundAt(yawM, rM) - 0.45, phi: -0.25 }, 2.2, yawM)
    say('收小臂往回拖：刃口切下的土會進到斗裡，挖斗變重')
    yield* excMove({ r: rM - 2.6, y: (r) => groundAt(yawM, r) - 0.45, phi: -0.9 }, 4.5, yawM)
    say('收斗（斗口朝上）把土兜住，再抬起大臂')
    yield* excMove({ r: rM - 2.6, y: groundAt(yawM, rM - 2.6) + 0.3, phi: -2.35 }, 2.0, yawM)
    yield* excMove({ r: rM - 2.0, y: 4.3, phi: -2.4 }, 2.2, yawM)
  }
  function* excDump(say) {
    const d = deckPoint(), yawD = yawTo(d), rD = Math.min(8.2, distTo(d))
    say('迴轉到板車上方（斗口保持朝上，土才不會灑出來）')
    yield* excSwing(yawD, ik(fk().r, fk().y, fk().phi))
    yield* excMove({ r: rD, y: Math.max(d.y + 2.6, 4.0), phi: -2.4 }, 2.2, yawD)
    say('打開挖斗倒土：土落到板車甲板上，板車輪胎荷重跟著增加')
    yield* excMove({ r: rD, y: Math.max(d.y + 2.6, 4.0), phi: 0.5 }, 2.2, yawD)
    yield* wait(1.5, () => { hold(ik(rD, Math.max(d.y + 2.6, 4.0), 0.5)) })
  }

  // ---------- 吊車 ----------
  const C = I.crane, D = I.craneDrive
  const zeroCrane = () => { C.swing = C.luff = C.tele = C.hoist = 0; D.throttle = 0; D.brake = 0; D.steer = 0 }
  function* craneSwingTo(ang) { for (let i = 0; i < 120 * 40; i++) { const e = ang - cr.swingAng; C.swing = Math.abs(e) < 0.003 ? 0 : sat(e * 10); if (Math.abs(e) < 0.006) break; yield } C.swing = 0; yield* wait(1.5) }
  function* craneLuffTo(ang) { for (let i = 0; i < 120 * 40; i++) { const e = ang - cr.luffAng; C.luff = Math.abs(e) < 0.002 ? 0 : sat(e * 25); if (Math.abs(e) < 0.006) break; yield } C.luff = 0; yield* wait(0.5) }
  function* craneTeleTo(x) { for (let i = 0; i < 120 * 70; i++) { const e = x - cr.teleExt; C.tele = Math.abs(e) < 0.02 ? 0 : sat(e * 3); if (Math.abs(e) < 0.03) break; yield } C.tele = 0; yield* wait(0.8) }
  function* hookToHeight(y) { for (let i = 0; i < 120 * 60; i++) { const e = y - pos(cr.parts.Hk.body).y; C.hoist = Math.abs(e) < 0.02 ? 0 : sat(e * 2); if (Math.abs(e) < 0.04) break; yield } C.hoist = 0; yield* wait(1.5) }
  function* craneRadiusTo(R) { const L = SP.crane.tip.x + cr.teleExt, c = (R - SP.crane.boomPivot.x) / L; yield* craneLuffTo(Math.acos(Math.max(-1, Math.min(1, c)))) }
  // 同時操作多個動作（像熟手同時推好幾支搖桿）
  function* craneGoto(t, maxSec = 60) {
    for (let i = 0; i < 120 * maxSec; i++) {
      let busy = false
      if (t.swing != null) { const e = t.swing - cr.swingAng; C.swing = Math.abs(e) < 0.003 ? 0 : sat(e * 10); busy = busy || Math.abs(e) > 0.006 }
      if (t.tele != null) { const e = t.tele - cr.teleExt; C.tele = Math.abs(e) < 0.02 ? 0 : sat(e * 3); busy = busy || Math.abs(e) > 0.04 }
      const luff = t.R != null ? Math.acos(Math.max(-1, Math.min(1, (t.R - SP.crane.boomPivot.x) / (SP.crane.tip.x + cr.teleExt)))) : t.luff
      if (luff != null) { const e = luff - cr.luffAng; C.luff = Math.abs(e) < 0.002 ? 0 : sat(e * 25); busy = busy || Math.abs(e) > 0.006 }
      if (t.hookY != null) { const e = t.hookY - pos(cr.parts.Hk.body).y; C.hoist = Math.abs(e) < 0.03 ? 0 : sat(e * 2); busy = busy || Math.abs(e) > 0.06 }
      if (!busy) break
      yield
    }
    C.swing = C.luff = C.tele = C.hoist = 0
  }
  let dbg = null
  // 臂頭對準目標正上方（臂頭位置不會擺，用它修正；吊鉤之後自然垂在下面）
  function* hookOver(p, hookY) {
    const sl = () => pos(cr.parts.Up.body), tipW = () => sim.toWorld(cr.parts.Tl.body, SP.crane.tip)
    let s0 = sl(), angT = wrap(-Math.atan2(p.z - s0.z, p.x - s0.x) - yawOf(cr.parts.Cr.body)), RT = Math.hypot(p.z - s0.z, p.x - s0.x)
    for (let k = 0; k < 3; k++) {
      yield* craneGoto({ swing: angT, R: RT, hookY })
      const t = tipW(); s0 = sl()
      const aH = -Math.atan2(t.z - s0.z, t.x - s0.x), rH = Math.hypot(t.z - s0.z, t.x - s0.x)
      const aP = -Math.atan2(p.z - s0.z, p.x - s0.x), rP = Math.hypot(p.z - s0.z, p.x - s0.x)
      if (dbg) dbg(`hookOver try ${k} t=${sim.time.toFixed(1)} tipErr ${(wrap(aP - aH) * rP).toFixed(2)} / ${(rP - rH).toFixed(2)}`)
      if (Math.abs(wrap(aP - aH)) * rP < 0.1 && Math.abs(rP - rH) < 0.1) break
      angT += wrap(aP - aH); RT += rP - rH
    }
    // 消擺：臂頭追著吊物走（熟手的「跟鉤」），擺動很快就停
    const luffT = cr.luffAng
    let calm = 0
    for (let i = 0; i < 120 * 25; i++) {
      const v = cr.parts.Hk.body.linvel(), t = tipW(), s1 = sl(), er = sim.math.norm({ x: t.x - s1.x, y: 0, z: t.z - s1.z }), et = sim.math.cross({ x: 0, y: 1, z: 0 }, er)
      const R = cr.radius, L = SP.crane.tip.x + cr.teleExt, vt = v.x * et.x + v.z * et.z, vr = v.x * er.x + v.z * er.z
      C.swing = sat(10 * (angT - cr.swingAng) + 0.8 * vt / (R * SP.crane.swingSpeed))
      C.luff = sat(25 * (luffT - cr.luffAng) - 0.8 * vr / (L * Math.sin(cr.luffAng) * SP.crane.luffSpeed))
      if (hookY != null) { const e = hookY - pos(cr.parts.Hk.body).y; C.hoist = Math.abs(e) < 0.03 ? 0 : sat(e * 2) }
      calm = Math.hypot(v.x, v.z) < 0.08 ? calm + 1 : 0
      if (calm > 90) break
      yield
    }
    C.swing = C.luff = 0
    C.hoist = 0
  }
  function* craneDriveTo(p, say) {
    const Cb = cr.parts.Cr.body
    if (cr.outrig !== 'stowed') { say('先收起支撐腳（N）：油壓腳先收、橫樑再縮回，車重改由 8 顆輪胎承受'); sim.craneOutriggers(); yield* wait(20, () => cr.outrig === 'stowed') }
    say('放開駐車煞車（空白鍵），按 ↑ 前進，←→ 轉向'); D.park = false; D.reverse = false; yield* wait(1)
    for (let i = 0; i < 120 * 60; i++) {
      const c = pos(Cb), yaw = yawOf(Cb), fx = Math.cos(yaw), fz = -Math.sin(yaw)
      const dx = p.x - c.x, dz = p.z - c.z, along = dx * fx + dz * fz, v = cr.drv.speed
      const e = wrap(Math.atan2(-dz, dx) - yaw)
      D.steer = along > 3 ? sat(e * 2.2) : 0
      const vT = Math.min(3.0, Math.max(0, along) * 0.45)
      D.throttle = v < vT - 0.2 ? sat((vT - v) * 0.8) : 0; D.brake = v > vT + 0.3 || along < 0.3 ? sat((v - vT) * 0.8 + (along < 0.3 ? 0.6 : 0)) : 0
      if (along < 0.4 && Math.abs(v) < 0.08) break
      yield
    }
    D.throttle = 0; D.brake = 1; yield* wait(1.5); D.park = true; D.brake = 0
    say('到定位，拉起駐車煞車（空白鍵）'); yield* wait(1)
  }

  // ---------- 拖車 ----------
  function* truckDrive(vT, dist, say, stop) {
    const T0 = pos(tk.trailer.body)
    I.park = false; I.reverse = false
    for (let i = 0; i < 120 * 80; i++) {
      const v = tk.speed, d = Math.hypot(pos(tk.trailer.body).x - T0.x, pos(tk.trailer.body).z - T0.z)
      const yaw = yawOf(tk.tractor.body), zc = pos(tk.tractor.body).z
      I.steer = sat(-yaw * 3 + zc * 0.15)
      I.throttle = v < vT ? sat((vT - v) * 0.6 + 0.2) : 0; I.brake = 0
      if (d > dist || (stop && stop())) break
      yield
    }
    I.throttle = 0
    for (let i = 0; i < 120 * 20 && Math.abs(tk.speed) > 0.05; i++) { I.brake = 0.7; yield }
    I.brake = 0; I.park = true; I.steer = 0
  }

  // ---------- 課程內容 ----------
  const s = () => sim.telemetry()
  const lessons = {
    exc: {
      title: '挖土機：挖土裝車',
      demo: function* (say) {
        zeroExc()
        const mound = { x: -6.5, z: -11 }
        yield* excDigCycle(mound, say)
        say(`斗內約 ${sim.dig.V.toFixed(2)} m³ 土、${(sim.dig.mass / 1000).toFixed(2)} t（鬆土 1.8 t/m³）`); yield* wait(1.5)
        yield* excDump(say)
        say(`倒好了：板車上已有 ${(sim.dig.onDeck * 1.8).toFixed(2)} t 土。土堆被挖出一個凹洞，會依安息角慢慢塌平。`)
        yield* excMove({ r: 6.0, y: 3.5, phi: -1.6 }, 2.5, null)
        zeroExc(); yield* wait(1)
      },
      steps: [
        { text: '用 Q／E 把上部迴轉朝向土堆（左後方那堆土）', check: (st) => { const y = yawTo({ x: -6.5, z: -11 }); return Math.abs(wrap(y - swingYaw())) < 0.35 } },
        { text: '用 I／K 放下大臂、J／L 收放小臂，讓斗齒插進土裡', check: () => sim.dig.cut > 0.01 || sim.dig.V > 0.05 },
        { text: '收小臂往回拖、U 收斗，把斗裝到 0.4 m³ 以上', check: () => sim.dig.V >= 0.4 },
        { text: '抬大臂，迴轉到板車上方（斗口保持朝上）', check: () => { const d = deckPoint(), k = sim.exc.parts.K.body.translation(); return Math.hypot(k.x - d.x, k.z - d.z) < 3.5 && k.y > 2.0 } },
        { text: '按 O 打開挖斗，把土倒在板車上', check: (st, base) => sim.dig.onDeck > base.onDeck + 0.25 },
      ],
    },
    crane: {
      title: '吊車：開到定位、撐腳、吊物上板車',
      demo: function* (say) {
        zeroCrane()
        yield* craneDriveTo({ x: 8, z: -14 }, say)
        say('放下支撐腳（N）：橫樑先伸出，再放油壓腳把車撐離地，四支腳平均受力'); sim.craneOutriggers(); yield* wait(25, () => cr.outrig === 'set')
        yield* wait(2)
        const L = cr.loads.find(l => l.name.startsWith('混凝土')), lp = pos(L.rec.body)
        say('同時起臂（I）、伸臂（L）、迴轉（Q/E），吊鉤一邊放下（O），移到混凝土塊正上方')
        yield* craneGoto({ luff: 0.8, tele: 2, hookY: lp.y + 0.5 + L.slingL + 1.0 })
        yield* hookOver(lp, lp.y + 0.5 + L.slingL + 1.0)
        say('吊鉤放到吊帶長度內'); yield* hookToHeight(lp.y + 0.5 + L.slingL - 0.4)
        say('掛上吊帶（G），慢慢起吊：注意負荷率'); sim.craneHook(); yield* wait(1)
        const d = deckPoint(), carryY = d.y + 1.2 + 1.0 + L.slingL + 0.5
        yield* hookToHeight(carryY)
        say('伸臂、迴轉到板車上方：作業半徑變大，額定吊重變小（看負荷率），力矩限制器會擋住超載')
        yield* craneGoto({ tele: 9, hookY: carryY })
        yield* hookOver({ x: d.x + 1.2, y: 0, z: d.z }, carryY)
        say('慢慢放下到甲板上，鬆開吊帶')
        yield* hookToHeight(d.y + 0.5 + L.slingL * 0.9); yield* wait(1)
        sim.craneHook(); yield* hookToHeight(d.y + L.slingL + 2)
        say('完成！吊物壓在板車上，板車輪胎荷重增加了。')
        zeroCrane(); yield* wait(2)
      },
      steps: [
        { text: '支撐腳已收好。按空白鍵放開駐車煞車，用 ↑ ←→ 開到前方地上的黃色圈（停穩）', check: () => { const c = pos(cr.parts.Cr.body); return Math.hypot(c.x - 8, c.z + 14) < 2.5 && Math.abs(cr.drv.speed) < 0.15 } },
        { text: '停好後按 N 放下支撐腳', check: () => cr.outrig === 'set' },
        { text: '用 Q/E、I/K、L/J、U/O 把吊鉤放到混凝土塊上方，按 G 掛上', check: () => !!cr.attached },
        { text: '吊起來放到板車上，按 G 解開', check: () => { const L = cr.loads.find(l => l.name.startsWith('混凝土')); return !cr.attached && sim.damage.payload >= L.mass - 1 } },
      ],
      marker: { x: 8, z: -14 },
    },
    truck: {
      title: '拖車：超載會怎樣',
      demo: function* (say) {
        I.throttle = I.brake = I.steer = 0
        say('先空車開一段：12 t 板車＋9 t 拖車頭，輪胎荷重都在額定內'); yield* truckDrive(6, 30, say)
        say('停車加載：每次放一塊 5 t 鋼板，看「板車載重」和每顆輪胎的負荷率')
        for (let k = 0; k < 9; k++) { sim.addPlate(5000); yield* wait(1.2) }
        yield* wait(2)
        say(`現在載了 ${(sim.damage.payload / 1000).toFixed(0)} t，額定 30 t，超載 ${(sim.damage.ratio * 100 - 100).toFixed(0)}%`); yield* wait(2)
        say('超載上路：輪胎持續過熱磨損、過減速丘時彈簧吃到底，損壞會一個一個出現')
        yield* truckDrive(8.5, 260, say, () => sim.damage.log.length >= 3)
        const n = sim.damage.log.length
        say(n ? `出現損壞，立刻停車：${sim.damage.log.slice(0, 3).map(e => e.msg).join('；')}。打開監控面板（M）可以看每顆輪胎的負荷率和胎損。` : '這趟還撐著，但輪胎損耗已經累積（看監控面板的胎損%）')
        yield* wait(4)
      },
      steps: [
        { text: '按「加 5 t 鋼板」幾次，讓板車超載到 130% 以上', check: () => sim.damage.ratio > 1.3 },
        { text: '按空白鍵放開駐車煞車，↑ 開到 25 km/h 以上', check: () => tk.speed * 3.6 > 25 },
        { text: '繼續開（可以去壓減速丘），直到出現損壞', check: () => sim.damage.log.length > 0 },
      ],
    },
  }
  return { set dbg(f) { dbg = f }, lessons, fk, ik, hold, wait, excMove, hookOver, craneDriveTo, truckDrive, yawOf }
}
