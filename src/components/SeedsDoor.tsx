/** The way into Seeds from Our Estimates' head: the board in miniature, roots of light of different
 *  lengths meeting tonight's gold line. */
export function SeedsDoor({ onOpen }: { onOpen: () => void }) {
  const roots = [9, 14, 5, 11, 3]
  return (
    <button type="button" className="ic-health sd-door" onClick={onOpen}>
      <svg viewBox="0 0 22 18" aria-hidden="true">
        {roots.map((len, i) => (
          <line
            key={i}
            x1={17 - len}
            x2={17}
            y1={2.5 + i * 3.2}
            y2={2.5 + i * 3.2}
            stroke="currentColor"
            strokeWidth={1.3}
            strokeLinecap="round"
            opacity={0.35 + (len / 14) * 0.65}
          />
        ))}
        <line x1={18} x2={18} y1={0} y2={18} stroke="var(--now-ink)" strokeWidth={1.2} />
      </svg>
      Seeds
    </button>
  )
}
