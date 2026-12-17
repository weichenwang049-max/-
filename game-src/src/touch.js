// ---------------- 手機觸控：左右兩支搖桿＋動作按鈕 ----------------
const TOUCH = {
  state: { lx: 0, ly: 0, rx: 0, ry: 0, drive: false, aux: 0 },
  on: false,
  init() {
    this.on = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window || /[?&]touch=1/.test(location.search)
    if (!this.on) return
    document.body.classList.add('touch')
    $('touchUI').hidden = false
    for (const [id, kx, ky] of [['stickL', 'lx', 'ly'], ['stickR', 'rx', 'ry']]) {
      const base = $(id), knob = base.querySelector('i')
      let pid = null, cx = 0, cy = 0
      const R = () => base.clientWidth / 2
      const move = e => { const dx = e.clientX - cx, dy = e.clientY - cy, r = R(), d = Math.hypot(dx, dy), k = d > r ? r / d : 1; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; this.state[kx] = dx * k / r; this.state[ky] = -dy * k / r }
      base.addEventListener('pointerdown', e => { e.preventDefault(); pid = e.pointerId; base.setPointerCapture(pid); const b = base.getBoundingClientRect(); cx = b.left + b.width / 2; cy = b.top + b.height / 2; move(e) })
      base.addEventListener('pointermove', e => { if (e.pointerId === pid) move(e) })
      const end = e => { if (e.pointerId !== pid) return; pid = null; knob.style.transform = ''; this.state[kx] = this.state[ky] = 0 }
      base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end)
    }
    $('tDrive').onclick = () => { this.state.drive = !this.state.drive; this.layout() }
    // 兩指縮放
    const pts = new Map(); let d0 = 0
    addEventListener('pointerdown', e => { if (e.target.tagName === 'CANVAS') pts.set(e.pointerId, e) })
    addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (d0) cam.dist = Math.max(6, Math.min(80, cam.dist * d0 / d)); d0 = d } })
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) d0 = 0 }
    addEventListener('pointerup', up); addEventListener('pointercancel', up)
    this.layout()
  },
  // 依目前車輛換搖桿說明與按鈕
  layout() {
    if (!this.on) return
    const v = active, d = this.state.drive
    const L = { exc: d ? '行走（前後／轉向）' : '迴轉 ← → ／ 小臂 ↑↓', truck: '方向盤 ← →', crane: d ? '方向盤 ← →' : '迴轉 ← → ／ 起臂 ↑↓', spot: '' }; L.heavy = L.crane
    const Rr = { exc: d ? '' : '大臂 ↑↓ ／ 挖斗 ← →', truck: '油門 ↑ ／ 煞車 ↓', crane: d ? '油門 ↑ ／ 煞車 ↓' : '吊鉤 ↑↓ ／ 伸縮 ← →', spot: '' }; Rr.heavy = Rr.crane
    $('stickL').dataset.label = L[v] || ''; $('stickR').dataset.label = Rr[v] || ''
    $('stickL').hidden = v === 'spot'; $('stickR').hidden = v === 'spot' || (v === 'exc' && d)
    $('tDrive').hidden = !(v === 'exc' || v === 'crane' || v === 'heavy'); $('tDrive').textContent = d ? (v === 'exc' ? '改成操作手臂' : '改成操作吊臂') : (v === 'exc' ? '改成開車行走' : '改成開車')
    const B = { exc: [['ramps', '爬梯'], ['chains', '綁鏈']], truck: [['park', '駐車'], ['reverse', '倒車'], ['ramps', '爬梯'], ['chains', '綁鏈'], ['plate', '加鋼板']], crane: [['hook', '掛／解鉤'], ['outrig', '支撐腳'], ['cpark', '駐車'], ['creverse', '倒車'], ['lmi', '限制器']], heavy: [['hhook', '掛／解鉤'], ['houtrig', '支撐腳'], ['cwUp', '加配重'], ['cwDown', '卸配重'], ['hpark', '駐車'], ['hreverse', '倒車'], ['hlmi', '限制器']], spot: [['plate', '加鋼板'], ['repair', '修拖車']] }
    if (DEMO) B.exc = [['toolNext', '換工具：' + (sim.demo ? sim.demo.TOOLS[sim.exc.tool].short : '')]]
    const T = DEMO && v === 'exc' && sim.demo ? sim.demo.TOOLS[sim.exc.tool] : null
    const hold = T && (T.jaw || T.blowE) ? (T.blowE ? [['-1', '按住打擊']] : [['1', '張開'], ['-1', '夾緊']]) : []
    $('tBtns').innerHTML = (B[v] || []).map(([a, t]) => `<button data-act="${a}">${t}</button>`).join('') + hold.map(([a, t]) => `<button data-hold="${a}" class="hold">${t}</button>`).join('')
    for (const b of $('tBtns').querySelectorAll('button[data-act]')) b.onclick = () => act(b.dataset.act)
    for (const b of $('tBtns').querySelectorAll('button[data-hold]')) {
      const on = e => { e.preventDefault(); this.state.aux = +b.dataset.hold; b.classList.add('on') }, off = () => { this.state.aux = 0; b.classList.remove('on') }
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off)
    }
  },
}
