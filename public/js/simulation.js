import { outfitFor, outfits } from './outfits.js'
import {
  items,
  bulk,
  shelves,
  departments,
  dist,
  distanceToRect,
  zone,
  facing,
  buildRect,
  clearAt,
  spawnPoint,
  names,
  palette,
  closures,
  bounds,
  bridges,
} from './world.js'
const DT_LIMIT = 0.1
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const norm = (n) => (Number.isFinite(n) ? clamp(n, -1, 1) : 0)
function ahead(p, range) {
  return { x: p.x + Math.sin(p.yaw) * range, z: p.z - Math.cos(p.yaw) * range }
}
export class Match {
  constructor(mode = 'toy', minutes = 10, practice = false) {
    this.practice = !!practice
    this.drill = 0
    this.mode = mode === 'last' && !practice ? 'last' : 'toy'
    this.duration = ([5, 10, 15].includes(minutes) ? minutes : 10) * 60
    this.t = 0
    this.seq = 0
    this.nextHostCall = 0
    this.events = []
    this.finished = false
    this.winners = []
    this.closed = []
    this.pieces = []
    this.loose = []
    this.effects = []
    this.nextId = 1
    this.stock = shelves.map((s) => [...s.stock])
    this.players = []
    this.carts = []
    this.cars = [{ id: 0, x: 24, z: -23, yaw: 0, driver: -1 }]
    this.reservations = new Map()
    for (let id = 0; id < 16; id++) {
      let pos = spawnPoint(id),
        yaw = facing(pos, { x: 0, z: 0 })
      let p = {
        id,
        name: names[id],
        bot: true,
        ...pos,
        yaw,
        hp: 100,
        alive: true,
        out: false,
        tote: [],
        gear: null,
        activeGear: true,
        ammo: 6,
        held: id,
        car: -1,
        coat: palette[id % 6],
        outfit: outfits[id % outfits.length].id,
        action: null,
        preview: null,
        rot: 0,
        respawn: 0,
        lastHit: -50,
        impactAt: {},
        shield: 0,
        cool: 0,
        dodge: 0,
        lock: 0,
        speed: 0,
        walk: false,
        brace: false,
        attackAt: -2,
        swing: 0,
        comboUntil: 0,
        rams: 0,
        score: 0,
        knockouts: 0,
        eliminatedAt: 0,
        input: {},
        brainAt: 1 + id * 0.15,
        goal: null,
        route: [],
        pathAt: 0,
        aiStall: 0,
        cmds: [],
      }
      p.height = 0
      this.players.push(p)
      this.carts.push({
        id,
        owner: id,
        driver: id,
        ...ahead(p, 1.05),
        yaw,
        items: [],
        speed: 0,
        spill: 0,
      })
    }
    if (this.practice) {
      for (const p of this.players.slice(2)) {
        p.alive = false
        p.out = true
        p.departed = true
      }
      this.carts = this.carts.slice(0, 2)
      this.players[1].name = 'Practice shopper'
      this.stock = this.stock.map((_, i) =>
        i === 11 ? ['game', 'game', 'bricks'] : [],
      )
      const p = this.players[0]
      p.yaw = facing(p, shelves[11])
      Object.assign(this.carts[0], ahead(p, 0.94), { yaw: p.yaw })
      Object.assign(this.players[1], { x: -6.5, z: 17, held: -1 })
      Object.assign(this.carts[1], { x: -7, z: 18, driver: -1 })
    } else {
      this.addLoose({ x: -4, z: 4 }, 'bat', true)
      this.addLoose({ x: 4, z: 4 }, 'balls', true, 3)
      this.addLoose({ x: 4, z: -4 }, 'blaster', true, 6)
      this.addLoose({ x: -4, z: -4 }, 'bat', true)
    }
  }
  emit(text, kind = 'info', to = -1) {
    this.events.push({ id: ++this.seq, text, kind, to, t: this.t })
    if (this.events.length > 36) this.events.shift()
  }
  addHuman(name, coat, outfit) {
    let p = this.players.find((p) => p.bot && !p.out && p.alive)
    if (!p) return -1
    p.bot = false
    p.name = String(name || 'Player 01').slice(0, 16)
    p.coat = palette.includes(coat) ? coat : palette[0]
    p.outfit = outfitFor(outfit).id
    p.input = {}
    p.cmds = []
    p.goal = null
    p.action = null
    return p.id
  }
  input(id, raw, commands = []) {
    let p = this.players[id]
    if (!p || p.out || p.bot || this.finished) return
    p.input = {
      x: norm(raw?.x),
      z: norm(raw?.z),
      yaw: Number.isFinite(raw?.yaw)
        ? Math.atan2(Math.sin(raw.yaw), Math.cos(raw.yaw))
        : p.yaw,
      dash: !!raw?.dash,
      interact: !!raw?.interact,
      attack: !!raw?.attack,
      brace: !!raw?.brace,
    }
    p.cmds.push(...commands.slice(0, 8))
    p.cmds = p.cmds.slice(-16)
  }
  cart(p) {
    return this.carts.find((c) => c.owner === p.id)
  }
  score(p) {
    return (
      p.tote.length +
      (this.cart(p)?.items.length || 0) +
      this.pieces
        .filter((b) => b.owner === p.id)
        .reduce((n, b) => n + b.items.length, 0)
    )
  }
  storage(p) {
    const options = [{ name: 'tote', list: p.tote }]
    const c = this.cart(p)
    if (c && dist(c, p) < 3.0) options.push({ name: 'cart', list: c.items })
    const b = this.pieces.find(
      (b) => b.owner === p.id && b.kind === 'tent' && dist(b, p) < 3.0,
    )
    if (b) options.push({ name: 'bin', list: b.items })
    return options
  }
  cancel(p) {
    if (p.action?.verb === 'retag') this.reservations.delete(p.action.id)
    p.action = null
  }
  release(p, forced = false) {
    if (p.held >= 0) {
      const c = this.carts[p.held]
      c.driver = -1
      c.speed = p.speed * 0.6
      p.held = -1
    }
    if (p.car >= 0) {
      this.cars[p.car].driver = -1
      p.car = -1
    }
    p.speed = 0
    if (forced) p.lock = this.t + 1
    this.cancel(p)
  }
  addLoose(pos, kind, gear = false, ammo = 0) {
    this.loose.push({
      id: this.nextId++,
      kind,
      gear,
      ammo,
      x: pos.x + (Math.random() - 0.5) * 0.7,
      z: pos.z + (Math.random() - 0.5) * 0.7,
    })
  }
  takeHandle(p, c) {
    if (c.driver >= 0 || this.t < p.lock) return
    this.release(p)
    let old = this.cart(p)
    if (old && old !== c) {
      if (old.driver >= 0) this.release(this.players[old.driver])
      old.owner = -1
    }
    const prev = c.owner
    c.owner = p.id
    c.driver = p.id
    c.speed = 0
    p.held = c.id
    p.shield = 0
    this.reservations.delete(c.id)
    if (prev >= 0 && prev !== p.id) {
      this.emit('Cart stolen · ' + c.items.length + ' boxes', 'theft', prev)
      this.emit(
        'Retag complete · ' + c.items.length + ' boxes',
        'success',
        p.id,
      )
    }
  }
  target(p) {
    if (!p.alive) return null
    if (p.preview) {
      const r = this.placement(p)
      return {
        verb: 'build',
        id: 0,
        kind: p.preview.kind,
        text: r.ok ? 'Place ' + items[p.preview.kind].build : r.why,
        time: items[p.preview.kind].time,
        blocked: !r.ok,
      }
    }
    const dest = p.held >= 0 ? this.carts[p.held].items : p.tote,
      cap = p.held >= 0 ? 16 : 4
    const opts = []
    const add = (score, o) => opts.push({ score, o })
    for (const s of shelves) {
      let dd = distanceToRect(p, s)
      const closest = {
        x: clamp(p.x, s.x - s.w / 2, s.x + s.w / 2),
        z: clamp(p.z, s.z - s.l / 2, s.z + s.l / 2),
      }
      if (dd > 0.5 && Math.abs(turn(p.yaw, facing(p, closest))) > 2.35) continue
      if (dd > 2.2 || this.closed.includes(s.dept)) continue
      let list = this.stock[s.id]
      if (!list.length) continue
      let k = list[0]
      add(dd + 0.15, {
        id: s.id,
        kind: k,
        verb: 'grab',
        text:
          bulk(dest) + items[k].bulk > cap
            ? 'Storage full'
            : 'Grab ' + items[k].name,
        time: 0.04,
        blocked: bulk(dest) + items[k].bulk > cap,
      })
    }
    for (let loose of this.loose) {
      let dd = dist(p, loose)
      if (dd < 2.3) {
        let blocked = loose.gear
          ? p.held >= 0
          : bulk(dest) + items[loose.kind].bulk > cap
        add(dd - 0.75, {
          id: loose.id,
          kind: loose.kind,
          verb: 'pickup',
          text: blocked
            ? loose.gear
              ? 'Release cart to equip'
              : 'Storage full'
            : 'Pick up ' + items[loose.kind].name,
          time: 0.06,
          blocked,
        })
      }
    }
    if (p.held < 0) {
      for (const c of this.carts) {
        if (c.driver >= 0) continue
        let dd = dist(p, c)
        if (dd > 2.25 || this.closed.includes(zone(c.x, c.z))) continue
        let own = c.owner === p.id,
          side =
            Math.abs(
              (p.x - c.x) * Math.cos(c.yaw) + (p.z - c.z) * Math.sin(c.yaw),
            ) > 1.0
        let verb = own
          ? p.tote.length &&
            c.items.length < 16 &&
            p.tote.some((k) => items[k].bulk + bulk(c.items) <= 16)
            ? 'load'
            : 'grip'
          : side && c.items.length
            ? 'snatch'
            : 'retag'
        add(dd - 0.95, {
          id: c.id,
          verb,
          text: {
            load: 'Load tote into cart',
            grip: 'Take cart handle',
            snatch: 'Snatch a box',
            retag: 'Retag cart',
          }[verb],
          time: { load: 0.6, grip: 0.04, snatch: 1, retag: 2 }[verb],
        })
      }
      for (const b of this.pieces) {
        if (b.kind !== 'tent' || dist(p, b) > 2.8) continue
        let load =
          b.owner === p.id &&
          p.tote.some((k) => items[k].bulk + bulk(b.items) <= 8)
        if (load || b.items.length)
          add(dist(p, b) - 1, {
            id: b.id,
            verb: load ? 'stash' : 'raid',
            text: load ? 'Load display bin' : 'Take from display bin',
            time: 1,
          })
      }
      let car = this.cars.find((c) => dist(c, p) < 2.3 && c.driver < 0)
      if (car && p.car < 0)
        add(dist(p, car) - 0.6, {
          id: car.id,
          verb: 'drive',
          text: 'Drive ride-on',
          time: 0.15,
        })
      if (
        !this.cart(p) &&
        departments.some(
          (d) =>
            [0, 2, 6, 8].includes(d.id) &&
            dist(p, { x: d.x, z: Math.sign(d.z) * 30 }) < 3,
        )
      )
        add(0, { id: 0, verb: 'rack', text: 'Pull replacement cart', time: 2 })
    }
    return opts.sort((a, b) => a.score - b.score)[0]?.o || null
  }
  placement(p) {
    let k = p.preview?.kind
    if (!k) return { ok: false, why: 'Select a build kit' }
    let pos = ahead(p, 2.7)
    pos.x = Math.round(pos.x * 2) / 2
    pos.z = Math.round(pos.z * 2) / 2
    let rect = buildRect({ ...pos, kind: k, rot: p.rot })
    let why = ''
    const own = this.pieces.filter((b) => b.owner === p.id)
    if (own.length >= 4 || (k === 'tent' && own.some((b) => b.kind === 'tent')))
      why = 'Piece limit reached'
    if (bridges.some((b) => distanceToRect(pos, b) < 0.85))
      why = 'Display platform occupied'
    if (
      Math.abs(pos.x) > 30 ||
      Math.abs(pos.z) > 30 ||
      [0, 10.8, -10.8].some(
        (v) => Math.abs(pos.x - v) < 1.5 || Math.abs(pos.z - v) < 1.5,
      )
    )
      why = 'Keep the main aisle clear'
    if (
      [...bounds, ...this.pieces.map(buildRect)].some(
        (r) =>
          Math.abs(r.x - pos.x) < (r.w + rect.w) / 2 + 0.2 &&
          Math.abs(r.z - pos.z) < (r.l + rect.l) / 2 + 0.2,
      ) ||
      this.carts.some((c) => dist(c, pos) < 1.3) ||
      this.players.some((q) => q.alive && q !== p && dist(q, pos) < 1)
    )
      why = 'Footprint occupied'
    if (
      !this.storage(p).some(
        (s) => s.name === p.preview.source && s.list.includes(k),
      )
    )
      why = 'Move closer to your boxed kit'
    if (this.closed.includes(zone(pos.x, pos.z))) why = 'Department closed'
    return { ...pos, rot: p.rot, kind: k, ok: !why, why }
  }
  startAction(p, target) {
    if (!target || target.blocked || p.action || !p.alive) return
    p.shield = 0
    if (target.verb === 'retag') {
      let reserved = this.reservations.get(target.id)
      if (reserved != null && reserved !== p.id) return
      this.reservations.set(target.id, p.id)
      let owner = this.carts[target.id].owner
      if (owner >= 0)
        this.emit('Someone is retagging your cart!', 'theft', owner)
    }
    p.action = { ...target, start: this.t, x: p.x, z: p.z, yaw: p.yaw }
    if (target.verb === 'build')
      Object.assign(p.action, { placement: this.placement(p) })
  }
  transfer(from, to, cap) {
    for (const k of [...from].sort((a, b) => items[a].bulk - items[b].bulk)) {
      if (bulk(to) + items[k].bulk <= cap) {
        from.splice(from.indexOf(k), 1)
        to.push(k)
      }
    }
  }
  complete(p, a) {
    const dest = p.held >= 0 ? this.carts[p.held].items : p.tote,
      cap = p.held >= 0 ? 16 : 4
    if (a.verb === 'open' || a.verb === 'build') {
      const src = this.storage(p).find(
        (s) => s.name === (a.verb === 'build' ? p.preview?.source : a.source),
      )
      if (!src || !src.list.includes(a.kind) || p.held >= 0) return
      if (a.verb === 'build') {
        const pl = this.placement(p)
        if (!pl.ok || dist(pl, a.placement) > 0.6 || pl.rot !== a.placement.rot)
          return
        this.pieces.push({
          id: this.nextId++,
          owner: p.id,
          ...pl,
          hp: items[a.kind].hp,
          items: [],
        })
        p.preview = null
        this.emit(items[a.kind].build + ' built', 'success', p.id)
      } else {
        if (p.gear) this.addLoose(p, p.gear, true, p.ammo)
        p.gear = a.kind
        p.activeGear = true
        p.ammo = a.kind === 'blaster' ? 6 : 3
        this.emit(items[a.kind].name + ' equipped', 'success', p.id)
      }
      src.list.splice(src.list.indexOf(a.kind), 1)
      return
    }
    if (a.verb === 'dismantle') {
      let b = this.pieces.find(
        (b) => b.id === a.id && b.owner === p.id && dist(b, p) < 3,
      )
      if (b) this.breakPiece(b)
      return
    }
    const curr = this.target(p)
    if (!curr || curr.verb !== a.verb || curr.id !== a.id || curr.blocked)
      return
    const cart = this.carts[a.id],
      b = this.pieces.find((b) => b.id === a.id)
    if (a.verb === 'grab') {
      let list = this.stock[a.id]
      if (list[0] !== a.kind || bulk(dest) + items[a.kind].bulk > cap) return
      dest.push(list.shift())
      this.emit('+1  ' + items[a.kind].name, 'pickup', p.id)
      p.nextGrab = this.t + 0.45
    }
    if (a.verb === 'pickup') {
      let l = this.loose.find((l) => l.id === a.id)
      if (!l) return
      if (l.gear) {
        if (p.gear) this.addLoose(p, p.gear, true, p.ammo)
        p.gear = l.kind
        p.activeGear = true
        p.ammo = l.ammo
      } else {
        if (bulk(dest) + items[l.kind].bulk > cap) return
        dest.push(l.kind)
      }
      this.loose.splice(this.loose.indexOf(l), 1)
    }
    if (a.verb === 'load') this.transfer(p.tote, cart.items, 16)
    if (a.verb === 'grip' || a.verb === 'retag') this.takeHandle(p, cart)
    if (
      a.verb === 'snatch' &&
      cart.items.length &&
      bulk(p.tote) + items[cart.items[0]].bulk <= 4
    )
      p.tote.push(cart.items.shift())
    if (a.verb === 'stash' && b?.owner === p.id)
      this.transfer(p.tote, b.items, 8)
    if (
      a.verb === 'raid' &&
      b?.items.length &&
      bulk(p.tote) + items[b.items[0]].bulk <= 4
    )
      p.tote.push(b.items.shift())
    if (a.verb === 'drive') {
      this.cars[a.id].driver = p.id
      p.car = a.id
    }
    if (a.verb === 'rack' && !this.cart(p)) {
      let c = {
        id: this.carts.length,
        owner: p.id,
        driver: -1,
        ...ahead(p, 1.1),
        yaw: p.yaw,
        items: [],
        speed: 0,
        spill: 0,
      }
      this.carts.push(c)
      this.takeHandle(p, c)
    }
  }
  breakPiece(b) {
    for (const k of b.items) this.addLoose(b, k)
    this.pieces.splice(this.pieces.indexOf(b), 1)
  }
  command(p, c) {
    if (!p.alive || !c || typeof c !== 'object') return
    if (c.type === 'release') {
      p.preview = null
      if (p.held >= 0 || p.car >= 0) this.release(p)
      else {
        const own = this.cart(p)
        if (own && own.driver < 0 && dist(own, p) < 2.65)
          this.takeHandle(p, own)
      }
    }
    if (c.type === 'interact' && this.t >= (p.nextGrab || 0))
      this.startAction(p, this.target(p))
    if (c.type === 'empty') {
      p.activeGear = !p.activeGear
      p.preview = null
    }
    if (
      c.type === 'reload' &&
      p.gear === 'blaster' &&
      p.ammo < 6 &&
      !p.reload
    ) {
      p.reload = this.t + 2
      this.emit('Reloading foam darts', 'info', p.id)
    }
    if (c.type === 'dodge' && p.dodge <= this.t) {
      if (p.held >= 0 || p.car >= 0) p.speed = 0
      else {
        p.dodge = this.t + 2
        p.dashUntil = this.t + 0.18
      }
    }
    if (
      c.type === 'select' &&
      typeof c.kind === 'string' &&
      Object.hasOwn(items, c.kind) &&
      this.storage(p)
        .find((s) => s.name === c.source)
        ?.list.includes(c.kind)
    ) {
      if (p.held >= 0 || p.car >= 0) this.release(p)
      this.cancel(p)
      if (items[c.kind].build) {
        p.preview = { source: c.source, kind: c.kind }
        p.rot = 0
      } else if (items[c.kind].gear)
        this.startAction(p, {
          verb: 'open',
          text: 'Unbox ' + items[c.kind].name,
          id: 0,
          kind: c.kind,
          source: c.source,
          time: 1,
        })
    }
    if (c.type === 'movebox' && Object.hasOwn(items, c.kind)) {
      const src = this.storage(p).find((s) => s.name === c.source),
        to = this.storage(p).find((s) => s.name === c.destination)
      if (
        src &&
        to &&
        src !== to &&
        src.list !== to.list &&
        src.list.includes(c.kind) &&
        bulk(to.list) + items[c.kind].bulk <=
          { cart: 16, bin: 8, tote: 4 }[to.name]
      ) {
        src.list.splice(src.list.indexOf(c.kind), 1)
        to.list.push(c.kind)
        this.cancel(p)
        p.preview = null
        this.emit(items[c.kind].name + ' moved to ' + to.name, 'success', p.id)
      }
    }
    if (c.type === 'rotate') p.rot = (p.rot + 1) % 4
    if (c.type === 'cancel') {
      this.cancel(p)
      p.preview = null
    }
    if (c.type === 'dismantle') {
      let b = this.pieces.find(
        (b) => b.id === c.id && b.owner === p.id && dist(b, p) < 3,
      )
      if (b)
        this.startAction(p, {
          id: b.id,
          verb: 'dismantle',
          text: 'Dismantle',
          time: 1,
        })
    }
  }
  sight(a, b) {
    let d = dist(a, b)
    for (let i = 0.45; i < d - 0.25; i += 0.55) {
      const p = {
        x: a.x + ((b.x - a.x) * i) / d,
        z: a.z + ((b.z - a.z) * i) / d,
      }
      if (
        bounds.some((r) => distanceToRect(p, r) < 0.025) ||
        this.pieces.some(
          (r) => r.kind !== 'track' && distanceToRect(p, buildRect(r)) < 0.03,
        )
      )
        return false
    }
    return true
  }
  hit(p, amount, source, shove = false) {
    if (!p.alive || p.shield > this.t) return
    let front = source && Math.abs(turn(p.yaw, facing(p, source))) < 1.2
    if (
      p.brace &&
      front &&
      (shove || (source?.activeGear && source.gear === 'bat'))
    )
      amount *= 0.5
    p.hp = Math.max(0, p.hp - amount)
    p.lastHit = this.t
    if (source) p.impactAt.hit = this.t
    this.cancel(p)
    if (shove && source && !(p.brace && front)) {
      if (!front) this.release(p, true)
      const a = facing(source, p)
      this.move(p, Math.sin(a) * 0.7, -Math.cos(a) * 0.7)
    }
    if (p.hp <= 0) {
      this.release(p)
      p.preview = null
      p.alive = false
      p.eliminatedAt = this.t
      p.tote.forEach((k) => this.addLoose(p, k))
      p.tote = []
      if (p.gear) this.addLoose(p, p.gear, true, p.ammo)
      p.gear = null
      if (source) source.knockouts++
      p.cause = source
        ? 'Tagged out by ' + source.name
        : 'Caught in a closed area'
      this.emit(p.name + ' lost composure', 'ko')
      if (this.mode === 'last') {
        p.out = true
        const c = this.cart(p)
        if (c) c.owner = -1
        for (const b of this.pieces.filter(
          (b) => b.owner === p.id && b.kind === 'tent',
        )) {
          b.items.forEach((k) => this.addLoose(b, k))
          b.items = []
        }
      } else p.respawn = this.t + 5
    }
  }
  attack(p) {
    if (
      !p.alive ||
      p.held >= 0 ||
      p.car >= 0 ||
      p.cool > this.t ||
      p.reload > this.t ||
      p.preview
    )
      return
    const gear = p.activeGear ? p.gear : null
    const swing = gear
      ? 0
      : p.brace
        ? 3
        : this.t < p.comboUntil
          ? p.swing + 1
          : 1
    const range = gear === 'blaster' ? 17 : gear === 'balls' ? 11 : 2.15,
      damage =
        gear === 'bat'
          ? 25
          : gear === 'blaster'
            ? 10
            : gear === 'balls'
              ? 20
              : [0, 6, 8, 12][swing]
    if (gear === 'blaster' && !p.ammo) {
      this.command(p, { type: 'reload' })
      return
    }
    p.cool =
      this.t +
      (gear === 'blaster'
        ? 0.24
        : gear === 'balls'
          ? 0.65
          : gear === 'bat'
            ? 0.77
            : swing === 3
              ? 0.9
              : 0.34)
    p.swing = swing
    p.comboUntil = 0
    p.attackAt = this.t
    p.shield = 0
    this.cancel(p)
    let targets = this.players
      .filter(
        (q) =>
          q !== p &&
          q.alive &&
          dist(p, q) < range &&
          Math.abs(turn(p.yaw, facing(p, q))) <
            (range > 3 ? 0.12 + 0.35 / Math.max(1, dist(p, q)) : 0.95) &&
          this.sight(p, q),
      )
      .sort((a, b) => dist(p, a) - dist(p, b))
    let t = targets[0],
      end = t || ahead(p, range),
      piece = this.pieces
        .filter(
          (b) =>
            dist(p, b) < Math.min(range, dist(p, end) + 1) &&
            Math.abs(turn(p.yaw, facing(p, b))) <
              Math.atan2(1.4, Math.max(0.4, dist(p, b))),
        )
        .sort((a, b) => dist(a, p) - dist(b, p))[0]
    if (piece) {
      piece.hp -= damage
      end = piece
      if (piece.hp <= 0) this.breakPiece(piece)
    } else if (t && t.shield <= this.t) {
      this.hit(t, damage, p, swing === 3 || gear === 'balls')
      if (swing) p.impactAt.punch = this.t
      if (swing === 1 || swing === 2) p.comboUntil = this.t + 0.84
    }
    if (gear === 'blaster' || gear === 'balls') {
      this.effects.push({
        id: this.nextId++,
        x: p.x,
        z: p.z,
        tx: end.x,
        tz: end.z,
        t: this.t,
        kind: gear,
      })
      p.ammo--
      if (!p.ammo && gear === 'balls') p.gear = null
    }
  }
  move(p, dx, dz) {
    const driving = p.held >= 0 || p.car >= 0,
      rad = driving ? 0.64 : 0.39
    const valid = (x, z) => {
      const pos = { x, z }
      if (
        !clearAt(pos, [], rad) ||
        (this.closed.includes(zone(x, z)) &&
          !this.closed.includes(zone(p.x, p.z)))
      )
        return false
      const ramp = this.pieces.some(
        (b) => b.kind === 'track' && distanceToRect(pos, buildRect(b)) < 0.3,
      )
      if (
        driving &&
        !ramp &&
        p.height < 0.4 &&
        bridges.some((b) => distanceToRect(pos, b) < rad)
      )
        return false
      return !this.pieces.some(
        (b) =>
          b.kind !== 'track' &&
          distanceToRect(pos, buildRect(b)) < rad &&
          !(
            b.kind === 'bricks' &&
            (ramp || p.height > 0.6 || (!driving && p.dashUntil > this.t))
          ),
      )
    }
    if (valid(p.x + dx, p.z)) p.x += dx
    if (valid(p.x, p.z + dz)) p.z += dz
    const platform = bridges.find((b) => distanceToRect(p, b) < 0.01),
      ramp = this.pieces.find(
        (b) => b.kind === 'track' && distanceToRect(p, buildRect(b)) < 0.01,
      ),
      wall = this.pieces.find(
        (b) => b.kind === 'bricks' && distanceToRect(p, buildRect(b)) < 0.1,
      )
    p.height =
      platform?.h ||
      (ramp
        ? clamp(
            0.48 +
              (ramp.rot % 2 ? p.x - ramp.x : p.z - ramp.z) *
                (ramp.rot < 2 ? 0.3 : -0.3),
            0,
            0.98,
          )
        : wall?.hp
          ? 1.0
          : 0)
  }
  movePlayer(p, dt) {
    let i = p.input
    const driving = p.held >= 0 || p.car >= 0
    const cap = driving ? bulk(this.carts[p.held]?.items || []) / 16 : 0
    p.yaw += clamp(
      turn(p.yaw, i.yaw ?? p.yaw),
      -(driving ? 3.9 - cap : 18) * dt,
      (driving ? 3.9 - cap : 18) * dt,
    )
    let xx = driving && !p.bot ? 0 : i.x || 0,
      zz = i.z || 0,
      n = Math.hypot(xx, zz)
    if (n > 1) {
      xx /= n
      zz /= n
      n = 1
    }
    p.brace = !driving && i.brace
    p.walk = n > 0.06
    let speed =
      (driving ? (p.car >= 0 ? 7.4 : 4.4) : 4) *
      (i.dash ? 1.65 : 1) *
      (p.brace ? 0.48 : 1)
    if (p.dashUntil > this.t) {
      zz = 1
      xx = 0
      speed = 13
      n = 1
    }
    let wanted = speed * n
    p.speed += clamp(
      wanted - p.speed,
      -dt * (driving ? 10 - cap * 3 : 55),
      dt * (driving ? 7 : 55),
    )
    let s = Math.sin(p.yaw),
      co = Math.cos(p.yaw)
    if (!n && driving && p.speed > 0.15) zz = 1
    if (n) {
      xx /= n
      zz /= n
    }
    const old = { x: p.x, z: p.z }
    this.move(
      p,
      (s * zz + co * xx) * p.speed * dt,
      (-co * zz + s * xx) * p.speed * dt,
    )
    if (driving) {
      const c = p.held >= 0 ? this.carts[p.held] : this.cars[p.car],
        q = p.car >= 0 ? p : ahead(p, 1.03)
      if (
        p.held >= 0 &&
        !clearAt(
          q,
          p.height > 0.25
            ? this.pieces.filter((b) => b.kind !== 'bricks')
            : this.pieces,
          0.32,
        )
      ) {
        p.x = old.x
        p.z = old.z
        p.speed = 0
      } else {
        c.x = q.x
        c.z = q.z
        c.yaw = p.yaw
      }
      const forwardTravel = (p.x - old.x) * s - (p.z - old.z) * co
      if (forwardTravel > 5.5 * dt && this.t >= (p.ramUntil || 0)) {
        let impact = false
        let spilled = 0
        const inFront = (target) =>
          (target.x - old.x) * s - (target.z - old.z) * co > 0.15
        for (const other of this.carts) {
          if (
            other.driver === p.id ||
            !other.items.length ||
            !inFront(other) ||
            dist(c, other) > 1.4 ||
            other.spill > this.t ||
            Math.abs(Math.sin(p.yaw - other.yaw)) < 0.55
          )
            continue
          other.spill = this.t + 3
          if (other.driver >= 0) {
            const driver = this.players[other.driver]
            driver.impactAt.hit = this.t
            this.release(driver, true)
          }
          other.items.sort((a, b) => items[b].bulk - items[a].bulk)
          for (const k of other.items.splice(0, 2)) {
            this.addLoose(other, k)
            spilled++
          }
          impact = true
        }
        for (const target of this.players) {
          if (
            target === p ||
            !target.alive ||
            target.shield > this.t ||
            !inFront(target) ||
            dist(c, target) >= 1.25 ||
            (target.impact || 0) > this.t
          )
            continue
          this.hit(target, Math.min(24, Math.round(p.speed * 2.6)), p, true)
          target.impact = this.t + 2
          impact = true
        }
        if (impact) {
          p.rams++
          p.impactAt.ram = this.t
          p.speed *= 0.45
          p.ramUntil = this.t + 1.3
          p.shield = 0
          this.emit(
            spilled ? 'Cart spill · ' + spilled + ' boxes loose!' : 'Cart ram!',
            'ram',
            p.id,
          )
          if (spilled && this.t >= this.nextHostCall) {
            this.emit(
              'Cleanup on camera three! ' +
                p.name +
                ' just sent the prizes flying.',
              'pa',
            )
            this.nextHostCall = this.t + 18
          }
        }
      }
    }
  }
  brain(p) {
    const rival = this.players
      .filter((q) => q !== p && q.alive && q.shield <= this.t)
      .sort((a, b) => dist(p, a) - dist(p, b))[0]
    const c = this.cart(p),
      dest = p.held >= 0 ? this.carts[p.held].items : p.tote
    const usable = this.storage(p).find((s) =>
      s.list.some((k) => items[k].gear),
    )
    if (
      !p.gear &&
      usable &&
      !p.action &&
      (this.mode === 'last' || p.id % 3 === 0)
    ) {
      this.command(p, {
        type: 'select',
        kind: usable.list.find((k) => items[k].gear),
        source: usable.name,
      })
    }
    if (!p.gear && !p.action && this.mode === 'last') {
      const demo = this.loose
        .filter((l) => l.gear && dist(p, l) < 5 && this.sight(p, l))
        .sort((a, b) => dist(p, a) - dist(p, b))[0]
      if (
        demo &&
        !this.closed.includes(zone(demo.x, demo.z)) &&
        !this.closed.includes(zone(p.x, p.z))
      ) {
        if (p.held >= 0 && dist(p, demo) < 2.3) this.release(p)
        p.goal = { x: demo.x, z: demo.z, pickup: demo.id }
        return
      }
    }
    const threat =
      (this.mode === 'last' && this.t > 10) ||
      (p.tote.length >= 3 && p.gear) ||
      this.t - p.lastHit < 3
    if (
      this.closed.includes(zone(p.x, p.z)) ||
      (this.mode === 'last' && this.t > 440)
    ) {
      p.goal = { x: 5 * Math.sin(p.id), z: 5 * Math.cos(p.id) }
      if (this.t > 535) p.goal = { x: 0, z: 3 }
    } else if (
      rival &&
      threat &&
      (dist(p, rival) < 12 || (this.mode === 'last' && this.t > 180))
    ) {
      p.goal = { x: rival.x, z: rival.z, enemy: rival.id }
      if (p.held >= 0 && p.gear && dist(p, rival) < 9) this.release(p)
    } else if (
      p.held < 0 &&
      rival?.held >= 0 &&
      this.mode === 'toy' &&
      dist(p, rival) < 2 &&
      this.t > 12
    ) {
      p.goal = { x: rival.x, z: rival.z, enemy: rival.id }
    } else {
      const steal = this.carts
        .filter(
          (z) =>
            z.owner !== p.id &&
            z.driver < 0 &&
            z.items.length > (c?.items.length || 0) + 1 &&
            dist(p, z) < 12,
        )
        .sort((a, b) => dist(p, a) - dist(p, b))[0]
      if (steal) {
        if (p.held >= 0) this.release(p)
        p.goal = { x: steal.x, z: steal.z, cart: steal.id }
      } else if (
        p.held < 0 &&
        c &&
        c.driver < 0 &&
        (bulk(p.tote) > 2 || p.id % 3 !== 0) &&
        !p.action
      )
        p.goal = { x: c.x, z: c.z, cart: c.id }
      else {
        const k = this.storage(p).find((s) =>
          s.list.some((k) => items[k].build),
        )
        if (
          k &&
          this.pieces.filter((b) => b.owner === p.id).length < 2 &&
          bulk(dest) >= 12 &&
          p.id % 3 === 2 &&
          !p.preview
        ) {
          this.command(p, {
            type: 'select',
            kind: k.list.find((k) => items[k].build),
            source: k.name,
          })
        }
        const pick = shelves
          .filter(
            (s) =>
              this.stock[s.id].length &&
              !this.closed.includes(s.dept) &&
              items[this.stock[s.id][0]].bulk + bulk(dest) <=
                (p.held >= 0 ? 16 : 4),
          )
          .sort((a, b) => distanceToRect(p, a) - distanceToRect(p, b))[0]
        p.goal = pick
          ? {
              x: pick.x + (p.x < pick.x ? -1 : 1) * (pick.w / 2 + 1.4),
              z: clamp(p.z, pick.z - pick.l / 2, pick.z + pick.l / 2),
              shelf: pick.id,
            }
          : rival
            ? { x: rival.x, z: rival.z, enemy: rival.id }
            : { x: 0, z: 5 }
      }
    }
  }
  path(p, goal) {
    const step = 1.6,
      N = 40
    const cell = (v) => clamp(Math.round((v + 31.2) / step), 0, N - 1),
      key = (x, z) => z * N + x,
      world = (i) => ({
        x: (i % N) * step - 31.2,
        z: Math.floor(i / N) * step - 31.2,
      })
    let start = key(cell(p.x), cell(p.z)),
      target = key(cell(goal.x), cell(goal.z)),
      queue = [start],
      prev = new Map([[start, -1]]),
      best = start,
      bd = Infinity
    for (let i = 0; i < queue.length && i < 1600; i++) {
      let at = queue[i],
        pt = world(at),
        d = dist(pt, goal)
      if (d < bd) {
        best = at
        bd = d
      }
      if (at === target || d < 1.35) break
      for (let [ax, az] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ]) {
        let x = (at % N) + ax,
          z = Math.floor(at / N) + az
        if (x < 0 || z < 0 || x >= N || z >= N) continue
        let ni = key(x, z)
        if (prev.has(ni)) continue
        let v = world(ni)
        if (
          !clearAt(v, this.pieces, 0.8) ||
          (this.closed.includes(zone(v.x, v.z)) &&
            !this.closed.includes(zone(p.x, p.z)))
        )
          continue
        prev.set(ni, at)
        queue.push(ni)
      }
    }
    let list = []
    while (best !== start && best != -1) {
      list.unshift(world(best))
      best = prev.get(best) ?? -1
    }
    return list
  }
  ai(p, dt) {
    if (p.brainAt < this.t) {
      this.brain(p)
      p.brainAt = this.t + 0.8 + Math.random() * 0.55
    }
    let g = p.goal
    if (!g) {
      p.input = {}
      return
    }
    if (p.preview) {
      if (this.placement(p).ok) {
        this.startAction(p, this.target(p))
        p.input = { yaw: p.yaw }
        return
      }
      p.preview = null
    }
    if (p.action) {
      p.input = { yaw: p.yaw, interact: true }
      return
    }
    let tar = this.target(p)
    if (
      tar &&
      !tar.blocked &&
      ((g.shelf === tar.id && tar.verb === 'grab') ||
        (g.pickup === tar.id && tar.verb === 'pickup') ||
        (g.cart === tar.id &&
          ['retag', 'grip', 'load', 'snatch'].includes(tar.verb))) &&
      this.t > (p.nextGrab || 0)
    ) {
      this.startAction(p, tar)
      p.input = { yaw: p.yaw, interact: true }
      return
    }
    const foe = g.enemy != null ? this.players[g.enemy] : null,
      engage =
        foe &&
        dist(p, foe) < (p.gear === 'blaster' ? 11 : 1.75) &&
        this.sight(p, foe)
    if (
      foe &&
      p.held >= 0 &&
      !p.gear &&
      dist(p, foe) < 11 &&
      dist(p, foe) > (p.speed > 5.5 ? 0.6 : 2.5) &&
      this.sight(p, foe) &&
      !(p.ramUntil > this.t)
    ) {
      const yaw = facing(p, foe)
      const linedUp = Math.abs(turn(p.yaw, yaw)) < 0.6
      p.input = { yaw, z: linedUp ? 1 : 0, dash: linedUp }
      return
    }
    if (engage) {
      if (p.held >= 0) this.release(p)
      p.input = { yaw: facing(p, foe), attack: true }
      return
    }
    if (p.pathAt < this.t) {
      p.route = this.path(p, g)
      p.pathAt = this.t + 1.6 + Math.random() * 0.6
    }
    while (p.route.length && dist(p, p.route[0]) < 0.65) p.route.shift()
    let node = p.route[0] || g
    let yaw = facing(p, node)
    p.input = {
      yaw,
      z: dist(p, node) > 0.4 && Math.abs(turn(p.yaw, yaw)) < 0.85 ? 1 : 0,
      dash: false,
    }
  }
  tick(dt) {
    if (this.finished) return
    dt = Math.min(dt, DT_LIMIT)
    const old = this.t
    this.t += dt
    if (!this.practice && this.mode === 'toy' && this.t >= this.duration) {
      this.t = this.duration
      this.finish()
      return
    }
    if (this.mode === 'toy') {
      for (let frac of [0.4, 0.7]) {
        const at = this.duration * frac
        if (old < at - 15 && this.t >= at - 15)
          this.emit('Demo Court restock in 15 seconds', 'pa')
        if (old < at && this.t >= at) {
          this.stock[this.stock.length - 1].push(...Array(12).fill('surprise'))
          this.emit('Restock! 12 boxes in Demo Court', 'pa')
        }
      }
      if (old < this.duration - 60 && this.t >= this.duration - 60)
        this.emit(
          'Final minute · Leading haul ' +
            Math.max(...this.players.map((p) => this.score(p))),
          'pa',
        )
    } else
      for (const [at, a, b] of closures) {
        if (old < at - 30 && this.t >= at - 30)
          this.emit(
            departments[a].name +
              ' and ' +
              departments[b].name +
              ' close in 30s',
            'pa',
          )
        if (old < at && this.t >= at) {
          this.closed.push(a, b)
          for (const q of [...this.pieces])
            if (this.closed.includes(zone(q.x, q.z))) this.breakPiece(q)
          this.emit('Closing time · Head toward Demo Court', 'pa')
        }
      }
    for (const p of this.players) {
      if (!p.alive) {
        if (!p.out && this.t >= p.respawn) {
          let pool = Array.from({ length: 16 }, (_, id) => spawnPoint(id))
          let nearest = (a) =>
            Math.min(
              ...this.players.filter((q) => q.alive).map((q) => dist(a, q)),
            )
          pool.sort((a, b) => nearest(b) - nearest(a))
          Object.assign(p, pool[0], {
            alive: true,
            hp: 100,
            shield: this.t + 3,
            yaw: facing(pool[0], { x: 0, z: 0 }),
            input: {},
            cmds: [],
            action: null,
            preview: null,
            reload: 0,
            dashUntil: 0,
          })
          this.emit('Back on the floor', 'success', p.id)
        }
        continue
      }
      if (p.bot && !this.practice) this.ai(p, dt)
      for (const c of p.cmds) this.command(p, c)
      p.cmds = []
      if (p.reload && p.reload <= this.t) {
        p.ammo = 6
        p.reload = 0
      }
      this.movePlayer(p, dt)
      if (p.input.attack) this.attack(p)
      const hazard =
        this.mode === 'last' &&
        (this.closed.includes(zone(p.x, p.z)) ||
          (this.t >= 540 &&
            Math.hypot(p.x, p.z) > Math.max(0, 9 * (1 - (this.t - 540) / 60))))
      if (hazard) this.hit(p, 10 * dt, null)
      else if (this.t - p.lastHit > 8 && p.hp < 60)
        p.hp = Math.min(60, p.hp + dt * 5)
    }
    for (const p of this.players) {
      if (!p.alive) continue
      let a = p.action
      if (a) {
        const needsHold = [
          'retag',
          'snatch',
          'build',
          'load',
          'stash',
          'raid',
          'rack',
          'dismantle',
        ].includes(a.verb)
        if (
          dist(p, a) > 0.48 ||
          Math.abs(turn(a.yaw, p.yaw)) > 0.95 ||
          (needsHold && !p.input.interact && a.verb !== 'dismantle')
        )
          this.cancel(p)
        else if (this.t - a.start >= a.time) {
          this.complete(p, a)
          this.cancel(p)
        }
      } else if (p.input.interact && this.t >= (p.nextGrab || 0))
        this.startAction(p, this.target(p))
      p.score = this.score(p)
    }
    for (const c of this.carts)
      if (c.driver < 0 && Math.abs(c.speed) > 0.02) {
        const q = ahead(c, c.speed * dt)
        if (clearAt(q, this.pieces, 0.55)) {
          c.x = q.x
          c.z = q.z
        }
        c.speed *= Math.exp(-4 * dt)
      }
    this.effects = this.effects.filter((e) => this.t - e.t < 0.35)
    if (this.practice) this.practiceStep()
    if (this.mode === 'last' && this.players.filter((p) => p.alive).length <= 1)
      this.finish()
  }
  practiceStep() {
    const p = this.players[0],
      r = this.players[1],
      c = this.carts[0]
    if (this.drill === 0 && this.stock[11].length <= 1) {
      this.drill = 1
      this.emit('Two games collected. Take the brick tub.', 'success', 0)
    }
    if (this.drill === 1 && this.stock[11].length === 0) {
      this.drill = 2
      this.emit('Open inventory and choose Build Half wall.', 'pa', 0)
    }
    if (this.drill === 2 && this.pieces.some((b) => b.owner === 0)) {
      this.drill = 3
      this.release(p)
      this.takeHandle(r, c)
      r.x = -9.2
      r.z = 17.1
      r.yaw = 0.6
      Object.assign(c, ahead(r, 1.05), { yaw: r.yaw })
      this.release(r)
      r.x += 2.7
      r.z -= 1.5
      this.emit('Cart taken! Hold Retag at its free handle.', 'theft', 0)
    }
    if (this.drill === 3 && c.owner === 0) {
      this.drill = 4
      this.emit('Closing drill. Follow the stripe to the rocket.', 'pa', 0)
    }
    if (this.drill === 4 && Math.hypot(p.x, p.z) < 8) {
      this.drill = 5
      this.finished = true
      this.winners = [0]
    }
  }
  finish() {
    this.finished = true
    const eligible = this.players.filter((p) => !p.departed)
    for (let p of eligible) p.score = this.score(p)
    const top =
      this.mode === 'toy'
        ? Math.max(...eligible.map((p) => p.score))
        : Math.max(
            ...eligible.map((p) => (p.alive ? Infinity : p.eliminatedAt)),
          )
    this.winners = eligible
      .filter(
        (p) =>
          (this.mode === 'toy'
            ? p.score
            : p.alive
              ? Infinity
              : p.eliminatedAt) === top,
      )
      .map((p) => p.id)
  }
  disconnect(p) {
    this.release(p)
    p.input = {}
    p.cmds = []
  }
  abandon(p) {
    this.disconnect(p)
    p.out = true
    p.alive = false
    p.departed = true
    p.eliminatedAt = this.t
    let c = this.cart(p)
    if (c) c.owner = -1
    p.tote.forEach((k) => this.addLoose(p, k))
    p.tote = []
    if (p.gear) this.addLoose(p, p.gear, true, p.ammo)
    for (const b of [...this.pieces]) if (b.owner === p.id) this.breakPiece(b)
  }
  snapshot(id) {
    const me = this.players[id],
      target = me?.alive ? this.target(me) : null
    return {
      t: this.t,
      duration: this.duration,
      mode: this.mode,
      practice: this.practice,
      drill: this.drill,
      finished: this.finished,
      winners: this.winners,
      closed: this.closed,
      stock: this.stock.map((a) => ({ n: a.length, k: a[0] })),
      carts: this.carts,
      pieces: this.pieces,
      cars: this.cars,
      loose: this.loose,
      effects: this.effects,
      events: this.events.filter((e) => e.to < 0 || e.to === id).slice(-8),
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        x: p.x,
        z: p.z,
        height: p.height,
        yaw: p.yaw,
        hp: Math.ceil(p.hp),
        alive: p.alive,
        out: p.out,
        held: p.held,
        car: p.car,
        gear: p.activeGear ? p.gear : null,
        coat: p.coat,
        outfit: p.outfit,
        score: this.score(p),
        walk: p.walk,
        attackAt: p.attackAt,
        swing: p.swing,
        lastHit: p.lastHit,
        shield: p.shield,
        bot: p.bot,
        eliminatedAt: p.eliminatedAt,
        departed: !!p.departed,
      })),
      me: {
        id,
        tote: me.tote,
        gear: me.gear,
        activeGear: me.activeGear,
        ammo: me.ammo,
        reload: me.reload || 0,
        action: me.action,
        preview: me.preview ? this.placement(me) : null,
        respawn: me.respawn,
        target,
        knockouts: me.knockouts,
        rams: me.rams,
        cause: me.cause,
        storage: this.storage(me).map((s) => ({ name: s.name, items: s.list })),
        lastHit: me.lastHit,
        impactAt: { ...me.impactAt },
      },
    }
  }
}
