export const HALF = 32.4
export const departments = [
  ['Games & Gadgets', 'GAMEPAD', '#357ac7'],
  ['Plush Parade', 'BEAR', '#b877b8'],
  ['Wheels & Rides', 'CAR', '#dbab35'],
  ['Building Yard', 'BRICKS', '#cc8c3c'],
  ['Demo Court', 'ROCKET', '#d36444'],
  ['Sports & Foam', 'BALL', '#489da2'],
  ['Dolls & Dress-Up', 'HOUSE', '#c98694'],
  ['Checkouts', 'BASKET', '#567cae'],
  ['Party & Play', 'STAR', '#7c9a62'],
].map(([name, symbol, color], i) => ({
  id: i,
  name,
  symbol,
  color,
  x: ((i % 3) - 1) * 21.6,
  z: (Math.floor(i / 3) - 1) * 21.6,
}))
export const zone = (x, z) =>
  Math.max(0, Math.min(2, Math.floor((x + 32.4) / 21.6))) +
  3 * Math.max(0, Math.min(2, Math.floor((z + 32.4) / 21.6)))
export const items = {
  game: {
    name: 'Arcade game',
    bulk: 1,
    color: '#3376c4',
    art: 'GAME ZONE',
    symbol: '🎮',
  },
  surprise: {
    name: 'Surprise box',
    bulk: 1,
    color: '#ac689e',
    art: 'MYSTERY!',
    symbol: '⭐',
  },
  bricks: {
    name: 'Brick tub',
    bulk: 2,
    color: '#df9b2c',
    art: 'BRICK CITY',
    symbol: '🧱',
    build: 'Half wall',
    time: 2,
    hp: 60,
  },
  track: {
    name: 'Track kit',
    bulk: 2,
    color: '#318d9c',
    art: 'TURBO TRACK',
    symbol: '🏎️',
    build: 'Ramp',
    time: 2,
    hp: 50,
  },
  house: {
    name: 'Playhouse kit',
    bulk: 4,
    color: '#ba6c87',
    art: 'DREAM HOME',
    symbol: '🏠',
    build: 'Tall screen',
    time: 3,
    hp: 100,
  },
  tent: {
    name: 'Pop-up tent kit',
    bulk: 2,
    color: '#648f72',
    art: 'CAMP CLUB',
    symbol: '⛺',
    build: 'Display bin',
    time: 3,
    hp: 60,
  },
  plush: {
    name: 'Plush bear',
    bulk: 2,
    color: '#c49458',
    art: 'HUG BEAR',
    symbol: '🧸',
  },
  blaster: {
    name: 'Foam blaster',
    bulk: 2,
    color: '#317eb3',
    art: 'DART DASH',
    symbol: '💥',
    gear: true,
  },
  bat: {
    name: 'Foam bat',
    bulk: 2,
    color: '#de7b37',
    art: 'HOME RUN',
    symbol: '⚾',
    gear: true,
  },
  balls: {
    name: 'Dodgeball pack',
    bulk: 2,
    color: '#9e5d83',
    art: 'BOUNCE!',
    symbol: '🏀',
    gear: true,
  },
}
export const bulk = (arr) => arr.reduce((n, k) => n + (items[k]?.bulk || 0), 0)
const spec = [
  ['game', 'blaster'],
  ['plush', 'surprise'],
  ['track', 'game'],
  ['bricks', 'house'],
  [],
  ['bat', 'balls'],
  ['house', 'plush'],
  ['surprise', 'game'],
  ['tent', 'balls'],
]
export const shelves = []
for (const d of departments) {
  if (d.id === 4) continue
  for (let side of [-1, 1]) {
    const x = d.x + side * 5.9,
      z = d.z + (d.id === 7 ? 1.5 : 0)
    shelves.push({
      id: shelves.length,
      x,
      z,
      w: d.id === 7 ? 1.8 : 1.5,
      l: d.id === 7 ? 5.4 : 9.4,
      h: d.id === 7 ? 1.1 : 2.75,
      dept: d.id,
      stock: [
        'game',
        'game',
        'blaster',
        'bricks',
        'surprise',
        'game',
        ...Array.from({ length: 10 }, (_, i) => spec[d.id][i % 2]),
      ],
    })
  }
}
export const courtShelf = {
  id: shelves.length,
  x: 0,
  z: 0,
  w: 4.6,
  l: 4.6,
  h: 1.1,
  dept: 4,
  stock: [
    'track',
    'blaster',
    'surprise',
    'tent',
    'balls',
    'game',
    'bat',
    'game',
  ],
}
shelves.push(courtShelf)
export const columns = [
  [-10.8, -10.8],
  [10.8, -10.8],
  [-10.8, 10.8],
  [10.8, 10.8],
  [-10.8, -32],
  [10.8, -32],
  [-32, -10.8],
  [32, -10.8],
  [-32, 10.8],
  [32, 10.8],
  [-10.8, 32],
  [10.8, 32],
].map(([x, z]) => ({ x, z, w: 0.85, l: 0.85 }))
export const bridges = [
  { x: -21.6, z: -21.6, w: 3.2, l: 4.5, h: 0.72 },
  { x: -21.6, z: 0, w: 3.2, l: 4.5, h: 0.72 },
]
export const wallRacks = []
for (const side of [-1, 1])
  for (const axis of ['x', 'z'])
    for (const center of [-21.6, 0, 21.6])
      for (const offset of [-6.6, 6.6]) {
        const along = center + offset
        wallRacks.push({
          x: axis === 'x' ? along : side * 31.95,
          z: axis === 'x' ? side * 31.95 : along,
          w: axis === 'x' ? 7.1 : 1.05,
          l: axis === 'x' ? 1.05 : 7.1,
          h: 2.83,
          yaw:
            axis === 'x'
              ? side === 1
                ? Math.PI
                : 0
              : side === 1
                ? -Math.PI / 2
                : Math.PI / 2,
        })
      }
export const bounds = [
  ...shelves,
  ...columns,
  ...wallRacks,
  { x: 2.7, z: -22.2, w: 2.7, l: 2.15, h: 2.65 },
]
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const distanceToRect = (p, r) =>
  Math.hypot(
    Math.max(0, Math.abs(p.x - r.x) - r.w / 2),
    Math.max(0, Math.abs(p.z - r.z) - r.l / 2),
  )
export const facing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
export function buildRect(b) {
  const w = b.kind === 'tent' ? 2.4 : 3,
    l = b.kind === 'track' ? 3 : b.kind === 'tent' ? 2 : 0.75
  return { ...b, w: b.rot % 2 ? l : w, l: b.rot % 2 ? w : l }
}
export function spawnPoint(id) {
  if (id === 0) return { x: -13.2, z: 19.2 }
  const corner = [6, 2, 0, 8][Math.floor(id / 4)],
    d = departments[corner]
  return {
    x: d.x + (id % 2 ? -1 : 1) * 3.8,
    z: d.z + (id % 4 < 2 ? -1 : 1) * Math.sign(d.z) * 5.45,
  }
}
export function clearAt(p, pieces = [], radius = 0.45) {
  return (
    Math.abs(p.x) < HALF - radius &&
    Math.abs(p.z) < HALF - radius &&
    !bounds.some((r) => distanceToRect(p, r) < radius) &&
    !pieces.some(
      (b) => b.kind !== 'track' && distanceToRect(p, buildRect(b)) < radius,
    )
  )
}
export const palette = [
  '#258d9c',
  '#d47b45',
  '#939452',
  '#a47ca9',
  '#be5962',
  '#457db9',
]
export const names = [
  'Player 01',
  'Ziggy',
  'Nova',
  'Jules',
  'Remy',
  'Skipper',
  'Scout',
  'Frankie',
  'Pip',
  'Riley',
  'Blitz',
  'Taz',
  'Sunny',
  'Echo',
  'Kit',
  'Dex',
]
export const closures = [
  [180, 0, 1],
  [270, 2, 5],
  [360, 8, 7],
  [450, 6, 3],
]
