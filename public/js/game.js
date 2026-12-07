import { controllerLabels, rumbleForImpact } from './controller.js'
export { loadShopper } from './actor.js'
import { ArenaView } from './renderer.js'
import { icon } from './icons.js'
import {
  prefs,
  save,
  sound,
  toast,
  keyname,
  settings,
  guide,
  announce,
  musicBeat,
  showModal,
  closeModal,
  escapeHTML,
  startGame,
} from './main.js'
import { bulk, items, zone, departments, shelves } from './world.js'
const $ = (id) => document.getElementById(id),
  clock = (t) =>
    Math.floor(Math.max(0, t) / 60)
      .toString()
      .padStart(2, '0') +
    ':' +
    Math.floor(Math.max(0, t) % 60)
      .toString()
      .padStart(2, '0')
const clip = (v, min, max) => Math.max(min, Math.min(max, v)),
  esc = escapeHTML
const net = (path, b) =>
  fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(b),
    cache: 'no-store',
  })
function mapDraw(can, s, me) {
  if (!can) return
  const ctx = can.getContext('2d'),
    w = can.width,
    h = can.height,
    scale = w / 72
  ctx.fillStyle = '#1d302f'
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.scale(scale, scale)
  for (let d of departments) {
    ctx.fillStyle = s.closed.includes(d.id)
      ? '#915947'
      : d.id === 4
        ? '#b2a077'
        : '#8e9882'
    ctx.fillRect(d.x - 10.3, d.z - 10.3, 20.6, 20.6)
    ctx.strokeStyle = '#b0b09a'
    ctx.lineWidth = 0.15
    ctx.strokeRect(d.x - 10.3, d.z - 10.3, 20.6, 20.6)
  }
  ctx.fillStyle = '#566663'
  for (const r of shelves) ctx.fillRect(r.x - r.w / 2, r.z - r.l / 2, r.w, r.l)
  const c = s.carts.find((c) => c.owner === me.id)
  if (c && c.driver < 0) {
    ctx.fillStyle = '#ffcd36'
    ctx.fillRect(c.x - 1.25, c.z - 1.25, 2.5, 2.5)
  }
  ctx.fillStyle = '#b85843'
  ctx.beginPath()
  ctx.arc(0, 0, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.translate(me.x, me.z)
  ctx.rotate(me.yaw)
  ctx.beginPath()
  ctx.moveTo(0, -3.3)
  ctx.lineTo(2.05, 2.4)
  ctx.lineTo(0, 1.4)
  ctx.lineTo(-2.05, 2.4)
  ctx.closePath()
  ctx.strokeStyle = '#394139'
  ctx.lineWidth = 0.8
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}
export class Game {
  constructor(joined, onLeave) {
    this.s = joined.snapshot
    this.token = joined.token
    this.code = joined.code
    this.seq = Math.max(0, joined.seq + 1)
    this.onLeave = onLeave
    this.keys = new Set()
    this.commands = []
    this.yaw = this.me.yaw
    this.pitch = 0.05
    this.down = false
    this.aim = false
    this.suspend = false
    this.dead = false
    this.lastEvent = this.s.events.at(-1)?.id || 0
    this.lastHit = this.s.me.lastHit
    this.lastSec = -1
    this.touch = { x: 0, z: 0 }
    this.playerIndex = this.me.id
    this.receipt = false
    this.lastState = performance.now()
    this.abort = new AbortController()
    this.pointer = null
    this.lastRender = 0
    this.previousHUD = ''
  }
  get me() {
    return this.s.players[this.s.me.id]
  }
  async start() {
    const hud = $('hud')
    hud.innerHTML =
      '<div class="hud-top"><div class="mode-hud"><h2>' +
      icon(this.s.mode === 'toy' ? 'cart' : 'cross') +
      (this.s.practice
        ? 'Practice aisle'
        : this.s.mode === 'toy'
          ? 'Toy Run'
          : 'Last Shopper Standing') +
      '</h2><div class="hud-line"><span>' +
      icon('clock') +
      '<b id="round-time"></b></span><span>' +
      icon('people') +
      '<b id="alive-n"></b></span></div></div><div id="compass" aria-label="Compass"><div id="bearings"></div><i></i></div><div class="radar-wrap"><button class="radar" id="radar-button" aria-label="Show floor plan"><canvas width="144" height="144" id="mini-map"></canvas><strong id="zone-name">THE BIG BOX</strong></button><button class="pause-hud" id="pause-game" aria-label="Match menu">' +
      icon('pause') +
      '</button></div></div><div class="reticle"></div><div id="drill-tip"></div><div id="announcements"></div><div id="action-tip"></div><div id="countdown"></div><div class="hud-controls"><div class="hud-bottom"><div class="health"><small id="my-name"></small><div><strong>Composure</strong><b id="hp-val"></b></div><div class="healthbar"><i id="hp-fill"></i></div></div><div class="inventory-hud"><div class="capacity"><span>' +
      icon('cart') +
      'Cart <b id="cart-count"></b></span><span>' +
      icon('bag') +
      'Tote <b id="tote-count"></b></span></div><button class="gear-hud" id="gear-btn" aria-label="Open inventory"></button></div></div><div class="control-strip" id="ctrl-strip"></div></div><div id="damage-flash"></div><div class="touch-controls"><div id="stick"><i></i></div><div class="touch-actions"><button id="touch-e">Grab</button><button id="touch-f">Grip</button><button id="touch-hit">Use</button><button id="touch-run">Dash</button></div></div>'
    this.compassStrip = $('bearings')
    const marks = document.createDocumentFragment(),
      directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    for (let index = -9; index <= 81; index++) {
      const heading = (index * 5 + 360) % 360
      const tick = document.createElement('span')
      tick.style.left = index * 15 + 'px'
      if (heading % 45 === 0) {
        tick.className = 'cardinal'
        tick.textContent = directions[heading / 45]
      } else if (heading % 15 === 0) {
        tick.className = 'major'
        tick.textContent = heading
      }
      marks.append(tick)
    }
    this.compassStrip.append(marks)
    this.view = new ArenaView($('viewport'))
    this.view.sync(this.s)
    this.refresh(true)
    this.listen()
    this.connect()
    let beat = 0
    this.musicTimer = setInterval(() => {
      if (!document.hidden && !this.s.finished) musicBeat(beat++)
    }, 320)
    this.tickTimer = setInterval(() => this.send(), 70)
    this.frame = requestAnimationFrame((t) => this.render(t))
    document.title =
      (this.s.mode === 'toy' ? 'Toy Run' : 'Last Shopper Standing') +
      ' — Aisle Riot'
    this.notice(
      this.code
        ? 'Private room · ' + this.code
        : 'Broadcast live · ' +
            (this.s.mode === 'toy'
              ? 'Collect the most boxed toys'
              : 'Be the last shopper in play'),
      'pa',
    )
    sound('horn')
  }
  connect() {
    if (this.dead) return
    try {
      const ws = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') +
          location.host +
          '/live',
      )
      this.ws = ws
      ws.onopen = () => {
        if (this.dead) {
          ws.close()
          return
        }
        ws.send(JSON.stringify({ token: this.token }))
      }
      ws.onmessage = (e) => {
        if (!this.dead)
          try {
            this.receive(JSON.parse(e.data))
          } catch (err) {
            console.warn('Snapshot update:', err.message)
          }
      }
      ws.onerror = () => {}
      ws.onclose = () => {
        if (!this.dead) this.reconnect = setTimeout(() => this.connect(), 3500)
      }
    } catch {}
  }
  listen() {
    const on = (el, event, fn, opts = {}) =>
      el.addEventListener(event, fn, { ...opts, signal: this.abort.signal })
    const canvas = $('viewport').querySelector('canvas')
    canvas.tabIndex = 0
    on(window, 'keydown', (e) => {
      if (this.dead || this.suspend || !$('modal').hidden) return
      if (
        [
          'Tab',
          'Space',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
        ].includes(e.code)
      )
        e.preventDefault()
      if (this.keys.has(e.code)) return
      this.keys.add(e.code)
      const k = prefs.keys
      if (e.code === 'Escape') {
        this.menu()
        return
      }
      if (e.code === k.inventory) {
        this.inventory()
        return
      }
      if (e.code === k.board) {
        this.board()
        return
      }
      if (e.code === k.map) {
        this.map()
        return
      }
      if (e.code === k.release) this.cmd('release')
      if (e.code === k.dodge) this.dodgeOrSpectate()
      if (e.code === k.interact) {
        if (prefs.hold) this.toggleHold = !this.toggleHold
        this.cmd('interact')
      }
      if (e.code === k.rotate) this.cmd(this.s.me.preview ? 'rotate' : 'reload')
      if (e.code === 'Digit1') this.cmd('empty')
      if (e.code === 'KeyC') {
        prefs.shoulder *= -1
        save()
      }
      if (e.code === 'KeyX') this.cmd('cancel')
    })
    on(window, 'keyup', (e) => this.keys.delete(e.code))
    on(window, 'blur', () => this.clearInput())
    on(document, 'visibilitychange', () => {
      if (document.hidden) this.clearInput()
    })
    on(canvas, 'contextmenu', (e) => e.preventDefault())
    on(canvas, 'pointerdown', (e) => {
      if (this.suspend) return
      this.pointer = { x: e.clientX, y: e.clientY, id: e.pointerId }
      if (e.pointerType === 'touch') {
        canvas.setPointerCapture(e.pointerId)
        e.preventDefault()
      }
    })
    on(canvas, 'mousedown', (e) => {
      if (this.suspend) return
      if (e.button === 0) {
        this.down = true
        if (!document.pointerLockElement) {
          try {
            let res = canvas.requestPointerLock?.()
            res?.catch(() => {})
          } catch {}
        }
      }
      if (e.button === 2) this.aim = true
      canvas.focus()
    })
    on(document, 'pointermove', (e) => {
      if (this.suspend || !$('modal').hidden) return
      let locked = document.pointerLockElement === canvas
      if (!locked && (!this.pointer || this.pointer.id !== e.pointerId)) return
      let dx = locked ? e.movementX : e.clientX - this.pointer.x,
        dy = locked ? e.movementY : e.clientY - this.pointer.y
      this.yaw += clip(dx, -250, 250) * 0.003 * prefs.sensitivity
      this.pitch = clip(
        this.pitch + dy * 0.0024 * prefs.sensitivity,
        -0.45,
        0.88,
      )
      if (this.pointer)
        this.pointer = { x: e.clientX, y: e.clientY, id: e.pointerId }
    })
    on(window, 'mouseup', (e) => {
      if (e.button === 0) this.down = false
      if (e.button === 2) this.aim = false
    })
    const up = (e) => {
      if (this.pointer?.id === e.pointerId) this.pointer = null
      if (e.pointerType === 'mouse') {
        this.down = false
        this.aim = false
      }
    }
    on(window, 'pointerup', up)
    on(window, 'pointercancel', up)
    $('pause-game').onclick = () => this.menu()
    $('radar-button').onclick = () => this.map()
    $('gear-btn').onclick = () => this.inventory()
    let stick = $('stick')
    const steer = (e) => {
      let r = stick.getBoundingClientRect(),
        x = (e.clientX - r.left - r.width / 2) / (r.width * 0.34),
        z = -(e.clientY - r.top - r.height / 2) / (r.height * 0.34),
        n = Math.max(1, Math.hypot(x, z))
      this.touch.x = x / n
      this.touch.z = z / n
      stick.firstElementChild.style.transform =
        'translate(' + (x / n) * 24 + 'px,' + (-z / n) * 24 + 'px)'
    }
    on(stick, 'pointerdown', (e) => {
      stick.setPointerCapture(e.pointerId)
      this.stickPointer = e.pointerId
      steer(e)
    })
    on(stick, 'pointermove', (e) => {
      if (this.stickPointer === e.pointerId) steer(e)
    })
    const reset = () => {
      this.stickPointer = null
      this.touch.x = this.touch.z = 0
      stick.firstElementChild.style.transform = ''
    }
    on(stick, 'pointerup', reset)
    on(stick, 'pointercancel', reset)
    ;[
      ['touch-e', 'interact'],
      ['touch-f', 'release'],
      ['touch-hit', 'attack'],
      ['touch-run', 'dash'],
    ].forEach(([id, action]) => {
      const b = $(id)
      on(b, 'pointerdown', (e) => {
        b.setPointerCapture(e.pointerId)
        if (action === 'release') this.cmd('release')
        if (action === 'interact') this.cmd('interact')
        this.touch[action] = true
      })
      on(b, 'pointerup', () => (this.touch[action] = false))
      on(b, 'pointercancel', () => (this.touch[action] = false))
    })
  }
  cmd(type, extra = {}) {
    if (this.dead) return
    this.commands.push({ type, ...extra })
    if (['release', 'select', 'cancel'].includes(type)) this.toggleHold = false
  }
  clearInput() {
    this.keys.clear()
    this.down = false
    this.aim = false
    this.toggleHold = false
    this.pointer = null
    this.touch = { x: 0, z: 0 }
    this.padMove = null
  }
  menuChanged(open) {
    this.suspend = open
    this.clearInput()
    if (open && document.pointerLockElement) document.exitPointerLock?.()
  }
  dodgeOrSpectate() {
    if (!this.me.out) return this.cmd('dodge')
    const live = this.s.players.filter((p) => p.alive)
    if (live.length)
      this.playerIndex =
        live[
          (live.findIndex((p) => p.id === this.playerIndex) + 1) % live.length
        ].id
  }
  gamepad(g, dt, pressed, edge) {
    if (!g || this.suspend || this.dead) {
      this.padMove = null
      return
    }
    const dz = (x) => (Math.abs(x || 0) > 0.15 ? x : 0)
    this.yaw += dz(g.axes[2]) * dt * 2.7 * prefs.sensitivity
    this.pitch = clip(this.pitch + dz(g.axes[3]) * dt * 1.8, -0.45, 0.88)
    this.padMove = {
      x: dz(g.axes[0]),
      z: -dz(g.axes[1]),
      attack: pressed(7),
      brace: pressed(6),
      interact: pressed(0),
      dash: pressed(10),
    }
    if (edge(0)) this.cmd('interact')
    if (edge(1)) this.dodgeOrSpectate()
    if (edge(3) && this.s.me.preview) this.cmd('cancel')
    if (edge(4)) this.inventory()
    if (edge(5)) this.cmd('release')
    if (edge(2)) this.cmd(this.s.me.preview ? 'rotate' : 'reload')
    if (edge(9)) this.menu()
    if (edge(8)) this.board()
  }
  async send() {
    if (this.dead) return
    const k = prefs.keys,
      held = (n) => this.keys.has(k[n]),
      pad = this.padMove || {}
    const input =
      this.suspend || document.hidden
        ? { yaw: this.yaw }
        : {
            x: clip(
              +held('right') - +held('left') + this.touch.x + (pad.x || 0),
              -1,
              1,
            ),
            z: clip(
              +held('forward') - +held('back') + this.touch.z + (pad.z || 0),
              -1,
              1,
            ),
            yaw: this.yaw,
            dash: held('dash') || this.touch.dash || pad.dash,
            interact:
              (prefs.hold ? this.toggleHold : held('interact')) ||
              this.touch.interact ||
              pad.interact,
            attack: this.down || this.touch.attack || pad.attack,
            brace: this.aim || pad.brace,
          }
    if (this.ws?.readyState !== 1 && this.pending) return
    const payload = {
      input,
      commands: this.commands.splice(0),
      seq: ++this.seq,
    }
    if (this.ws?.readyState === 1) {
      this.ws.send(JSON.stringify(payload))
      return
    }
    this.pending = true
    try {
      let res = await net('step', { token: this.token, ...payload })
      if (res.ok) {
        const s = await res.json()
        if (!this.dead) this.receive(s)
      } else if (res.status === 404 && !this.dead) {
        this.leave()
        toast('The broadcast session has expired')
      }
    } catch {
    } finally {
      this.pending = false
    }
  }
  receive(s) {
    if (!s.players || s.t < this.s.t - 0.02) return
    this.lastState = performance.now()
    const old = this.s
    this.s = s
    this.view.sync(s)
    rumbleForImpact(s, old, prefs.rumbleStrength)
    for (let e of s.events)
      if (e.id > this.lastEvent) {
        this.lastEvent = e.id
        this.notice(e.text, e.kind)
        sound(e.kind)
        if (e.kind === 'pa' || e.kind === 'theft') announce(e.text)
      }
    if (s.me.lastHit > this.lastHit) {
      this.lastHit = s.me.lastHit
      if (prefs.flash) {
        $('damage-flash').classList.remove('hit')
        void $('damage-flash').offsetWidth
        $('damage-flash').classList.add('hit')
      }
    }
    if (this.me.attackAt > old.players[s.me.id].attackAt)
      sound(this.me.gear === 'blaster' ? 'fire' : 'punch')
    if (this.me.alive && !old.players[s.me.id].alive) {
      this.yaw = this.me.yaw
      this.view.first = true
    }
    this.refresh()
    if (s.finished && !this.receipt) {
      this.receipt = true
      if (!s.practice) {
        prefs.stats.matches++
        if (s.winners.includes(s.me.id)) prefs.stats.wins++
        if (s.mode === 'toy')
          prefs.stats.best = Math.max(prefs.stats.best, this.me.score)
        save()
      }
      this.results()
    }
  }
  notice(text, kind) {
    const el = document.createElement('div')
    el.className = 'announcement ' + kind
    el.textContent = text
    $('announcements').append(el)
    while ($('announcements').children.length > 3)
      $('announcements').firstChild.remove()
    setTimeout(() => el.remove(), 3100)
  }
  refresh(force = false) {
    let s = this.s,
      p = this.me,
      c = s.carts.find((c) => c.owner === p.id),
      target = s.me.target,
      pi = s.me
    $('hud').style.setProperty('--hud-scale', prefs.text)
    $('round-time').textContent = clock(
      !s.practice && s.mode === 'toy' ? Math.ceil(s.duration - s.t) : s.t,
    )
    $('alive-n').textContent = s.players.filter((p) => !p.out).length
    $('hp-val').textContent = p.hp + ' / 100'
    $('hp-fill').style.width = p.hp + '%'
    $('hp-fill').style.background =
      p.hp > 50 ? '#a9d65c' : p.hp > 25 ? '#e9ba49' : '#db7052'
    $('my-name').textContent =
      p.name +
      '  /  ' +
      (s.mode === 'toy'
        ? p.score + ' POINT' + (p.score === 1 ? '' : 'S')
        : 'ONE LIFE')
    $('cart-count').textContent = bulk(c?.items || []) + ' / 16'
    $('tote-count').textContent = bulk(pi.tote) + ' / 4'
    $('zone-name').textContent = departments[zone(p.x, p.z)].name
    mapDraw($('mini-map'), s, p)
    const buttons = controllerLabels()
    const key = (action) =>
      esc(buttons?.[action] || keyname(prefs.keys[action]))
    const cap = (action) =>
      '<kbd data-control="' + action + '">' + key(action) + '</kbd>'
    const driving = p.held >= 0 || p.car >= 0
    if (s.practice) {
      const drill = [
        'Hold ' + key('interact') + ' to sweep two games from the shelf.',
        'Press ' +
          key('interact') +
          ' to grab the brick tub from the same shelf.',
        'Open inventory with ' +
          key('inventory') +
          ', choose Brick tub, then hold ' +
          key('interact') +
          ' on a clear floor tile.',
        'Reclaim your cart. Stand behind its red handle and hold ' +
          key('interact') +
          ' to retag.',
        'Drive to the hanging rocket in Demo Court.',
        'Practice complete.',
      ]
      $('drill-tip').innerHTML =
        '<b>PRACTICE AISLE · ' +
        Math.min(5, s.drill + 1) +
        ' / 5</b><span>' +
        drill[s.drill] +
        '</span>'
    }
    let g = pi.activeGear && pi.gear,
      gearHTML =
        '<span class="gear-key">' +
        key('inventory') +
        '</span>' +
        (g ? '<img src="/art/' + g + '.webp" alt="">' : icon('hand')) +
        '<small>' +
        (g === 'blaster'
          ? pi.reload > s.t
            ? 'RELOAD'
            : pi.ammo + ' / 6'
          : g === 'balls'
            ? pi.ammo + ' LEFT'
            : g
              ? 'GEAR'
              : 'HANDS') +
        '</small>'
    if ($('gear-btn').innerHTML !== gearHTML) $('gear-btn').innerHTML = gearHTML
    let prompt = ''
    if (!p.alive) {
      prompt =
        '<div class="act-title">' +
        (p.out
          ? 'Spectating · ' +
            esc(
              (
                s.players.find((q) => q.alive && q.id === this.playerIndex) ||
                s.players.find((q) => q.alive) ||
                p
              ).name,
            ) +
            ' · ' +
            key('dodge') +
            ' to switch'
          : 'Back on the floor in ' +
            Math.ceil(Math.max(0, pi.respawn - s.t)) +
            's') +
        '</div>'
    } else if (pi.action) {
      let a = pi.action,
        progress = clip((s.t - a.start) / a.time, 0, 1)
      prompt =
        '<div class="act-title">' +
        cap('interact') +
        esc(a.text) +
        '</div><div class="interaction-meter"><i style="width:' +
        progress * 100 +
        '%"></i></div>'
    } else if (s.mode === 'last' && s.closed.includes(zone(p.x, p.z))) {
      prompt =
        '<div class="act-title">Department closed</div><small>Move toward the rocket · 10 Composure lost per second</small>'
    } else if (target) {
      prompt =
        '<div class="act-title">' +
        (!target.blocked ? cap('interact') : '') +
        esc(target.text) +
        '</div><small>' +
        (target.blocked
          ? pi.preview
            ? 'Move to a clear floor tile'
            : driving
              ? cap('release') + ' Release cart'
              : cap('inventory') + ' Manage inventory'
          : target.verb === 'grab'
            ? items[target.kind].bulk + ' bulk · Hold to sweep'
            : target.verb === 'build'
              ? 'Hold to place · ' +
                key('rotate') +
                ' rotate · ' +
                (buttons?.cancel || 'X') +
                ' cancel'
              : target.time > 0.35
                ? 'Hold for ' + target.time + ' seconds'
                : 'Interact') +
        '</small>'
    } else if (s.t < 15 && !p.score) {
      prompt =
        '<div class="act-title">Move up to a stocked shelf</div><small>Grab sealed toys within reach</small>'
    }
    $('action-tip').classList.toggle(
      'near-reticle',
      !!target && p.alive && !pi.action && !s.closed.includes(zone(p.x, p.z)),
    )
    $('action-tip').innerHTML = prompt
    $('action-tip').hidden = !prompt
    let last = s.mode === 'toy' ? Math.ceil(s.duration - s.t) : 99
    if (last <= 10 && last > 0) {
      $('countdown').textContent = last
      if (this.lastSec !== last) sound('count')
      this.lastSec = last
    } else $('countdown').textContent = ''
    const hint = (action, label) =>
      '<span>' + cap(action) + ' ' + label + '</span>'
    const shortcut = (id, action, label) =>
      '<button id="' + id + '">' + cap(action) + ' ' + label + '</button>'
    const navigation =
      shortcut('inventory-short', 'inventory', 'Inventory') +
      shortcut('standings-short', 'board', 'Standings') +
      '<button id="menu-short"><kbd>' +
      (buttons?.menu || 'Esc') +
      '</kbd> Menu</button>'
    let strip
    if (buttons) {
      const attack =
        { bat: 'Swing bat', blaster: 'Fire darts', balls: 'Throw ball' }[g] ||
        (this.padMove?.brace ? 'Shove' : 'Punch combo')
      const actions = driving
        ? hint('move', 'Steer') +
          hint('dash', 'Sprint / ram') +
          hint('dodge', 'Brake')
        : hint('attack', attack) +
          hint('brace', g === 'blaster' ? 'Aim' : 'Brace') +
          hint('dodge', 'Dodge') +
          (g === 'blaster' ? hint('rotate', 'Reload') : '')
      strip =
        (p.alive
          ? hint('interact', 'Grab') +
            actions +
            hint('release', driving ? 'Release cart' : 'Grip cart')
          : '') + navigation
    } else {
      strip =
        '<span><kbd>WASD</kbd> Move</span><span><kbd>← →</kbd> Look</span>' +
        hint('release', driving ? 'Release' : 'Grip') +
        navigation
    }
    if (strip !== this.previousHUD || force) {
      $('ctrl-strip').innerHTML = strip
      this.previousHUD = strip
      $('inventory-short').onclick = () => this.inventory()
      $('standings-short').onclick = () => this.board()
      $('menu-short').onclick = () => this.menu()
    }
    if (!$('modal').hidden && $('live-standings'))
      $('live-standings').innerHTML = this.table()
  }
  render(t) {
    if (this.dead) return
    let dt = Math.min(0.08, (t - (this.lastRender || t - 16)) / 1000)
    this.lastRender = t
    if (!this.suspend) {
      if (this.me.held >= 0 || this.me.car >= 0) {
        let steering =
          Number(this.keys.has(prefs.keys.right)) -
          Number(this.keys.has(prefs.keys.left)) +
          (this.padMove?.x || 0) +
          this.touch.x
        this.yaw +=
          steering *
          dt *
          (2.45 - bulk(this.s.carts[this.me.held]?.items || []) / 25)
      }
      if (this.keys.has('ArrowLeft')) this.yaw -= dt * 2.4
      if (this.keys.has('ArrowRight')) this.yaw += dt * 2.4
      if (this.keys.has('ArrowDown'))
        this.pitch = clip(this.pitch + dt, -0.45, 0.88)
      if (this.keys.has('ArrowUp'))
        this.pitch = clip(this.pitch - dt, -0.45, 0.88)
    }
    let follow =
      this.me.alive || !this.me.out
        ? this.me.id
        : (
            this.s.players.find((p) => p.id === this.playerIndex && p.alive) ||
            this.s.players.find((p) => p.alive) ||
            this.me
          ).id
    this.view.render(
      dt,
      {
        yaw: this.yaw,
        pitch: this.pitch,
        aim: this.aim || this.padMove?.brace,
      },
      prefs,
      follow,
    )
    const degree = ((((this.yaw * 180) / Math.PI) % 360) + 360) % 360
    this.compassStrip.style.transform = 'translateX(' + -3 * degree + 'px)'
    if (t - this.lastState > 3500)
      $('action-tip').innerHTML =
        '<div class="act-title">Reconnecting to broadcast…</div>'
    this.frame = requestAnimationFrame((now) => this.render(now))
  }
  inventory() {
    let s = this.s,
      pc = this.me
    const listings = s.me.storage
      .map((src) => {
        const list = Object.entries(
          src.items.reduce((a, k) => ((a[k] = (a[k] || 0) + 1), a), {}),
        )
        return (
          '<div class="inventory-section"><div class="label">' +
          src.name +
          ' · ' +
          bulk(src.items) +
          ' / ' +
          { cart: 16, tote: 4, bin: 8 }[src.name] +
          ' bulk</div>' +
          (list.length
            ? '<div class="haul-grid">' +
              list
                .map(
                  ([k, n]) =>
                    '<button class="haul-item" data-item="' +
                    k +
                    '" data-source="' +
                    src.name +
                    '" ><img src="/art/' +
                    (k === 'surprise' ? 'game' : k) +
                    '.webp" alt=""><span><strong>' +
                    items[k].name +
                    ' ×' +
                    n +
                    '</strong><small>' +
                    (items[k].build
                      ? 'Build ' + items[k].build
                      : items[k].gear
                        ? 'Unbox & equip'
                        : 'Sealed · ' + n + ' points') +
                    '</small></span></button>',
                )
                .join('') +
              '</div>'
            : '<p class="form-note">Empty</p>') +
          '</div>'
        )
      })
      .join('')
    const near = s.pieces.filter(
      (b) => b.owner === pc.id && Math.hypot(b.x - pc.x, b.z - pc.z) < 3,
    )
    showModal(
      'inventory',
      'ON THE FLOOR',
      'Your Inventory',
      listings +
        (s.me.gear
          ? '<button class="secondary" id="hands">' +
            (s.me.activeGear
              ? 'Use empty hands'
              : 'Equip ' + items[s.me.gear].name) +
            '</button>'
          : '') +
        near
          .map(
            (b) =>
              '<button class="secondary" data-remove="' +
              b.id +
              '">Dismantle ' +
              items[b.kind].build +
              '</button>',
          )
          .join('') +
        '<p class="form-note">Unboxing spends the sealed package. Build on foot and hold ' +
        (controllerLabels()?.interact || esc(keyname(prefs.keys.interact))) +
        ' to place your preview.</p>',
      (d) => {
        d.querySelectorAll('[data-item]').forEach(
          (b) =>
            (b.onclick = () =>
              this.itemActions(b.dataset.item, b.dataset.source)),
        )
        if ($('hands'))
          $('hands').onclick = () => {
            closeModal(false)
            this.cmd('empty')
          }
        d.querySelectorAll('[data-remove]').forEach(
          (b) =>
            (b.onclick = () => {
              closeModal(false)
              this.cmd('dismantle', { id: Number(b.dataset.remove) })
            }),
        )
      },
    )
  }
  itemActions(kind, source) {
    const item = items[kind],
      storage = this.s.me.storage
    const destinations = storage.filter(
      (v) =>
        v.name !== source &&
        bulk(v.items) + item.bulk <= { tote: 4, cart: 16, bin: 8 }[v.name],
    )
    showModal(
      'package',
      source.toUpperCase() + ' · SEALED PACKAGE',
      item.name,
      '<div class="package-detail"><img src="/art/' +
        (kind === 'surprise' ? 'game' : kind) +
        '.webp" alt=""><div><strong>1 point · ' +
        item.bulk +
        ' bulk</strong><p class="form-note">' +
        (item.build
          ? 'Unpack this kit on foot. Rotate the preview, then hold ' +
            (controllerLabels()?.interact ||
              esc(keyname(prefs.keys.interact))) +
            ' for ' +
            item.time +
            ' seconds to place it.'
          : item.gear
            ? 'Unbox on foot for one second to equip this gadget.'
            : 'Keep this package sealed to score it at the buzzer.') +
        '</p></div></div><div class="menu-stack">' +
        (item.build || item.gear
          ? '<button class="primary" id="use-package">' +
            (item.build ? 'Build ' + item.build : 'Unbox & equip') +
            '</button>'
          : '') +
        destinations
          .map(
            (v) =>
              '<button class="secondary" data-transfer="' +
              v.name +
              '">Move to ' +
              v.name +
              '</button>',
          )
          .join('') +
        '<button class="secondary" id="inventory-back">Back to inventory</button></div>',
      (d) => {
        if ($('use-package'))
          $('use-package').onclick = () => {
            closeModal(false)
            this.cmd('select', { kind, source })
          }
        d.querySelectorAll('[data-transfer]').forEach(
          (b) =>
            (b.onclick = () => {
              closeModal(false)
              this.cmd('movebox', {
                kind,
                source,
                destination: b.dataset.transfer,
              })
            }),
        )
        $('inventory-back').onclick = () => this.inventory()
      },
    )
  }
  table() {
    const sorted = this.s.players
      .filter((p) => !p.departed)
      .sort((a, b) =>
        this.s.mode === 'toy'
          ? b.score - a.score
          : +b.alive - +a.alive || b.eliminatedAt - a.eliminatedAt,
      )
    return (
      '<div class="rank-row rank-head"><span>RANK</span><span>SHOPPER</span><span>' +
      (this.s.mode === 'toy' ? 'HAUL' : 'STATUS') +
      '</span></div>' +
      sorted
        .map(
          (p, i) =>
            '<div class="rank-row ' +
            (p.id === this.me.id ? 'mine' : '') +
            '"><span>' +
            String(i + 1).padStart(2, '0') +
            '</span><b>' +
            esc(p.name) +
            (p.id === this.me.id ? ' <small>YOU</small>' : '') +
            '</b><span>' +
            (this.s.mode === 'toy' ? p.score : p.alive ? 'IN PLAY' : 'OUT') +
            '</span></div>',
        )
        .join('')
    )
  }
  board() {
    showModal(
      'board',
      'LIVE BROADCAST',
      'Standings',
      '<div class="score-table" id="live-standings">' + this.table() + '</div>',
    )
  }
  map() {
    showModal(
      'map',
      'ARENA 01 · LIVE',
      'The Big Box',
      '<div class="live-map"><canvas width="320" height="320" id="large-map"></canvas><ul>' +
        departments
          .map(
            (d, i) =>
              '<li><b>' +
              ['NW', 'N', 'NE', 'W', 'C', 'E', 'SW', 'S', 'SE'][i] +
              '</b>' +
              d.name +
              (this.s.closed.includes(i) ? ' · CLOSED' : '') +
              '</li>',
          )
          .join('') +
        '</ul></div><p class="form-note">White arrow marks your position. Yellow square marks your parked cart.</p>',
      () => mapDraw($('large-map'), this.s, this.me),
    )
  }
  menu() {
    if (this.s.finished) return this.results()
    showModal(
      'menu',
      'LIVE BROADCAST',
      'Match Menu',
      '<p class="dlgcopy">' +
        (this.s.mode === 'toy' ? 'Toy Run' : 'Last Shopper Standing') +
        ' · The Big Box<br>The broadcast continues while this menu is open.</p>' +
        (this.code
          ? '<p class="roomcode">ROOM CODE <strong>' +
            this.code +
            '</strong></p>'
          : '') +
        '<div class="menu-stack"><button class="primary" id="resume-match">Return to match</button><button class="secondary" id="open-guide">Field guide</button><button class="secondary" id="open-settings">Settings</button><button class="secondary" id="leave-match">Leave match</button></div>',
      () => {
        $('resume-match').onclick = () => closeModal(false)
        $('open-guide').onclick = () => guide()
        $('open-settings').onclick = () => settings()
        $('leave-match').onclick = () => this.confirmLeave()
      },
    )
  }
  confirmLeave() {
    showModal(
      'leave',
      'CONTESTANT EXIT',
      'Leave this broadcast?',
      '<p class="dlgcopy">Your shopper will leave the standings and your cart will become available to the remaining contestants.</p><div class="dlg-actions"><button class="secondary" id="stay">Keep playing</button><button class="primary" id="leave">Leave match</button></div>',
      () => {
        $('stay').onclick = () => closeModal(false)
        $('leave').onclick = () => this.leave()
      },
    )
  }
  results() {
    const s = this.s,
      p = this.me,
      cart = s.carts.find((c) => c.owner === p.id),
      bins = s.pieces
        .filter((b) => b.owner === p.id)
        .reduce((n, b) => n + b.items.length, 0)
    let rank =
      1 +
      s.players.filter(
        (q) =>
          !q.departed &&
          (s.mode === 'toy'
            ? q.score > p.score
            : (q.alive ? Infinity : q.eliminatedAt) >
              (p.alive ? Infinity : p.eliminatedAt)),
      ).length
    showModal(
      'results',
      'FINAL RECEIPT · THE BIG BOX',
      s.practice
        ? 'Practice complete'
        : s.winners.includes(p.id)
          ? 'You won the broadcast'
          : 'Broadcast complete',
      '<div class="receipt"><strong>FINISHING PLACE <b>#' +
        rank +
        '</b></strong>' +
        (s.mode === 'toy'
          ? '<p>Tote <span>' +
            s.me.tote.length +
            '</span></p><p>Tagged cart <span>' +
            (cart?.items.length || 0) +
            '</span></p><p>Display bin <span>' +
            bins +
            '</span></p><strong>SEALED PACKAGES <b>' +
            p.score +
            '</b></strong>'
          : '<p>' + esc(s.me.cause || 'Last shopper standing') + '</p>') +
        (s.practice
          ? ''
          : '<p>Cart rams <span>' +
            s.me.rams +
            '</span></p><p>Knockouts <span>' +
            s.me.knockouts +
            '</span></p>') +
        '</div><div class="dlg-actions"><button class="secondary" id="results-lobby">Lobby</button><button class="primary" id="rematch">Play again</button></div>',
      () => {
        $('results-lobby').onclick = () => this.leave()
        $('rematch').onclick = async () => {
          await this.leave()
          startGame()
        }
      },
    )
  }
  async leave() {
    if (this.dead) return
    this.dead = true
    closeModal(false)
    await net('leave', { token: this.token }).catch(() => {})
    this.dispose()
    this.onLeave()
  }
  dispose() {
    this.dead = true
    this.abort.abort()
    this.ws?.close()
    clearInterval(this.tickTimer)
    clearInterval(this.musicTimer)
    window.speechSynthesis?.cancel()
    clearTimeout(this.reconnect)
    cancelAnimationFrame(this.frame)
    this.view?.dispose()
    if (document.pointerLockElement) document.exitPointerLock?.()
    $('hud').innerHTML = ''
  }
}
