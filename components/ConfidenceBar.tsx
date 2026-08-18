export function ConfidenceBar({ value }: { value: number }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div className="rl-conf" aria-hidden="true">
      <div className="rl-conf-fill" style={{ width: `${width}%` }} />
    </div>
  );
}
