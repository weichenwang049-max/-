// ---------------- 拆除場畫面：構件（實例化網格）、碎屑與粉塵、工具模型換裝、鉗口動畫、音效 ----------------
const DEMOV = (() => {
  const T = THREE
  const MATKEYS = ['brick', 'rc', 'steel'], CAP = 700
  let inst = null, chips = null, dust = null, shownTool = null, toolG = null, evSeen = 0, mats = null
  const _m = new T.Matrix4(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3(), _c = new T.Color(), _qb = new T.Quaternion()
  const QB = [new T.Quaternion(), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.PI / 2)]
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t }
  function materials() {
    if (mats) return mats
    // 磚：一塊 1 m × 0.5 m 的牆面約 4 塊磚寬、6 皮高，灰縫 1 cm
    const brick = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#b9b2a6'; g.fillRect(0, 0, w, h)
      const rows = 6, rh = h / rows, bw = w / 4.3
      for (let r = 0; r < rows; r++) for (let x = -(r % 2) * bw / 2; x < w; x += bw) {
        const v = 0.8 + Math.random() * 0.35, R = Math.round(150 * v), G2 = Math.round(72 * v), B = Math.round(50 * v)
        g.fillStyle = `rgb(${R},${G2},${B})`; g.fillRect(x + 1.5, r * rh + 1.5, bw - 3, rh - 3)
        for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(40,20,10,${Math.random() * 0.15})`; g.fillRect(x + Math.random() * bw, r * rh + Math.random() * rh, 3, 2) }
      }
    })
    const conc = MODELS.tex.concrete ? MODELS.tex.concrete.clone() : null; if (conc) { conc.needsUpdate = true; conc.repeat.set(0.5, 0.5); conc.wrapS = conc.wrapT = T.RepeatWrapping }
    mats = {
      brick: new T.MeshStandardMaterial({ map: brick, roughness: 0.92 }),
      rc: new T.MeshStandardMaterial({ map: conc, color: conc ? 0xd4d2cc : 0x9a9a94, roughness: 0.95 }),
      steel: new T.MeshStandardMaterial({ color: 0x8a4a32, roughness: 0.55, metalness: 0.55 }),
      brickChunk: new T.MeshStandardMaterial({ color: 0x9a5038, roughness: 0.95 }),
      rcChunk: new T.MeshStandardMaterial({ map: conc, color: conc ? 0xc8c6c0 : 0x9a9a94, roughness: 1 }),
      steelChunk: new T.MeshStandardMaterial({ color: 0x7a4430, roughness: 0.6, metalness: 0.5 }),
    }
    return mats
  }
  // 碎塊外形：方塊加上隨機削角（共用頂點一起移動，表面不會破洞）
  function chunkGeo() {
    const g = new T.BoxGeometry(1, 1, 1, 2, 2, 2), p = g.attributes.position, key = new Map()
    for (let i = 0; i < p.count; i++) {
      const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(',')
      if (!key.has(k)) key.set(k, [(Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.18])
      const [a, b, c] = key.get(k), edge = [p.getX(i), p.getY(i), p.getZ(i)].filter(v => Math.abs(v) > 0.49).length
      if (edge >= 2) p.setXYZ(i, p.getX(i) * (0.82 + a) + a * 0.3, p.getY(i) * (0.82 + b) + b * 0.3, p.getZ(i) * (0.82 + c) + c * 0.3)
    }
    g.computeVertexNormals(); return g
  }
  // H 型鋼斷面（沿 x 軸、斷面 1×1：翼板厚 0.08、腹板厚 0.06）
  function hGeo() {
    const s = new T.Shape(), f = 0.08, w = 0.03
    s.moveTo(-0.5, -0.5); s.lineTo(0.5, -0.5); s.lineTo(0.5, -0.5 + f); s.lineTo(w, -0.5 + f); s.lineTo(w, 0.5 - f); s.lineTo(0.5, 0.5 - f); s.lineTo(0.5, 0.5); s.lineTo(-0.5, 0.5); s.lineTo(-0.5, 0.5 - f); s.lineTo(-w, 0.5 - f); s.lineTo(-w, -0.5 + f); s.lineTo(-0.5, -0.5 + f); s.closePath()
    const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5)
    // 斷面在 xy、長度在 z → 轉成長度沿 x、斷面在 yz（腹板垂直）
    g.rotateY(Math.PI / 2); g.rotateX(Math.PI / 2); g.computeVertexNormals(); return g
  }
  function build(scene) {
    inst = null; chips = null; dust = null; shownTool = null; toolG = null; evSeen = 0
    if (!sim.demo) return
    const M = materials(), box = new T.BoxGeometry(1, 1, 1), cg = chunkGeo(), hg = hGeo()
    inst = {}
    for (const k of MATKEYS) for (const ch of [false, true]) {
      const geo = k === 'steel' ? hg : ch ? cg : box
      const m = new T.InstancedMesh(geo, ch ? M[k + 'Chunk'] : M[k], CAP); m.castShadow = m.receiveShadow = true; m.count = 0; m.frustumCulled = false
      m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3)
      scene.add(m); inst[k + (ch ? 'C' : '')] = m
    }
    chips = new T.InstancedMesh(new T.TetrahedronGeometry(0.05), new T.MeshStandardMaterial({ roughness: 0.9 }), 300); chips.count = 0; chips.frustumCulled = false; chips.castShadow = true
    chips.instanceColor = new T.InstancedBufferAttribute(new Float32Array(300 * 3), 3); scene.add(chips); chips.data = []
    const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(new Float32Array(400 * 3), 3)); dg.setAttribute('alpha', new T.BufferAttribute(new Float32Array(400), 1))
    const dm = new T.PointsMaterial({ color: 0xc9bfae, size: 0.9, transparent: true, opacity: 0.35, depthWrite: false, sizeAttenuation: true, map: canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w) }) })
    dust = new T.Points(dg, dm); dust.frustumCulled = false; scene.add(dust); dust.data = []
    // 地上畫三個區域的名牌
    for (const s of sim.demo.structs) {
      let x = 0, z = 0, n = 0; for (const p of s.pieces) { const t = p.body.translation(); x += t.x; z += t.z; n++ }
      const tex = canvasTex(256, 64, (g, w, h) => { g.fillStyle = 'rgba(20,22,24,0.75)'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd34d'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(s.name, w / 2, 42) })
      const pl = new T.Mesh(new T.PlaneGeometry(2.4, 0.6), new T.MeshBasicMaterial({ map: tex, transparent: true })); pl.rotation.x = -Math.PI / 2; pl.rotation.z = Math.PI / 2
      pl.position.set(x / n - (s.name === '磚造平房' ? 3.6 : 2.4), 0.03, z / n); scene.add(pl)
    }
  }
  function swapTool(meshes) {
    const K = sim.exc.parts.K, ent = meshes.find(m => m.rec === K); if (!ent) return
    const key = sim.exc.tool; shownTool = key
    for (const ch of [...ent.g.children]) if (ch !== bucketSoil) ent.g.remove(ch)
    if (key === 'bucket') { const m = MODELS.build(K); if (m) ent.g.add(m.g); toolG = null }
    else { const m = MODELS.toolModel(key, SIM.TOOL_AXIS); ent.g.add(m.g); toolG = m.data }
    if (bucketSoil) bucketSoil.visible = key === 'bucket' && sim.dig.V > 0.02
  }
  const MATCOL = { brick: 0x9a5038, rc: 0xb8b6ae, steel: 0x7a4430 }
  function chip(p, mat, n, sp = 2.5, col) {
    for (let k = 0; k < n && chips.data.length < 290; k++) chips.data.push({ p: new T.Vector3(p.x, p.y, p.z), v: new T.Vector3((Math.random() - 0.5) * sp, Math.random() * sp * 0.8, (Math.random() - 0.5) * sp), s: 0.6 + Math.random() * 1.6, life: 1.5 + Math.random(), c: col ?? MATCOL[mat], r: new T.Euler(Math.random() * 6, Math.random() * 6, 0) })
  }
  function puff(p, n, spread = 0.5) { for (let k = 0; k < n && dust.data.length < 390; k++) dust.data.push({ p: new T.Vector3(p.x + (Math.random() - 0.5) * spread, p.y + Math.random() * spread * 0.5, p.z + (Math.random() - 0.5) * spread), v: new T.Vector3((Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6), life: 2 + Math.random() * 2 }) }
  function sound(kind) {
    if (typeof au === 'undefined' || !au || au.ctx.state !== 'running') return
    const ctx = au.ctx, now = ctx.currentTime, g = ctx.createGain(); g.connect(ctx.destination)
    const n = ctx.createBufferSource(), len = kind === 'hit' ? 0.06 : 0.35, b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, kind === 'hit' ? 3 : 1.5)
    n.buffer = b; const f = ctx.createBiquadFilter(); f.type = kind === 'cut' ? 'bandpass' : kind === 'hit' ? 'highpass' : 'lowpass'; f.frequency.value = kind === 'cut' ? 2600 : kind === 'hit' ? 1200 : 500
    n.connect(f); f.connect(g); g.gain.value = kind === 'hit' ? 0.25 : kind === 'collapse' ? 0.6 : 0.4; n.start(now)
  }
  function events() {
    const E = sim.demo.events
    for (const e of E) {
      if (e.seq == null) e.seq = ++evSeen; else continue
      if (e.t === 'hit') { chip(e.p, e.mat, 3, 2); puff(e.p, 2, 0.3); sound('hit') }
      else if (e.t === 'break') { chip(e.p, e.mat, 10, 3); puff(e.p, 8, 0.8); sound('break') }
      else if (e.t === 'fines') { chip(e.p, e.mat, 8, 1.5); puff(e.p, 10, 0.5); sound('break') }
      else if (e.t === 'cut') { chip(e.p, 'steel', 14, 4, 0xffb030); sound('cut') }
      else if (e.t === 'collapse') { puff(e.p, 30, 3); sound('collapse') }
    }
  }
  function draw(dt, meshes) {
    if (!inst) return
    const D = sim.demo
    if (shownTool !== sim.exc.tool) swapTool(meshes)
    if (toolG && toolG.jaw) toolG.jaw.rotation.z = Math.atan2(D.jaw.gap || 0, toolG.L)
    const cnt = {}; for (const k in inst) cnt[k] = 0
    for (const p of D.pieces) {
      const k = p.mat + (p.gen > 0 ? 'C' : ''), m = inst[k]; if (cnt[k] >= CAP) continue
      const t = p.body.translation(), q = p.body.rotation(); _p.set(t.x, t.y, t.z); _q.set(q.x, q.y, q.z, q.w)
      if (p.mat === 'steel') { const h = p.h, a = h[0] >= h[1] && h[0] >= h[2] ? 0 : h[1] >= h[2] ? 1 : 2; _q.multiply(QB[a]); if (a === 0) _s.set(2 * h[0], 2 * h[1], 2 * h[2]); else if (a === 1) _s.set(2 * h[1], 2 * h[0], 2 * h[2]); else _s.set(2 * h[2], 2 * h[1], 2 * h[0]) }
      else _s.set(2 * p.h[0], 2 * p.h[1], 2 * p.h[2])
      _m.compose(_p, _q, _s); m.setMatrixAt(cnt[k], _m)
      const d = Math.min(1, p.dmg / (p.hp || 1)), held = D.jaw.held === p, tgt = D.jaw.target === p
      _c.setRGB(1 - d * 0.45, 1 - d * 0.5, 1 - d * 0.5); if (held) _c.setRGB(1.1, 1.05, 0.7); else if (tgt) _c.multiplyScalar(1.12)
      m.setColorAt(cnt[k], _c); cnt[k]++
    }
    for (const k in inst) { inst[k].count = cnt[k]; inst[k].instanceMatrix.needsUpdate = true; if (inst[k].instanceColor) inst[k].instanceColor.needsUpdate = true }
    events()
    let n = 0
    for (const c of chips.data) { c.v.y -= 9.81 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < 0.03) { c.p.y = 0.03; c.v.multiplyScalar(0.3) } c.life -= dt; if (c.life > 0) { _q.setFromEuler(c.r); _m.compose(c.p, _q, _s.setScalar(c.s)); chips.setMatrixAt(n, _m); chips.setColorAt(n, _c.setHex(c.c)); n++ } }
    chips.data = chips.data.filter(c => c.life > 0); chips.count = n; chips.instanceMatrix.needsUpdate = true; if (chips.instanceColor) chips.instanceColor.needsUpdate = true
    const pa = dust.geometry.attributes.position; n = 0
    for (const d of dust.data) { d.p.addScaledVector(d.v, dt); d.v.multiplyScalar(0.985); d.life -= dt; if (d.life > 0) { pa.array[n * 3] = d.p.x; pa.array[n * 3 + 1] = d.p.y; pa.array[n * 3 + 2] = d.p.z; n++ } }
    dust.data = dust.data.filter(d => d.life > 0); dust.geometry.setDrawRange(0, n); pa.needsUpdate = true
  }
  const pct = v => (v * 100).toFixed(0) + '%'
  function status() {
    const t = sim.demo.tel()
    let s = `　工具：${t.name}`
    if (t.jaw) s += `　鉗口 ${(t.gap * 100).toFixed(0)} cm` + (t.held ? `　夾著 ${t.held.mass.toFixed(0)} kg` : '') + (t.target ? `　咬到${t.target.name}（需要 ${(t.target.Freq / 9810).toFixed(0)} t／鉗口 ${(t.jawF / 9810).toFixed(0)} t）${t.stall ? '　壓不動' : t.bite > 0 ? '　咬入 ' + (t.bite * 100).toFixed(0) + ' cm' : ''}` : '')
    if (t.breaker) s += t.hammering ? `　打擊中${t.hitMat ? '（' + sim.demo.MATS[t.hitMat].name + '）' : '（空打保護：鑿子要頂住東西）'}` : ''
    return s
  }
  function panel(row, kN) {
    const t = sim.demo.tel()
    let h = `</table><h3>拆除工具</h3><table>${row('工具', t.name + '（' + t.mass + ' kg）')}`
    if (t.jaw) h += row('鉗口開口', (t.gap * 100).toFixed(0) + ' cm（' + pct(t.open) + '）') + row('鉗口力', kN(t.jawF) + ' kN（' + (t.jawF / 9810).toFixed(0) + ' t）') + row('咬到', t.target ? `${t.target.name} 厚 ${(t.target.t * 100).toFixed(0)} cm，需要 ${kN(t.target.Freq)} kN${t.target.fixed ? '（固定構件）' : '（' + t.target.mass.toFixed(0) + ' kg 碎塊）'}` : '—', t.stall) + row('夾持', t.held ? sim.demo.MATS[t.held.mat].name + ' ' + t.held.mass.toFixed(0) + ' kg' : '—')
    if (t.breaker) h += row('打擊', (t.hammering ? '打擊中' : '停') + ' · 累計 ' + t.blows + ' 擊（每擊 2.5 kJ）')
    h += row('撞擊／推壓', kN(t.ramJ * 120) + ' kN · ' + (t.ramW / 1000).toFixed(2) + ' kJ／步')
    h += row('場上構件', t.pieces + ' 塊（動態 ' + t.moving + '）') + row('統計', `碎裂 ${t.stats.broken}　剪斷 ${t.stats.cuts}　倒塌 ${t.stats.collapsed}　壓成碎石 ${t.stats.finesV.toFixed(2)} m³`)
    for (const p of t.progress) h += row(p.name + ' 拆除', pct(p.done))
    return h
  }
  function mission() {
    const t = sim.demo.tel(), done = t.progress.every(p => p.done > 0.95)
    return `<b>拆除場</b>　工具：${t.name}${done ? '　<b style="color:#7fe07f">全部拆完！</b>' : ''}` + t.progress.map(p => `<div class="${p.done > 0.95 ? 'ok' : ''}">${p.done > 0.95 ? '✓' : '○'} ${p.name} <span style="display:inline-block;width:70px;height:7px;background:#333;vertical-align:middle;border-radius:3px"><span style="display:block;height:7px;width:${(p.done * 70).toFixed(0)}px;background:#ffc93c;border-radius:3px"></span></span> ${pct(p.done)}</div>`).join('') + `<small>1–5 換工具：${SIM.TOOL_ORDER.map((k, i) => (i + 1) + ' ' + sim.demo.TOOLS[k].short).join('　')}</small>`
  }
  return { build, draw, status, panel, mission }
})()
