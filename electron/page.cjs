const { createHash } = require('node:crypto')
const path = require('node:path')

/**
 * File of the page that an address asks for, or the HTTP status of the refusal: 400 when the address
 * is malformed, 403 when it points outside the folder.
 * @param {string} dist @param {string} url @returns {string | 400 | 403}
 */
function pageFile(dist, url) {
  let name
  try {
    name = decodeURIComponent(new URL(url).pathname)
  } catch {
    return 400
  }
  const file = path.normalize(path.join(dist, name))
  return file.startsWith(dist + path.sep) ? file : 403
}

/**
 * What the page may load. Its only inline style is the one of index.html, for a page that does not start: known by its hash, taken from
 * the file itself so that it always matches. Without the file, no inline style is accepted.
 * @param {string} html
 */
function contentPolicy(html) {
  // The browser reads every end of line as a single character before it computes the hash.
  const styles = [...html.replace(/\r\n?/g, '\n').matchAll(/<style>([^]*?)<\/style>/g)]
    .map(([, style]) => ` 'sha256-${createHash('sha256').update(style).digest('base64')}'`)
  return `default-src 'self'; style-src 'self'${styles.join('')}; img-src 'self' data:; object-src 'none'; base-uri 'none'`
}

module.exports = { contentPolicy, pageFile }
