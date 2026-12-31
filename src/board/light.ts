/**
 * The light of an LED, to be laid over what it lights: the strongest channel becomes the opacity, and the colour is brought back to
 * full strength. A dim LED then lets the bottom be seen; as an opaque colour, it would paint it black.
 *
 * Only for the keys: the edges of the Decor zone look better with their opaque colours, and a sample of colour is not a light.
 * @param colour As "#rrggbb".
 */
export function lightOf(colour: string) {
  const channels = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16))
  const most = Math.max(...channels)
  return most ? `rgb(${channels.map((v) => Math.round((v / most) * 255)).join(' ')} / ${+(most / 255).toFixed(3)})` : 'transparent'
}
