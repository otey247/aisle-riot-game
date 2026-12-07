import { controllerLabels, startControllers } from './controller.js'
import { outfits, outfitFor } from './outfits.js'
import { icon, icons } from './icons.js'
import { departments, items, palette } from './world.js'
const $ = (s) => document.querySelector(s)
export const escapeHTML = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  )
const defaults = {
  name: 'Player 01',
  coat: palette[0],
  outfit: outfits[0].id,
  sound: true,
  volume: 0.55,
  music: 0,
  announcer: 0.4,
  voice: false,
  shake: false,
  sensitivity: 1,
  shoulder: 1,
  controllerStyle: 'auto',
  rumbleStrength: 0.65,
  text: 1,
  hold: false,
  flash: true,
  stats: { matches: 0, wins: 0, best: 0 },
  keys: {
    forward: 'KeyW',
    back: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    interact: 'KeyE',
    release: 'KeyF',
    dash: 'ShiftLeft',
    dodge: 'Space',
    inventory: 'KeyQ',
    rotate: 'KeyR',
    board: 'Tab',
    map: 'KeyM',
  },
}
let saved = {}
try {
  saved = JSON.parse(localStorage.getItem('aisle-riot-profile') || '{}')
} catch {}
export const prefs = {
  ...defaults,
  ...saved,
  keys: { ...defaults.keys, ...saved.keys },
  stats: { ...defaults.stats, ...saved.stats },
  outfit: outfitFor(saved.outfit).id,
}
export function save() {
  try {
    localStorage.setItem('aisle-riot-profile', JSON.stringify(prefs))
  } catch {}
}
let ctx = null,
  mode = 'toy',
  options = { type: 'quick', minutes: 10, code: '' },
  game = null,
  loading = false,
  previousFocus = null,
  timer
export function sound(type = 'click') {
  if (!prefs.sound) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    if (type === 'pickup') {
      const jingles = {
        dino: {
          wave: 'triangle',
          notes: [
            [570, 730],
            [760, 990],
          ],
        },
        duck: {
          wave: 'triangle',
          notes: [
            [590, 465],
            [660, 530],
          ],
        },
        robot: {
          wave: 'square',
          notes: [
            [510, 510],
            [765, 765],
          ],
        },
        space: {
          wave: 'sine',
          notes: [
            [620, 834],
            [910, 1200],
          ],
        },
      }
      const voice = jingles[outfitFor(prefs.outfit).id]
      voice.notes.forEach(([start, end], i) => {
        const tone = ctx.createOscillator(),
          gain = ctx.createGain(),
          at = ctx.currentTime + i * 0.076
        tone.type = voice.wave
        tone.frequency.setValueAtTime(start, at)
        tone.frequency.exponentialRampToValueAtTime(end, at + 0.066)
        gain.gain.setValueAtTime(0.0001, at)
        gain.gain.exponentialRampToValueAtTime(
          Math.max(
            0.00011,
            (voice.wave === 'square' ? 0.032 : 0.1) * prefs.volume,
          ),
          at + 0.008,
        )
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.091)
        tone.connect(gain)
        gain.connect(ctx.destination)
        tone.start(at)
        tone.stop(at + 0.094)
      })
      return
    }
    let o = ctx.createOscillator(),
      g = ctx.createGain()
    const f =
      {
        click: 390,
        success: 650,
        theft: 270,
        ko: 170,
        pa: 500,
        fire: 140,
        punch: 94,
        ram: 195,
        horn: 350,
        count: 880,
      }[type] || 380
    let t = ctx.currentTime
    o.type = ['horn', 'ram', 'punch'].includes(type) ? 'triangle' : 'sine'
    o.frequency.setValueAtTime(f, t)
    o.frequency.exponentialRampToValueAtTime(
      f *
        (type === 'success'
          ? 1.5
          : type === 'ram' || type === 'punch'
            ? 0.25
            : 0.72),
      t + 0.12,
    )
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, 0.15 * prefs.volume),
      t + 0.007,
    )
    g.gain.exponentialRampToValueAtTime(
      0.0001,
      t + (type === 'horn' ? 0.5 : 0.17),
    )
    o.connect(g)
    g.connect(ctx.destination)
    o.start()
    o.stop(t + 0.51)
  } catch {}
}
const tune = [
  262, 330, 392, 0, 330, 294, 349, 440, 392, 0, 330, 294, 262, 0, 196, 0,
]
export function musicBeat(step) {
  if (!ctx || !prefs.sound || prefs.music <= 0 || !tune[step % tune.length])
    return
  const o = ctx.createOscillator(),
    g = ctx.createGain(),
    t = ctx.currentTime
  o.type = 'triangle'
  o.frequency.value = tune[step % tune.length]
  g.gain.setValueAtTime(0.001, t)
  g.gain.exponentialRampToValueAtTime(
    Math.max(0.0011, 0.07 * prefs.music),
    t + 0.02,
  )
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.28)
  o.connect(g)
  g.connect(ctx.destination)
  o.start()
  o.stop(t + 0.3)
}
export function announce(message) {
  if (
    !prefs.sound ||
    !prefs.voice ||
    !prefs.announcer ||
    !window.speechSynthesis ||
    !window.SpeechSynthesisUtterance
  )
    return
  const text = new SpeechSynthesisUtterance(message)
  text.lang = 'en-US'
  text.rate = 1.05
  text.volume = prefs.announcer
  try {
    speechSynthesis.cancel()
    speechSynthesis.speak(text)
  } catch {}
}
export function toast(s) {
  $('#toast').textContent = s
  $('#toast').classList.add('show')
  clearTimeout(timer)
  timer = setTimeout(() => $('#toast').classList.remove('show'), 2500)
}
export const keyname = (k) =>
  ({
    Space: 'Space',
    ShiftLeft: 'Shift',
    ShiftRight: 'R Shift',
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ControlLeft: 'Ctrl',
  })[k] ||
  k?.replace(/^Key|^Digit/, '') ||
  ''
const navState = (n) =>
  document
    .querySelectorAll('.mainnav .navitem')
    .forEach((b) => b.classList.toggle('active', b.dataset.page === n))
export function closeModal(focus = true) {
  $('#modal').hidden = true
  $('#dialog').innerHTML = ''
  delete $('#dialog').dataset.panel
  navState('play')
  if (focus && previousFocus?.isConnected)
    previousFocus.focus({ preventScroll: true })
  previousFocus = null
  game?.menuChanged(false)
}
export function showModal(type, kicker, title, body, onReady) {
  if ($('#modal').hidden) previousFocus = document.activeElement
  $('#dialog').dataset.panel = type
  $('#modal').hidden = false
  game?.menuChanged(true)
  $('#dialog').innerHTML =
    '<div class="dlghead"><div><div class="kicker">' +
    kicker +
    '</div><h2 id="dialog-title">' +
    title +
    '</h2></div><button class="close" aria-label="Close">' +
    icon('x') +
    '</button></div>' +
    body +
    '<p class="pad-hint">D-pad move · <span class="xbox-keys">A select · B back</span><span class="ps-keys">✕ select · ○ back</span> · Bumpers cycle</p>'
  $('#dialog .close').onclick = () => closeModal()
  onReady?.($('#dialog'))
  const first = document.body.classList.contains('pad-navigation')
    ? $(
        '#dialog .tabs .on, #resume-match, #resume, #rematch, #stay, #dialog [data-outfit][aria-pressed="true"]',
      ) ||
      $('#dialog button:not(.close):enabled, #dialog input, #dialog select')
    : null
  ;(first || $('#dialog .close')).focus({ preventScroll: true })
}
const mapHtml = () =>
  '<div class="map-grid">' +
  departments
    .map(
      (d, i) =>
        '<div class="map-cell ' +
        (i === 4 ? 'court' : '') +
        '"><small>' +
        ['NW', 'N', 'NE', 'W', 'CENTER', 'E', 'SW', 'S', 'SE'][i] +
        '</small>' +
        d.name +
        '</div>',
    )
    .join('') +
  '</div><p class="dlgcopy">Follow the red floor stripe to the rocket in Demo Court. The perimeter connects all eight departments.</p>'
const row = (ic, t, d) =>
  '<div class="rule-row"><i>' +
  icon(ic) +
  '</i><div><strong>' +
  t +
  '</strong><p>' +
  d +
  '</p></div></div>'
const labels = {
  forward: 'Move forward',
  back: 'Move backward',
  left: 'Move left',
  right: 'Move right',
  interact: 'Grab / hold to sweep',
  release: 'Grip / release cart',
  dash: 'Dash',
  dodge: 'Dodge / brake',
  inventory: 'Open inventory',
  rotate: 'Rotate / reload',
  board: 'Standings',
  map: 'Floor plan',
}
export function guide(tab = 'rules') {
  const tabs = [
    ['rules', 'Game modes'],
    ['stock', 'Merchandise'],
    ['controls', 'Controls'],
    ['floor', 'Floor plan'],
  ]
  const buttons = controllerLabels()
  let content =
    tab === 'floor'
      ? mapHtml()
      : tab === 'controls'
        ? buttons
          ? '<div class="keylist">' +
            [
              ['Move / steer', buttons.move],
              ['Look', buttons.look],
              ['Grab toy / hold to sweep', buttons.interact],
              ['Release / grip cart', buttons.release],
              ['Sprint / ram', buttons.dash],
              ['Dodge / brake', buttons.dodge],
              ['Brawl / use gear', buttons.attack],
              ['Brace / aim', buttons.brace],
              [
                'Quick shove (empty hands)',
                buttons.brace + ' + ' + buttons.attack,
              ],
              ['Reload / rotate build', buttons.rotate],
              ['Inventory', buttons.inventory],
              ['Match menu', buttons.menu],
            ]
              .map(
                ([label, key]) =>
                  '<div class="keyrow"><span>' +
                  label +
                  '</span><kbd>' +
                  key +
                  '</kbd></div>',
              )
              .join('') +
            '</div>'
          : '<p class="dlgcopy">Move with WASD. Look with your mouse after clicking the arena, drag to look, or use the arrow keys. Hold left click to chain two punches and a shove, or use your equipped toy. Right click braces. Attack while braced for an immediate shove.</p><div class="keylist">' +
            Object.entries(labels)
              .map(
                ([k, t]) =>
                  '<div class="keyrow"><span>' +
                  t +
                  '</span><kbd>' +
                  keyname(prefs.keys[k]) +
                  '</kbd></div>',
              )
              .join('') +
            '</div><p class="form-note">Use the D-pad or left stick to navigate menus, A / ✕ to select, B / ○ to go back and the right stick to scroll. In a match, use the sticks to move and look, A to grab, RB to release, LB for inventory, RT to attack and B to dodge.</p>'
        : tab === 'stock'
          ? '<div class="catalog">' +
            [
              'game',
              'blaster',
              'bricks',
              'track',
              'house',
              'tent',
              'bat',
              'balls',
              'plush',
            ]
              .map(
                (k) =>
                  '<div><img src="/art/' +
                  k +
                  '.webp" alt=""><strong>' +
                  items[k].name +
                  '</strong><small>' +
                  items[k].bulk +
                  ' BULK · ' +
                  (items[k].build ||
                    (items[k].gear ? 'GADGET' : 'SEALED TOY')) +
                  '</small></div>',
              )
              .join('') +
            '</div>'
          : row(
              'cart',
              'Toy Run',
              'Collect the most sealed packages before the buzzer. Each box scores one point in your tote, tagged cart or display bin. Knocked-out shoppers return after five seconds.',
            ) +
            row(
              'cross',
              'Last Shopper Standing',
              'Keep your Composure and outlast the other 15 shoppers. Departments close in pairs. Follow the closing-time warnings toward the rocket.',
            ) +
            row(
              'bag',
              'Pack, park or steal',
              'Your tote holds 4 bulk and your cart holds 16. Grab near shelves, load at your cart or hold the action at an unattended handle for two seconds to retag it.',
            ) +
            row(
              'cart',
              'Cart contact',
              'Sprint straight into a rival to knock down their Composure. Clip a loaded cart broadside to spill up to two prizes. The heaviest boxes tumble out first.',
            ) +
            row(
              'cross',
              'Demo Court freebies',
              'Look for purple prize pads around the rocket. Release your cart and grab a foam bat, dodgeballs or a loaded dart blaster. A demo toy is ready to use immediately.',
            ) +
            row(
              'wrench',
              'Unpack your haul',
              'Open your inventory to equip foam gear or preview a build. Turn a brick tub into cover, a track kit into a ramp, or a tent into an 8-bulk display bin. Opening a box spends its point.',
            )
  showModal(
    'guide',
    'CONTESTANT HANDBOOK',
    'Field Guide',
    '<div class="tabs">' +
      tabs
        .map(
          ([k, t]) =>
            '<button data-tab="' +
            k +
            '" class="' +
            (k === tab ? 'on' : '') +
            '">' +
            t +
            '</button>',
        )
        .join('') +
      '</div>' +
      content +
      (!game && tab === 'rules'
        ? '<div class="guide-foot"><button id="practice" class="primary">Play practice aisle ' +
          icon('arrow') +
          '</button></div>'
        : ''),
    (d) => {
      d.querySelectorAll('[data-tab]').forEach(
        (e) => (e.onclick = () => guide(e.dataset.tab)),
      )
      if ($('#practice'))
        $('#practice').onclick = () => {
          closeModal(false)
          startGame(null, true)
        }
    },
  )
  navState('guide')
}
function locker() {
  let selected = outfitFor(prefs.outfit),
    coat = prefs.coat,
    back = false
  const wardrobe = outfits
    .map(
      (o) =>
        `<button class="outfit-option" data-outfit="${o.id}" aria-pressed="${o.id === selected.id}" style="--thread:${o.color}"><span class="outfit-head"><img src="/art/closet/${o.id}.webp" alt=""></span><span>${o.name}</span><i aria-hidden="true">✓</i></button>`,
    )
    .join('')
  const swatches = palette
    .map(
      (c, i) =>
        `<button aria-label="${['Teal', 'Orange', 'Olive', 'Lilac', 'Crimson', 'Blue'][i]} cart tag" aria-pressed="${c === coat}" class="swatch ${c === coat ? 'on' : ''}" style="background-color:${c}" data-coat="${c}"></button>`,
    )
    .join('')
  const stats = [
    [prefs.stats.matches, 'FINISHED MATCHES'],
    [prefs.stats.wins, 'WINS'],
    [prefs.stats.best, 'BEST HAUL'],
  ]
    .map(
      ([n, label]) =>
        `<div class="stat"><strong>${n}</strong><span>${label}</span></div>`,
    )
    .join('')
  showModal(
    'locker',
    'CONTESTANT PROFILE',
    'Locker',
    `
    <div class="locker-grid">
      <figure class="outfit-stage" id="outfit-stage" style="--thread:${selected.color}">
        <img id="outfit-preview" alt="" src="/art/closet/${selected.id}.webp">
        <button class="outfit-turn" id="outfit-turn" type="button">View back ↻</button>
        <figcaption><h3 id="outfit-name"></h3><p id="outfit-detail"></p></figcaption>
      </figure>
      <section class="locker-controls">
        <h3 class="label outfit-label">Choose an outfit</h3>
        <div class="outfit-grid" role="group" aria-label="Costumes">${wardrobe}</div>
        <label class="label" for="nickname">Broadcast name</label>
        <input class="forminput" id="nickname" maxlength="16" value="${escapeHTML(prefs.name)}">
        <p class="label">Cart tag color</p><div class="locker-colors" role="group" aria-label="Cart tag color">${swatches}</div>
      </section>
    </div><div class="stats">${stats}</div><div class="dlg-actions"><button class="primary" id="save-profile">Save profile</button></div>`,
    (d) => {
      const draw = () => {
        const image = $('#outfit-preview')
        image.src =
          '/art/closet/' + selected.id + (back ? '-back' : '') + '.webp'
        image.alt =
          selected.name + ' costume, ' + (back ? 'back' : 'front') + ' view'
        $('#outfit-name').textContent = selected.name
        $('#outfit-detail').textContent = selected.detail
        $('#outfit-stage').style.setProperty('--thread', selected.color)
        $('#outfit-turn').textContent = back ? 'View front ↻' : 'View back ↻'
        d.querySelectorAll('[data-outfit]').forEach((b) =>
          b.setAttribute('aria-pressed', b.dataset.outfit === selected.id),
        )
      }
      d.querySelectorAll('[data-outfit]').forEach(
        (b) =>
          (b.onclick = () => {
            selected = outfitFor(b.dataset.outfit)
            draw()
          }),
      )
      $('#outfit-turn').onclick = () => {
        back = !back
        draw()
      }
      d.querySelectorAll('[data-coat]').forEach(
        (b) =>
          (b.onclick = () => {
            coat = b.dataset.coat
            d.querySelectorAll('[data-coat]').forEach((v) => {
              v.classList.toggle('on', b === v)
              v.setAttribute('aria-pressed', b === v)
            })
          }),
      )
      $('#save-profile').onclick = () => {
        prefs.coat = coat
        prefs.outfit = selected.id
        prefs.name = $('#nickname').value.trim() || 'Player 01'
        save()
        profileUI()
        closeModal()
        toast(selected.name + ' is ready to roll')
      }
      draw()
    },
  )
  navState('locker')
}
function profileUI() {
  $('#profile-name').textContent = prefs.name.toUpperCase()
  const profileIcon = $('.profile-icon')
  profileIcon.innerHTML =
    '<img alt="" src="/art/closet/' + outfitFor(prefs.outfit).id + '.webp">'
  profileIcon.parentElement.title =
    'Open locker · ' + outfitFor(prefs.outfit).name
  const b = $('[data-sound]')
  b.innerHTML = icon(prefs.sound ? 'volume' : 'mute')
  b.setAttribute('aria-label', prefs.sound ? 'Mute sound' : 'Enable sound')
}
export function settings(tab = 'general') {
  const range = (label, k, min, max, step) =>
      '<label class="setting-row"><strong>' +
      label +
      '</strong><div class="shortrow"><output>' +
      Math.round(prefs[k] * 100) +
      '%</output><input aria-label="' +
      label +
      '" type="range" data-range="' +
      k +
      '" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      prefs[k] +
      '"></div></label>',
    check = (label, k) =>
      '<label class="setting-row"><strong>' +
      label +
      '</strong><input type="checkbox" data-check="' +
      k +
      '" ' +
      (prefs[k] ? 'checked' : '') +
      '></label>'
  showModal(
    'settings',
    'PLAYER PREFERENCES',
    'Settings',
    '<div class="tabs"><button data-tab="general" class="' +
      (tab === 'general' ? 'on' : '') +
      '">Audio & display</button><button data-tab="keys" class="' +
      (tab === 'keys' ? 'on' : '') +
      '">Key bindings</button></div>' +
      (tab === 'keys'
        ? '<p class="dlgcopy">Select a binding and press its new key.</p><div class="keylist">' +
          Object.entries(labels)
            .map(
              ([k, t]) =>
                '<div class="keyrow"><span>' +
                t +
                '</span><button class="keycap" data-bind="' +
                k +
                '">' +
                keyname(prefs.keys[k]) +
                '</button></div>',
            )
            .join('') +
          '</div>'
        : check('Game sound', 'sound') +
          range('Effects volume', 'volume', 0, 1, 0.05) +
          range('Store music', 'music', 0, 1, 0.05) +
          check('Spoken PA announcements', 'voice') +
          range('Announcer volume', 'announcer', 0, 1, 0.05) +
          range('Look sensitivity', 'sensitivity', 0.4, 2, 0.1) +
          range('HUD text size', 'text', 0.85, 1.3, 0.05) +
          check('Damage flash', 'flash') +
          check('Impact camera shake', 'shake') +
          range('Controller rumble strength', 'rumbleStrength', 0, 1, 0.05) +
          check('Toggle hold actions', 'hold') +
          '<label class="setting-row"><strong>Controller prompts</strong><select id="controller-style">' +
          [
            ['auto', 'Automatic'],
            ['xbox', 'Xbox'],
            ['playstation', 'PlayStation'],
          ]
            .map(
              ([v, label]) =>
                '<option value="' +
                v +
                '"' +
                (prefs.controllerStyle === v ? ' selected' : '') +
                '>' +
                label +
                '</option>',
            )
            .join('') +
          '</select></label>' +
          '<label class="setting-row"><strong>Camera shoulder</strong><select id="shoulder"><option value="1">Right</option><option value="-1" ' +
          (prefs.shoulder === -1 ? 'selected' : '') +
          '>Left</option></select></label>') +
      '<div class="dlg-actions"><button class="primary" id="done-settings">Done</button></div>',
    (d) => {
      d.querySelectorAll('[data-tab]').forEach(
        (b) => (b.onclick = () => settings(b.dataset.tab)),
      )
      d.querySelectorAll('[data-range]').forEach(
        (e) =>
          (e.oninput = () => {
            prefs[e.dataset.range] = Number(e.value)
            e.previousElementSibling.textContent =
              Math.round(e.value * 100) + '%'
            save()
          }),
      )
      d.querySelectorAll('[data-check]').forEach(
        (e) =>
          (e.onchange = () => {
            prefs[e.dataset.check] = e.checked
            save()
            profileUI()
          }),
      )
      if ($('#controller-style'))
        $('#controller-style').onchange = (e) => {
          prefs.controllerStyle = e.target.value
          save()
        }
      if ($('#shoulder'))
        $('#shoulder').onchange = (e) => {
          prefs.shoulder = Number(e.target.value)
          save()
        }
      d.querySelectorAll('[data-bind]').forEach(
        (b) =>
          (b.onclick = () => {
            b.textContent = 'Press key'
            const capture = (e) => {
              e.preventDefault()
              e.stopImmediatePropagation()
              if (!$('#dialog').contains(b)) return
              if (!['Escape', 'MetaLeft', 'MetaRight'].includes(e.code)) {
                let other = Object.keys(prefs.keys).find(
                  (k) => prefs.keys[k] === e.code,
                )
                if (other) prefs.keys[other] = prefs.keys[b.dataset.bind]
                prefs.keys[b.dataset.bind] = e.code
                save()
              }
              settings('keys')
            }
            window.addEventListener('keydown', capture, {
              once: true,
              capture: true,
            })
          }),
      )
      $('#done-settings').onclick = () => closeModal()
    },
  )
}
function matchOptions(temp = { ...options }) {
  showModal(
    'options',
    'BROADCAST SETUP',
    'Match Options',
    '<div class="tabs">' +
      [
        ['quick', 'Quick match'],
        ['private', 'Create room'],
        ['join', 'Join room'],
      ]
        .map(
          ([k, n]) =>
            '<button data-kind="' +
            k +
            '" class="' +
            (temp.type === k ? 'on' : '') +
            '">' +
            n +
            '</button>',
        )
        .join('') +
      '</div>' +
      (temp.type === 'join'
        ? '<label class="label" for="room-code">Room code</label><input id="room-code" class="forminput" maxlength="6" placeholder="6-character code" value="' +
          escapeHTML(temp.code) +
          '"><p class="form-note">Enter the code shown in your host’s match menu.</p>'
        : temp.type === 'private'
          ? '<p class="dlgcopy">Start a private broadcast with a shareable room code. AI shoppers fill the open contestant slots.</p>' +
            (mode === 'toy'
              ? '<label class="label" for="minutes">Round length</label><select id="minutes">' +
                [5, 10, 15]
                  .map(
                    (n) =>
                      '<option value="' +
                      n +
                      '" ' +
                      (n === temp.minutes ? 'selected' : '') +
                      '>' +
                      n +
                      ' minutes</option>',
                  )
                  .join('') +
                '</select>'
              : '')
          : '<p class="dlgcopy">Join an open broadcast. AI shoppers fill the floor so all 16 contestants can start immediately.</p>') +
      '<div class="dlg-actions"><button class="primary" id="apply-room">Apply</button></div>',
    (d) => {
      d.querySelectorAll('[data-kind]').forEach(
        (b) =>
          (b.onclick = () => matchOptions({ ...temp, type: b.dataset.kind })),
      )
      $('#apply-room').onclick = () => {
        if (temp.type === 'join') {
          temp.code = $('#room-code').value.trim().toUpperCase()
          if (!/^[A-F0-9]{6}$/.test(temp.code)) {
            toast('Enter a six-character room code')
            return
          }
        }
        temp.minutes = Number($('#minutes')?.value || temp.minutes)
        options = temp
        selectMode(mode)
        closeModal()
        toast('Match options saved')
      }
    },
  )
}
function selectMode(m) {
  mode = m
  document.querySelectorAll('.modecard').forEach((b) => {
    let selected = b.dataset.mode === m
    b.classList.toggle('selected', selected)
    b.setAttribute('aria-pressed', selected)
  })
  $('#length').innerHTML =
    icon(m === 'toy' ? 'clock' : 'heart') +
    (m === 'toy'
      ? (options.type === 'private' ? options.minutes : 10) + ' MIN ROUND'
      : 'ONE LIFE')
  $('#room-options').innerHTML =
    {
      quick: 'MATCH OPTIONS',
      private: 'PRIVATE ROOM',
      join: 'JOIN ' + escapeHTML(options.code),
    }[options.type] +
    ' ' +
    icon('sliders')
}
export async function startGame(resume = null, practice = false) {
  if (game || loading) return
  loading = true
  sound('horn')
  $('#start').disabled = true
  $('#start').innerHTML = 'Tuning in…'
  let joined
  try {
    const { Game, loadShopper } = await import('./game.js')
    await loadShopper()
    if (!resume) sessionStorage.removeItem('aisle-session')
    const body = resume
      ? { resume }
      : {
          mode,
          practice,
          minutes: options.minutes,
          private: !practice && options.type === 'private',
          code: !practice && options.type === 'join' ? options.code : '',
          name: prefs.name,
          coat: prefs.coat,
          outfit: prefs.outfit,
        }
    const result = await fetch('/api/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    joined = await result.json()
    if (!result.ok) throw Error(joined.error || 'Could not join the broadcast.')
    sessionStorage.setItem('aisle-session', joined.token)
    closeModal(false)
    $('#lobby').hidden = true
    $('#game').hidden = false
    game = new Game(joined, () => {
      game = null
      sessionStorage.removeItem('aisle-session')
      $('#game').hidden = true
      $('#lobby').hidden = false
      document.title = 'Aisle Riot — The Big Box'
      $('#start').focus()
    })
    await game.start()
  } catch (e) {
    if (joined?.token)
      await fetch('/api/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: joined.token }),
      }).catch(() => {})
    sessionStorage.removeItem('aisle-session')
    game?.dispose()
    game = null
    $('#game').hidden = true
    $('#lobby').hidden = false
    showModal(
      'error',
      'BROADCAST CONNECTION',
      'Couldn’t start match',
      '<p class="dlgcopy">' +
        escapeHTML(e.message) +
        '</p><div class="dlg-actions"><button id="back-error" class="primary">Back to lobby</button></div>',
      () => ($('#back-error').onclick = () => closeModal()),
    )
  } finally {
    loading = false
    $('#start').disabled = false
    $('#start').innerHTML =
      '<span>' +
      icon('playfill') +
      '</span>Start match<i>' +
      icon('arrow') +
      '</i>'
  }
}
icons()
profileUI()
document.querySelectorAll('[data-page]').forEach(
  (b) =>
    (b.onclick = () => {
      sound()
      if (b.dataset.page === 'guide') guide()
      else if (b.dataset.page === 'locker') locker()
      else closeModal()
    }),
)
$('.wordmark').onclick = (e) => {
  e.preventDefault()
  closeModal()
}
$('[data-sound]').onclick = () => {
  prefs.sound = !prefs.sound
  save()
  profileUI()
  if (prefs.sound) sound()
}
$('[data-settings]').onclick = () => settings()
$('#map-button').onclick = () => guide('floor')
$('#room-options').onclick = () => matchOptions()
document.querySelectorAll('.modecard').forEach(
  (b) =>
    (b.onclick = () => {
      selectMode(b.dataset.mode)
      sound()
    }),
)
$('#start').onclick = () => startGame()
$('#modal').onclick = (e) => {
  if (e.target === $('#modal')) closeModal()
}
window.addEventListener('keydown', (e) => {
  if (!$('#modal').hidden) {
    if (e.code === 'Escape') {
      e.preventDefault()
      e.stopImmediatePropagation()
      closeModal()
      return
    }
    if (e.key === 'Tab') {
      const els = [
        ...$('#dialog').querySelectorAll(
          'button:not([disabled]),input,select,[tabindex="0"]',
        ),
      ]
      if (!els.length) return
      if (e.shiftKey && document.activeElement === els[0]) {
        e.preventDefault()
        els.at(-1).focus()
      } else if (!e.shiftKey && document.activeElement === els.at(-1)) {
        e.preventDefault()
        els[0].focus()
      }
    }
    return
  }
  if (game || loading || e.repeat) return
  if (['ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault()
    selectMode(mode === 'toy' ? 'last' : 'toy')
    sound()
  } else if (e.code === 'Enter' && document.activeElement === document.body)
    startGame()
})
if (sessionStorage.getItem('aisle-session')) {
  showModal(
    'resume',
    'BROADCAST CONNECTION',
    'Return to match?',
    '<p class="dlgcopy">Your contestant can reconnect for 20 seconds after leaving the floor.</p><div class="dlg-actions"><button class="secondary" id="no-resume">Stay in lobby</button><button class="primary" id="resume">Reconnect</button></div>',
    () => {
      $('#resume').onclick = () =>
        startGame(sessionStorage.getItem('aisle-session'))
      $('#no-resume').onclick = () => {
        sessionStorage.removeItem('aisle-session')
        closeModal()
      }
    },
  )
}

startControllers({
  promptStyle: () => prefs.controllerStyle,
  getMenu: () =>
    loading || game?.dead
      ? undefined
      : !$('#modal').hidden
        ? $('#dialog')
        : game
          ? null
          : $('#lobby'),
  play: (...args) => game?.gamepad(...args),
  back: () => {
    if ($('#modal').hidden) {
      $('#start').focus()
      return
    }
    switch ($('#dialog').dataset.panel) {
      case 'package':
        game.inventory()
        return
      case 'results':
        game.leave()
        return
      case 'leave':
      case 'settings':
      case 'guide':
        if (game) {
          game.menu()
          return
        }
    }
    closeModal()
  },
})
