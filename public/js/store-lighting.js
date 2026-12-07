// Positions of suspended fluorescent banks, in floor coordinates.
export const lampHeight = 7.36
export const ceilingLights = []
for (const z of [-28, -20, -12, -4, 4, 12, 20, 28]) {
  for (const x of [-27, -16, -5.5, 5.5, 16, 27]) {
    if (Math.hypot(x, z) > 9) ceilingLights.push({ x, z })
  }
}
