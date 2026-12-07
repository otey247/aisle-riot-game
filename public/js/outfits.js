// Shared by the match server and the locker.
export const outfits = [
  {
    id: 'dino',
    name: 'Dino Dash',
    color: '#38b99b',
    detail: 'Felt spikes and a tail that swings through corners.',
  },
  {
    id: 'duck',
    name: 'Puddle Duck',
    color: '#f4bd3e',
    detail: 'Rain boots, a squeaky duck hood and a striped swim ring.',
  },
  {
    id: 'robot',
    name: 'Box Bot',
    color: '#ce9361',
    detail: 'A cardboard helmet, a spring antenna and a wind-up key.',
  },
  {
    id: 'space',
    name: 'Moon Hopper',
    color: '#b3a2e7',
    detail: 'A space helmet and a rocket pack made from two soda bottles.',
  },
]
export const outfitFor = (id) =>
  outfits.find((outfit) => outfit.id === id) || outfits[0]
