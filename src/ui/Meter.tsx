/** Bar that shows how much of something is used. The text next to it carries the numbers. */
export function Meter({ used, total }: { used: number; total: number }) {
  const percent = total > 0 ? Math.min(100, (used / total) * 100) : 100;
  return (
    <span className={used > total ? 'meter meter-full' : 'meter'} aria-hidden="true">
      <span style={{ width: `${percent}%` }} />
    </span>
  );
}
