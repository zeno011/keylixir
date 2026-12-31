/* The three paths of a surface, see `layers` in flow.ts. */

/** An empty one. */
export const NOTHING = ['', '', '']
export const put = (paths: ArrayLike<Element>, shapes: string[]) => { for (const [i, d] of shapes.entries()) paths[i].setAttribute('d', d) }
