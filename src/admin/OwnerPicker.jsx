import { useEffect, useState } from 'react';
import { searchOwners } from './adminApi';
import { inputClass } from './format';

// Debounced owner search (needs 2+ characters, matches the backend). Calls onPick({id,name,phoneLast4}).
export default function OwnerPicker({ onPick, label = 'Search owner', debounceMs = 300 }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return undefined;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const { data } = await searchOwners(term);
        if (alive) { setResults(data.owners || []); setError(''); }
      } catch (e) {
        if (alive) setError(e?.response?.data?.error || 'Search failed');
      }
    }, debounceMs);
    return () => { alive = false; clearTimeout(t); };
  }, [q, debounceMs]);

  // Fewer than 2 characters shows nothing; derived here so the effect never sets state synchronously.
  const shown = q.trim().length >= 2 ? results : [];

  return (
    <div>
      <input aria-label={label} placeholder="Name or phone, 2+ characters" value={q} onChange={(e) => setQ(e.target.value)} className={`${inputClass} w-64`} />
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      {shown.length > 0 && (
        <ul className="mt-1 w-64 rounded-lg border border-slate-200 bg-white text-sm">
          {shown.map((o) => (
            <li key={o.id}>
              <button type="button" className="w-full text-left px-2 py-1 hover:bg-slate-100" onClick={() => { onPick(o); setQ(''); setResults([]); }}>
                {o.name || 'Owner'} ••{o.phoneLast4}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
