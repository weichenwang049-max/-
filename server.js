// 重機工地 Online：靜態網頁 + WebSocket 房間伺服器
// 房主（房間第一個人）的瀏覽器跑物理；其他人把搖桿量送給房主，房主把畫面狀態廣播給大家
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { WebSocketServer } = require('ws')
const PORT = process.env.PORT || 3000, MAX_PLAYERS = 4, VEHICLES = ['exc', 'truck', 'crane', 'heavy']
const pages = {}
function load(name, file) {
  const buf = fs.readFileSync(path.join(__dirname, 'public', file))
  pages[name] = { raw: buf, gz: zlib.gzipSync(buf, { level: 9 }) }
}
load('/', 'index.html'); load('/classic', 'classic.html'); load('/demolish', 'demolish.html')
const rooms = new Map() // code -> { players: Map<id, p>, host, seats }
let nextId = 1

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0].replace(/\/index\.html$/, '/').replace(/\.html$/, '')
  if (url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok') }
  const pg = pages[url]
  if (!pg) { res.writeHead(404); return res.end('not found') }
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '')
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', ...(gz ? { 'content-encoding': 'gzip' } : {}), vary: 'accept-encoding' })
  res.end(gz ? pg.gz : pg.raw)
})

const wss = new WebSocketServer({ server, maxPayload: 256 * 1024, perMessageDeflate: false })
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)) }
const roster = room => ({ t: 'roster', host: room.host, seats: room.seats, players: [...room.players.values()].map(({ id, name }) => ({ id, name })) })
const everyone = (room, msg, except) => { const s = typeof msg === 'string' ? msg : JSON.stringify(msg); for (const p of room.players.values()) if (p.id !== except) send(p.ws, s) }
const seatOf = (room, id) => VEHICLES.find(v => room.seats[v] === id) || null

wss.on('connection', ws => {
  let me = null, room = null
  ws.alive = true
  ws.on('pong', () => { ws.alive = true })
  ws.on('message', (raw, isBinary) => {
    if (isBinary) return
    const str = raw.toString()
    // 房主的狀態封包：不解析，直接轉發（省 CPU）
    if (me && room && room.host === me.id && (str.startsWith('{"t":"snap"') || str.startsWith('{"t":"tel"'))) { everyone(room, str, me.id); return }
    if (str.length > 8192) return
    let m; try { m = JSON.parse(str) } catch { return }
    if (!m || typeof m.t !== 'string') return
    if (m.t === 'join' && !me) {
      const code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
      if (!code) return send(ws, { t: 'error', msg: '房號不對' })
      const name = String(m.name || '').replace(/[\u0000-\u001f<>&"]/g, '').trim().slice(0, 12) || '玩家'
      room = rooms.get(code)
      if (!room) { room = { players: new Map(), host: null, seats: { exc: null, truck: null, crane: null, heavy: null } }; rooms.set(code, room) }
      if (room.players.size >= MAX_PLAYERS) { send(ws, { t: 'full' }); room = null; return }
      me = { id: nextId++, ws, name }
      room.players.set(me.id, me)
      if (!room.host) room.host = me.id
      const free = VEHICLES.find(v => !room.seats[v]); if (free) room.seats[free] = me.id
      send(ws, { t: 'welcome', id: me.id, room: code })
      everyone(room, roster(room))
      if (room.host !== me.id) { const h = room.players.get(room.host); if (h) send(h.ws, { t: 'need', id: me.id }) }
      return
    }
    if (!me) return
    if (m.t === 'in') {
      const v = seatOf(room, me.id); if (!v || !m.a || typeof m.a !== 'object') return
      const a = {}; for (const [k, x] of Object.entries(m.a)) if (typeof x === 'number' && Number.isFinite(x) && k.length < 10) a[k] = Math.max(-1, Math.min(1, x))
      const h = room.players.get(room.host); if (h && h.id !== me.id) send(h.ws, { t: 'in', id: me.id, v, a })
    } else if (m.t === 'act' && typeof m.a === 'string' && m.a.length < 16) {
      const h = room.players.get(room.host); if (h && h.id !== me.id) send(h.ws, { t: 'act', id: me.id, name: me.name, a: m.a, v: seatOf(room, me.id) })
    } else if (m.t === 'claim') {
      const want = VEHICLES.includes(m.v) ? m.v : null
      if (want && room.seats[want] && room.seats[want] !== me.id) return send(ws, { t: 'busy', v: want })
      for (const v of VEHICLES) if (room.seats[v] === me.id) room.seats[v] = null
      if (want) room.seats[want] = me.id
      everyone(room, roster(room))
    } else if (m.t === 'chat' && typeof m.s === 'string') {
      everyone(room, { t: 'chat', name: me.name, s: m.s.replace(/[\u0000-\u001f<>]/g, '').slice(0, 60) })
    }
  })
  ws.on('close', () => {
    if (!me || !room) return
    room.players.delete(me.id)
    for (const v of VEHICLES) if (room.seats[v] === me.id) room.seats[v] = null
    if (!room.players.size) { for (const [k, r] of rooms) if (r === room) rooms.delete(k); return }
    if (room.host === me.id) room.host = room.players.keys().next().value // 房主離開：下一位接手跑物理
    everyone(room, roster(room))
  })
})

// 心跳：清掉斷線的玩家，也讓免費主機在有人玩時保持清醒
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue } ws.alive = false; ws.ping() } }, 25000)
server.listen(PORT, () => console.log('heavy-sim online on :' + PORT))
