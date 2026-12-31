/* Shows what its address says, see electron/card.cjs. Names come from the keyboard or from a file: always as text. */
const card = document.getElementById('card')
const show = () => {
  let what = {}
  try { what = JSON.parse(decodeURIComponent(location.hash.slice(1))) } catch {}
  card.className = what.kind ? `on ${what.kind}` : ''
  // Fades out with its text.
  if (!what.kind) return
  document.documentElement.classList.toggle('calm', !!what.calm)
  for (const [name, colour] of Object.entries(what.colours ?? {})) document.documentElement.style.setProperty(`--${name}`, colour)
  document.getElementById('title').textContent = what.title
  document.getElementById('detail').textContent = what.detail
}
addEventListener('hashchange', show)
show()
