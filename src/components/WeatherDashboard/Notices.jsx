// Warnings read from the forecast. They are ours, not a weather office's, and say so.
const ICON = {
  storm: <path d="M13 2 5 14h6l-2 8 10-13h-7l3-7z" />,
  rain: <><path d="M7 13a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.3 1.500A3.5 3.5 0 0 1 17.5 13Z" /><path d="M8 16l-1.5 4M12 16l-1.5 4M16 16l-1.5 4" /></>,
  heat: <><path d="M10 4a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0Z" /><path d="M12 8v8" /></>,
  gust: <path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h6" />,
  air: <><circle cx="7" cy="8" r="2" /><circle cx="16" cy="6" r="1.3" /><circle cx="13" cy="13" r="2.5" /><circle cx="6" cy="17" r="1.3" /><circle cx="19" cy="17" r="1.8" /></>,
  fog: <path d="M4 7h12M8 11h12M3 15h13M9 19h10" />,
  cold: <path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10M12 6l-2.5-2M12 6l2.5-2M12 18l-2.5 2M12 18l2.5 2" />,
}
export default function Notices({ list, time }) {
  if (!list.length) return null
  return (
    <section className="notices" aria-label="Weather warnings">
      {list.slice(0, 3).map((n) => (
        <article key={n.id} className={`notice is-${n.level}`} role={n.level === 3 ? 'alert' : undefined}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON[n.id]}</svg>
          <div><h2>{n.title}</h2><p>{n.text}</p></div>
          {n.at && <time>{n.at <= Date.now() / 1000 + 600 ? 'Now' : `Around ${time(n.at)}`}</time>}
        </article>
      ))}
      <small>Read from the forecast, not an official warning. Follow your local weather office in an emergency.</small>
    </section>
  )
}
