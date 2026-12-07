import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../public/js/simulation.js'
import { bulk, shelves } from '../public/js/world.js'
const advance = (m, seconds) => {
  for (let t = 0; t < seconds - 0.00001; t += 0.05) m.tick(0.05)
}
function quiet(mode = 'toy') {
  const m = new Match(mode)
  for (const p of m.players) {
    p.bot = false
    p.input = { yaw: p.yaw }
  }
  return m
}
test('tote, tagged cart and bin count packages independently of bulk', () => {
  const m = quiet(),
    p = m.players[0]
  p.tote = ['game', 'house']
  m.cart(p).items = ['game', 'bricks']
  m.pieces.push({ kind: 'tent', owner: 0, items: ['plush'], x: 10, z: 10 })
  assert.equal(m.score(p), 5)
  assert.equal(bulk(m.cart(p).items), 3)
})
test('a sweep removes packages exactly once and respects remaining capacity', () => {
  const m = quiet(),
    p = m.players[0]
  m.cart(p).items = Array(15).fill('game')
  m.stock[11] = ['game', 'game']
  p.yaw = Math.atan2(shelves[11].x - p.x, p.z - shelves[11].z)
  m.input(0, { yaw: p.yaw, interact: true }, [{ type: 'interact' }])
  advance(m, 1.4)
  assert.equal(m.cart(p).items.length, 16)
  assert.deepEqual(m.stock[11], ['game'])
  assert.equal(m.target(p).blocked, true)
})
test('retag reserves the handle and transfers only the cart, preserving both totes', () => {
  const m = quiet(),
    owner = m.players[0],
    thief = m.players[1],
    other = m.players[2],
    c = m.cart(owner),
    old = m.cart(thief)
  ;[owner, thief, other].forEach((p) => m.release(p))
  Object.assign(c, { x: 6, z: 6, yaw: 0 })
  Object.assign(owner, { x: 4, z: 4 })
  Object.assign(thief, { x: 6, z: 6.9, yaw: 0, tote: ['game'] })
  Object.assign(other, { x: 6.1, z: 6.8 })
  owner.tote = ['plush']
  c.items = ['game', 'blaster']
  old.items = ['surprise']
  thief.input = { interact: true, yaw: 0 }
  m.startAction(thief, m.target(thief))
  m.startAction(other, m.target(other))
  assert.equal(m.reservations.get(c.id), 1)
  assert.equal(other.action, null)
  advance(m, 2.15)
  assert.equal(c.owner, 1)
  assert.equal(c.driver, 1)
  assert.equal(old.owner, -1)
  assert.deepEqual(old.items, ['surprise'])
  assert.equal(m.score(owner), 1)
  assert.equal(m.score(thief), 3)
})
test('the owner can reclaim a reserved handle and damage interrupts a retag', () => {
  const m = quiet(),
    p = m.players[0],
    t = m.players[1],
    c = m.cart(p)
  m.release(p)
  m.release(t)
  Object.assign(c, { x: 6, z: 7 })
  Object.assign(t, { x: 6, z: 7.6, yaw: 0 })
  m.startAction(t, m.target(t))
  m.hit(t, 10, p)
  assert.equal(t.action, null)
  assert.equal(m.reservations.has(c.id), false)
  m.startAction(t, m.target(t))
  m.takeHandle(p, c)
  t.input = { interact: true, yaw: 0 }
  advance(m, 2.15)
  assert.equal(c.owner, p.id)
})
test('unpacking consumes one sealed gadget only after the timer completes', () => {
  const m = quiet(),
    p = m.players[0]
  m.cart(p).items = ['blaster']
  m.command(p, { type: 'select', source: 'cart', kind: 'blaster' })
  assert.equal(p.held, -1)
  assert.equal(p.gear, null)
  advance(m, 1.1)
  assert.equal(p.gear, 'blaster')
  assert.equal(p.ammo, 6)
  assert.deepEqual(m.cart(p).items, [])
  assert.equal(m.score(p), 0)
})
test('a valid completed build consumes its kit, movement cancels without spending', () => {
  const m = quiet(),
    p = m.players[0]
  m.release(p)
  Object.assign(p, { x: 5, z: 8, yaw: 0, tote: ['bricks', 'bricks'] })
  p.input = { interact: true, yaw: 0 }
  m.command(p, { type: 'select', source: 'tote', kind: 'bricks' })
  assert.equal(m.placement(p).ok, true)
  m.startAction(p, m.target(p))
  p.x += 0.6
  p.input.interact = false
  advance(m, 0.1)
  assert.equal(p.action, null)
  assert.equal(p.tote.length, 2)
  p.input.interact = true
  advance(m, 2.2)
  assert.equal(m.pieces.length, 1)
  assert.equal(p.tote.length, 1)
  assert.equal(m.pieces[0].hp, 60)
})
test('bin destruction spills unowned stock and gadget swapping drops loose equipment', () => {
  const m = quiet(),
    p = m.players[0]
  let b = {
    id: 40,
    kind: 'tent',
    owner: 0,
    items: ['game', 'game'],
    x: p.x,
    z: p.z,
  }
  m.pieces.push(b)
  m.breakPiece(b)
  assert.equal(m.score(p), 0)
  assert.equal(m.loose.length, 2)
  p.gear = 'blaster'
  p.ammo = 3
  p.tote = ['bat']
  m.command(p, { type: 'select', kind: 'bat', source: 'tote' })
  advance(m, 1.1)
  assert.equal(p.gear, 'bat')
  assert.equal(m.loose.find((l) => l.gear).ammo, 3)
})
test('Toy Run resolves before in-flight actions at the buzzer and shares ties', () => {
  const m = quiet(),
    p = m.players[0]
  p.tote = ['game']
  m.players[1].tote = ['game']
  m.t = m.duration - 0.02
  m.startAction(p, m.target(p))
  m.tick(0.05)
  assert.equal(m.finished, true)
  assert.deepEqual(m.winners, [0, 1])
  assert.equal(m.cart(p).items.length, 0)
})
test('Toy Run knockout drops the tote and returns the player to a bay after five seconds', () => {
  const m = quiet(),
    p = m.players[0]
  p.tote = ['game']
  m.cart(p).items = ['track']
  m.hit(p, 100, m.players[1])
  assert.equal(p.alive, false)
  assert.equal(m.cart(p).owner, 0)
  assert.equal(m.score(p), 1)
  advance(m, 5.1)
  assert.equal(p.alive, true)
  assert.equal(p.hp, 100)
  assert.ok(p.shield > m.t)
})
test('survival closures remove cover, drain Composure and award the surviving shopper', () => {
  const m = quiet('last'),
    p = m.players[0]
  m.t = 179.97
  Object.assign(p, { x: -20, z: -20, held: -1 })
  m.pieces.push({
    id: 22,
    kind: 'bricks',
    x: -20,
    z: -18,
    items: [],
    owner: 0,
    rot: 0,
  })
  m.tick(0.05)
  assert.deepEqual(m.closed, [0, 1])
  assert.equal(m.pieces.length, 0)
  assert.ok(p.hp < 100)
  for (const q of m.players.slice(1)) m.hit(q, 200, p)
  m.tick(0.05)
  assert.equal(m.finished, true)
  assert.deepEqual(m.winners, [0])
})
test('a practice run completes collection, construction, theft and evacuation in order', () => {
  const m = new Match('toy', 10, true),
    p = m.players[0]
  m.addHuman('Test')
  p.input = { interact: true, yaw: p.yaw }
  advance(m, 1.4)
  assert.equal(m.drill, 2)
  assert.equal(m.cart(p).items.length, 3)
  p.input.interact = false
  m.command(p, { type: 'select', kind: 'bricks', source: 'cart' })
  p.yaw = 0
  p.input = { yaw: 0, interact: true }
  advance(m, 2.5)
  assert.equal(m.drill, 3)
  assert.equal(m.carts[0].owner, 1)
  const c = m.carts[0]
  Object.assign(p, { x: c.x, z: c.z + 0.8, yaw: 0 })
  advance(m, 2.25)
  assert.equal(m.drill, 4)
  Object.assign(p, { x: 5, z: 3 })
  m.tick(0.05)
  assert.equal(m.finished, true)
  assert.deepEqual(m.winners, [0])
})

test('outfit choices are visible to every shopper and old profiles get a costume', () => {
  const match = new Match('toy', 10)
  const outfits = new Set(match.snapshot(0).players.map((p) => p.outfit))
  assert.deepEqual([...outfits].sort(), ['dino', 'duck', 'robot', 'space'])
  const duck = match.addHuman('Pip', '#258d9c', 'duck')
  const box = match.addHuman('Tess', '#be5962', 'robot')
  assert.equal(match.snapshot(box).players[duck].outfit, 'duck')
  assert.equal(match.snapshot(duck).players[box].outfit, 'robot')
  const legacy = match.addHuman('Rae', '#939452')
  const invalid = match.addHuman('Lex', '#457db9', 'unlisted')
  assert.equal(match.snapshot(legacy).players[legacy].outfit, 'dino')
  assert.equal(match.snapshot(invalid).players[invalid].outfit, 'dino')
})
