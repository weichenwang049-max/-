// 高細節外觀模型（只負責畫面；尺寸對齊物理碰撞體與銷軸位置，不影響物理）
const MODELS = (function (T) {
  const PI = Math.PI
  // ---------- 貼圖（程式產生，不用外部素材） ----------
  function canvasTex(w, h, draw, rx = 1, ry = 1, srgb = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    draw(c.getContext('2d'), w, h)
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8
    if (srgb) t.colorSpace = T.SRGBColorSpace
    return t
  }
  function noise(g, w, h, base, amp, speck = 0) {
    const id = g.createImageData(w, h), d = id.data
    for (let i = 0; i < w * h; i++) {
      let n = (Math.random() - 0.5) * amp
      if (speck && Math.random() < speck) n += (Math.random() - 0.5) * amp * 4
      d[i * 4] = base[0] + n; d[i * 4 + 1] = base[1] + n; d[i * 4 + 2] = base[2] + n; d[i * 4 + 3] = 255
    }
    g.putImageData(id, 0, 0)
  }
  const tex = {}
  function textures() {
    tex.asphalt = canvasTex(512, 512, (g, w, h) => noise(g, w, h, [62, 64, 68], 26, 0.02), 60, 60)
    tex.concrete = canvasTex(512, 512, (g, w, h) => { noise(g, w, h, [158, 156, 150], 18, 0.01); g.strokeStyle = '#7a7872'; g.lineWidth = 2; g.strokeRect(0, 0, w, h) }, 1, 1)
    tex.gravel = canvasTex(512, 512, (g, w, h) => { noise(g, w, h, [138, 126, 110], 30); for (let i = 0; i < 2500; i++) { const v = 90 + Math.random() * 100; g.fillStyle = `rgb(${v},${v * 0.93},${v * 0.82})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 1 + Math.random() * 3, Math.random() * 3, 0, 7); g.fill() } }, 1, 1)
    tex.dirt = canvasTex(512, 512, (g, w, h) => { noise(g, w, h, [110, 82, 54], 34, 0.03); g.globalAlpha = 0.25; for (let i = 0; i < 40; i++) { g.fillStyle = Math.random() < 0.5 ? '#4a3420' : '#8a6a44'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 40, 6 + Math.random() * 20, Math.random() * 3, 0, 7); g.fill() } }, 1, 1)
    tex.steelPlate = canvasTex(256, 256, (g, w, h) => { noise(g, w, h, [112, 120, 126], 14); g.strokeStyle = '#4a5054'; g.lineWidth = 3; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const x = i * 32 + 8, y = j * 32 + 8 + (i % 2) * 16; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (j % 2 ? 14 : 0), y + (j % 2 ? 0 : 14)); g.stroke() } }, 1, 1)
    tex.wood = canvasTex(256, 1024, (g, w, h) => {
      const planks = 8, pw = w / planks
      for (let i = 0; i < planks; i++) {
        const b = 80 + Math.random() * 30; g.fillStyle = `rgb(${b + 20},${b - 5},${b - 35})`; g.fillRect(i * pw, 0, pw, h)
        for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(40,25,10,${0.08 + Math.random() * 0.12})`; g.lineWidth = 1; const x = i * pw + Math.random() * pw; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 4, h * 0.3, x - 4, h * 0.6, x + 2, h); g.stroke() }
        g.fillStyle = '#1e140c'; g.fillRect(i * pw, 0, 2, h)
        for (let y = Math.random() * 300; y < h; y += 260 + Math.random() * 200) g.fillRect(i * pw, y, pw, 2)
        g.fillStyle = 'rgba(30,20,10,0.35)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(i * pw + Math.random() * pw, Math.random() * h, 4, 9, 0, 0, 7); g.fill() }
      }
    }, 1, 1)
    tex.tread = canvasTex(64, 256, (g, w, h) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; g.save(); g.beginPath(); g.rect(w * 0.12, 0, w * 0.76, h); g.clip()
      // 胎面溝槽：縱溝 + 斜向橫溝（凹凸貼圖，白＝凸）
      for (const u of [0.22, 0.5, 0.78]) g.fillRect(u * w - 2, 0, 4, h)
      for (let y = 0; y < h; y += 16) { g.save(); g.translate(0, y); g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.22, 6); g.lineTo(w * 0.22, 9); g.lineTo(0, 3); g.fill(); g.beginPath(); g.moveTo(w, 8); g.lineTo(w * 0.78, 14); g.lineTo(w * 0.78, 17); g.lineTo(w, 11); g.fill(); g.restore() }
      g.restore()
    }, 1, 22, false)
    tex.hazard = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#f2b000'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; for (let x = -h; x < w + h; x += 40) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 20, h); g.lineTo(x + 20 + h, 0); g.lineTo(x + h, 0); g.fill() } }, 1, 1)
    tex.reflect = canvasTex(256, 32, (g, w, h) => { for (let x = 0; x < w; x += 32) { g.fillStyle = (x / 32) % 2 ? '#f4f4f4' : '#d01818'; g.fillRect(x, 0, 32, h) } }, 1, 1)
    tex.grime = canvasTex(256, 256, (g, w, h) => { noise(g, w, h, [190, 190, 190], 60, 0.05) }, 2, 2, false)
    tex.grille = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#0c0d0e'; g.fillRect(0, 0, w, h); g.fillStyle = '#9aa0a4'; for (let y = 4; y < h; y += 9) g.fillRect(4, y, w - 8, 3) }, 1, 1)
    tex.vent = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#e0a000'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a1a'; for (let x = 6; x < w - 6; x += 10) g.fillRect(x, 6, 5, h - 12) }, 1, 1)
    tex.label = canvasTex(512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = 'bold 92px Arial, sans-serif'; g.fillStyle = '#151515'; g.textBaseline = 'middle'; g.fillText('EX-210', 20, h / 2 + 4) }, 1, 1)
    tex.label.wrapS = tex.label.wrapT = T.ClampToEdgeWrapping
    tex.label200 = canvasTex(512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = 'bold 92px Arial, sans-serif'; g.fillStyle = '#151515'; g.textBaseline = 'middle'; g.fillText('AT-200', 24, h / 2 + 4) }, 1, 1); tex.label200.wrapS = tex.label200.wrapT = T.ClampToEdgeWrapping
    tex.label50 = canvasTex(512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = 'bold 92px Arial, sans-serif'; g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.fillText('TC-50', 40, h / 2 + 4) }, 1, 1); tex.label50.wrapS = tex.label50.wrapT = T.ClampToEdgeWrapping
  }

  // ---------- 材質 ----------
  const M = {}
  function materials() {
    const P = (o) => new T.MeshPhysicalMaterial(o)
    M.yellow = P({ color: 0xf0a400, roughness: 0.42, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.28, roughnessMap: tex.grime })
    M.red = P({ color: 0xa3141a, roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12 })
    M.white = P({ color: 0xe9ebec, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 })
    M.dark = new T.MeshStandardMaterial({ color: 0x26292b, roughness: 0.6, metalness: 0.55, roughnessMap: tex.grime })
    M.black = new T.MeshStandardMaterial({ color: 0x141516, roughness: 0.55, metalness: 0.3 })
    M.steel = new T.MeshStandardMaterial({ color: 0x6d7378, roughness: 0.45, metalness: 0.85 })
    M.worn = new T.MeshStandardMaterial({ color: 0x4a4540, roughness: 0.6, metalness: 0.7, roughnessMap: tex.grime })
    M.shoe = new T.MeshStandardMaterial({ color: 0x3b3733, roughness: 0.62, metalness: 0.75, roughnessMap: tex.grime })
    M.chrome = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 1 })
    M.rubber = new T.MeshStandardMaterial({ color: 0x18181a, roughness: 0.9, metalness: 0, bumpMap: tex.tread, bumpScale: 3 })
    M.rubberSide = new T.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.85 })
    M.glass = P({ color: 0x2a3d48, roughness: 0.03, metalness: 0.35, transparent: true, opacity: 0.6, envMapIntensity: 2.2, clearcoat: 1 })
    M.rimSteel = new T.MeshStandardMaterial({ color: 0xc9ccce, roughness: 0.3, metalness: 0.8 })
    M.rimWhite = P({ color: 0xdedede, roughness: 0.35, metalness: 0.3, clearcoat: 0.6 })
    M.headlight = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d8, emissiveIntensity: 1.4, roughness: 0.1 })
    M.tail = new T.MeshStandardMaterial({ color: 0x600000, emissive: 0xff1a10, emissiveIntensity: 0.8 })
    M.amber = new T.MeshStandardMaterial({ color: 0x804000, emissive: 0xff8a00, emissiveIntensity: 0.7 })
    M.wood = new T.MeshStandardMaterial({ map: tex.wood, roughness: 0.85 })
    M.hazard = new T.MeshStandardMaterial({ map: tex.hazard, roughness: 0.5 })
    M.reflect = new T.MeshStandardMaterial({ map: tex.reflect, roughness: 0.3, emissive: 0x220000, emissiveIntensity: 0.3 })
    M.grille = new T.MeshStandardMaterial({ map: tex.grille, roughness: 0.4, metalness: 0.7 })
    M.vent = new T.MeshStandardMaterial({ map: tex.vent, roughness: 0.5 })
    M.label = new T.MeshStandardMaterial({ map: tex.label, transparent: true, roughness: 0.4 })
    M.label50 = new T.MeshStandardMaterial({ map: tex.label50, transparent: true, roughness: 0.4 })
    M.label200 = new T.MeshStandardMaterial({ map: tex.label200, transparent: true, roughness: 0.4 })
    M.red = P({ color: 0xc81e16, roughness: 0.38, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.22, roughnessMap: tex.grime })
    M.redDark = P({ color: 0x8e140f, roughness: 0.5, metalness: 0.1, clearcoat: 0.4, roughnessMap: tex.grime })
    M.white = P({ color: 0xeeeeea, roughness: 0.35, metalness: 0.05, clearcoat: 0.7 })
    M.redBarrel = P({ color: 0xc01a14, roughness: 0.35, metalness: 0.2, clearcoat: 0.7 })
    M.ladder = new T.MeshStandardMaterial({ color: 0xb8bcbe, roughness: 0.4, metalness: 0.8 })
    M.hose = new T.MeshStandardMaterial({ color: 0x101010, roughness: 0.7 })
    M.cylBarrel = P({ color: 0xf0a400, roughness: 0.4, clearcoat: 0.6 })
  }

  // ---------- 幾何小工具 ----------
  function rrShape(w, h, r) {
    const s = new T.Shape(), x = -w / 2, y = -h / 2; r = Math.max(0.0005, Math.min(r, w / 2, h / 2))
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s
  }
  function rbox(w, h, d, r = 0.03) {
    r = Math.min(r, w / 2.2, h / 2.2, d / 2.2)
    const g = new T.ExtrudeGeometry(rrShape(w - 2 * r, h - 2 * r, r * 0.6), { depth: Math.max(1e-4, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 4 })
    g.translate(0, 0, -(d - 2 * r) / 2); return g
  }
  function add(parent, g, m, x = 0, y = 0, z = 0, shadow = true) {
    const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o
  }
  const Bx = (p, m, x0, x1, y0, y1, z0, z1, r = 0.025) => add(p, rbox(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), r), m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  function ext(p, m, shape, z0, z1, bev = 0.02, seg = 3) {
    const g = new T.ExtrudeGeometry(shape, { depth: Math.max(1e-4, z1 - z0 - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: seg, curveSegments: 16 })
    g.translate(0, 0, z0 + bev); return add(p, g, m)
  }
  const poly = pts => { const s = new T.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s }
  function cyl(p, m, r, L, x, y, z, axis = 'z', seg = 24, r2) {
    const g = new T.CylinderGeometry(r, r2 ?? r, L, seg); if (axis === 'z') g.rotateX(PI / 2); else if (axis === 'x') g.rotateZ(PI / 2)
    return add(p, g, m, x, y, z)
  }
  function tube(p, m, pts, r, seg = 40) { return add(p, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a => new T.Vector3(...a))), seg, r, 8), m) }
  function plane(p, m, w, h, x, y, z, ry = 0, rx = 0) { const o = add(p, new T.PlaneGeometry(w, h), m, x, y, z, false); o.rotation.set(rx, ry, 0); return o }

  // ---------- 環境光（反射用） ----------
  function skyGeo(r) {
    const g = new T.SphereGeometry(r, 48, 24), pos = g.attributes.position, col = []
    const top = new T.Color(0x5d8fc4), hor = new T.Color(0xd9e6ef), gnd = new T.Color(0x6b6257), c = new T.Color()
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / r; if (y > 0) c.copy(hor).lerp(top, Math.pow(y, 0.6)); else c.copy(hor).lerp(gnd, Math.min(1, -y * 6)); col.push(c.r, c.g, c.b) }
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return g
  }
  function environment(renderer, scene) {
    const es = new T.Scene()
    es.add(new T.Mesh(skyGeo(50), new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })))
    const sunM = new T.MeshBasicMaterial({ color: new T.Color(40, 36, 30) })
    const sun = new T.Mesh(new T.SphereGeometry(2.5, 16, 8), sunM); sun.position.set(-30, 50, 25).normalize().multiplyScalar(45); es.add(sun)
    for (const [x, z] of [[40, 0], [-20, -40], [0, 40]]) { const b = new T.Mesh(new T.PlaneGeometry(30, 8), new T.MeshBasicMaterial({ color: new T.Color(1.6, 1.6, 1.7), side: T.DoubleSide })); b.position.set(x, 14, z); b.lookAt(0, 0, 0); es.add(b) }
    const pm = new T.PMREMGenerator(renderer)
    scene.environment = pm.fromScene(es, 0.02).texture
    const sky = new T.Mesh(skyGeo(520), new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }))
    sky.renderOrder = -1; scene.add(sky); scene.background = null
    return sky
  }

  // ---------- 挖土機：下部行走體（履帶） ----------
  const TRK = { c: 1.85, cy: 0.475, R: 0.43 }
  const TRK_L = 4 * TRK.c + 2 * PI * TRK.R
  function trackAt(s) {
    s = ((s % TRK_L) + TRK_L) % TRK_L
    const L = 2 * TRK.c, A = PI * TRK.R
    if (s < L) return [TRK.c - s, TRK.cy - TRK.R, -PI / 2]
    s -= L; if (s < A) { const th = -PI / 2 - s / TRK.R; return [-TRK.c + TRK.R * Math.cos(th), TRK.cy + TRK.R * Math.sin(th), th] }
    s -= A; if (s < L) return [-TRK.c + s, TRK.cy + TRK.R, PI / 2]
    s -= L; const th = PI / 2 - s / TRK.R; return [TRK.c + TRK.R * Math.cos(th), TRK.cy + TRK.R * Math.sin(th), th]
  }
  function gearShape(rRoot, rTip, n) {
    const s = new T.Shape()
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * PI, da = 2 * PI / n
      const pts = [[rRoot, a], [rTip, a + da * 0.3], [rTip, a + da * 0.5], [rRoot, a + da * 0.8]]
      pts.forEach(([r, t], k) => { const x = r * Math.cos(t), y = r * Math.sin(t); i === 0 && k === 0 ? s.moveTo(x, y) : s.lineTo(x, y) })
    }
    s.closePath(); return s
  }
  function undercarriage(G, gauge) {
    const sides = []
    const N = Math.round(TRK_L / 0.19), pitch = TRK_L / N
    const plateG = rbox(pitch * 0.9, 0.028, 0.6, 0.008), grouserG = rbox(0.04, 0.045, 0.6, 0.008), linkG = rbox(pitch * 1.02, 0.06, 0.05, 0.012)
    for (const side of [-1, 1]) {
      const z0 = side * gauge / 2, spin = []
      // 履帶架（台車架）
      const frame = poly([[-1.75, 0.3], [1.75, 0.3], [1.95, 0.48], [1.75, 0.7], [-1.75, 0.7], [-1.95, 0.48]])
      ext(G, M.dark, frame, z0 - 0.17, z0 + 0.17, 0.03)
      Bx(G, M.dark, -1.5, 1.5, 0.66, 0.74, z0 - 0.12, z0 + 0.12, 0.02)
      // 誘導輪（前）與驅動鏈輪＋行走馬達（後）
      const idler = new T.Group(); idler.position.set(TRK.c, TRK.cy, z0); G.add(idler); spin.push([idler, 0.36])
      cyl(idler, M.dark, 0.36, 0.22, 0, 0, 0, 'z', 32); cyl(idler, M.steel, 0.12, 0.3, 0, 0, 0, 'z', 16)
      for (let k = 0; k < 6; k++) { const a = k / 6 * 2 * PI; cyl(idler, M.worn, 0.05, 0.24, 0.22 * Math.cos(a), 0.22 * Math.sin(a), 0, 'z', 10) }
      const spr = new T.Group(); spr.position.set(-TRK.c, TRK.cy, z0); G.add(spr); spin.push([spr, 0.38])
      ext(spr, M.worn, gearShape(0.33, 0.41, 11), -0.07, 0.07, 0.01, 1)
      cyl(spr, M.dark, 0.25, 0.2, 0, 0, 0, 'z', 24)
      for (let k = 0; k < 9; k++) { const a = k / 9 * 2 * PI; cyl(spr, M.steel, 0.022, 0.24, 0.19 * Math.cos(a), 0.19 * Math.sin(a), 0, 'z', 8) }
      cyl(G, M.dark, 0.3, 0.34, -TRK.c, TRK.cy, z0 - side * 0.26, 'z', 24)
      // 下輪 7 顆、上輪 2 顆
      for (let k = 0; k < 7; k++) { const r = new T.Group(); r.position.set(-1.38 + k * 0.46, 0.17, z0); G.add(r); spin.push([r, 0.11]); cyl(r, M.dark, 0.11, 0.42, 0, 0, 0, 'z', 18); cyl(r, M.worn, 0.13, 0.05, 0, 0, 0.12, 'z', 18); cyl(r, M.worn, 0.13, 0.05, 0, 0, -0.12, 'z', 18) }
      for (const x of [-0.7, 0.7]) { const r = new T.Group(); r.position.set(x, 0.81, z0); G.add(r); spin.push([r, 0.08]); cyl(r, M.dark, 0.08, 0.2, 0, 0, 0, 'z', 14) }
      // 履帶板（實例化）
      const plates = new T.InstancedMesh(plateG, M.shoe, N), grousers = new T.InstancedMesh(grouserG, M.shoe, N), links = new T.InstancedMesh(linkG, M.worn, N * 2)
      for (const im of [plates, grousers, links]) { im.castShadow = im.receiveShadow = true; im.frustumCulled = false; G.add(im) }
      sides.push({ side, z0, plates, grousers, links, N, pitch, spin, off: 0 })
    }
    // 中央車架與迴旋軸承
    ext(G, M.dark, poly([[-1.2, 0.42], [1.2, 0.42], [1.3, 0.62], [1.2, 0.98], [-1.2, 0.98], [-1.3, 0.62]]), -1.0, 1.0, 0.04)
    cyl(G, M.dark, 1.02, 0.1, 0, 0.99, 0, 'y', 48); cyl(G, M.steel, 0.98, 0.03, 0, 1.03, 0, 'y', 48)
    // 推土鏟擋板（前方，僅外觀；高於地面不影響物理）
    return sides
  }
  const _m = new T.Matrix4(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3(1, 1, 1), _z = new T.Vector3(0, 0, 1), _o = new T.Vector3()
  function updateTracks(sides, tracks, dt) {
    for (const sd of sides) {
      const tr = tracks.find(t => t.side === sd.side) || tracks[0]
      sd.off += (tr ? tr.vBelt : 0) * dt
      for (let i = 0; i < sd.N; i++) {
        const [x, y, phi] = trackAt(i * sd.pitch + sd.off)
        _q.setFromAxisAngle(_z, phi + PI / 2)
        _p.set(x, y, sd.z0); _m.compose(_p, _q, _s); sd.plates.setMatrixAt(i, _m)
        _o.set(0, -0.032, 0).applyQuaternion(_q); _p.set(x + _o.x, y + _o.y, sd.z0); _m.compose(_p, _q, _s); sd.grousers.setMatrixAt(i, _m)
        for (let k = 0; k < 2; k++) { _o.set(0, 0.045, 0).applyQuaternion(_q); _p.set(x + _o.x, y + _o.y, sd.z0 + (k ? 0.17 : -0.17)); _m.compose(_p, _q, _s); sd.links.setMatrixAt(i * 2 + k, _m) }
      }
      sd.plates.instanceMatrix.needsUpdate = sd.grousers.instanceMatrix.needsUpdate = sd.links.instanceMatrix.needsUpdate = true
      for (const [g, r] of sd.spin) g.rotation.z = -sd.off / r
    }
  }

  // ---------- 挖土機：上部旋轉體 ----------
  function upper(G) {
    // 迴轉平台（XZ 平面擠出：rotation.x=-90° 讓擠出方向朝上）
    const flat = (m, shape, y0, y1, bev) => { const o = ext(G, m, shape, y0, y1, bev); o.rotation.x = -PI / 2; return o }
    flat(M.dark, poly([[1.15, -1.4], [1.15, 1.4], [-2.2, 1.4], [-2.2, -1.4]]), 0.04, 0.32, 0.03)
    // 引擎室（右後）與機蓋
    Bx(G, M.yellow, -2.2, -0.15, 0.3, 1.02, -1.4, 0.3, 0.06)
    Bx(G, M.yellow, -2.15, -0.25, 1.0, 1.12, -1.35, 0.25, 0.05)
    plane(G, M.vent, 0.9, 0.5, -1.2, 1.125, -0.55, 0, -PI / 2)
    plane(G, M.vent, 1.2, 0.42, -1.1, 0.68, -1.405, PI)
    // 右前工具箱／油箱
    Bx(G, M.yellow, -0.15, 1.12, 0.3, 0.98, -1.4, -0.28, 0.06)
    plane(G, M.vent, 0.5, 0.3, 0.55, 0.7, -1.405, PI)
    // 左側引擎室延伸到駕駛室後方
    Bx(G, M.yellow, -2.2, 0.22, 0.3, 0.95, 0.3, 1.4, 0.06)
    plane(G, M.label, 1.15, 0.29, -1.05, 0.66, 1.406)
    // 配重（後方圓弧）
    const cw = new T.Shape(); cw.moveTo(-2.12, -1.4); cw.lineTo(-2.12, 1.4); cw.lineTo(-2.6, 1.4); cw.quadraticCurveTo(-3.02, 1.35, -3.02, 0); cw.quadraticCurveTo(-3.02, -1.35, -2.6, -1.4); cw.closePath()
    flat(M.yellow, cw, -0.05, 0.98, 0.06)
    plane(G, M.hazard, 2.0, 0.14, -3.03, 0.2, 0, -PI / 2)
    for (const z of [-0.9, 0.9]) { add(G, rbox(0.03, 0.08, 0.2, 0.01), M.tail, -3.03, 0.75, z) }
    // 駕駛室（左前）
    const cab = new T.Group(); cab.position.set(0, 0, 0); G.add(cab)
    const cz0 = 0.32, cz1 = 1.24
    const side = poly([[0.24, 0.95], [1.2, 0.95], [1.2, 1.1], [1.1, 1.78], [0.95, 1.86], [0.24, 1.86]])
    const glass = ext(cab, M.glass, side, cz0 + 0.02, cz1 - 0.02, 0.0); glass.castShadow = false
    ext(cab, M.yellow, poly([[0.24, 0.32], [1.2, 0.32], [1.2, 0.97], [0.24, 0.97]]), cz0, cz1, 0.03)
    ext(cab, M.yellow, poly([[0.2, 1.84], [1.0, 1.84], [1.12, 1.8], [1.0, 1.92], [0.2, 1.92]]), cz0 - 0.01, cz1 + 0.01, 0.02)
    // 立柱
    const pillar = (x0, y0, x1, y1, z) => { const d = new T.Vector3(x1 - x0, y1 - y0, 0), L = d.length(); const o = add(cab, rbox(0.06, L, 0.06, 0.012), M.dark, (x0 + x1) / 2, (y0 + y1) / 2, z); o.rotation.z = Math.atan2(-(x1 - x0), y1 - y0) }
    for (const z of [cz0 + 0.03, cz1 - 0.03]) { pillar(1.2, 0.97, 1.2, 1.1, z); pillar(1.2, 1.1, 1.1, 1.78, z); pillar(0.27, 0.97, 0.27, 1.85, z); pillar(0.68, 0.97, 0.68, 1.85, z) }
    Bx(cab, M.dark, 1.13, 1.2, 1.08, 1.12, cz0, cz1, 0.01)
    // 雨刷、門把、照後鏡、工作燈
    { const w = add(cab, rbox(0.015, 0.5, 0.015, 0.005), M.black, 1.16, 1.42, 0.8); w.rotation.z = 0.15; w.rotation.x = 0.4 }
    Bx(cab, M.chrome, 0.6, 0.68, 1.3, 1.33, cz1 + 0.01, cz1 + 0.03, 0.008)
    tube(G, M.black, [[1.1, 1.7, cz1], [1.25, 1.75, cz1 + 0.15], [1.3, 1.9, cz1 + 0.2]], 0.015, 10)
    Bx(G, M.black, 1.27, 1.33, 1.85, 2.05, cz1 + 0.12, cz1 + 0.28, 0.01)
    add(cab, new T.CylinderGeometry(0.07, 0.07, 0.06, 16).rotateZ(PI / 2), M.headlight, 1.03, 1.97, 0.6)
    // 欄杆、排氣管、空濾
    tube(G, M.yellow, [[-2.0, 1.12, -1.32], [-2.0, 1.55, -1.32], [-0.4, 1.55, -1.32], [-0.4, 1.12, -1.32]], 0.022, 30)
    tube(G, M.yellow, [[-0.1, 0.98, -1.32], [-0.1, 1.4, -1.32], [0.95, 1.4, -1.32], [0.95, 0.98, -1.32]], 0.022, 30)
    cyl(G, M.black, 0.07, 0.55, -1.75, 1.35, -0.75, 'y', 16); cyl(G, M.dark, 0.08, 0.04, -1.75, 1.63, -0.75, 'y', 16)
    cyl(G, M.dark, 0.13, 0.3, -1.3, 1.25, 0.6, 'y', 18)
    // 大臂座（兩片耳板）
    for (const z of [-0.36, 0.36]) {
      ext(G, M.yellow, poly([[0.1, 0.3], [1.2, 0.3], [0.75, 1.1], [0.2, 1.1]]), z - 0.05, z + 0.05, 0.015)
      cyl(G, M.steel, 0.13, 0.12, 0.45, 0.85, z * 1.1, 'z', 20); cyl(G, M.steel, 0.1, 0.1, 0.95, 0.3, z * 1.25, 'z', 16)
    }
  }

  // ---------- 大臂、小臂、挖斗 ----------
  function boom(G) {
    const s = new T.Shape()
    s.moveTo(-0.3, -0.26); s.quadraticCurveTo(-0.48, 0.12, -0.12, 0.34); s.quadraticCurveTo(1.6, 1.15, 2.85, 1.17)
    s.quadraticCurveTo(4.6, 0.86, 5.88, 0.24); s.quadraticCurveTo(6.04, 0, 5.88, -0.24); s.quadraticCurveTo(4.6, 0.04, 2.8, 0.42); s.quadraticCurveTo(1.2, 0.25, -0.3, -0.26)
    ext(G, M.yellow, s, -0.27, 0.27, 0.04)
    // 銷軸座
    cyl(G, M.steel, 0.17, 0.72, 0, 0, 0, 'z', 24); cyl(G, M.dark, 0.2, 0.6, 5.7, 0, 0, 'z', 24); cyl(G, M.steel, 0.12, 0.7, 5.7, 0, 0, 'z', 20)
    // 大臂油缸接頭（下方三角耳板）與小臂油缸底座（上方）
    for (const z of [-0.43, 0.43]) { ext(G, M.yellow, poly([[1.9, 0.36], [2.55, 0.4], [2.32, -0.46], [2.08, -0.46]]), z - 0.05, z + 0.05, 0.012); cyl(G, M.steel, 0.1, 0.12, 2.2, -0.35, z, 'z', 16) }
    for (const z of [-0.14, 0.14]) { ext(G, M.yellow, poly([[2.3, 1.05], [3.15, 1.08], [2.85, 1.42], [2.55, 1.42]]), z - 0.04, z + 0.04, 0.012) }
    cyl(G, M.steel, 0.09, 0.4, 2.7, 1.25, 0, 'z', 16)
    // 液壓管（沿大臂上緣）
    for (const z of [-0.1, 0.1]) tube(G, M.hose, [[0.3, 0.6, z], [1.4, 1.1, z], [2.85, 1.24, z], [4.4, 0.92, z], [5.5, 0.4, z * 2.6]], 0.03, 60)
    add(G, new T.CylinderGeometry(0.07, 0.07, 0.06, 16).rotateX(PI / 2), M.headlight, 2.1, 0.95, 0.3)
    plane(G, M.label, 1.2, 0.3, 3.4, 0.68, 0.272)
    plane(G, M.label, 1.2, 0.3, 3.4, 0.68, -0.272, PI)
  }
  function arm(G) {
    const s = new T.Shape()
    s.moveTo(-0.84, 0.68); s.lineTo(-0.88, 0.16); s.quadraticCurveTo(-0.62, -0.26, 0, -0.27); s.lineTo(2.9, -0.16); s.quadraticCurveTo(3.08, 0, 2.9, 0.16); s.lineTo(0.5, 0.36); s.quadraticCurveTo(-0.2, 0.55, -0.5, 0.74); s.quadraticCurveTo(-0.75, 0.82, -0.84, 0.68)
    ext(G, M.yellow, s, -0.18, 0.18, 0.035)
    cyl(G, M.steel, 0.15, 0.5, 0, 0, 0, 'z', 22); cyl(G, M.steel, 0.12, 0.62, 2.9, 0, 0, 'z', 20)
    cyl(G, M.steel, 0.1, 0.46, -0.6, 0.45, 0, 'z', 16)
    for (const z of [-0.12, 0.12]) ext(G, M.yellow, poly([[0.2, 0.3], [0.8, 0.28], [0.55, 0.55], [0.35, 0.55]]), z - 0.035, z + 0.035, 0.01)
    cyl(G, M.steel, 0.08, 0.32, 0.45, 0.4, 0, 'z', 14)
    // 挖斗連桿（H 型連桿，示意）
    for (const z of [-0.2, 0.2]) { const l = add(G, rbox(0.62, 0.1, 0.04, 0.02), M.dark, 2.5, 0.12, z); l.rotation.z = -0.35 }
    for (const z of [-0.12, 0.12]) tube(G, M.hose, [[-0.5, 0.6, z], [0.6, 0.38, z], [2.0, 0.22, z], [2.6, 0.25, z]], 0.025, 40)
  }
  function bucket(G) {
    for (const z of [-0.53, 0.53]) { ext(G, M.worn, poly([[-0.2, 0.28], [0.5, 0.3], [1.05, -0.2], [1.24, -0.8], [1.08, -1.15], [0.55, -0.85], [-0.2, -0.2]]), z - 0.025, z + 0.025, 0.008) }
    // 斗殼：沿外緣弧線鋪鋼板
    const c = new T.CatmullRomCurve3([[-0.1, 0.24], [0.5, 0.27], [1.02, -0.2], [1.22, -0.8], [1.06, -1.12]].map(([x, y]) => new T.Vector3(x, y, 0)))
    const pts = c.getPoints(14)
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = a.distanceTo(b)
      const o = add(G, rbox(L + 0.02, 0.035, 1.04, 0.008), M.worn, (a.x + b.x) / 2, (a.y + b.y) / 2, 0)
      o.rotation.z = Math.atan2(b.y - a.y, b.x - a.x)
    }
    // 刃口與斗齒
    { const o = add(G, rbox(0.3, 0.05, 1.1, 0.01), M.steel, 0.95, -1.06, 0); o.rotation.z = Math.atan2(-0.32, -0.15) + PI }
    const dir = new T.Vector3(-0.15, -0.32, 0).normalize(), ang = Math.atan2(dir.y, dir.x)
    for (let k = 0; k < 5; k++) {
      const z = -0.44 + k * 0.22
      const g = new T.ConeGeometry(0.05, 0.2, 4); g.rotateY(PI / 4); g.scale(1, 1, 0.6)
      const o = add(G, g, M.steel, 1.05 + dir.x * 0.1, -1.12 + dir.y * 0.1, z); o.rotation.z = ang - PI / 2
      Bx(G, M.dark, 0.98, 1.1, -1.12, -1.06, z - 0.05, z + 0.05, 0.01)
    }
    // 上方耳座
    for (const z of [-0.22, 0.22]) { ext(G, M.dark, poly([[-0.2, -0.1], [0.4, 0.27], [-0.05, 0.4], [-0.25, 0.15]]), z - 0.04, z + 0.04, 0.01) }
    cyl(G, M.steel, 0.1, 0.5, 0, 0, 0, 'z', 16); cyl(G, M.steel, 0.08, 0.5, -0.12, 0.28, 0, 'z', 14)
  }

  // ---------- 拖車頭（6x4 平頭） ----------
  function tractor(G) {
    // 大樑
    for (const z of [-0.43, 0.43]) Bx(G, M.black, -1.75, 4.95, 0.82, 1.14, z - 0.05, z + 0.05, 0.01)
    for (const x of [-1.6, 0, 1.6, 3.0, 4.6]) Bx(G, M.black, x - 0.05, x + 0.05, 0.86, 1.1, -0.42, 0.42, 0.01)
    // 第五輪（大盤）
    cyl(G, M.dark, 0.6, 0.08, 0.35, 1.2, 0, 'y', 40); Bx(G, M.black, -0.2, 0.9, 1.1, 1.17, -0.5, 0.5, 0.02)
    // 駕駛室
    const prof = new T.Shape()
    prof.moveTo(3.4, 1.1); prof.lineTo(5.22, 1.1); prof.quadraticCurveTo(5.34, 1.1, 5.34, 1.3); prof.lineTo(5.34, 1.92)
    prof.lineTo(5.24, 2.88); prof.quadraticCurveTo(5.2, 3.02, 5.0, 3.03); prof.lineTo(3.5, 3.03); prof.quadraticCurveTo(3.4, 3.03, 3.4, 2.9); prof.closePath()
    ext(G, M.red, prof, -1.22, 1.22, 0.07)
    // 擋風玻璃與側窗
    { const wg = new T.Group(); wg.position.set(5.363, 2.4, 0); wg.rotation.z = 0.104; G.add(wg)
      const g = add(wg, new T.PlaneGeometry(2.25, 0.9), M.glass, 0.005, 0, 0, false); g.rotation.y = PI / 2
      add(wg, rbox(0.03, 1.0, 2.36, 0.012), M.black, -0.03, 0, 0, false); add(wg, new T.PlaneGeometry(2.2, 0.85).rotateY(PI / 2), new T.MeshStandardMaterial({ color: 0x4a5560, roughness: 0.8 }), -0.012, 0, 0, false)
      const w1 = add(wg, rbox(0.02, 0.6, 0.02, 0.006), M.black, 0.02, -0.15, -0.3); w1.rotation.x = 0.5
      const w2 = add(wg, rbox(0.02, 0.6, 0.02, 0.006), M.black, 0.02, -0.15, 0.5); w2.rotation.x = 0.5 }
    for (const z of [-1.226, 1.226]) { const g = add(G, new T.PlaneGeometry(0.85, 0.75), M.glass, 4.75, 2.45, z, false); g.rotation.y = z > 0 ? 0 : PI }
    for (const z of [-1.226, 1.226]) { const g = add(G, new T.PlaneGeometry(0.3, 0.55), M.glass, 3.95, 2.55, z, false); g.rotation.y = z > 0 ? 0 : PI }
    // 水箱罩、保險桿、大燈、方向燈
    plane(G, M.grille, 1.7, 0.5, 5.413, 1.62, 0, PI / 2)
    Bx(G, M.chrome, 5.405, 5.43, 1.88, 1.93, -0.9, 0.9, 0.01)
    Bx(G, M.dark, 5.1, 5.48, 0.72, 1.12, -1.25, 1.25, 0.06)
    for (const z of [-0.98, 0.98]) { Bx(G, M.chrome, 5.39, 5.43, 1.24, 1.44, z - 0.2, z + 0.2, 0.02); Bx(G, M.headlight, 5.42, 5.44, 1.27, 1.41, z - 0.17, z + 0.17, 0.01); Bx(G, M.amber, 5.39, 5.425, 1.26, 1.4, z * 1.2 - 0.03, z * 1.2 + 0.03, 0.01) }
    for (let k = -2; k <= 2; k++) Bx(G, M.amber, 5.1, 5.2, 3.09, 3.14, k * 0.22 - 0.05, k * 0.22 + 0.05, 0.01)
    // 遮陽板、導流罩
    Bx(G, M.red, 5.2, 5.5, 3.0, 3.05, -1.2, 1.2, 0.02)
    ext(G, M.red, poly([[3.6, 3.03], [4.9, 3.03], [4.1, 3.5], [3.6, 3.5]]), -1.05, 1.05, 0.05)
    // 照後鏡
    for (const z of [-1, 1]) { tube(G, M.black, [[5.1, 2.6, z * 1.22], [5.25, 2.6, z * 1.42], [5.25, 2.2, z * 1.42]], 0.018, 12); Bx(G, M.black, 5.15, 5.3, 2.05, 2.75, z * 1.42 - 0.05, z * 1.42 + 0.05, 0.02) }
    // 門把、踏板、輪弧
    for (const z of [-1.22, 1.22]) { Bx(G, M.chrome, 4.25, 4.4, 2.0, 2.04, z * 1.006 - 0.015, z * 1.006 + 0.015, 0.008); Bx(G, M.dark, 4.4, 5.0, 0.8, 0.84, z - 0.12, z + 0.12, 0.01) }
    for (const z of [-1, 1]) { const g = new T.TorusGeometry(0.62, 0.05, 6, 24, PI); add(G, g, M.black, 3.9, 1.0, z * 1.24) }
    // 油箱、氣筒、電瓶箱
    for (const z of [-0.95, 0.95]) { cyl(G, M.chrome, 0.28, 1.5, 2.4, 0.78, z, 'x', 28); for (const x of [1.85, 2.95]) cyl(G, M.black, 0.295, 0.06, x, 0.78, z, 'x', 28) }
    Bx(G, M.black, 1.45, 1.78, 0.5, 1.02, 0.6, 1.2, 0.03)
    cyl(G, M.dark, 0.13, 1.1, 2.4, 0.52, 0.5, 'x', 16)
    // 排氣管、駕駛室後走道
    cyl(G, M.chrome, 0.075, 2.3, 3.28, 2.15, -0.95, 'y', 18); cyl(G, M.dark, 0.11, 0.7, 3.28, 1.65, -0.95, 'y', 18)
    Bx(G, M.steel, 1.45, 3.38, 1.15, 1.19, -0.42, 0.42, 0.01)
    // 驅動軸擋泥板與擋泥皮
    for (const z of [-0.95, 0.95]) { Bx(G, M.black, -1.3, 1.3, 1.2, 1.25, z - 0.3, z + 0.3, 0.03); Bx(G, M.black, -1.32, -1.29, 0.35, 1.2, z - 0.3, z + 0.3, 0.005) }
    // 尾燈
    for (const z of [-0.8, 0.8]) Bx(G, M.tail, -1.8, -1.74, 0.85, 1.0, z - 0.12, z + 0.12, 0.01)
    // 車軸外殼
    for (const x of [-0.68, 0.68]) { cyl(G, M.dark, 0.09, 1.6, x, 0.5, 0, 'z', 14); cyl(G, M.dark, 0.22, 0.35, x, 0.5, 0, 'z', 18) }
    cyl(G, M.dark, 0.07, 1.9, 3.9, 0.52, 0, 'z', 12)
  }

  // ---------- 三軸低床板車 ----------
  function trailer(G) {
    // 甲板（木板）與外側鋼樑
    { const g = new T.BoxGeometry(8.45, 0.07, 2.84), uv = g.attributes.uv, pos = g.attributes.position
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getZ(i) + 1.42) / 2.84, (pos.getX(i) + 4.225) / 8.45 * 3)
      add(G, g, M.wood, 4.275, 0.965, 0) }
    for (const z of [-1.47, 1.47]) {
      Bx(G, M.dark, 0, 8.5, 0.78, 1.0, z - 0.05, z + 0.05, 0.01)
      plane(G, M.reflect, 8.3, 0.06, 4.25, 0.86, z + Math.sign(z) * 0.052, z > 0 ? 0 : PI)
      for (let x = 0.4; x < 8.4; x += 0.7) Bx(G, M.dark, x - 0.06, x + 0.06, 0.78, 0.98, z + Math.sign(z) * 0.05, z + Math.sign(z) * 0.1, 0.005)
    }
    Bx(G, M.dark, -0.02, 0.08, 0.78, 1.0, -1.5, 1.5, 0.01)
    for (const z of [-0.47, 0.47]) Bx(G, M.black, 0, 8.6, 0.46, 0.92, z - 0.07, z + 0.07, 0.01)
    for (let x = 0.5; x < 8.5; x += 0.8) Bx(G, M.black, x - 0.04, x + 0.04, 0.66, 0.92, -1.42, 1.42, 0.005)
    // 鵝頸
    const gn = new T.Shape(); gn.moveTo(8.45, 0.92); gn.lineTo(9.9, 0.92); gn.lineTo(10.35, 1.27); gn.lineTo(13.05, 1.27); gn.lineTo(13.05, 1.66); gn.lineTo(8.45, 1.66); gn.closePath()
    ext(G, M.dark, gn, -1.25, 1.25, 0.04)
    Bx(G, M.steel, 8.6, 13.0, 1.66, 1.69, -1.2, 1.2, 0.01)
    plane(G, M.reflect, 4.4, 0.06, 10.8, 1.5, 1.252); plane(G, M.reflect, 4.4, 0.06, 10.8, 1.5, -1.252, PI)
    cyl(G, M.steel, 0.045, 0.08, 12.5, 1.23, 0, 'y', 12)
    // 支撐腳（收起）
    for (const z of [-0.85, 0.85]) { Bx(G, M.black, 9.5, 9.66, 0.55, 1.0, z - 0.08, z + 0.08, 0.01); Bx(G, M.dark, 9.45, 9.71, 0.5, 0.56, z - 0.13, z + 0.13, 0.01) }
    tube(G, M.dark, [[9.58, 0.8, -0.77], [9.58, 0.8, 0.77]], 0.025, 4)
    // 氣管（紅藍）
    tube(G, new T.MeshStandardMaterial({ color: 0xc01010, roughness: 0.5 }), [[13.0, 1.5, 0.25], [13.4, 1.8, 0.3], [13.9, 2.0, 0.2], [14.1, 2.1, 0.15]], 0.018, 20)
    tube(G, new T.MeshStandardMaterial({ color: 0x1040c0, roughness: 0.5 }), [[13.0, 1.5, 0.35], [13.4, 1.85, 0.4], [13.9, 2.05, 0.3], [14.1, 2.15, 0.25]], 0.018, 20)
    // 板車懸吊（鋼板彈簧、車軸）
    for (const x of [1.2, 2.51, 3.82]) {
      cyl(G, M.dark, 0.06, 1.65, x, 0.39, 0, 'z', 12)
      for (const z of [-0.78, 0.78]) { Bx(G, M.black, x - 0.6, x + 0.6, 0.48, 0.55, z - 0.04, z + 0.04, 0.01); Bx(G, M.dark, x - 0.06, x + 0.06, 0.4, 0.75, z - 0.05, z + 0.05, 0.01) }
    }
    // 尾燈、保險桿、擋泥皮
    for (const z of [-1.3, 1.3]) { Bx(G, M.tail, -0.04, 0.0, 0.82, 0.92, z - 0.12, z + 0.12, 0.01); Bx(G, M.amber, -0.04, 0.0, 0.82, 0.92, z - 0.24, z - 0.14, 0.005) }
    for (const z of [-0.78, 0.78]) Bx(G, M.black, 0.35, 0.37, 0.12, 0.75, z - 0.25, z + 0.25, 0.004)
    plane(G, M.hazard, 2.6, 0.12, -0.026, 0.92, 0, -PI / 2)
  }
  function ramp(G) {
    // 爬梯：兩側槽鋼＋防滑橫條，鉸鏈在 x=0
    for (const z of [-0.36, 0.36]) ext(G, M.dark, poly([[0, 0.0], [-3.3, 0.0], [-3.3, -0.025], [0, -0.13]]), z - 0.025, z + 0.025, 0.005)
    const top = add(G, new T.BoxGeometry(3.3, 0.012, 0.7), M.steel, -1.65, -0.008, 0); top.material = new T.MeshStandardMaterial({ map: tex.steelPlate, roughness: 0.5, metalness: 0.8 })
    { const uv = top.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4.7, uv.getY(i)) }
    for (let x = -3.15; x < -0.1; x += 0.2) Bx(G, M.steel, x - 0.015, x + 0.015, -0.002, 0.018, -0.34, 0.34, 0.004)
    cyl(G, M.steel, 0.05, 0.78, 0, -0.04, 0, 'z', 14)
  }

  // ---------- 輪胎與輪圈 ----------
  const wheelCache = new Map()
  function tireGeometry(R, w, rr) {
    const key = R + '|' + w; if (wheelCache.has(key)) return wheelCache.get(key)
    const h = w / 2, pts = [[rr, -h * 0.92], [rr + 0.03, -h], [R - 0.07, -h * 1.02], [R - 0.025, -h * 0.9], [R, -h * 0.7], [R, h * 0.7], [R - 0.025, h * 0.9], [R - 0.07, h * 1.02], [rr + 0.03, h], [rr, h * 0.92]]
    const g = new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 48); g.rotateX(PI / 2)
    // 胎面 UV：u＝圓周，v＝寬度
    const uv = g.attributes.uv, pos = g.attributes.position
    for (let i = 0; i < uv.count; i++) { const a = Math.atan2(pos.getY(i), pos.getX(i)); uv.setXY(i, (pos.getZ(i) / w + 0.5), a / (2 * PI) + 0.5) }
    g.computeVertexNormals()
    wheelCache.set(key, g); return g
  }
  function wheel(w) {
    const g = new T.Group(), R = w.R, W = w.w, rr = R * 0.53, out = Math.sign(w.mount.z) || 1
    const tg = tireGeometry(R, W, rr)
    const t = add(g, tg, M.rubber); t.castShadow = true
    // 輪圈：外圈＋內凹輪盤（朝外）＋手孔＋輪轂＋螺帽
    const rimMat = w.axle.includes('板車') || w.axle.includes('吊車') || w.axle.includes('重吊') ? M.rimWhite : M.rimSteel, f = out
    cyl(g, rimMat, rr, W * 0.92, 0, 0, 0, 'z', 32)
    cyl(g, M.rimSteel, rr * 1.02, 0.02, 0, 0, f * W * 0.45, 'z', 32)
    cyl(g, rimMat, rr * 0.96, 0.016, 0, 0, f * W * 0.28, 'z', 32)
    for (let k = 0; k < 6; k++) { const a = k / 6 * 2 * PI + 0.3; cyl(g, M.black, rr * 0.14, 0.006, Math.cos(a) * rr * 0.66, Math.sin(a) * rr * 0.66, f * (W * 0.28 + 0.011), 'z', 14) }
    cyl(g, M.dark, rr * 0.4, 0.08, 0, 0, f * (W * 0.28 + 0.04), 'z', 24)
    for (let k = 0; k < 10; k++) { const a = k / 10 * 2 * PI; cyl(g, M.chrome, 0.018, 0.05, Math.cos(a) * rr * 0.3, Math.sin(a) * rr * 0.3, f * (W * 0.28 + 0.09), 'z', 6) }
    cyl(g, M.chrome, rr * 0.2, 0.1, 0, 0, f * (W * 0.28 + 0.1), 'z', 18, rr * 0.24)
    return g
  }

  // ---------- 油缸 ----------
  function cylinder(scene, red) {
    const a = new T.Group(), b = new T.Group()
    const barrel = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 24), red ? M.redBarrel : M.cylBarrel); barrel.castShadow = true; a.add(barrel)
    const cap = new T.Mesh(new T.CylinderGeometry(1.15, 1.15, 0.06, 24), M.dark); cap.position.y = 0.47; a.add(cap)
    const base = new T.Mesh(new T.CylinderGeometry(1.1, 1.1, 0.08, 24), M.dark); base.position.y = -0.46; a.add(base)
    const rod = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 20), M.chrome); rod.castShadow = true; b.add(rod)
    const hoseL = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 8), M.hose); a.add(hoseL)
    scene.add(a, b)
    return { a, b, barrel, cap, base, rod, hoseL }
  }


  // ---------- 50 噸級汽車吊車 ----------
  function craneCarrier(G) {
    // 五軸全地形吊車底盤：黑色大樑、紅色車身與甲板、白色輪圈
    Bx(G, M.dark, -6.2, 6.2, 0.62, 1.3, -1.0, 1.0, 0.05)
    Bx(G, M.red, -6.25, 4.55, 1.22, 1.55, -1.3, 1.3, 0.05)
    Bx(G, M.redDark, -6.25, 4.55, 1.1, 1.24, -1.28, 1.28, 0.02)
    for (const z of [-1.302, 1.302]) { plane(G, M.white, 10.7, 0.05, -0.85, 1.48, z, z > 0 ? 0 : PI); plane(G, M.label50, 2.2, 0.46, -4.9, 1.37, z * 1.0005, z > 0 ? 0 : PI) }
    // 側邊工具箱與爬梯
    for (const z of [-1.0, 1.0]) for (const [x0, x1] of [[-0.5, 0.35], [-5.9, -5.0]]) Bx(G, M.red, x0, x1, 0.78, 1.2, z * 1.27 - 0.03, z * 1.27 + 0.03, 0.01)
    for (const z of [-1.33, 1.33]) { for (const x of [-0.55, -0.15]) Bx(G, M.ladder, x - 0.02, x + 0.02, 0.6, 2.3, z - 0.02, z + 0.02, 0.005); for (let y = 0.75; y < 2.3; y += 0.3) Bx(G, M.ladder, -0.55, -0.15, y - 0.015, y + 0.015, z - 0.02, z + 0.02, 0.004) }
    // 前方駕駛室：白色窗框、紅色車門、大片擋風玻璃（偏左一人座）
    const cab = new T.Shape(); cab.moveTo(4.6, 1.2); cab.lineTo(6.35, 1.2); cab.lineTo(6.4, 2.0); cab.lineTo(6.2, 3.0); cab.lineTo(4.75, 3.05); cab.lineTo(4.6, 2.95); cab.closePath()
    ext(G, M.white, cab, -1.28, 1.28, 0.07)
    ext(G, M.red, poly([[4.6, 1.2], [6.38, 1.2], [6.4, 2.0], [4.6, 2.0]]), -1.3, 1.3, 0.05)
    { const wg = new T.Group(); wg.position.set(6.31, 2.5, 0); wg.rotation.z = 0.2; G.add(wg); const g = add(wg, new T.PlaneGeometry(2.3, 0.9), M.glass, 0.03, 0, 0, false); g.rotation.y = PI / 2 }
    for (const z of [-1.31, 1.31]) { const g = add(G, new T.PlaneGeometry(1.05, 0.85), M.glass, 5.5, 2.5, z * 1.005, false); g.rotation.y = z > 0 ? 0 : PI; plane(G, M.redDark, 0.03, 0.75, 4.95, 1.6, z * 1.008, z > 0 ? 0 : PI) }
    Bx(G, M.dark, 6.25, 6.6, 0.6, 1.1, -1.28, 1.28, 0.05)
    for (const z of [-0.95, 0.95]) Bx(G, M.headlight, 6.42, 6.46, 1.28, 1.42, z - 0.18, z + 0.18, 0.01)
    plane(G, M.grille, 1.5, 0.3, 6.415, 1.62, 0, PI / 2)
    add(G, new T.SphereGeometry(0.09, 12, 8), M.amber, 5.0, 3.12, 0.9); add(G, new T.SphereGeometry(0.09, 12, 8), M.amber, 5.0, 3.12, -0.9)
    // 擋泥板（輪胎由物理輪子另外畫）：前三軸一組、後兩軸一組
    for (const z of [-1.0, 1.0]) {
      Bx(G, M.red, 0.35, 4.6, 1.19, 1.25, z - 0.3, z + 0.3, 0.02)
      Bx(G, M.red, -4.0, -1.25, 1.19, 1.25, z - 0.3, z + 0.3, 0.02)
    }
    // 支撐腳箱（固定）
    for (const x of [4.6, -4.6]) { Bx(G, M.red, x - 0.36, x + 0.36, 0.75, 1.15, -1.3, 1.3, 0.03); for (const z of [-1.31, 1.31]) plane(G, M.hazard, 0.7, 0.1, x, 1.08, z, z > 0 ? 0 : PI) }
    // 支撐腳：伸縮橫樑＋油壓腳＋鋼墊板＋枕木墊（會動）
    const outr = []
    for (const [x, zs] of [[4.6, 1], [4.6, -1], [-4.6, 1], [-4.6, -1]]) {
      const beam = new T.Group(); G.add(beam)
      Bx(beam, M.red, x - 0.28, x + 0.28, 0.8, 1.06, -zs * 2.6, 0, 0.03)
      plane(beam, M.hazard, 0.5, 0.12, x, 0.93, zs * 0.005, zs > 0 ? 0 : PI)
      const jack = new T.Group(); beam.add(jack)
      cyl(beam, M.red, 0.17, 0.6, x, 0.7, 0, 'y', 18)
      cyl(jack, M.chrome, 0.11, 0.55, x, 0.32, 0, 'y', 16)
      cyl(jack, M.dark, 0.36, 0.06, x, 0.06, 0, 'y', 28)
      const wood = Bx(G, M.wood, x - 0.6, x + 0.6, 0.0, 0.03, zs * 3.6 - 0.6, zs * 3.6 + 0.6, 0.005)
      outr.push({ beam, jack, zs, wood })
    }
    // 尾燈、迴轉座
    for (const z of [-1.1, 1.1]) Bx(G, M.tail, -6.29, -6.25, 0.95, 1.1, z - 0.15, z + 0.15, 0.01)
    plane(G, M.hazard, 2.4, 0.14, -6.26, 0.8, 0, -PI / 2)
    cyl(G, M.dark, 1.15, 0.12, -1.2, 1.6, 0, 'y', 48)
    return { outr }
  }
  function craneUpper(G) {
    cyl(G, M.dark, 1.1, 0.1, 0, 0.05, 0, 'y', 48)
    Bx(G, M.red, -3.0, 1.2, 0.1, 0.42, -1.25, 1.25, 0.04)
    // 引擎室、捲揚機
    Bx(G, M.red, -3.0, -0.6, 0.42, 1.45, -1.25, -0.15, 0.06); plane(G, M.vent, 1.2, 0.5, -1.8, 0.95, -1.253, PI)
    const drum = new T.Group(); drum.position.set(-2.1, 1.25, 0.45); G.add(drum); cyl(drum, M.dark, 0.32, 0.9, 0, 0, 0, 'z', 24); cyl(drum, M.steel, 0.42, 0.04, 0, 0, 0.45, 'z', 24); cyl(drum, M.steel, 0.42, 0.04, 0, 0, -0.45, 'z', 24)
    for (let k = 0; k < 14; k++) cyl(drum, M.steel, 0.335, 0.05, 0, 0, -0.39 + k * 0.06, 'z', 18)
    // 配重
    const cw = new T.Shape(); cw.moveTo(-2.75, -1.25); cw.lineTo(-2.75, 1.25); cw.lineTo(-3.4, 1.25); cw.quadraticCurveTo(-3.85, 1.2, -3.85, 0); cw.quadraticCurveTo(-3.85, -1.2, -3.4, -1.25); cw.closePath()
    const o = ext(G, M.red, cw, 0.1, 1.3, 0.05); o.rotation.x = -PI / 2
    plane(G, M.hazard, 2.0, 0.14, -3.87, 0.3, 0, -PI / 2)
    // 操作室（右前）
    const cs = poly([[-0.5, 0.42], [1.25, 0.42], [1.3, 1.1], [1.05, 2.05], [-0.5, 2.05]])
    ext(G, M.glass, cs, 0.35, 1.2, 0.0)
    ext(G, M.white, poly([[-0.5, 0.42], [1.25, 0.42], [1.28, 0.9], [-0.5, 0.9]]), 0.33, 1.22, 0.03)
    ext(G, M.white, poly([[-0.55, 1.98], [1.08, 1.98], [1.04, 2.1], [-0.55, 2.1]]), 0.33, 1.22, 0.02)
    for (const z of [0.36, 1.19]) for (const [x0, y0, x1, y1] of [[1.28, 0.9, 1.05, 2.0], [-0.48, 0.9, -0.48, 2.0], [0.45, 0.9, 0.45, 2.0]]) { const d = Math.hypot(x1 - x0, y1 - y0), m = add(G, rbox(0.06, d, 0.06, 0.01), M.dark, (x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = Math.atan2(-(x1 - x0), y1 - y0) }
    add(G, new T.SphereGeometry(0.09, 12, 8), M.amber, -0.3, 2.15, 0.9)
    // 吊臂座耳板
    for (const z of [-0.55, 0.55]) { ext(G, M.red, poly([[-1.6, 0.42], [1.4, 0.42], [-0.6, 1.75], [-1.5, 1.75]]), z - 0.06, z + 0.06, 0.015); cyl(G, M.steel, 0.16, 0.16, -1.0, 1.45, z * 1.05, 'z', 18); cyl(G, M.steel, 0.12, 0.12, 0.9, 0.35, z * 1.05, 'z', 16) }
    // 操作室旁扶手欄杆
    for (const x of [-0.5, 0.4, 1.2]) Bx(G, M.ladder, x - 0.02, x + 0.02, 0.42, 1.25, 1.3, 1.34, 0.005)
    Bx(G, M.ladder, -0.5, 1.2, 1.22, 1.26, 1.3, 1.34, 0.005)
  }
  function boomSection(G, L, h, w, x0, mat) {
    // 箱型斷面臂節（上下倒角）
    const s = new T.Shape(); const hh = h / 2, hw = w / 2, c = Math.min(hh, hw) * 0.35
    s.moveTo(-hw + c, -hh); s.lineTo(hw - c, -hh); s.lineTo(hw, -hh + c); s.lineTo(hw, hh - c); s.lineTo(hw - c, hh); s.lineTo(-hw + c, hh); s.lineTo(-hw, hh - c); s.lineTo(-hw, -hh + c); s.closePath()
    const g = new T.ExtrudeGeometry(s, { depth: L, bevelEnabled: false }); g.rotateY(PI / 2); g.translate(x0, 0, 0)
    const m = add(G, g, mat); return m
  }
  function craneBoom(G) {
    boomSection(G, 11.3, 0.86, 0.92, 0.0, M.red)
    cyl(G, M.steel, 0.2, 1.1, 0, 0, 0, 'z', 20)
    for (const z of [-0.38, 0.38]) { ext(G, M.red, poly([[3.5, -0.4], [4.6, -0.4], [4.25, -0.75], [3.85, -0.75]]), z - 0.05, z + 0.05, 0.01) }
    cyl(G, M.steel, 0.09, 0.9, 4.0, -0.5, 0, 'z', 14)
    plane(G, M.label50, 2.4, 0.5, 6.5, 0.0, 0.461)
    plane(G, M.label50, 2.4, 0.5, 6.5, 0.0, -0.461, PI)
    for (const z of [-0.47, 0.47]) plane(G, M.hazard, 1.2, 0.1, 10.7, -0.33, z, z > 0 ? 0 : PI)
  }
  function craneTele(G) {
    const secs = []
    for (let k = 1; k <= 3; k++) { const g = new T.Group(); G.add(g); boomSection(g, 10.6, 0.86 - k * 0.12, 0.92 - k * 0.12, 0.9, M.red); secs.push(g) }
    // 臂頭滑輪組（固定在最末節）
    const head = new T.Group(); head.position.x = 0; G.add(head)
    Bx(head, M.red, 11.2, 11.95, -0.32, 0.32, -0.3, 0.3, 0.04)
    for (let k = 0; k < 4; k++) cyl(head, M.dark, 0.32, 0.06, 11.8, 0.05, -0.2 + k * 0.13, 'z', 24)
    add(head, new T.SphereGeometry(0.06, 10, 8), M.amber, 11.9, 0.38, 0)
    return { secs }
  }
  function updateCraneTele(d, ext) { if (!d) return; const n = d.secs.length; d.secs.forEach((g, i) => { g.position.x = -ext * (n - 1 - i) / n }) }
  function craneHook(G) {
    Bx(G, M.yellow, -0.3, 0.3, -0.25, 0.45, -0.24, 0.24, 0.05)
    for (let k = 0; k < 4; k++) cyl(G, M.dark, 0.27, 0.05, 0, 0.1, -0.15 + k * 0.1, 'z', 20)
    cyl(G, M.steel, 0.08, 0.25, 0, -0.35, 0, 'y', 12)
    const hook = new T.TorusGeometry(0.2, 0.06, 10, 20, PI * 1.45); const m = add(G, hook, M.steel, 0, -0.62, 0); m.rotation.z = PI * 0.95
    plane(G, M.hazard, 0.6, 0.12, 0, 0.3, 0.245)
  }
  const P0 = o => new T.MeshPhysicalMaterial(o)
  function loadModel(G, rec) {
    const sh = rec.shapes[0], [hx, hy, hz] = sh.dims
    if (rec.name.startsWith('鋼樑')) {
      const n = 4, w = hz * 2 / n
      for (let i = 0; i < n; i++) { const z = -hz + w * (i + 0.5); Bx(G, M.steel, -hx, hx, -hy, -hy + 0.03, z - w * 0.45, z + w * 0.45, 0.004); Bx(G, M.steel, -hx, hx, hy - 0.03, hy, z - w * 0.45, z + w * 0.45, 0.004); Bx(G, M.steel, -hx, hx, -hy, hy, z - 0.012, z + 0.012, 0.002) }
      for (const x of [-hx * 0.6, hx * 0.6]) Bx(G, M.black, x - 0.03, x + 0.03, -hy - 0.005, hy + 0.005, -hz - 0.005, hz + 0.005, 0.005)
    } else if (rec.name.startsWith('變壓器')) {
      // 電力變壓器：綠灰色油箱、兩側散熱片、頂部高壓套管
      const body = P0({ color: 0x5f7f6a, roughness: 0.5, metalness: 0.2, clearcoat: 0.4 })
      add(G, rbox(hx * 2, hy * 2, hz * 1.5, 0.05), body)
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) Bx(G, body, -hx * 0.85 + i * hx * 0.21, -hx * 0.85 + i * hx * 0.21 + 0.05, -hy * 0.8, hy * 0.7, s * hz * 0.75, s * hz, 0.01)
      for (let i = 0; i < 3; i++) { const x = (i - 1) * hx * 0.55; cyl(G, M.white, 0.12, 0.9, x, hy + 0.45, -hz * 0.2, 'y', 14, 0.18); for (let k = 0; k < 5; k++) cyl(G, M.white, 0.2, 0.05, x, hy + 0.15 + k * 0.15, -hz * 0.2, 'y', 14) }
      cyl(G, M.dark, 0.35, hx * 1.2, 0, hy + 0.3, hz * 0.35, 'x', 18)
      Bx(G, M.dark, -hx, hx, -hy, -hy + 0.12, -hz * 0.8, hz * 0.8, 0.01)
    } else if (rec.name.startsWith('鋼箱梁')) {
      const st = P0({ color: 0x5a6670, roughness: 0.45, metalness: 0.6 })
      add(G, rbox(hx * 2, hy * 2, hz * 2, 0.02), st)
      for (let i = 0; i <= 10; i++) { const x = -hx + i * hx / 5; for (const z of [-hz - 0.01, hz + 0.01]) Bx(G, M.dark, x - 0.03, x + 0.03, -hy, hy, z - 0.01, z + 0.01, 0.003) }
      for (const z of [-hz * 0.5, hz * 0.5]) Bx(G, st, -hx, hx, hy, hy + 0.04, z - 0.02, z + 0.02, 0.005)
    } else {
      const mat = new T.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 })
      add(G, rbox(hx * 2, hy * 2, hz * 2, 0.03), mat)
    }
    // 吊環
    const ix = Math.min(hx * 0.8, hx - 0.15)
    for (const [x, z] of [[-ix, -hz * 0.7], [ix, -hz * 0.7], [-ix, hz * 0.7], [ix, hz * 0.7]]) { const t = add(G, new T.TorusGeometry(0.07, 0.018, 8, 16), M.steel, x, hy + 0.06, z); t.rotation.y = PI / 2 }
  }


  // ---------- 200 噸級全地形吊車 AT-200（黃色車身、深灰大樑；尺寸對齊物理碰撞體） ----------
  function heavyCarrier(G) {
    const Y = M.yellow, D = M.dark
    Bx(G, D, -7.2, 8.4, 0.62, 1.32, -1.1, 1.1, 0.05)                 // 大樑
    Bx(G, Y, -7.25, 6.9, 1.28, 1.62, -1.45, 1.45, 0.05)              // 甲板
    Bx(G, M.black, -7.25, 6.9, 1.16, 1.3, -1.43, 1.43, 0.02)
    for (const z of [-1.452, 1.452]) { plane(G, M.black, 13.9, 0.05, -0.2, 1.55, z, z > 0 ? 0 : PI); plane(G, M.label200, 2.6, 0.5, -6.0, 1.42, z * 1.0005, z > 0 ? 0 : PI) }
    // 側邊工具箱、爬梯
    for (const z of [-1.0, 1.0]) for (const [x0, x1] of [[-2.6, -1.4], [5.2, 6.0]]) Bx(G, Y, x0, x1, 0.8, 1.26, z * 1.42 - 0.03, z * 1.42 + 0.03, 0.01)
    for (const z of [-1.48, 1.48]) { for (const x of [-0.9, -0.5]) Bx(G, M.ladder, x - 0.02, x + 0.02, 0.62, 2.4, z - 0.02, z + 0.02, 0.005); for (let y = 0.8; y < 2.4; y += 0.3) Bx(G, M.ladder, -0.9, -0.5, y - 0.015, y + 0.015, z - 0.02, z + 0.02, 0.004) }
    // 前方駕駛室（偏左、大擋風玻璃）＋右側引擎罩
    const cab = new T.Shape(); cab.moveTo(6.9, 1.3); cab.lineTo(8.55, 1.3); cab.lineTo(8.6, 2.2); cab.lineTo(8.4, 3.3); cab.lineTo(7.05, 3.35); cab.lineTo(6.9, 3.2); cab.closePath()
    ext(G, Y, cab, 0.15, 1.42, 0.07)
    ext(G, D, poly([[6.9, 1.3], [8.6, 1.3], [8.62, 2.0], [6.9, 2.0]]), -1.45, 1.45, 0.05)
    { const wg = new T.Group(); wg.position.set(8.52, 2.75, 0.78); wg.rotation.z = 0.2; G.add(wg); const g = add(wg, new T.PlaneGeometry(1.15, 0.95), M.glass, 0.03, 0, 0, false); g.rotation.y = PI / 2 }
    { const g = add(G, new T.PlaneGeometry(1.1, 0.85), M.glass, 7.7, 2.7, 1.425, false); plane(G, M.black, 0.03, 0.8, 7.1, 1.75, 1.43) }
    Bx(G, Y, 6.9, 8.5, 1.3, 2.35, -1.42, -0.05, 0.06); plane(G, M.grille, 1.0, 0.5, 7.7, 1.9, -1.425, PI)
    Bx(G, D, 8.45, 8.85, 0.62, 1.2, -1.42, 1.42, 0.05)
    for (const z of [-1.1, 1.1]) Bx(G, M.headlight, 8.82, 8.86, 1.0, 1.14, z - 0.2, z + 0.2, 0.01)
    add(G, new T.SphereGeometry(0.1, 12, 8), M.amber, 7.3, 3.42, 1.1)
    // 擋泥板：前兩軸、後四軸
    for (const z of [-1.1, 1.1]) { Bx(G, Y, 3.7, 6.9, 1.36, 1.42, z - 0.35, z + 0.35, 0.02); Bx(G, Y, -5.4, 1.9, 1.36, 1.42, z - 0.35, z + 0.35, 0.02) }
    // 支撐腳箱（固定）
    for (const x of [2.75, -5.95]) { Bx(G, Y, x - 0.42, x + 0.42, 0.78, 1.26, -1.45, 1.45, 0.03); for (const z of [-1.46, 1.46]) plane(G, M.hazard, 0.8, 0.12, x, 1.1, z, z > 0 ? 0 : PI) }
    // 支撐腳：伸縮橫樑＋油壓腳＋墊板＋枕木（會動）
    const outr = []
    for (const [x, zs] of [[2.75, 1], [2.75, -1], [-5.95, 1], [-5.95, -1]]) {
      const beam = new T.Group(); G.add(beam)
      Bx(beam, Y, x - 0.33, x + 0.33, 0.84, 1.16, -zs * 3.2, 0, 0.03)
      plane(beam, M.hazard, 0.6, 0.14, x, 1.0, zs * 0.005, zs > 0 ? 0 : PI)
      const jack = new T.Group(); beam.add(jack)
      cyl(beam, Y, 0.22, 0.7, x, 0.72, 0, 'y', 20)
      cyl(jack, M.chrome, 0.14, 0.75, x, 0.3, 0, 'y', 18)
      cyl(jack, D, 0.48, 0.07, x, -0.06, 0, 'y', 28)
      const wood = Bx(G, M.wood, x - 0.8, x + 0.8, 0.0, 0.04, zs * 4.35 - 0.8, zs * 4.35 + 0.8, 0.005)
      outr.push({ beam, jack, zs, wood })
    }
    for (const z of [-1.2, 1.2]) Bx(G, M.tail, -7.29, -7.25, 0.95, 1.1, z - 0.15, z + 0.15, 0.01)
    plane(G, M.hazard, 2.6, 0.16, -7.26, 0.82, 0, -PI / 2)
    cyl(G, D, 1.35, 0.14, -1.6, 1.68, 0, 'y', 48)
    return { outr, beamIn: 1.35, beamOut: 3.0, jackDrop: 0.6 }
  }
  function heavyUpper(G) {
    const Y = M.yellow, D = M.dark
    cyl(G, D, 1.3, 0.1, 0, 0.05, 0, 'y', 48)
    Bx(G, Y, -3.9, 1.6, 0.1, 0.5, -1.45, 1.45, 0.04)
    // 引擎室、主捲揚機與副捲揚機
    Bx(G, Y, -3.9, -1.0, 0.5, 1.6, -1.45, -0.2, 0.06); plane(G, M.vent, 1.6, 0.6, -2.4, 1.05, -1.453, PI)
    for (const [x, y] of [[-2.6, 1.45], [-1.6, 1.25]]) { const drum = new T.Group(); drum.position.set(x, y, 0.55); G.add(drum); cyl(drum, D, 0.4, 1.1, 0, 0, 0, 'z', 24); cyl(drum, M.steel, 0.52, 0.05, 0, 0, 0.55, 'z', 24); cyl(drum, M.steel, 0.52, 0.05, 0, 0, -0.55, 'z', 24); for (let k = 0; k < 16; k++) cyl(drum, M.steel, 0.415, 0.06, 0, 0, -0.47 + k * 0.063, 'z', 18) }
    // 配重托架（固定）＋配重塊（12 t 一塊，最多 6 塊，依實際配重顯示）
    Bx(G, D, -5.55, -3.65, 0.2, 0.34, -1.45, 1.45, 0.03)
    const cw = []
    for (let k = 0; k < 6; k++) { const g = new T.Group(); G.add(g); const y0 = 0.34 + k * 0.22; Bx(g, Y, -5.5, -3.7, y0, y0 + 0.21, -1.42, 1.42, 0.04); plane(g, M.black, 2.8, 0.04, -5.505, y0 + 0.105, 0, -PI / 2); if (k === 0) plane(g, M.hazard, 2.6, 0.12, -5.51, y0 + 0.1, 0, -PI / 2); cw.push(g) }
    // 操作室（右前）
    const cs = poly([[-0.4, 0.5], [1.55, 0.5], [1.6, 1.25], [1.32, 2.25], [-0.4, 2.25]])
    ext(G, M.glass, cs, 0.4, 1.4, 0.0)
    ext(G, Y, poly([[-0.4, 0.5], [1.55, 0.5], [1.58, 1.0], [-0.4, 1.0]]), 0.38, 1.42, 0.03)
    ext(G, Y, poly([[-0.45, 2.18], [1.35, 2.18], [1.3, 2.3], [-0.45, 2.3]]), 0.38, 1.42, 0.02)
    for (const z of [0.41, 1.39]) for (const [x0, y0, x1, y1] of [[1.58, 1.0, 1.32, 2.2], [-0.38, 1.0, -0.38, 2.2], [0.6, 1.0, 0.6, 2.2]]) { const d = Math.hypot(x1 - x0, y1 - y0), m = add(G, rbox(0.07, d, 0.07, 0.01), D, (x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = Math.atan2(-(x1 - x0), y1 - y0) }
    add(G, new T.SphereGeometry(0.1, 12, 8), M.amber, -0.2, 2.4, 1.1)
    // 吊臂座耳板（銷軸在 -1.4, 1.9）＋變幅油缸下座（1.6, 0.45）
    for (const z of [-0.72, 0.72]) { ext(G, Y, poly([[-2.4, 0.5], [2.0, 0.5], [-0.8, 2.3], [-2.2, 2.3]]), z - 0.08, z + 0.08, 0.015); cyl(G, M.steel, 0.22, 0.2, -1.4, 1.9, z * 1.06, 'z', 18); cyl(G, M.steel, 0.17, 0.18, 1.6, 0.45, z * 1.06, 'z', 16) }
    for (const x of [-0.4, 0.6, 1.5]) Bx(G, M.ladder, x - 0.02, x + 0.02, 0.5, 1.45, 1.5, 1.54, 0.005)
    Bx(G, M.ladder, -0.4, 1.5, 1.42, 1.46, 1.5, 1.54, 0.005)
    return { cw }
  }
  function heavyBoom(G) {
    boomSection(G, 13.9, 1.24, 1.2, -0.5, M.yellow)
    cyl(G, M.steel, 0.26, 1.5, 0, 0, 0, 'z', 20)
    for (const z of [-0.5, 0.5]) ext(G, M.yellow, poly([[5.6, -0.6], [6.9, -0.6], [6.5, -1.0], [5.95, -1.0]]), z - 0.06, z + 0.06, 0.01)
    cyl(G, M.steel, 0.12, 1.2, 6.2, -0.75, 0, 'z', 14)
    plane(G, M.label200, 3.0, 0.62, 7.5, 0.0, 0.601); plane(G, M.label200, 3.0, 0.62, 7.5, 0.0, -0.601, PI)
    for (const z of [-0.61, 0.61]) plane(G, M.hazard, 1.4, 0.12, 12.6, -0.48, z, z > 0 ? 0 : PI)
  }
  function heavyTele(G) {
    const secs = []
    for (let k = 1; k <= 5; k++) { const g = new T.Group(); G.add(g); boomSection(g, 12.6, 1.24 - k * 0.13, 1.2 - k * 0.13, 1.0, M.yellow); secs.push(g) }
    const head = new T.Group(); G.add(head)
    Bx(head, M.yellow, 13.2, 14.3, -0.42, 0.42, -0.38, 0.38, 0.05)
    for (let k = 0; k < 8; k++) cyl(head, M.dark, 0.42, 0.06, 13.85, 0.05, -0.3 + k * 0.086, 'z', 26)
    add(head, new T.SphereGeometry(0.08, 10, 8), M.amber, 14.2, 0.5, 0)
    return { secs }
  }
  function heavyHook(G) {
    Bx(G, M.yellow, -0.46, 0.46, -0.45, 0.62, -0.36, 0.36, 0.06)
    for (let k = 0; k < 7; k++) cyl(G, M.dark, 0.4, 0.06, 0, 0.18, -0.27 + k * 0.09, 'z', 22)
    plane(G, M.hazard, 0.88, 0.16, 0, 0.45, 0.365)
    cyl(G, M.steel, 0.13, 0.35, 0, -0.6, 0, 'y', 14)
    const hook = new T.TorusGeometry(0.32, 0.1, 10, 22, PI * 1.45); const m = add(G, hook, M.steel, 0, -1.02, 0); m.rotation.z = PI * 0.95
  }

  // ---------- 拆除工具（快速接頭換裝）：在工具座標畫（x 沿工具軸、y 為鉗口張開方向），整組再轉到挖斗剛體座標 ----------
  // 鉗口的活動顎放在 data.jaw 群組（以銷軸為原點），畫面每格依物理的開口量轉動
  function toolModel(key, A) {
    const G = new T.Group(), R = new T.Group(); G.add(R); R.rotation.z = Math.atan2(A.d[1], A.d[0])
    const data = { jaw: null, key }
    // 快速接頭與上方銷座（所有工具共用）
    for (const z of [-0.26, 0.26]) ext(R, M.dark, poly([[-0.18, -0.2], [0.4, -0.3], [0.4, 0.3], [-0.18, 0.24]]), z - 0.035, z + 0.035, 0.01)
    cyl(R, M.steel, 0.1, 0.62, 0, 0, 0, 'z', 18); Bx(R, M.dark, 0.3, 0.45, -0.32, 0.32, -0.32, 0.32, 0.02)
    const teeth = (parent, x0, x1, y, dir, n, r = 0.05) => { for (let k = 0; k < n; k++) { const x = x0 + (x1 - x0) * (k + 0.5) / n; for (const z of [-0.16, 0.16]) { const g = new T.ConeGeometry(r, r * 2.6, 5); const o = add(parent, g, M.steel, x, y + dir * r * 1.1, z); o.rotation.z = dir > 0 ? 0 : PI } } }
    if (key === 'breaker') {
      Bx(R, M.yellow, 0.42, 1.38, -0.25, 0.25, -0.25, 0.25, 0.05)
      for (const z of [-0.26, 0.26]) Bx(R, M.dark, 0.5, 1.3, -0.2, 0.2, z - 0.01, z + 0.01, 0.005)
      Bx(R, M.dark, 1.36, 1.5, -0.17, 0.17, -0.17, 0.17, 0.03)
      cyl(R, M.steel, 0.075, 0.42, 1.68, 0, 0, 'x', 18)
      { const g = new T.ConeGeometry(0.075, 0.14, 18); g.rotateZ(-PI / 2); add(R, g, M.steel, 1.96, 0, 0) }
      for (const z of [-0.08, 0.08]) tube(R, M.hose, [[0.3, 0.3, z], [0.55, 0.38, z], [0.8, 0.27, z]], 0.03, 20)
      plane(R, M.label, 0.6, 0.15, 0.9, 0, 0.255)
    } else if (key === 'shear' || key === 'pulverizer' || key === 'grapple') {
      const sh = key === 'shear', pu = key === 'pulverizer', gr = key === 'grapple'
      const j = { shear: { n0: -0.08, piv: 1.1, L: 0.95 }, pulverizer: { n0: -0.12, piv: 1.0, L: 0.95 }, grapple: { n0: -0.3, piv: 0.75, L: 1.1 } }[key]
      // 本體（迴轉座＋油缸外殼）
      cyl(R, M.dark, 0.3, 0.12, 0.52, 0, 0, 'x', 28)
      Bx(R, M.yellow, 0.58, j.piv + 0.05, -0.28, 0.28, gr ? -0.22 : -0.28, gr ? 0.22 : 0.28, 0.05)
      cyl(R, M.chrome, 0.06, 0.5, j.piv - 0.3, 0.2, 0, 'x', 12)
      // 固定顎（下）
      const zs = gr ? [-0.32, 0, 0.32] : [0]
      for (const z of zs) {
        const w = gr ? 0.05 : sh ? 0.12 : 0.3
        if (gr) ext(R, M.dark, poly([[j.piv - 0.1, j.n0 + 0.1], [j.piv + 0.6, j.n0 - 0.12], [j.piv + 1.12, j.n0 + 0.02], [j.piv + 1.1, j.n0 + 0.09], [j.piv + 0.6, j.n0 - 0.03], [j.piv, j.n0 + 0.22]]), z - w, z + w, 0.01)
        else ext(R, sh ? M.dark : M.yellow, poly([[j.piv - 0.12, -0.3], [j.piv + 0.95, j.n0 - 0.12], [j.piv + 0.95, j.n0], [j.piv, j.n0], [j.piv - 0.12, -0.05]]), z - w, z + w, 0.015)
      }
      if (sh) Bx(R, M.steel, j.piv + 0.1, j.piv + 0.9, j.n0 - 0.03, j.n0 + 0.01, -0.13, 0.13, 0.005)
      if (pu) teeth(R, j.piv + 0.15, j.piv + 0.9, j.n0, 1, 4)
      // 活動顎（上），原點在銷軸
      const Jg = new T.Group(); Jg.position.set(j.piv, j.n0, 0); R.add(Jg); data.jaw = Jg; data.L = j.L * 0.55
      cyl(R, M.steel, 0.09, gr ? 0.85 : 0.66, j.piv, j.n0, 0, 'z', 16)
      for (const z of zs) {
        const w = gr ? 0.05 : sh ? 0.1 : 0.28
        if (gr) ext(Jg, M.dark, poly([[-0.1, 0], [0.5, 0.25], [1.1, 0.06], [1.12, 0], [0.55, 0.13], [0, -0.05]]), z - w, z + w, 0.01)
        else ext(Jg, M.yellow, poly([[-0.1, 0.02], [0.2, 0.32], [0.95, 0.16], [0.95, 0.01], [0, 0.01]]), z - w, z + w, 0.015)
      }
      if (sh) Bx(Jg, M.steel, 0.1, 0.9, 0.0, 0.04, -0.11, 0.11, 0.005)
      if (pu) teeth(Jg, 0.15, 0.9, 0.01, -1, 4)
    }
    return { g: G, data }
  }

  const builders = { '下部行走體': undercarriage, '上部旋轉體': upper, '大臂': boom, '小臂': arm, '挖斗': bucket, '拖車頭': tractor, '板車': trailer, '爬梯': ramp, '吊車底盤': craneCarrier, '吊車上車': craneUpper, '吊臂基節': craneBoom, '吊臂伸縮節': craneTele, '吊鉤': craneHook,
    '重吊底盤': heavyCarrier, '重吊上車': heavyUpper, '重吊基節': heavyBoom, '重吊伸縮節': heavyTele, '重吊吊鉤': heavyHook }
  return {
    init(renderer, scene) { textures(); materials(); return environment(renderer, scene) },
    build(rec, sim) { const g = new T.Group(); if (rec.vehicle === 'load') { loadModel(g, rec); return { g } } const f = builders[rec.name]; if (!f) return null; const r = f(g, 2.39); return { g, data: r } },
    updateCraneTele,
    updateOutriggers(d, beam, jack) { if (!d) return; const bi = d.beamIn ?? 1.3, bo = d.beamOut ?? 2.3, jd = d.jackDrop ?? 0.5; for (const o of d.outr) { o.beam.position.z = o.zs * (bi + bo * beam); o.jack.position.y = (1 - jack) * jd - 0.06 * jack; o.wood.visible = jack > 0.6 } },
    updateCounterweight(d, cw, step = 12000) { if (!d || !d.cw) return; const n = Math.round(cw / step); d.cw.forEach((g, i) => { g.visible = i < n }) },
    wheel, cylinder, updateTracks, tex, M, toolModel,
    groundMaterial(surf, color) {
      const map = { asphalt: tex.asphalt, concrete: tex.concrete, gravel: tex.gravel, dirt: tex.dirt, steel: tex.steelPlate }[surf]
      if (!map) return null
      return new T.MeshStandardMaterial({ map, roughness: surf === 'steel' ? 0.5 : 0.95, metalness: surf === 'steel' ? 0.7 : 0 })
    },
  }
})(THREE)
