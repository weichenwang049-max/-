// ---------------- 連線：房主跑物理，其他人送搖桿量、收畫面狀態 ----------------
const R3 = x => Math.round(x * 1000) / 1000
const NET = {
  online: false, isHost: true, myId: 0, myName: '', room: '', host: 0, seats: { exc: null, truck: null, crane: null, heavy: null }, players: [],
  ws: null, inputs: {}, lastIn: 0, inSent: null, events: [], evSeq: 0, evSeen: 0, snapT: 0, telT: 0, soilT: 0, soilSent: -1,
  buf: [], lastTel: null, epoch: 0, gotFirst: false, plates: 0, needFull: false,
  connect(room, name) {
    this.myName = name; this.room = room
    const proto = location.protocol === 'https:' ? 'wss://' : 'ws://'
    const ws = this.ws = new WebSocket(proto + location.host + '/ws')
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', room, name }))
    ws.onmessage = e => this.onMsg(JSON.parse(e.data))
    ws.onclose = () => { if (this.online) { toast('連線中斷，改成單人繼續'); this.online = false; this.isHost = true; netUI() } }
  },
  onMsg(m) {
    if (m.t === 'welcome') { this.myId = m.id; this.room = m.room; this.online = true; history.replaceState(null, '', '?room=' + m.room); netUI() }
    else if (m.t === 'full') { toast('房間已滿（最多 4 人）'); lobbyShow(true) }
    else if (m.t === 'error') { toast(m.msg); lobbyShow(true) }
    else if (m.t === 'roster') {
      const wasHost = this.isHost
      this.host = m.host; this.seats = m.seats; this.players = m.players; this.isHost = m.host === this.myId
      if (this.isHost && !wasHost && this.gotFirst) { toast('你接手當房主（物理改在你的裝置上跑）'); this.takeOver() }
      const mine = Object.keys(this.seats).find(v => this.seats[v] === this.myId) || 'spot'
      if (mine !== active) setMode(mine)
      netUI()
    }
    else if (m.t === 'busy') toast('那台車有人在開了')
    else if (m.t === 'need') { this.needFull = true }
    else if (m.t === 'in') this.inputs[m.v] = { a: m.a, t: performance.now(), id: m.id }
    else if (m.t === 'act') doAct(m.a, m.name)
    else if (m.t === 'snap') this.onSnap(m)
    else if (m.t === 'tel') this.lastTel = m.d
    else if (m.t === 'chat') toast(m.name + '：' + m.s)
  },
  claim(v) { if (this.ws && this.online) this.ws.send(JSON.stringify({ t: 'claim', v: v === 'spot' ? null : v })) },
  sendInput(veh, a) {
    const now = performance.now(); if (!a || now - this.lastIn < 50) return
    const s = JSON.stringify(a); if (s === this.inSent && now - this.lastIn < 500) return
    this.lastIn = now; this.inSent = s; this.ws.send('{"t":"in","a":' + s + '}')
  },
  sendAct(name) { this.ws.send(JSON.stringify({ t: 'act', a: name })) },
  remoteInput(veh) { const x = this.inputs[veh]; if (!x || this.seats[veh] !== x.id || performance.now() - x.t > 1000) return null; return x.a },
  event(msg) { if (!this.online || !this.isHost) return; this.events.push({ s: ++this.evSeq, m: msg }); if (this.events.length > 8) this.events.shift() },

  // ---- 房主：打包狀態 ----
  makeSnap(full) {
    const b = []
    for (const r of sim.bodies) { if (r.body.isFixed()) continue; const p = r.body.translation(), q = r.body.rotation(), v = r.body.linvel(), w = r.body.angvel(); b.push(R3(p.x), R3(p.y), R3(p.z), R3(q.x), R3(q.y), R3(q.z), R3(q.w), R3(v.x), R3(v.y), R3(v.z), R3(w.x), R3(w.y), R3(w.z)) }
    const wh = []
    for (const w of [...sim.truck.wheels, ...sim.crane.drv.wheels, ...sim.heavy.drv.wheels]) { const c = w.center || { x: 0, y: -99, z: 0 }; wh.push(R3(c.x), R3(c.y), R3(c.z), R3(w.defl), R3(w.steerAng || 0), R3(w.omega), Math.round(w.p / 1000), w.burst ? 1 : 0) }
    const cr = sim.crane, dg = sim.dig, dm = sim.damage, tk = sim.truck
    const s = { t: 'snap', ep: this.epoch, tm: R3(sim.time), b, wh, np: this.plates,
      tr: sim.exc.tracks.map(t => R3(t.vBelt || 0)),
      cr: this.crState(cr), hv: this.crState(sim.heavy),
      tk: [tk.rampState, tk.chains.length ? 1 : 0, sim.input.park ? 1 : 0, sim.input.reverse ? 1 : 0],
      dg: [R3(dg.V), R3(dg.onDeck), R3(dg.spilled), dg.deckSoil.map(q => [R3(q.x), R3(q.z), R3(q.V)])],
      dm: [R3(dm.frame), dm.frameBent ? 1 : 0, Math.round(dm.payload), R3(dm.ratio), dm.log.length, dm.log.slice(-6)],
      ev: this.events, mi: missionState() }
    const now = performance.now()
    if (full || (sim.soil.version !== this.soilSent && now - (this.soilAt || 0) > 500)) { this.soilAt = now; this.soilSent = sim.soil.version; s.sv = sim.soil.version; s.sh = Array.from(sim.soil.h, x => Math.round(x * 100)) }
    return JSON.stringify(s)
  },
  hostTick(dt) {
    if (!this.online || !this.isHost || !this.ws || this.ws.readyState !== 1) return
    this.snapT -= dt; this.telT -= dt; this.soilT -= dt
    if (this.snapT <= 0) {
      this.snapT = 1 / 15
      const full = this.needFull || this.soilT <= 0; if (full) { this.needFull = false; this.soilT = 4 }
      this.ws.send(this.makeSnap(full))
    }
    if (this.telT <= 0) { this.telT = 0.2; this.ws.send('{"t":"tel","d":' + JSON.stringify(sim.telemetry()) + '}') }
  },

  crState(cr) { return [R3(cr.teleExt || 0), R3(cr.beam), R3(cr.jack), cr.outrig, R3(cr.L0), cr.lmiOn ? 1 : 0, cr.attached ? sim.loads.indexOf(cr.attached) : -1, cr.drv.park ? 1 : 0, cr.drv.reverse ? 1 : 0, R3(cr.drv.speed), Math.round(cr.cw || 0), Math.round(cr.cwTarget || 0)] },
  crApply(cr, a) {
    const [te, bm, jk, out, L0, lmi, att, pk, rv, sp, cw, cwT] = a
    cr.teleExt = te; cr.beam = bm; cr.jack = jk; cr.outrig = out; cr.L0 = L0; cr.lmiOn = !!lmi; cr.drv.park = !!pk; cr.drv.reverse = !!rv; cr.drv.speed = sp
    if (cw != null) { cr.cw = cw; cr.cwTarget = cwT }
    const L = att >= 0 ? sim.loads[att] : null
    if (L !== cr.attached) { cr.attached = L; cr.slings = L ? L.points.map(pt => ({ load: L, pt, L0: L.slingL, T: 0 })) : [] }
  },
  // ---- 其他人：收狀態、內插 ----
  onSnap(m) {
    if (this.isHost) return
    if (m.ep !== this.epoch) { this.epoch = m.ep; this.buf = []; this.plates = 0; resetWorld(ONLINE_SCENE); this.gotFirst = false }
    while (this.plates < m.np) { sim.addPlate(5000); this.plates++ }
    m.at = performance.now(); this.buf.push(m); if (this.buf.length > 6) this.buf.shift()
    this.gotFirst = true
    // 不需要內插的狀態直接套用最新的
    let i = 0
    for (const w of [...sim.truck.wheels, ...sim.crane.drv.wheels, ...sim.heavy.drv.wheels]) { const a = m.wh.slice(i, i + 8); i += 8; w.center = a[1] < -50 ? null : { x: a[0], y: a[1], z: a[2] }; w.defl = a[3]; w.steerAng = a[4]; w.omega = a[5]; w.p = a[6] * 1000; w.burst = !!a[7] }
    sim.exc.tracks.forEach((t, k) => { t.vBelt = m.tr[k] })
    this.crApply(sim.crane, m.cr); if (m.hv) this.crApply(sim.heavy, m.hv)
    const [rs, ch, park, rev] = m.tk
    sim.truck.rampState = rs; if (!!ch !== !!sim.truck.chains.length) sim.tieDown(!!ch); sim.input.park = !!park; sim.input.reverse = !!rev
    const [V, onDeck, sp2, piles] = m.dg
    sim.dig.V = V; sim.dig.onDeck = onDeck; sim.dig.spilled = sp2; sim.dig.deckSoil.length = 0; for (const [x, z, pv] of piles) sim.dig.deckSoil.push({ x, z, V: pv })
    const [fr, bent, pay, ratio, nlog, log] = m.dm, D = sim.damage
    D.frame = fr; D.frameBent = !!bent; D.payload = pay; D.ratio = ratio; D.log.length = 0; for (let k = 0; k < nlog - log.length; k++) D.log.push({ t: 0, msg: '' }); D.log.push(...log)
    if (m.sh && m.sv !== this.soilVer) { this.soilVer = m.sv; const h = sim.soil.h; for (let k = 0; k < h.length; k++) h[k] = m.sh[k] / 100; sim.soil.rebuild() }
    for (const e of m.ev) if (e.s > this.evSeen) { this.evSeen = e.s; toast(e.m) }
    missionApply(m.mi)
  },
  clientTick() {
    if (!this.online || this.isHost || this.buf.length === 0) return
    const rt = performance.now() - 110, buf = this.buf
    let a = buf[0], b = buf[0]
    for (let k = 0; k < buf.length; k++) { if (buf[k].at <= rt) a = buf[k]; if (buf[k].at >= rt) { b = buf[k]; break } b = buf[k] }
    const u = b.at > a.at ? Math.max(0, Math.min(1, (rt - a.at) / (b.at - a.at))) : 1
    let i = 0
    for (const r of sim.bodies) {
      if (r.body.isFixed()) continue
      const A = a.b, B = b.b; if (i + 13 > B.length || i + 13 > A.length) break
      const L = k => A[i + k] + (B[i + k] - A[i + k]) * u
      let qa = [A[i + 3], A[i + 4], A[i + 5], A[i + 6]], qb = [B[i + 3], B[i + 4], B[i + 5], B[i + 6]]
      if (qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3] < 0) qb = qb.map(x => -x)
      const q = qa.map((x, k) => x + (qb[k] - x) * u), n = Math.hypot(...q) || 1
      r.body.setTranslation({ x: L(0), y: L(1), z: L(2) }, false); r.body.setRotation({ x: q[0] / n, y: q[1] / n, z: q[2] / n, w: q[3] / n }, false)
      r.body.setLinvel({ x: B[i + 7], y: B[i + 8], z: B[i + 9] }, false); r.body.setAngvel({ x: B[i + 10], y: B[i + 11], z: B[i + 12] }, false)
      i += 13
    }
  },
  // 房主離開，我接手：用目前的畫面狀態繼續跑物理
  takeOver() { this.buf = []; this.events = []; this.evSeq = this.evSeen; this.needFull = true; acc = 0 },
}
