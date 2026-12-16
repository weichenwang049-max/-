// 多人拆房子：靜態網頁 + WebSocket 房間伺服器
const http = require('http'), fs = require('fs'), path = require('path'), { WebSocketServer } = require('ws')
const PORT = process.env.PORT || 3000, MAX_PLAYERS = 4, PARTS = 160
const page = path.join(__dirname, 'public', 'index.html')
const rooms = new Map() // code -> { players: Map<id, player>, broken: Set<number> }
let nextId = 1

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0]
  if (url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok') }
  if (url === '/' || url === '/index.html') {
    fs.readFile(page, (err, buf) => {
      if (err) { res.writeHead(500); return res.end('missing page') }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }); res.end(buf)
    })
    return
  }
  res.writeHead(404); res.end('not found')
})

const wss = new WebSocketServer({ server, maxPayload: 4096 })
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)) }
const everyone = (room, msg, except) => { for (const p of room.players.values()) if (p.id !== except) send(p.ws, msg) }
const scores = room => Object.fromEntries([...room.players.values()].map(p => [p.id, p.score]))
const roster = room => [...room.players.values()].map(({ id, name, slot, score }) => ({ id, name, slot, score }))

wss.on('connection', ws => {
  let me = null, room = null
  ws.alive = true
  ws.on('pong', () => { ws.alive = true })
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw) } catch { return }
    if (!m || typeof m.t !== 'string') return
    if (m.t === 'join' && !me) {
      const code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'LOBBY'
      const name = String(m.name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12) || '玩家'
      room = rooms.get(code) || { players: new Map(), broken: new Set() }
      if (room.players.size >= MAX_PLAYERS) { send(ws, { t: 'full' }); room = null; return }
      rooms.set(code, room)
      const used = new Set([...room.players.values()].map(p => p.slot))
      let slot = 0; while (used.has(slot)) slot++
      me = { id: nextId++, ws, name, slot, score: 0 }
      room.players.set(me.id, me)
      send(ws, { t: 'welcome', id: me.id, slot, room: code, broken: [...room.broken], players: roster(room) })
      everyone(room, { t: 'joined', id: me.id, name, slot, score: 0 }, me.id)
      return
    }
    if (!me) return
    if (m.t === 'pose' && Array.isArray(m.p) && m.p.length <= 14 && m.p.every(Number.isFinite)) {
      everyone(room, { t: 'pose', id: me.id, p: m.p }, me.id)
    } else if (m.t === 'break' && Number.isInteger(m.i) && m.i >= 0 && m.i < PARTS && !room.broken.has(m.i)) {
      room.broken.add(m.i); me.score++
      const v = Array.isArray(m.v) && m.v.length === 3 && m.v.every(Number.isFinite) ? m.v.map(x => Math.max(-20, Math.min(20, x))) : [0, 0, 0]
      everyone(room, { t: 'break', id: me.id, i: m.i, v }, me.id)
      everyone(room, { t: 'score', scores: scores(room) })
    } else if (m.t === 'reset') {
      room.broken.clear(); for (const p of room.players.values()) p.score = 0
      everyone(room, { t: 'reset', by: me.name })
    }
  })
  ws.on('close', () => {
    if (!me) return
    room.players.delete(me.id)
    everyone(room, { t: 'left', id: me.id })
    if (!room.players.size) for (const [k, r] of rooms) if (r === room) rooms.delete(k)
  })
})

// 心跳：清掉斷線的玩家，也讓免費主機在有人玩時保持清醒
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue } ws.alive = false; ws.ping() } }, 25000)

server.listen(PORT, () => console.log('excavator-online on :' + PORT))
