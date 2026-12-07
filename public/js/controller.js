// The lobby and the arena share button edges, including across async match loads.
const controls = 'button:enabled, a[href], input:enabled, select:enabled'
const stickDirection = (x, y) => {
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.55) return ''
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'left' : 'right'
  return y < 0 ? 'up' : 'down'
}
function focus(el) {
  el?.focus({ preventScroll: true })
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
function focusables(root) {
  return [...root.querySelectorAll(controls)].filter(
    (el) => el.getClientRects().length,
  )
}
function moveFocus(list, dir, sequential = false) {
  const current = document.activeElement
  const sign = dir === 'up' || dir === 'left' ? -1 : 1
  const horizontal = dir === 'left' || dir === 'right'
  if (
    !sequential &&
    horizontal &&
    current.matches('input[type=range],select')
  ) {
    if (current.matches('select')) {
      current.selectedIndex = Math.max(
        0,
        Math.min(current.options.length - 1, current.selectedIndex + sign),
      )
      current.dispatchEvent(new Event('change', { bubbles: true }))
    } else {
      if (sign > 0) current.stepUp()
      else current.stepDown()
      current.dispatchEvent(new Event('input', { bubbles: true }))
    }
    return
  }
  if (!sequential && list.includes(current)) {
    const origin = current.getBoundingClientRect()
    const x = origin.x + origin.width / 2
    const y = origin.y + origin.height / 2
    let best,
      score = Infinity
    for (const el of list) {
      const r = el.getBoundingClientRect()
      const dx = r.x + r.width / 2 - x
      const dy = r.y + r.height / 2 - y
      const forward = sign * (horizontal ? dx : dy)
      const across = Math.abs(horizontal ? dy : dx)
      const span = horizontal
        ? origin.height + r.height
        : origin.width + r.width
      const gap = Math.max(0, across - span / 2)
      if (forward < 2 || gap > forward) continue
      const cost = forward + gap * 3 + across * 0.2
      if (cost < score) {
        best = el
        score = cost
      }
    }
    if (best) return focus(best)
  }
  focus(list[(list.indexOf(current) + sign + list.length) % list.length])
}

// Browsers do not consistently open a system keyboard for a gamepad.
function textEntry(input) {
  const hex = input.id === 'room-code'
  const editor = document.createElement('section')
  editor.className = 'pad-editor'
  editor.setAttribute(
    'aria-label',
    hex ? 'Enter room code' : 'Edit broadcast name',
  )
  const output = document.createElement('output')
  output.textContent = input.value
  const grid = document.createElement('div')
  grid.className = 'pad-keys'
  const button = (label, action) => {
    const b = document.createElement('button')
    b.textContent = label
    b.onclick = action
    grid.append(b)
    return b
  }
  let replace = true
  const append = (c) => {
    const old = replace ? '' : output.textContent
    replace = false
    if (old.length < input.maxLength) output.textContent = old + c
  }
  const done = () => {
    editor.remove()
    focus(input)
  }
  for (const c of hex
    ? '0123456789ABCDEF'
    : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') {
    button(c, () => append(c))
  }
  if (!hex) button('Space', () => append(' '))
  button('Delete', () => {
    replace = false
    output.textContent = output.textContent.slice(0, -1)
  })
  button('Cancel', done).dataset.cancel = ''
  button('Done', () => {
    input.value = output.textContent
    input.dispatchEvent(new Event('input', { bubbles: true }))
    done()
  })
  editor.append(output, grid)
  input.after(editor)
  focus(grid.firstElementChild)
}

export function startControllers({ getMenu, play, back }) {
  let index = -1,
    last = [],
    previousMenu,
    lastDir = '',
    repeatAt = 0,
    lastFrame = 0
  let blocked = new Set()
  const display = (on) => document.body.classList.toggle('pad-navigation', on)
  window.addEventListener('pointerdown', () => display(false), true)
  window.addEventListener('keydown', () => display(false), true)
  function frame(now) {
    requestAnimationFrame(frame)
    if (document.hidden) return
    let pads
    try {
      pads = navigator.getGamepads?.()
    } catch {
      return
    }
    const current = pads?.[index]
    const active = (p) =>
      p?.connected &&
      (p.buttons.some((b) => b.pressed) ||
        p.axes.some((a) => Math.abs(a) > 0.55))
    const pad = active(current)
      ? current
      : Array.from(pads || []).find(active) ||
        current ||
        Array.from(pads || []).find((p) => p?.connected)
    if (!pad) {
      if (index >= 0) {
        display(false)
        play(null)
      }
      index = -1
      last = []
      blocked.clear()
      return
    }
    const connected = index !== pad.index
    if (connected) last = []
    index = pad.index
    const dt = Math.min(0.08, (now - lastFrame) / 1000)
    lastFrame = now
    const menu = getMenu()
    const editor = menu?.querySelector('.pad-editor')
    const root = editor || menu
    const surface = editor || menu?.firstElementChild || menu
    if (surface !== previousMenu || connected) {
      blocked = new Set(last.flatMap((down, i) => (down ? [i] : [])))
      lastDir = ''
      previousMenu = surface
    }
    const raw = pad.buttons.map((b) => b.pressed)
    const held = (i) => raw[i] && !blocked.has(i)
    const edge = (i) => held(i) && !last[i]
    const dir = held(12)
      ? 'up'
      : held(13)
        ? 'down'
        : held(14)
          ? 'left'
          : held(15)
            ? 'right'
            : stickDirection(pad.axes[0] || 0, pad.axes[1] || 0)
    if (menu?.id === 'dialog' && Math.abs(pad.axes[3]) > 0.2) {
      menu.scrollTop += pad.axes[3] * dt * 500
    }
    if (root === null) {
      play(pad, dt, held, edge)
    } else if (
      root &&
      (connected || dir || raw.some((v, i) => v && !last[i]))
    ) {
      display(true)
      const list = focusables(root)
      if (list.length) {
        if (!list.includes(document.activeElement)) {
          focus(
            root.querySelector('#start:enabled, .tabs .on, .primary:enabled') ||
              list[0],
          )
        }
        const active = document.activeElement
        if (edge(1) || (edge(9) && menu.id === 'dialog')) {
          if (editor) editor.querySelector('[data-cancel]').click()
          else back()
        } else if (edge(0)) {
          if (active.matches('input:not([type]),input[type=text]'))
            textEntry(active)
          else if (active.matches('select')) {
            active.selectedIndex =
              (active.selectedIndex + 1) % active.options.length
            active.dispatchEvent(new Event('change', { bubbles: true }))
          } else active.click()
        } else if (edge(4) || edge(5))
          moveFocus(list, edge(4) ? 'left' : 'right', true)
        else if (dir && (dir !== lastDir || now >= repeatAt)) {
          moveFocus(list, dir)
          repeatAt = now + (dir === lastDir ? 150 : 370)
        }
      }
    }
    lastDir = dir
    last = raw
    for (const i of blocked) if (!raw[i]) blocked.delete(i)
  }
  requestAnimationFrame(frame)
}
