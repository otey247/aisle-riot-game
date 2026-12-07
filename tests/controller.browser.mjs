import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || undefined,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--use-angle=swiftshader',
  ],
})
const page = await browser.newPage({ viewport: { width: 1100, height: 660 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.addInitScript(() => {
  window.rumbleCalls = []
  window.pad = {
    id: 'Xbox Wireless Controller',
    index: 2,
    connected: true,
    mapping: 'standard',
    buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    axes: [0, 0, 0, 0],
    vibrationActuator: {
      effects: ['dual-rumble'],
      playEffect: async (type, effect) => {
        rumbleCalls.push({ type, ...effect })
      },
    },
  }
  Object.defineProperty(navigator, 'getGamepads', {
    value: () => [null, null, window.pad],
  })
})
async function frames(n = 2) {
  await page.evaluate(
    (n) =>
      new Promise((r) => {
        const tick = () => (--n ? requestAnimationFrame(tick) : r())
        requestAnimationFrame(tick)
      }),
    n,
  )
}
async function press(i) {
  await page.evaluate(
    (i) =>
      new Promise((resolve) => {
        pad.buttons[i].pressed = true
        requestAnimationFrame(() => {
          // The controller loop has sampled this press by this frame.
          pad.buttons[i].pressed = false
          requestAnimationFrame(resolve)
        })
      }),
    i,
  )
}
async function focus(selector) {
  for (let i = 0; i < 65; i++) {
    if (await page.evaluate((s) => document.activeElement.matches(s), selector))
      return
    await press(5)
  }
  throw Error('Could not reach ' + selector)
}
async function activate(selector) {
  await focus(selector)
  await press(0)
}
try {
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:3000')
  await page.waitForFunction(() => document.activeElement.id === 'start')
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await press(12)
  assert.ok(
    await page.evaluate(() => document.activeElement.matches('.modecard')),
  )
  await activate('[data-mode=last]')
  assert.equal(
    await page.locator('[data-mode=last]').getAttribute('aria-pressed'),
    'true',
  )
  await activate('#room-options')
  await activate('[data-kind=join]')
  await activate('#room-code')
  for (const c of 'A12FFE') {
    const index = '0123456789ABCDEF'.indexOf(c) + 1
    await activate('.pad-keys button:nth-child(' + index + ')')
  }
  await activate('.pad-keys button:last-child')
  assert.equal(await page.locator('#room-code').inputValue(), 'A12FFE')
  await press(1)
  assert.equal(
    await page.evaluate(() => document.activeElement.id),
    'room-options',
  )
  await activate('[data-settings]')
  await focus('input[data-range=volume]')
  const vol = Number(await page.locator('[data-range=volume]').inputValue())
  await press(15)
  assert.ok(
    Number(await page.locator('[data-range=volume]').inputValue()) > vol,
  )
  await press(1)
  await activate('[data-mode=toy]')
  await activate('#room-options')
  await activate('[data-kind=private]')
  await focus('#minutes')
  await press(15)
  assert.equal(await page.locator('#minutes').inputValue(), '15')
  await activate('#apply-room')
  // Capture the live client so the test can deliver a final score without waiting 15 minutes.
  await page.evaluate(async () => {
    const { Game } = await import('/js/game.js')
    const start = Game.prototype.start
    Game.prototype.start = function (...args) {
      window.liveMatch = this
      return start.apply(this, args)
    }
  })
  await focus('#start')
  await page.evaluate(() => (pad.buttons[0].pressed = true))
  await page.waitForSelector('#hud .mode-hud', { timeout: 45000 })
  await frames(4)
  assert.equal(await page.evaluate(() => !!liveMatch.padMove?.interact), false)
  await page.evaluate(() => (pad.buttons[0].pressed = false))
  await frames()
  const badge = (action) =>
    page.locator('#ctrl-strip [data-control="' + action + '"]')
  assert.equal(await badge('interact').textContent(), 'A')
  assert.equal(await badge('release').textContent(), 'RB')
  assert.equal(await badge('dash').textContent(), 'LS click')
  await press(5)
  await badge('attack').waitFor()
  assert.equal(await badge('attack').textContent(), 'RT')
  assert.equal(await badge('brace').textContent(), 'LT')
  await page.evaluate(() => {
    pad.id = 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'
    pad.axes[2] = 0.6
  })
  await page.waitForFunction(
    () =>
      document.querySelector('#ctrl-strip [data-control=attack]')
        ?.textContent === 'R2',
  )
  await page.evaluate(() => {
    pad.axes[2] = 0
  })
  assert.equal(await badge('interact').textContent(), '✕')
  assert.equal(await badge('release').textContent(), 'R1')
  assert.equal(await page.locator('.gear-key').textContent(), 'L1')
  // Isolate a shelf interaction from the movement of the live AI contestants.
  const shelfPrompt = await page.evaluate(() => {
    const me = liveMatch.s.me
    const target = me.target,
      action = me.action
    me.target = { verb: 'grab', kind: 'game', text: 'Grab toy', time: 0.04 }
    me.action = null
    liveMatch.refresh()
    const shelf = document.querySelector('#action-tip kbd').textContent
    me.action = {
      verb: 'grab',
      text: 'Grabbing',
      start: liveMatch.s.t,
      time: 1,
    }
    liveMatch.refresh()
    const grabbing = document.querySelector('#action-tip kbd').textContent
    Object.assign(me, { target, action })
    liveMatch.refresh()
    return [shelf, grabbing]
  })
  assert.deepEqual(shelfPrompt, ['✕', '✕'])
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(() =>
    document.querySelector('#ctrl-strip').textContent.includes('WASD'),
  )
  await press(2)
  await badge('attack').waitFor()
  assert.equal(await badge('attack').textContent(), 'R2')
  await press(9)
  await page.waitForSelector('#resume-match')
  await activate('#open-settings')
  const strength = page.getByRole('slider', {
    name: 'Controller rumble strength',
  })
  assert.equal(await strength.inputValue(), '0.65')
  await focus('[data-range=rumbleStrength]')
  await press(14)
  const adjustedStrength = Number(await strength.inputValue())
  assert.ok(adjustedStrength > 0 && adjustedStrength < 0.65)
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('aisle-riot-profile')).rumbleStrength,
    ),
    adjustedStrength,
  )
  await press(1)
  await page.waitForSelector('#resume-match')
  await activate('#resume-match')
  const effects = await page.evaluate(async () => {
    const { prefs } = await import('/js/main.js')
    const { s } = liveMatch
    liveMatch.s = { ...s, me: { ...s.me, impactAt: {} } }
    rumbleCalls.length = 0
    const deliver = (impactAt) =>
      liveMatch.receive({ ...s, me: { ...s.me, impactAt } })
    deliver({ punch: s.t - 0.15 })
    deliver({ punch: s.t - 0.15 })
    deliver({ punch: s.t - 0.15, hit: s.t - 0.1 })
    deliver({ punch: s.t - 0.15, hit: s.t - 0.1, ram: s.t - 0.05 })
    const strengthBeforeMute = prefs.rumbleStrength
    prefs.rumbleStrength = 0
    deliver({ punch: s.t, hit: s.t, ram: s.t })
    prefs.rumbleStrength = strengthBeforeMute
    liveMatch.s = s
    return [...rumbleCalls]
  })
  assert.deepEqual(
    effects.map(({ type, duration }) => [type, duration]),
    [
      ['dual-rumble', 75],
      ['dual-rumble', 135],
      ['dual-rumble', 220],
    ],
  )
  assert.equal(effects[2].strongMagnitude, adjustedStrength)
  await press(4)
  await page.waitForSelector('#dialog[data-panel=inventory]')
  await press(1)
  await press(9)
  await press(1)
  const token = await page.evaluate(() => liveMatch.token)
  await page.evaluate(() =>
    liveMatch.receive({
      ...liveMatch.s,
      finished: true,
      winners: [liveMatch.me.id],
    }),
  )
  await page.waitForSelector('#rematch')
  await activate('#rematch')
  await page.waitForFunction((old) => liveMatch.token !== old, token, {
    timeout: 45000,
  })
  await page.waitForSelector('#hud .mode-hud')
  await press(9)
  await activate('#leave-match')
  await activate('#leave')
  await page.waitForSelector('#start')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'start')
  assert.deepEqual(errors, [])
  console.log(
    'Passed controller-only lobby, mode change, room code, private setup, slider, match launch, pause, inventory, rematch, held-button isolation, Xbox/PlayStation HUD prompts, keyboard switching, adjustable rumble and returning to the lobby.',
  )
} finally {
  await browser.close()
}
