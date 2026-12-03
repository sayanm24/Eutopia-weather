/** Makes a non-button element (a list row, a <dl> item) act as a link: click, Enter or Space, focusable, labelled. */
export function linkProps(onActivate, label) {
  if (!onActivate) return {}
  return {
    role: 'link', tabIndex: 0, 'aria-label': label, className: 'is-link',
    onClick: onActivate,
    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onActivate() } },
  }
}
