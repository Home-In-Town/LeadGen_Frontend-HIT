import { formatInr } from './format';

// Profit can be negative (a sell rule below base cost). It must read as a loss at a glance:
// red, with an explicit minus sign from formatInr. Previously a plain number would hide the sign in a green/neutral cell.
export function ProfitText({ value, className = '' }) {
  if (value == null) return <span className={`text-slate-400 ${className}`}>n/a</span>;
  const neg = value < 0;
  return (
    <span data-negative={neg ? 'true' : 'false'} className={`${neg ? 'text-red-600 font-semibold' : ''} ${className}`}>
      {formatInr(value)}
    </span>
  );
}

export function ProfitUnit({ value }) {
  if (value != null && typeof value === 'object') {
    return (
      <span>
        in <ProfitText value={value.in} /> / out <ProfitText value={value.out} />
      </span>
    );
  }
  return <ProfitText value={value} />;
}

