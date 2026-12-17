// 畫面、操作、監控後台（物理在 sim.js，畫面與物理分離）
const T = THREE
const { createSim, SPEC, math } = SIM
const $ = id => document.getElementById(id)

let marker = null, tutor = null, tutSpeed = 2
let sim, scene, camera, renderer, sky, trackViz = null, craneViz = {}, meshes = [], wheelViz = [], cylViz = [], chainViz = [], active = 'exc'
const keys = {}
const cam = { yaw: 2.0, pitch: 0.38, dist: 26, target: new T.Vector3() }

function makeShapeMesh(s) {
  const mat = new T.MeshStandardMaterial({ color: s.color ?? 0x888888, roughness: 0.7, metalness: s.color === 0x6f7a80 || s.color === 0x4a4f52 ? 0.6 : 0.15 })
  let g
  if (s.type === 'box') { g = new T.BoxGeometry(s.dims[0] * 2, s.dims[1] * 2, s.dims[2] * 2) }
  else {
    const sh = new T.Shape(s.pts.map(([x, y]) => new T.Vector2(x, y)))
    g = new T.ExtrudeGeometry(sh, { depth: s.hz * 2, bevelEnabled: false })
    g.translate(0, 0, -s.hz + (s.z0 || 0))
    if (s.type === 'hull' || s.type === 'hullz' || s.type === 'prism') g.computeVertexNormals()
  }
  const surf = Object.keys(SPEC.surfaces).find(k => SPEC.surfaces[k].color === s.color)
  const gm = surf && MODELS.groundMaterial(surf)
  if (gm) {
    if (gm.map) { gm.map = gm.map.clone(); gm.map.needsUpdate = true; const sx = s.type === 'box' ? s.dims[0] * 2 : 17, sz = s.type === 'box' ? s.dims[2] * 2 : 6.4; const tile = surf === 'asphalt' ? 12 : surf === 'steel' ? 1.2 : 4; gm.map.repeat.set(sx / tile, sz / tile) }
    mat.dispose()
  }
  const m = new T.Mesh(g, gm || mat)
  if (s.type === 'box') { m.position.set(s.offset.x, s.offset.y, s.offset.z); m.quaternion.set(s.rot.x, s.rot.y, s.rot.z, s.rot.w) }
  m.castShadow = m.receiveShadow = true
  return m
}

function fitView() { const open = !$('panel').hidden, pw = open && innerWidth > 800 ? Math.min(470, innerWidth * 0.48) : 0, ph = open && innerWidth <= 800 ? innerHeight * 0.42 : 0; camera.aspect = innerWidth / innerHeight; camera.setViewOffset(innerWidth, innerHeight, pw / 2, ph / 2, innerWidth, innerHeight); camera.updateProjectionMatrix() }
function build() {
  meshes = []; wheelViz = []; cylViz = []; chainViz = []; craneViz = { crane: { ropes: [], slings: [] }, heavy: { ropes: [], slings: [] } }; trackViz = null; deckPiles = []; for (const k in lever) delete lever[k]
  scene = new T.Scene()
  scene.background = new T.Color(0xbfd4e4)
  scene.fog = new T.Fog(0xbfd4e4, 80, 260)
  camera = new T.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 600)
  if (!renderer) {
    renderer = new T.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer:coarse)').matches ? 1 : 1.5)); renderer.setSize(innerWidth, innerHeight)
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95
    $('view').append(renderer.domElement)
  }
  sky = MODELS.init(renderer, scene)
  const sun = new T.DirectionalLight(0xfff1dc, 2.6); sun.position.set(-30, 50, 25); sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 150 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.06; sun.target.position.set(0, 0, 0); scene.add(sun.target); window.__sun = sun
  scene.add(sun, new T.HemisphereLight(0xe6f0ff, 0x7a6a55, 0.35))
  for (const rec of sim.bodies) addBodyMesh(rec)
  sim.onSpawn = addBodyMesh
  buildSoil()
  DEMOV.build(scene)
  if (!SOLO && !DEMO) { const z = new T.Mesh(new T.RingGeometry(ZONE.r - 0.6, ZONE.r, 64), new T.MeshBasicMaterial({ color: 0x40e070, side: T.DoubleSide, transparent: true, opacity: 0.75 })); z.rotation.x = -Math.PI / 2; z.position.set(ZONE.x, 0.03, ZONE.z); scene.add(z)
    const fl = new T.Mesh(new T.CircleGeometry(ZONE.r - 0.6, 64), new T.MeshBasicMaterial({ color: 0x40e070, transparent: true, opacity: 0.12 })); fl.rotation.x = -Math.PI / 2; fl.position.set(ZONE.x, 0.025, ZONE.z); scene.add(fl) }
  if (!DEMO) { const h = BASE200.half, sq = new T.Shape(); sq.moveTo(-h, -h); sq.lineTo(h, -h); sq.lineTo(h, h); sq.lineTo(-h, h); sq.closePath(); const ho = new T.Path(); ho.moveTo(-h + 0.35, -h + 0.35); ho.lineTo(-h + 0.35, h - 0.35); ho.lineTo(h - 0.35, h - 0.35); ho.lineTo(h - 0.35, -h + 0.35); ho.closePath(); sq.holes.push(ho)
    const b = new T.Mesh(new T.ShapeGeometry(sq), new T.MeshBasicMaterial({ color: 0xffc400, side: T.DoubleSide, transparent: true, opacity: 0.85 })); b.rotation.x = -Math.PI / 2; b.position.set(BASE200.x, 0.03, BASE200.z); scene.add(b) }
  marker = new T.Mesh(new T.RingGeometry(2.2, 2.6, 40), new T.MeshBasicMaterial({ color: 0xffd400, side: T.DoubleSide, transparent: true, opacity: 0.8 })); marker.rotation.x = -Math.PI / 2; marker.position.set(8, 0.03, -14); marker.visible = false; scene.add(marker)
  // 輪胎：位置群組 → 壓扁群組 → 轉動網格（精細胎面與輪圈）
  for (const w of [...sim.truck.wheels, ...sim.crane.drv.wheels, ...sim.heavy.drv.wheels]) {
    const pos = new T.Group(), squash = new T.Group(), spin = MODELS.wheel(w)
    squash.add(spin); pos.add(squash); scene.add(pos)
    wheelViz.push({ w, pos, squash, spin, ang: 0 })
  }
  for (const c of Object.values(sim.exc.cyl)) {
    const n = c.name === '大臂油缸' ? 2 : 1, parts = []
    for (let k = 0; k < n; k++) parts.push(MODELS.cylinder(scene))
    cylViz.push({ c, parts, n })
  }
  const ropeMat = new T.MeshStandardMaterial({ color: 0x9aa0a4, metalness: 0.9, roughness: 0.35 }), slingMat = new T.MeshStandardMaterial({ color: 0xe0b020, roughness: 0.7 })
  for (const [key, cr, nm, Lmin, nRope] of [['crane', sim.crane, '變幅油缸', 2.3, 4], ['heavy', sim.heavy, '重吊變幅油缸', 3.0, 8]]) {
    const Cs = cr.C, P = cr.parts, V = craneViz[key]
    cylViz.push({ c: { name: nm, parent: P.Up, child: P.Bm, base: Cs.luffBase, rod: Cs.luffRod, Lmin }, parts: [MODELS.cylinder(scene, key === 'crane')], n: 1 })
    for (let k = 0; k < nRope; k++) { const m = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6), ropeMat); m.castShadow = true; scene.add(m); V.ropes.push(m) }
    for (let k = 0; k < 4; k++) { const m = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6), slingMat); scene.add(m); V.slings.push(m) }
  }
  fitView()
}

function addBodyMesh(rec) {
  const g = new T.Group(); scene.add(g)
  const model = MODELS.build(rec)
  if (model) { g.add(model.g); if (rec.name === '下部行走體') trackViz = model.data
    const key = rec.vehicle === 'heavy' ? 'heavy' : 'crane', V = craneViz[key]
    if (rec.name === '吊臂伸縮節' || rec.name === '重吊伸縮節') V.tele = model.data
    if (rec.name === '吊車底盤' || rec.name === '重吊底盤') V.carrier = model.data
    if (rec.name === '重吊上車') V.upper = model.data }
  else for (const s of rec.shapes) g.add(makeShapeMesh(s))
  meshes.push({ rec, g })
  if (rec.name === '挖斗') { bucketSoil = new T.Mesh(new T.SphereGeometry(0.5, 14, 10), soilMat()); bucketSoil.position.set(0.55, -0.42, 0); bucketSoil.castShadow = true; g.add(bucketSoil) }
  if (rec.name === '板車') trailerG = g
}
// ---------- 土堆、斗內土、甲板上的土、落土顆粒 ----------
let soilMesh = null, soilVer = -1, bucketSoil = null, trailerG = null, deckPiles = [], grains = null, _soilMat = null
function soilMat() { if (!_soilMat) { const m = MODELS.groundMaterial('dirt'); _soilMat = m || new T.MeshStandardMaterial({ color: 0x6e5236, roughness: 1 }); if (_soilMat.map) { _soilMat.map = _soilMat.map.clone(); _soilMat.map.wrapS = _soilMat.map.wrapT = T.RepeatWrapping; _soilMat.map.needsUpdate = true } } return _soilMat }
function buildSoil() {
  const so = sim.soil, n = (so.nx + 1) * (so.nz + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = []
  for (let ix = 0; ix <= so.nx; ix++) for (let iz = 0; iz <= so.nz; iz++) { const i = ix * (so.nz + 1) + iz; pos[i * 3] = so.x0 + ix * so.cs; pos[i * 3 + 2] = so.z0 + iz * so.cs; uv[i * 2] = pos[i * 3] / 4; uv[i * 2 + 1] = pos[i * 3 + 2] / 4 }
  for (let ix = 0; ix < so.nx; ix++) for (let iz = 0; iz < so.nz; iz++) { const a = ix * (so.nz + 1) + iz, b = a + so.nz + 1; idx.push(a, a + 1, b, b, a + 1, b + 1) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx)
  soilMesh = new T.Mesh(g, soilMat()); soilMesh.receiveShadow = soilMesh.castShadow = true; scene.add(soilMesh); soilVer = -1
  grains = new T.InstancedMesh(new T.IcosahedronGeometry(0.09, 0), soilMat(), 220); grains.count = 0; grains.frustumCulled = false; grains.castShadow = true; scene.add(grains); grains.data = []
}
const _m4 = new T.Matrix4(), _q = new T.Quaternion(), _s = new T.Vector3(), _p = new T.Vector3()
let lastBucketV = 0
function drawSoil(dt) {
  const so = sim.soil
  if (so.version !== soilVer) { soilVer = so.version; const a = soilMesh.geometry.attributes.position; for (let i = 0; i < so.h.length; i++) a.array[i * 3 + 1] = SPEC.soil.base + so.h[i] - 0.004; a.needsUpdate = true; soilMesh.geometry.computeVertexNormals() }
  const V = sim.dig.V
  if (bucketSoil) { bucketSoil.visible = V > 0.02; const k = Math.cbrt(V / 0.9); bucketSoil.scale.set(1.05 * k, 0.75 * k, 1.0 * k) }
  // 倒土時從刃口掉下的土塊（只是畫面，質量已在物理裡移動）
  if (V < lastBucketV - 1e-4 && grains.data.length < 200) { const K = sim.exc.parts.K.body, tip = sim.toWorld(K, math.V(1.0, -1.0, 0)); for (let k = 0; k < 3; k++) grains.data.push({ p: new T.Vector3(tip.x + (Math.random() - 0.5) * 0.8, tip.y, tip.z + (Math.random() - 0.5) * 0.8), v: new T.Vector3(0, -1, 0), s: 0.6 + Math.random() }) }
  lastBucketV = V
  let n = 0
  for (const gr of grains.data) { gr.v.y -= 9.81 * dt; gr.p.addScaledVector(gr.v, dt); if (gr.p.y > 0.8 && !gr.dead) { _m4.compose(gr.p, _q, _s.setScalar(gr.s)); grains.setMatrixAt(n++, _m4) } else gr.dead = true }
  grains.data = grains.data.filter(g => !g.dead); grains.count = n; grains.instanceMatrix.needsUpdate = true
  // 甲板上的土堆（圓錐，體積守恆）
  while (deckPiles.length < sim.dig.deckSoil.length) { const m = new T.Mesh(new T.ConeGeometry(1, 1, 20, 1), soilMat()); m.castShadow = true; trailerG.add(m); deckPiles.push(m) }
  sim.dig.deckSoil.forEach((q, i) => { const r = Math.cbrt(3 * q.V / (0.5 * Math.PI)), h = 0.5 * r, m = deckPiles[i]; m.scale.set(r, h, r); m.position.set(q.x, 1.0 + h / 2, q.z) })
  // 車架變形：板車中段下彎（畫面）
  if (trailerG && trailerG.children[0]) trailerG.children[0].rotation.z = sim.damage.frameBent ? -0.018 : 0
}
const tv = (p) => new T.Vector3(p.x, p.y, p.z)
function placeRod(mesh, A, B, r) {
  const d = new T.Vector3().subVectors(B, A), L = d.length()
  mesh.position.copy(A).addScaledVector(d, 0.5); mesh.scale.set(r, L, r)
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
}
const CYL_R = { '變幅油缸': [0.19, 0.12], '重吊變幅油缸': [0.3, 0.2], '大臂油缸': [0.08, 0.045], '小臂油缸': [0.095, 0.052], '挖斗油缸': [0.08, 0.045] }

function draw(dt) {
  for (const { rec, g } of meshes) {
    const p = rec.body.translation(), q = rec.body.rotation()
    g.position.set(p.x, p.y, p.z); g.quaternion.set(q.x, q.y, q.z, q.w)
  }
  for (const v of wheelViz) {
    const w = v.w, b = w.body.body, q = b.rotation()
    const c = w.center || sim.toWorld(b, math.add(w.mount, math.V(0, -w.L0, 0)))
    v.pos.position.set(c.x, c.y, c.z)
    const steer = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), w.steerAng || 0)
    v.pos.quaternion.set(q.x, q.y, q.z, q.w).multiply(steer)
    const k = w.defl / w.R
    v.squash.scale.set(1 + k * 0.6, 1 - k * 0.5, 1 + k * 0.9)
    v.squash.position.y = -w.defl * 0.5
    v.ang -= w.omega * dt; v.spin.rotation.z = v.ang
  }
  for (const v of cylViz) {
    const c = v.c, pb = c.parent.body, cb = c.child.body, [rb, rr] = CYL_R[c.name] || [0.08, 0.045]
    v.parts.forEach((pt, k) => {
      const dz = v.n === 2 ? (k ? 0.38 : -0.38) : 0
      let A, B
      if (c.base) { A = tv(sim.toWorld(pb, math.add(c.base, math.V(0, 0, dz)))); B = tv(sim.toWorld(cb, math.add(c.rod, math.V(0, 0, dz)))) }
      else { A = tv(sim.toWorld(pb, math.V(0.45, 0.4, 0))); B = tv(sim.toWorld(cb, math.V(-0.12, 0.28, 0))) }
      // 缸筒長度固定（實際油缸缸筒不會伸縮），活塞桿露出長度隨距離變化
      const L = A.distanceTo(B), Lb = Math.max(0.3, (c.Lmin && isFinite(c.Lmin) ? c.Lmin : L * 0.8) * 0.92)
      const dir = new T.Vector3().subVectors(B, A).normalize(), mid = A.clone().addScaledVector(dir, Math.min(Lb, L - 0.08))
      placeRod(pt.a, A, mid, rb); placeRod(pt.b, mid.clone().addScaledVector(dir, -0.1), B, rr)
      pt.hoseL.visible = false
    })
  }
  // 吊車鋼索、吊帶、伸縮臂節
  for (const [key, cr] of [['crane', sim.crane], ['heavy', sim.heavy]]) {
    const P = cr.parts, C = cr.C, V = craneViz[key], big = key === 'heavy', n = V.ropes.length
    MODELS.updateCraneTele(V.tele, cr.teleExt || 0); MODELS.updateOutriggers(V.carrier, cr.beam, cr.jack); MODELS.updateCounterweight(V.upper, cr.cw || 0)
    V.ropes.forEach((m, k) => { const z = (big ? -0.3 : -0.2) + k * (big ? 0.086 : 0.13), A = tv(sim.toWorld(P.Tl.body, math.V(C.tip.x, C.tip.y - (big ? 0.42 : 0.3), z))), B = tv(sim.toWorld(P.Hk.body, math.V(0, big ? 0.18 : 0.1, z * 0.75))); placeRod(m, A, B, big ? 0.014 : 0.011) })
    V.slings.forEach((m, k) => { const s = cr.slings[k]; m.visible = !!s; if (!s) return; const A = tv(sim.toWorld(P.Hk.body, math.V(0, big ? -1.0 : -0.62, 0))), B = tv(sim.toWorld(s.load.rec.body, s.pt)); placeRod(m, A, B, big ? 0.035 : 0.02) })
  }
  // 綁鏈
  while (chainViz.length > sim.truck.chains.length) scene.remove(chainViz.pop())
  sim.truck.chains.forEach((ch, i) => {
    if (!chainViz[i]) { const l = new T.Line(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0xffd400 })); scene.add(l); chainViz[i] = l }
    const a = sim.toWorld(ch.a.body, ch.pa), b = sim.toWorld(ch.b.body, ch.pb)
    chainViz[i].geometry.setFromPoints([tv(a), tv(b)])
    chainViz[i].material.color.setHex(ch.T > 30e3 ? 0xff5030 : 0xffd400)
  })
  // 相機跟隨
  const cf = active === 'heavy' ? sim.heavy : sim.crane, hk = cf.parts.Hk.body.translation(), su = cf.parts.Up.body.translation()
  const focus = active === 'exc' ? sim.exc.parts.U.body.translation() : active === 'truck' || active === 'spot' ? sim.truck.trailer.body.translation() : { x: (hk.x + su.x) / 2, y: Math.max(0, (hk.y + su.y) / 2 - 1.5), z: (hk.z + su.z) / 2 }
  const fx = active === 'truck' ? 6 : 0
  const lk = window.__dbg && window.__dbg.lock
  if (lk) cam.target.set(lk[0], lk[1], lk[2]); else cam.target.lerp(new T.Vector3(focus.x + fx, focus.y + 1.5, focus.z), 0.08)
  camera.position.set(cam.target.x + cam.dist * Math.cos(cam.pitch) * Math.cos(cam.yaw), cam.target.y + cam.dist * Math.sin(cam.pitch), cam.target.z + cam.dist * Math.cos(cam.pitch) * Math.sin(cam.yaw))
  camera.lookAt(cam.target)
  if (trackViz) MODELS.updateTracks(trackViz, sim.exc.tracks, dt)
  drawSoil(dt)
  if (sim.demo) DEMOV.draw(dt, meshes)
  if (marker) marker.visible = !!(tutor && tutor.phase === 'practice' && tutor.lesson.marker && tutor.step === 0)
  sky.position.copy(camera.position)
  if (window.__sun) { __sun.position.set(cam.target.x - 30, 50, cam.target.z + 25); __sun.target.position.copy(cam.target) }
  renderer.render(scene, camera)
}

// ---------------- 操作 ----------------
const axes = { travel: ['w', 's'], turn: ['a', 'd'], swing: ['q', 'e'], boom: ['i', 'k'], arm: ['j', 'l'], bucket: ['u', 'o'] }
const lever = {}
// 本機操作量：鍵盤＋手機觸控搖桿，只產生「自己這台車」的搖桿量
function localPacket(dt, veh) {
  const ramp = (name, target, rate = 2.5) => { lever[name] = (lever[name] || 0) + Math.max(-rate * dt, Math.min(rate * dt, target - (lever[name] || 0))); return lever[name] }
  const ax = ([a, b]) => (keys[a] ? 1 : 0) - (keys[b] ? 1 : 0)
  const t = TOUCH.state, dz = v => Math.abs(v) < 0.12 ? 0 : v
  const lx = dz(t.lx), ly = dz(t.ly), rx = dz(t.rx), ry = dz(t.ry)
  const cl = v => Math.max(-1, Math.min(1, v))
  if (veh === 'exc') {
    const drive = t.drive
    return { travel: ramp('travel', cl(ax(['w', 's']) + (drive ? ly : 0))), turn: ramp('turn', cl(ax(['a', 'd']) - (drive ? lx : 0))),
      swing: ramp('swing', cl(ax(['q', 'e']) - (drive ? 0 : lx))), arm: ramp('arm', cl(ax(['j', 'l']) + (drive ? 0 : ly))),
      boom: ramp('boom', cl(ax(['i', 'k']) + (drive ? 0 : ry))), bucket: ramp('bucket', cl(ax(['u', 'o']) - (drive ? 0 : rx))), aux: ramp('aux', cl(ax(['z', 'x']) + (t.aux || 0)), 4) }
  }
  if (veh === 'truck') return { throttle: ramp('thr', cl((keys.arrowup ? 1 : 0) + Math.max(0, ry)), 1.2), brake: ramp('brk', cl((keys.arrowdown ? 1 : 0) + Math.max(0, -ry)), 3), steer: ramp('steer', cl((keys.arrowleft ? 1 : 0) - (keys.arrowright ? 1 : 0) - lx), 1.2) }
  if (veh === 'crane' || veh === 'heavy') {
    const drive = t.drive
    return { swing: cl(ax(['q', 'e']) - (drive ? 0 : lx)), luff: cl(ax(['i', 'k']) + (drive ? 0 : ly)), tele: cl(ax(['l', 'j']) + (drive ? 0 : rx)), hoist: cl(ax(['u', 'o']) + (drive ? 0 : ry)),
      dThr: ramp('cthr', cl((keys.arrowup ? 1 : 0) + (drive ? Math.max(0, ry) : 0)), 1.2), dBrk: ramp('cbrk', cl((keys.arrowdown ? 1 : 0) + (drive ? Math.max(0, -ry) : 0)), 3), dSteer: ramp('csteer', cl((keys.arrowleft ? 1 : 0) - (keys.arrowright ? 1 : 0) - (drive ? lx : 0)), 1.0) }
  }
  return null
}
// 把某台車的搖桿量寫進物理輸入（沒人開的車搖桿歸零）
function applyPacket(veh, a) {
  const I = sim.input, z = a || {}
  if (veh === 'exc') for (const k of ['travel', 'turn', 'swing', 'boom', 'arm', 'bucket', 'aux']) I[k] = +z[k] || 0
  if (veh === 'truck') { I.throttle = +z.throttle || 0; I.brake = +z.brake || 0; I.steer = +z.steer || 0 }
  if (veh === 'crane' || veh === 'heavy') { const C = veh === 'heavy' ? I.heavy : I.crane, D = veh === 'heavy' ? I.heavyDrive : I.craneDrive; C.swing = +z.swing || 0; C.luff = +z.luff || 0; C.tele = +z.tele || 0; C.hoist = +z.hoist || 0; D.throttle = +z.dThr || 0; D.brake = +z.dBrk || 0; D.steer = +z.dSteer || 0 }
}
function controls(dt) {
  if (tutor && tutor.phase === 'demo') return
  const mine = localPacket(dt, active)
  if (NET.online && !NET.isHost) { NET.sendInput(active, mine); return }
  for (const v of MODES) {
    if (v === active) applyPacket(v, mine)
    else if (NET.online) applyPacket(v, NET.remoteInput(v))
    else applyPacket(v, null)
  }
}
addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT')) return
  const k = e.key.toLowerCase(); keys[k] = true
  if (k === 'tab') { e.preventDefault(); nextMode() }
  if (k === ' ') e.preventDefault()
  if (k.startsWith('arrow')) e.preventDefault()
  const map = { exc: { b: 'chains', f: 'ramps', 1: 'tool:bucket', 2: 'tool:breaker', 3: 'tool:shear', 4: 'tool:grapple', 5: 'tool:pulverizer', c: 'toolNext' }, truck: { ' ': 'park', r: 'reverse', b: 'chains', f: 'ramps', p: 'plate' }, crane: { g: 'hook', x: 'lmi', ' ': 'cpark', r: 'creverse', n: 'outrig', b: 'chains', f: 'ramps' }, heavy: { g: 'hhook', x: 'hlmi', ' ': 'hpark', r: 'hreverse', n: 'houtrig', v: 'cwUp', c: 'cwDown', b: 'chains', f: 'ramps' } }
  const name = (map[active] || {})[k]; if (name) act(name)
  if (k === 'h') toggleHelp()
  if (k === 'm') togglePanel()
  if (k === 't' && !NET.online && !SOLO && !DEMO) toggleTutMenu()
})
// 動作：連線時送給房主執行，單人直接執行
function act(name) { if (NET.online && !NET.isHost) NET.sendAct(name); else doAct(name, NET.myName || '') }
function doAct(name, who) {
  const by = who ? who + '：' : '', D = sim.input.craneDrive
  const say = m => { toast(by + m); NET.event(by + m) }
  switch (name) {
    case 'park': sim.input.park = !sim.input.park; say(sim.input.park ? '拖車駐車煞車' : '拖車放開駐車'); break
    case 'reverse': sim.input.reverse = !sim.input.reverse; say(sim.input.reverse ? '拖車倒車檔' : '拖車前進檔'); break
    case 'cpark': if (sim.crane.outrig !== 'stowed') say('吊車支撐腳還沒收起，不能開車'); else { D.park = !D.park; say(D.park ? '吊車駐車煞車' : '吊車放開駐車，可以開了') } break
    case 'creverse': D.reverse = !D.reverse; say(D.reverse ? '吊車倒車檔' : '吊車前進檔'); break
    case 'hook': say(sim.craneHook().msg); break
    case 'outrig': say(sim.craneOutriggers()); break
    case 'lmi': sim.crane.lmiOn = !sim.crane.lmiOn; say(sim.crane.lmiOn ? '力矩限制器已開啟' : '注意：力矩限制器已關閉，超載會翻車'); break
    case 'hpark': { const H = sim.input.heavyDrive; if (sim.heavy.outrig !== 'stowed') say('200 噸吊車支撐腳還沒收起，不能開車'); else { H.park = !H.park; say(H.park ? '200 噸吊車駐車煞車' : '200 噸吊車放開駐車，可以開了') } } break
    case 'hreverse': { const H = sim.input.heavyDrive; H.reverse = !H.reverse; say(H.reverse ? '200 噸吊車倒車檔' : '200 噸吊車前進檔') } break
    case 'hhook': say('200 噸吊車：' + sim.craneHook(sim.heavy).msg); break
    case 'houtrig': say('200 噸吊車：' + sim.craneOutriggers(sim.heavy)); break
    case 'hlmi': sim.heavy.lmiOn = !sim.heavy.lmiOn; say(sim.heavy.lmiOn ? '200 噸吊車力矩限制器已開啟' : '注意：200 噸吊車力矩限制器已關閉，超載會翻車'); break
    case 'cwUp': say('200 噸吊車：' + sim.craneCounterweight(sim.heavy, 1)); break
    case 'cwDown': say('200 噸吊車：' + sim.craneCounterweight(sim.heavy, -1)); break
    case 'ramps': { const s = sim.truck.rampState; sim.setRamps(s === 'down' || s === 'lowering'); say(s === 'down' || s === 'lowering' ? '收起爬梯' : '放下爬梯') } break
    case 'chains': { const on = !sim.truck.chains.length; sim.tieDown(on); say(on ? '綁鏈固定挖土機' : '解開綁鏈') } break
    case 'plate': if (sim.damage.payload > 80000) say('甲板放不下了'); else { sim.addPlate(5000); NET.plates++; say('放上一塊 5 t 鋼板') } break
    case 'repair': sim.repairTruck(); dmgSeen = 0; say('拖車已修好（輪胎、彈簧、車架）'); break
    case 'restart': restartMission(); say(DEMO ? '拆除場重建好了' : '重新開始任務'); break
    case 'toolNext': if (sim.demo) { const o = SIM.TOOL_ORDER; doAct('tool:' + o[(o.indexOf(sim.exc.tool) + 1) % o.length], who) } break
    default: if (name.startsWith('tool:') && sim.demo) { const r = sim.demo.setTool(name.slice(5)); say(r.msg); setTimeout(() => TOUCH.layout()) } break
  }
}
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false })
addEventListener('blur', () => { for (const k in keys) keys[k] = false })
const RAMP_TXT = { down: '爬梯放下', up: '爬梯收起', raising: '爬梯收起中…', lowering: '爬梯放下中…' }
function status(t) {
  const k = t.truck, e = t.exc
  $('status').textContent = active === 'exc'
    ? `挖土機　履帶 ${e.tracks.map(x => x.vBelt.toFixed(1)).join(' / ')} m/s　傾斜 ${(e.tilt * 57.3).toFixed(1)}°　斗內 ${t.soil.bucketV.toFixed(2)} m³（${(t.soil.bucketMass / 1000).toFixed(2)} t）${t.soil.cut > 0.01 ? '　切削中' : ''}　${RAMP_TXT[k.rampState]}${k.chains.length ? '　已綁鏈' : ''}`
    : `拖車　${(Math.abs(k.speed) * 3.6).toFixed(0)} km/h　${k.rpm.toFixed(0)} rpm　載重 ${(k.payload / 1000).toFixed(1)}／30 t${k.payloadRatio > 1 ? '（超載 ' + ((k.payloadRatio - 1) * 100).toFixed(0) + '%）' : ''}　${k.park ? '駐車煞車' : k.reverse ? '倒車檔' : '前進檔'}　${RAMP_TXT[k.rampState]}${k.chains.length ? '　已綁鏈' : ''}`
  if (active === 'crane' || active === 'heavy') { const c = active === 'heavy' ? t.heavy : t.crane
    $('status').innerHTML = `${active === 'heavy' ? '200 噸吊車　配重 ' + (c.cw / 1000).toFixed(0) + ' t' : '吊車'}　半徑 ${c.radius.toFixed(1)} m　臂長 ${c.boomLen.toFixed(1)} m　仰角 ${(c.luffAng * 57.3).toFixed(0)}°　吊重 ${(c.load / 1000).toFixed(1)} t／額定 ${c.rated.toFixed(1)} t　<b style="color:${c.ratio > 1 ? '#ff5a4a' : c.ratio > 0.9 ? '#ffb020' : '#7fe07f'}">負荷率 ${(c.ratio * 100).toFixed(0)}%</b>${c.attached ? '　吊著：' + c.attached : ''}${c.outrig === 'stowed' ? `<br>行駛　${(Math.abs(c.speed) * 3.6).toFixed(0)} km/h　${c.park ? '駐車煞車中（空白鍵放開）' : c.reverse ? '倒車檔' : '前進檔'}` : ''}${c.warn.length ? '<br><b style="color:#ff8a65">' + c.warn.join('　') + '</b>' : ''}` }
  if (toastT > 0) { toastT -= 0.2; if (toastT <= 0) $('toast').hidden = true }
  { const o = (active === 'heavy' ? sim.heavy : sim.crane).outrig; $('outBtn').textContent = (o === 'set' || o === 'deploying' ? '收起支撐腳' : '放下支撐腳') + ' (N)' }
  $('chainBtn').textContent = sim.truck.chains.length ? '解開綁鏈 (B)' : '綁鏈固定 (B)'; { const lc = active === 'heavy' ? sim.heavy : sim.crane; $('lmiBtn').textContent = lc.lmiOn ? '力矩限制器：開 (X)' : '力矩限制器：關 (X)'; $('lmiBtn').classList.toggle('warnb', !lc.lmiOn) }
  if (active === 'exc' && sim.demo) $('status').textContent += DEMOV.status()
  if (active === 'spot') $('status').textContent = '現場指揮：看整個工地、放鋼板、修拖車。按 Tab 或「換車」去開沒人開的車。'
  $('rampBtn').textContent = (k.rampState === 'down' || k.rampState === 'lowering' ? '收起爬梯' : '放下爬梯') + ' (F)'
}
const MODES = SOLO ? ['heavy'] : DEMO ? ['exc'] : ['exc', 'truck', 'crane', 'heavy'], MODE_NAME = { exc: '挖土機', truck: '拖車', crane: '50 噸吊車', heavy: '200 噸吊車', spot: '現場指揮（觀看）' }
function setMode(m) { active = m; for (const k in lever) delete lever[k]; setTimeout(() => TOUCH.layout()); $('mode').textContent = MODE_NAME[active]; if (active === 'crane' && cam.dist < 30) cam.dist = 34; if (active === 'heavy' && cam.dist < 40) cam.dist = 48; for (const b of ['hookBtn', 'lmiBtn', 'outBtn']) $(b).hidden = active !== 'crane' && active !== 'heavy'; for (const b of ['cwUpBtn', 'cwDnBtn']) $(b).hidden = active !== 'heavy'; for (const b of ['plateBtn', 'repairBtn']) $(b).hidden = active !== 'truck' && active !== 'spot' }
function nextMode() {
  if (tutor && tutor.phase === 'demo') return
  if (!NET.online) return setMode(MODES[(MODES.indexOf(active) + 1) % MODES.length])
  // 連線：輪到下一台沒人開的車，或當現場指揮
  const order = [...MODES, 'spot'], i = order.indexOf(active)
  for (let k = 1; k <= order.length; k++) { const v = order[(i + k) % order.length]; if (v === 'spot' || !NET.seats[v]) { NET.claim(v); return } }
}
let toastT = 0
function toast(msg) { $('toast').textContent = msg; $('toast').hidden = false; toastT = 3 }
function outToggle() { act(active === 'heavy' ? 'houtrig' : 'outrig') }
function hookToggle() { act(active === 'heavy' ? 'hhook' : 'hook') }
function lmiToggle() { act(active === 'heavy' ? 'hlmi' : 'lmi') }
function toggleRamps() { act('ramps') }
function togglePanel() { const p = $('panel'); p.hidden = !p.hidden; $('panelBtn').classList.toggle('on', !p.hidden); fitView() }
function toggleHelp() { const h = $('help'); h.hidden = !h.hidden; $('helpBtn').classList.toggle('on', !h.hidden) }
function toggleChains() { act('chains') }
let drag = null
addEventListener('pointerdown', e => { if (e.target.tagName === 'CANVAS') drag = [e.clientX, e.clientY] })
addEventListener('pointermove', e => { if (!drag) return; cam.yaw += (e.clientX - drag[0]) * 0.006; cam.pitch = Math.max(0.05, Math.min(1.45, cam.pitch + (e.clientY - drag[1]) * 0.005)); drag = [e.clientX, e.clientY] })
addEventListener('pointerup', () => drag = null)
addEventListener('wheel', e => { if (e.target.tagName === 'CANVAS') cam.dist = Math.max(5, Math.min(80, cam.dist * (1 + e.deltaY * 0.001))) }, { passive: true })
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); fitView() })

// ---------------- 聲音（依物理狀態） ----------------
let au = null
function audioInit() {
  if (au) { au.ctx.state === 'running' ? au.ctx.suspend() : au.ctx.resume(); $('snd').textContent = au.ctx.state === 'running' ? '音效 關' : '音效 開'; return }
  const ctx = new AudioContext(), out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination)
  const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o }
  const noise = () => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s }
  const chain = (src, filt, fq, g0) => { const f = ctx.createBiquadFilter(); f.type = filt; f.frequency.value = fq; const g = ctx.createGain(); g.gain.value = g0; src.connect(f); f.connect(g); g.connect(out); return { f, g } }
  au = { ctx }
  au.excEng = osc('sawtooth', 40); au.excEngC = chain(au.excEng, 'lowpass', 300, 0.06)
  au.pump = osc('triangle', 400); au.pumpC = chain(au.pump, 'bandpass', 900, 0)
  au.trkEng = osc('sawtooth', 30); au.trkEngC = chain(au.trkEng, 'lowpass', 260, 0.04)
  au.air = noise(); au.airC = chain(au.air, 'highpass', 2500, 0)
  au.squeal = osc('square', 900); au.squealC = chain(au.squeal, 'bandpass', 1400, 0)
  au.track = noise(); au.trackC = chain(au.track, 'bandpass', 600, 0)
  $('snd').textContent = '音效 關'
}
function audio(t) {
  if (!au || au.ctx.state !== 'running') return
  const now = au.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, now, 0.05)
  const maxP = Math.max(...t.exc.cyl.map(c => c.p)) / 34.3e6, flow = t.exc.pumpFlow / SPEC.excavator.pumpFlow
  set(au.excEng.frequency, 32 + 18 * flow + 10 * maxP); set(au.pumpC.g.gain, 0.02 * flow + 0.05 * maxP * flow); set(au.pump.frequency, 380 + 500 * maxP)
  set(au.trkEng.frequency, t.truck.rpm / 60 * 1.5); set(au.trkEngC.g.gain, 0.03 + 0.04 * sim.input.throttle)
  set(au.airC.g.gain, 0.25 * sim.truck.airBleed)
  const slip = Math.max(...t.truck.wheels.map(w => w.contact ? Math.abs(w.slip) + Math.abs(w.alpha) : 0))
  set(au.squealC.g.gain, slip > 0.15 && Math.abs(t.truck.speed) > 2 ? Math.min(0.05, (slip - 0.15) * 0.1) : 0)
  const vt = Math.abs(t.exc.tracks[0].vBelt) + Math.abs(t.exc.tracks[1].vBelt)
  set(au.trackC.g.gain, Math.min(0.12, vt * 0.05)); set(au.trackC.f.frequency, 300 + vt * 300)
}

// ---------------- 監控後台 ----------------
const kN = v => (v / 1000).toFixed(1), MPa = v => (v / 1e6).toFixed(1), mm = v => (v * 1000).toFixed(0)
let fps = 60, physHz = 0
function panel(t) {
  const e = t.exc, k = t.truck
  const row = (a, b, warn) => `<tr${warn ? ' class=warn' : ''}><td>${a}</td><td>${b}</td></tr>`
  let h = `<h3>系統</h3><table>${row('畫面 FPS', fps.toFixed(0))}${row('物理頻率', physHz.toFixed(0) + ' Hz（固定步長 1/120 s）')}${row('物理運算時間', t.stepMs.toFixed(2) + ' ms / 步')}${row('模擬時間', t.time.toFixed(1) + ' s')}</table>`
  h += `<h3>挖土機</h3><table>${row('總重', (e.mass / 1000).toFixed(2) + ' t')}${row('重心 (x,y,z)', [e.cog.x, e.cog.y, e.cog.z].map(v => v.toFixed(2)).join(', ') + ' m')}${row('車身傾斜', (e.tilt * 57.3).toFixed(1) + '°', e.tilt > 0.35)}`
  for (const tr of e.tracks) h += row(tr.name, `接地 ${kN(tr.normal)} kN · 牽引 ${kN(tr.traction)} kN · 扭力 ${kN(tr.torque)} kN·m · 張力 ${kN(tr.tension)} kN · 滑移 ${tr.slip.toFixed(2)} m/s · ${tr.surf ? SPEC.surfaces[tr.surf].name : '懸空'}`, tr.contacts < 3)
  for (const c of e.cyl) h += row(c.name, `${MPa(c.p)} MPa · ${kN(c.force)} kN · 行程 ${c.stroke == null ? '連桿' : (c.stroke * 100).toFixed(0) + '%'} · ${(c.q * 60000).toFixed(0)} L/min`, c.p > 33e6)
  h += row('迴旋', `${kN(e.swing.tau)} kN·m · ${(e.swing.omega * 9.55).toFixed(1)} rpm`) + row('液壓泵', `${(e.pumpFlow * 60000).toFixed(0)} L/min · ${(e.hydPower / 1000).toFixed(0)} kW`) + '</table>'
  h += `<h3>拖車與板車</h3><table>${row('總重', (k.mass / 1000).toFixed(2) + ' t')}${row('重心', [k.cog.x, k.cog.y, k.cog.z].map(v => v.toFixed(2)).join(', ') + ' m')}${row('車速', (k.speed * 3.6).toFixed(1) + ' km/h · ' + k.rpm.toFixed(0) + ' rpm' + (k.reverse ? ' · 倒車檔' : ''))}${row('煞車', k.park ? '駐車煞車' : (k.brake * 100).toFixed(0) + '%')}`
  for (const [a, f] of Object.entries(k.axles)) h += row(a + ' 負荷', kN(f) + ' kN（' + (f / 9.81 / 1000).toFixed(2) + ' t）')
  h += row('板車三軸合計', kN(k.trailerAxles) + ' kN') + row('板車傾斜', (k.deckTilt * 57.3).toFixed(2) + '°')
  h += row('甲板載重／額定', (k.payload / 1000).toFixed(1) + ' t ／ 30 t（' + (k.payloadRatio * 100).toFixed(0) + '%）', k.payloadRatio > 1) + row('車架', k.frameBent ? '已變形（限速 20 km/h）' : '損耗 ' + (k.frame * 100).toFixed(0) + '%', k.frameBent || k.frame > 0.3)
  h += row('甲板上的土', t.soil.onDeck.toFixed(2) + ' m³（' + (t.soil.deckMass / 1000).toFixed(2) + ' t）')
  if (k.chains.length) h += row('綁鏈張力', k.chains.map(kN).join(' / ') + ' kN')
  { const c = t.crane
    h += `</table><h3>吊車（50 噸級）</h3><table>${row('總重', (c.mass / 1000).toFixed(2) + ' t（含吊鉤）')}${row('作業半徑／臂長', c.radius.toFixed(2) + ' m ／ ' + c.boomLen.toFixed(2) + ' m（伸出 ' + c.teleExt.toFixed(2) + ' m）')}${row('吊臂仰角／迴轉角', (c.luffAng * 57.3).toFixed(1) + '° ／ ' + (c.swingAng * 57.3).toFixed(1) + '°')}`
    h += row('鋼索張力', kN(c.T) + ' kN（8 股，每股 ' + kN(c.T / 8) + ' kN）' + (c.stall ? '　捲揚機失速' : ''), c.stall)
    h += row('吊重／額定', (c.load / 1000).toFixed(2) + ' t ／ ' + c.rated.toFixed(1) + ' t　負荷率 ' + (c.ratio * 100).toFixed(0) + '%', c.ratio > 0.9)
    h += row('力矩限制器', c.lmiOn ? '開啟' : '關閉', !c.lmiOn) + row('變幅油缸', MPa(c.luffP) + ' MPa · ' + kN(c.luffF) + ' kN', c.luffP > 30e6) + row('伸縮油缸', kN(c.teleF) + ' kN') + row('迴轉扭力', kN(c.swingTau) + ' kN·m')
    h += row('支撐腳負荷', c.pads.map(f => (f / 9810).toFixed(1)).join(' / ') + ' t', c.pads.some(f => f < 1)) + row('車身傾斜', (c.tilt * 57.3).toFixed(2) + '°', c.tilt > 0.02)
    if (c.slings.length) h += row('吊帶張力', c.slings.map(kN).join(' / ') + ' kN') }
  { const c = t.heavy
    h += `</table><h3>200 噸全地形吊車</h3><table>${row('總重', (c.mass / 1000).toFixed(1) + ' t（含吊鉤與配重）')}${row('配重', (c.cw / 1000).toFixed(0) + ' t ／ 72 t' + (c.cwTarget !== c.cw ? '（裝卸中 → ' + (c.cwTarget / 1000).toFixed(0) + ' t）' : ''))}${row('作業半徑／臂長', c.radius.toFixed(2) + ' m ／ ' + c.boomLen.toFixed(2) + ' m（伸出 ' + c.teleExt.toFixed(2) + ' m）')}${row('吊臂仰角／迴轉角', (c.luffAng * 57.3).toFixed(1) + '° ／ ' + (c.swingAng * 57.3).toFixed(1) + '°')}`
    h += row('鋼索張力', kN(c.T) + ' kN（16 股，每股 ' + kN(c.T / 16) + ' kN）' + (c.stall ? '　捲揚機失速' : ''), c.stall)
    h += row('吊重／額定', (c.load / 1000).toFixed(2) + ' t ／ ' + c.rated.toFixed(1) + ' t　負荷率 ' + (c.ratio * 100).toFixed(0) + '%', c.ratio > 0.9) + row('傾翻吊重（穩定度）', c.tipLoad == null || !isFinite(c.tipLoad) ? '—' : (c.tipLoad / 1000).toFixed(1) + ' t')
    h += row('力矩限制器', c.lmiOn ? '開啟' : '關閉', !c.lmiOn) + row('變幅油缸', MPa(c.luffP) + ' MPa · ' + kN(c.luffF) + ' kN', c.luffP > 30e6) + row('伸縮油缸', kN(c.teleF) + ' kN') + row('迴轉扭力', kN(c.swingTau) + ' kN·m')
    h += row('支撐腳負荷', c.pads.map(f => (f / 9810).toFixed(1)).join(' / ') + ' t', c.outrig === 'set' && c.pads.some(f => f < 5)) + row('車身傾斜', (c.tilt * 57.3).toFixed(2) + '°', c.tilt > 0.02)
    if (c.outrig === 'stowed') h += row('輪胎荷重（12 顆）', c.wheels.map(w => (w.fz / 9810).toFixed(1)).join(' / ') + ' t')
    if (c.slings.length) h += row('吊帶張力', c.slings.map(kN).join(' / ') + ' kN') }
  if (sim.demo) h += DEMOV.panel(row, kN)
  h += `</table><h3>挖土</h3><table>${row('斗內', t.soil.bucketV.toFixed(2) + ' m³ · ' + (t.soil.bucketMass / 1000).toFixed(2) + ' t（容量 0.9 m³）')}${row('切削', (t.soil.cut * 60).toFixed(2) + ' m³/min · 土壤阻力 ' + kN(t.soil.force) + ' kN')}${row('土堆剩下', t.soil.pile.toFixed(1) + ' m³')}`
  h += '</table><h3>輪胎（每顆）</h3><table class=tires><tr><th>位置</th><th>荷重 kN</th><th>負荷率</th><th>胎損</th><th>胎壓 kPa</th><th>變形 mm</th><th>懸吊 mm</th><th>縱/側力 kN</th></tr>'
  k.wheels.forEach((w, i) => { h += `<tr${w.p < 300e3 || w.loadRatio > 1 || w.springBroken ? ' class=warn' : ''}><td>${w.axle.replace('板車', '板')} ${i}</td><td>${kN(w.fz)}</td><td>${(w.loadRatio * 100).toFixed(0)}%</td><td>${w.burst ? '爆胎' : (w.dmg * 100).toFixed(0) + '%'}${w.springBroken ? '・彈簧斷' : ''}</td><td>${(w.p / 1000).toFixed(0)}</td><td>${mm(w.defl)}</td><td>${mm(w.susp)}</td><td>${kN(w.fx)}/${kN(w.fy)}</td></tr>` })
  $('tele').innerHTML = h + '</table>'
}

// ---------------- 載重測試、損壞提示 ----------------
function addPlate() { act('plate') }
function repairTruck() { act('repair') }
let dmgSeen = 0
function damageWatch(t) {
  const log = t.truck.damageLog
  if (log.length > dmgSeen) { const msg = '⚠ ' + log[log.length - 1].msg; if (!NET.online || NET.isHost) { toast(msg); NET.event(msg) } dmgSeen = log.length }
  if (log.length < dmgSeen) dmgSeen = log.length
  $('dmg').hidden = !log.length
  if (log.length) $('dmgList').innerHTML = log.slice(-6).map(e => `<div>${e.t.toFixed(0)} s　${e.msg}</div>`).join('')
}

// ---------------- 教學：自動示範 → 換你操作 ----------------
function resetWorld(opts) {
  const keep = { cam: { ...cam } }
  sim = createSim(RAPIER, opts || {}); build(); window.__dbg.sim = () => sim
  sim.input.park = true; dmgSeen = 0; $('dmg').hidden = true; acc = 0
  $('chainBtn').textContent = '綁鏈固定 (B)'; $('lmiBtn').textContent = '力矩限制器：開 (X)'; $('lmiBtn').classList.remove('warnb')
  return keep
}
const LESSON_MODE = { exc: 'exc', crane: 'crane', truck: 'truck' }
function toggleTutMenu() { if (tutor) return; if (NET.online) { toast('教學只在單人模式'); return } const m = $('tutMenu'); m.hidden = !m.hidden; $('tutBtn').classList.toggle('on', !m.hidden) }
function tutSay(msg) { $('tutSay').textContent = msg }
function startLesson(key) {
  $('tutMenu').hidden = true; $('tutBtn').classList.add('on')
  resetWorld(TUTOR_SCENES[key]); setMode(LESSON_MODE[key])
  const tut = makeTutor(sim), lesson = tut.lessons[key]
  tutor = { key, tut, lesson, phase: 'demo', gen: lesson.demo(tutSay), step: 0, base: null }
  $('tut').hidden = false; $('tutTitle').textContent = lesson.title; $('tutPhase').textContent = '自動示範（' + tutSpeed + '× 速度）'
  $('tutGo').textContent = '跳過，換我操作'; $('tutSteps').innerHTML = ''; tutSay('看示範：每個動作都是用和你一樣的搖桿操作，物理完全一樣')
  if (key === 'crane') cam.dist = 40; else if (key === 'truck') cam.dist = 20; else cam.dist = 24
}
function tutorTick() {
  if (!tutor || tutor.phase !== 'demo') return
  const r = tutor.gen.next()
  if (r.done) { tutor.phase = 'demoDone'; $('tutPhase').textContent = '示範結束'; $('tutGo').textContent = '換我操作一次 ▶' }
}
function startPractice() {
  if (!tutor) return
  const key = tutor.key
  resetWorld(TUTOR_SCENES[key]); setMode(LESSON_MODE[key])
  const tut = makeTutor(sim), lesson = tut.lessons[key]
  Object.assign(tutor, { tut, lesson, phase: 'practice', step: 0, base: snap() })
  $('tutPhase').textContent = '換你操作'; $('tutGo').textContent = '重看示範'
  renderSteps(); tutSay(lesson.steps[0].text)
}
const snap = () => ({ onDeck: sim.dig.onDeck, V: sim.dig.V, payload: sim.damage.payload })
function renderSteps() { $('tutSteps').innerHTML = tutor.lesson.steps.map((s, i) => `<div class="${i < tutor.step ? 'done' : i === tutor.step ? 'now' : ''}">${i < tutor.step ? '✓' : i === tutor.step ? '▶' : '○'} ${s.text}</div>`).join('') }
function tutorCheck(t) {
  if (!tutor || tutor.phase !== 'practice') return
  const st = tutor.lesson.steps[tutor.step]
  if (st && st.check(t, tutor.base)) {
    tutor.step++; tutor.base = snap(); renderSteps()
    if (tutor.step >= tutor.lesson.steps.length) { tutor.phase = 'done'; $('tutPhase').textContent = '完成！'; tutSay('全部完成，做得好！可以按「結束教學」自由操作，或重看示範。'); toast('✓ 教學完成') }
    else { toast('✓ 完成這一步'); tutSay(tutor.lesson.steps[tutor.step].text) }
  }
}
function tutGo() { if (!tutor) return; if (tutor.phase === 'demo' || tutor.phase === 'demoDone') startPractice(); else startLesson(tutor.key) }
function tutExit() { tutor = null; $('tut').hidden = true; $('tutBtn').classList.remove('on'); for (const k of ['boom', 'arm', 'bucket', 'swing', 'travel', 'turn', 'throttle', 'brake', 'steer']) sim.input[k] = 0; for (const k of Object.keys(sim.input.crane)) sim.input.crane[k] = 0; for (const k of Object.keys(sim.input.heavy)) sim.input.heavy[k] = 0 }
function tutSpeedToggle() { tutSpeed = tutSpeed === 1 ? 2 : tutSpeed === 2 ? 4 : 1; $('tutSpeed').textContent = '示範速度 ' + tutSpeed + '×'; if (tutor && tutor.phase === 'demo') $('tutPhase').textContent = '自動示範（' + tutSpeed + '× 速度）' }

// ---------------- 大廳與房間 ----------------
function lobbyShow(on) { $('lobby').hidden = !on }
function lobbyInit() {
  const q = new URLSearchParams(location.search), room = (q.get('room') || '').toUpperCase()
  $('lbName').value = localStorage.getItem('hsName') || ''
  if (room) $('lbRoom').value = room
  const name = () => { const n = $('lbName').value.trim() || '玩家' + Math.floor(Math.random() * 90 + 10); localStorage.setItem('hsName', n); return n }
  $('lbSolo').onclick = () => { lobbyShow(false); NET.myName = name(); toast('單人模式：Tab 換車，四台都自己開（含 200 噸吊車）；按 T 看教學') }
  $('lbCreate').onclick = () => { const code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''); lobbyShow(false); NET.connect(code, name()) }
  $('lbJoin').onclick = () => { const code = $('lbRoom').value.trim().toUpperCase(); if (!code) { toast('請輸入房號'); return } lobbyShow(false); NET.connect(code, name()) }
  if (location.protocol === 'file:') { $('lbCreate').disabled = $('lbJoin').disabled = true; $('lbNote').textContent = '連線版要從網站打開（例如 Render 網址），這個檔案只能玩單人。' }
  $('roomCode').onclick = () => $('roomCard').classList.toggle('open')
  $('roomShare').onclick = () => { const url = location.origin + location.pathname + '?room=' + NET.room; (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('已複製邀請連結'), () => toast(url)) }
  lobbyShow(true)
}
function netUI() {
  $('roomCard').hidden = !NET.online
  if (!NET.online) return
  const seatOf = id => Object.keys(NET.seats).find(v => NET.seats[v] === id)
  $('roomCode').textContent = NET.room
  $('roomList').innerHTML = NET.players.map(p => `<div>${p.id === NET.host ? '★' : '・'} ${p.name}${p.id === NET.myId ? '（你）' : ''}：${MODE_NAME[seatOf(p.id) || 'spot']}</div>`).join('') + `<small>${NET.isHost ? '你是房主：物理在你的裝置上跑' : '房主跑物理，你的操作即時送過去'}　空位 ${4 - NET.players.length}</small>`
}

// ---------------- 主迴圈：物理固定 120 Hz，畫面自由更新 ----------------
let acc = 0, last = performance.now(), panelT = 0, stepsCount = 0, rateT = 0
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now
  fps = fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05
  controls(dt)
  const spd = tutor && tutor.phase === 'demo' ? tutSpeed : 1, nMax = 14 * spd
  acc += dt * spd; let n = 0
  if (!NET.online || NET.isHost) { while (acc >= SPEC.dt && n < nMax) { tutorTick(); sim.step(); acc -= SPEC.dt; n++; stepsCount++ } if (n === nMax) acc = 0 }
  else { acc = 0; NET.clientTick() }
  NET.hostTick(dt)
  rateT += dt; if (rateT > 1) { physHz = stepsCount / rateT; stepsCount = 0; rateT = 0 }
  draw(dt)
  panelT -= dt
  if (panelT <= 0) { panelT = 0.2; const t = NET.online && !NET.isHost ? (NET.lastTel || sim.telemetry()) : sim.telemetry(); if (!NET.online || NET.isHost) missionStep(); missionUI(); if (!$('panel').hidden) panel(t); audio(t); status(t); damageWatch(t); tutorCheck(t) }
  requestAnimationFrame(loop)
}

// 測試用的輪胎故障
function tireFault(kind) {
  const idx = +$('tireSel').value, w = sim.truck.wheels[idx]
  if (kind === 'leak') w.leak = 25e3
  else if (kind === 'burst') { w.p = 0; w.leak = 0 }
  else { w.p = w.pNom; w.leak = 0 }
}

async function start() {
  await RAPIER.init()
  if (SOLO) SPEC.soil.mounds = []
  sim = createSim(RAPIER, ONLINE_SCENE)
  window.__dbg = { viz: () => ({ scene, meshes, wheelViz, cylViz, craneViz }), cam, sim: () => sim, setActive: a => active = a, startLesson, startPractice, get tutor() { return tutor }, set speed(v) { tutSpeed = v } }; build()
  $('tireSel').innerHTML = sim.truck.wheels.map((w, i) => `<option value=${i}>${i}：${w.axle} ${w.mount.z > 0 ? '左' : '右'}${Math.abs(w.mount.z) > 0.9 ? '外' : '內'}</option>`).join('')
  $('chainBtn').onclick = toggleChains; $('rampBtn').onclick = toggleRamps; $('panelBtn').onclick = togglePanel; $('helpBtn').onclick = toggleHelp
  $('leakBtn').onclick = () => tireFault('leak'); $('burstBtn').onclick = () => tireFault('burst'); $('fixBtn').onclick = () => tireFault('fix')
  $('snd').onclick = audioInit
  $('plateBtn').onclick = addPlate; $('repairBtn').onclick = repairTruck; $('tutBtn').onclick = toggleTutMenu; $('tutGo').onclick = tutGo; $('tutExit').onclick = tutExit; $('tutSpeed').onclick = tutSpeedToggle
  for (const b of document.querySelectorAll('[data-lesson]')) b.onclick = () => startLesson(b.dataset.lesson)
  $('modeBtn').onclick = nextMode; $('toolBtn').onclick = () => act('toolNext'); $('rebuildBtn').onclick = () => act('restart'); $('tMode').onclick = nextMode; $('hookBtn').onclick = hookToggle; $('lmiBtn').onclick = lmiToggle; $('outBtn').onclick = outToggle; $('cwUpBtn').onclick = () => act('cwUp'); $('cwDnBtn').onclick = () => act('cwDown')
  $('loading').remove(); TOUCH.init()
  if (SOLO) { lobbyShow(false); document.title = '200 噸全地形吊車 AT-200'; document.querySelector('.bar > b').textContent = 'AT-200 200 噸吊車'; for (const b of ['tutBtn', 'modeBtn', 'chainBtn', 'rampBtn', 'tMode']) $(b).hidden = true; setMode('heavy'); toast('200 噸吊車：N 收放支撐腳、V／C 加卸配重、G 掛鉤、H 看全部按鍵') }
  else if (DEMO) { lobbyShow(false); document.title = '拆除場：挖土機五種工具'; document.querySelector('.bar > b').textContent = '拆除場（挖土機五種工具）'; for (const b of ['tutBtn', 'modeBtn', 'chainBtn', 'rampBtn', 'tMode']) $(b).hidden = true; $('toolBtn').hidden = false; $('rebuildBtn').hidden = false; setMode('exc'); cam.yaw = 2.6; cam.pitch = 0.42; cam.dist = 24; toast('拆除場：1–5 換工具（挖斗、破碎錘、液壓剪、抓斗、粉碎鉗），Z 張開、X 夾緊／打擊，H 看全部按鍵') }
  else lobbyInit()
  requestAnimationFrame(loop)
}
start()
window.HS = { NET, get sim() { return sim }, get active() { return active }, act, setMode }
