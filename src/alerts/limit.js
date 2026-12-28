/** Waits for a promise at most `ms`, then fails with code 'timeout'. Nothing in alerts may wait for ever: a stalled request left the button dead (#91). */
export function limit(promise, ms) {
  let t
  return Promise.race([promise, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('Took too long'), { code: 'timeout' })), ms) })]).finally(() => clearTimeout(t))
}
