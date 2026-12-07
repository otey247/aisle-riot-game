import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, resolve, sep, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import { Match } from './public/js/simulation.js'
const root = dirname(fileURLToPath(import.meta.url)),
  rooms = new Map(),
  sessions = new Map()
const active = (r) => [...sessions.values()].some((s) => s.room === r)
const makeCode = () => randomBytes(4).toString('hex').slice(0, 6).toUpperCase()
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}
function join(body) {
  const old = sessions.get(body.resume)
  if (old) {
    old.last = Date.now()
    old.away = false
    return old
  }
  if (body.resume)
    throw Error(
      'The reconnect window has ended. Start a fresh match from the lobby.',
    )
  let room,
    mode = body.mode === 'last' ? 'last' : 'toy',
    minutes = [5, 10, 15].includes(body.minutes) ? body.minutes : 10
  if (body.code) {
    room = rooms.get(String(body.code).trim().toUpperCase())
    if (!room || !room.private) throw Error('That room code is unavailable.')
    if (room.match.finished) throw Error('That broadcast has ended.')
  } else if (!body.private && !body.practice)
    room = [...rooms.values()].find(
      (r) =>
        !r.private &&
        !r.match.practice &&
        !r.match.finished &&
        r.match.mode === mode &&
        r.match.t < 30 &&
        r.match.players.some((p) => p.bot && p.alive),
    )
  if (!room) {
    room = {
      code: makeCode(),
      private: !!body.private,
      match: new Match(mode, body.private ? minutes : 10, !!body.practice),
    }
    rooms.set(room.code, room)
  }
  let id = room.match.addHuman(body.name, body.coat, body.outfit)
  if (id < 0) throw Error('This floor is full.')
  const token = randomBytes(24).toString('hex'),
    s = { room, id, token, ws: null, last: Date.now(), seq: -1, away: false }
  sessions.set(token, s)
  return s
}
function handleInput(s, b) {
  if (!s) return
  s.last = Date.now()
  s.away = false
  if (!Number.isSafeInteger(b.seq) || b.seq <= s.seq) return
  s.seq = b.seq
  s.room.match.input(
    s.id,
    b.input || {},
    Array.isArray(b.commands) ? b.commands : [],
  )
}
const snap = (s) => s.room.match.snapshot(s.id)
async function jsonBody(req) {
  let txt = ''
  for await (const chunk of req) {
    txt += chunk
    if (txt.length > 8192) throw Error('Request too large.')
  }
  return JSON.parse(txt || '{}')
}
function send(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(data))
}
const server = http.createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    if (path.startsWith('/api/')) {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' })
      const body = await jsonBody(req)
      if (path === '/api/join') {
        const s = join(body)
        return send(res, 200, {
          token: s.token,
          id: s.id,
          code: s.room.private ? s.room.code : null,
          seq: s.seq,
          snapshot: snap(s),
        })
      }
      const s = sessions.get(body.token)
      if (!s) return send(res, 404, { error: 'Match session expired.' })
      if (path === '/api/step') {
        handleInput(s, body)
        return send(res, 200, snap(s))
      }
      if (path === '/api/leave') {
        s.room.match.abandon(s.room.match.players[s.id])
        sessions.delete(s.token)
        s.ws?.close()
        if (!active(s.room)) rooms.delete(s.room.code)
        return send(res, 200, { ok: true })
      }
      return send(res, 404, { error: 'Unknown action.' })
    }
    let base = resolve(root, 'public'),
      rel = path.replace(/^\//, '')
    if (path === '/') {
      rel = 'index.html'
    }
    if (path.startsWith('/engine/')) {
      base = resolve(root, 'node_modules/three/build')
      rel = path.slice(8)
    }
    if (path.startsWith('/fonts/')) {
      const m = path.match(
        /^\/fonts\/(anton|barlow|barlow-condensed|ibm-plex-mono)\/([a-z0-9-]+\.woff2)$/,
      )
      if (!m) return send(res, 404, {})
      base = resolve(root, 'node_modules/@fontsource', m[1], 'files')
      rel = m[2]
    }
    const file = resolve(base, rel)
    if (!file.startsWith(base + sep)) return send(res, 404, {})
    const info = await stat(file)
    if (!info.isFile()) return send(res, 404, {})
    res.writeHead(200, {
      'Content-Type': mime[extname(file)] || 'application/octet-stream',
      'Cache-Control':
        path.includes('/art/') || path.includes('/fonts/')
          ? 'public,max-age=86400'
          : 'no-cache',
    })
    res.end(await readFile(file))
  } catch (e) {
    if (!res.headersSent)
      send(res, e.code === 'ENOENT' ? 404 : 400, {
        error: e.code === 'ENOENT' ? 'File not found.' : e.message,
      })
  }
})
const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 })
server.on('upgrade', (req, socket, head) => {
  if (req.url !== '/live') return socket.destroy()
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws))
})
wss.on('connection', (ws) => {
  let session = null
  ws.on('error', () => {})
  ws.on('message', (data) => {
    try {
      const b = JSON.parse(data)
      if (!session) {
        const s = sessions.get(b.token)
        if (!s) return ws.close(1008)
        if (s.ws && s.ws !== ws) s.ws.close()
        s.ws = ws
        s.away = false
        s.last = Date.now()
        session = s
        ws.send(JSON.stringify(snap(s)))
      } else handleInput(session, b)
    } catch {
      ws.close(1003)
    }
  })
  ws.on('close', () => {
    if (session?.ws === ws) {
      session.ws = null
      session.room.match.disconnect(session.room.match.players[session.id])
    }
  })
})
let ticks = 0,
  last = performance.now()
setInterval(() => {
  const now = performance.now(),
    dt = (now - last) / 1000
  last = now
  ticks++
  for (const r of rooms.values()) r.match.tick(dt)
  for (const [token, s] of sessions) {
    const age = Date.now() - s.last
    if (age > (s.seq < 0 ? 16000 : 3500) && !s.away) {
      s.away = true
      s.room.match.disconnect(s.room.match.players[s.id])
    }
    if (age > 20000) {
      s.room.match.abandon(s.room.match.players[s.id])
      sessions.delete(token)
      s.ws?.close()
      if (!active(s.room)) rooms.delete(s.room.code)
      continue
    }
    if (
      ticks % 2 === 0 &&
      s.ws?.readyState === WebSocket.OPEN &&
      s.ws.bufferedAmount < 64000
    )
      s.ws.send(JSON.stringify(snap(s)))
  }
}, 50)
const port = Number(process.env.PORT) || 3000
server.listen(port, '0.0.0.0', () =>
  console.log('Aisle Riot is listening on port ' + port),
)
