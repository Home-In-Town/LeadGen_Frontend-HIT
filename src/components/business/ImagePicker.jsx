import { useRef, useState } from 'react';

const OK_TYPES = ['image/jpeg', 'image/png'];
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Big clickable / drop-target button for picking one image.
 * Validates type (JPG/PNG) and size (5 MB) before calling onPick(file).
 */
export default function ImagePicker({ label = 'Upload image', onPick, disabled, busy, onError }) {
  const ref = useRef(null);
  const [over, setOver] = useState(false);
  const take = (file) => {
    if (!file) return;
    if (!OK_TYPES.includes(file.type)) { onError?.('Only JPG or PNG images are allowed'); return; }
    if (file.size > MAX_BYTES) { onError?.('Image must be under 5 MB'); return; }
    onPick(file);
  };
  return (
    <>
      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => ref.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files?.[0]); }}
        className={`flex h-16 min-w-[7rem] flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed px-3 text-[11px] font-bold transition-all disabled:opacity-50 ${
          over ? 'border-primary bg-primary/10 text-primary' : 'border-slate-300 dark:border-white/20 text-slate-500 hover:border-primary hover:text-primary'
        }`}
      >
        <span className="material-symbols-outlined text-lg">{busy ? 'hourglass_top' : 'add_photo_alternate'}</span>
        {busy ? 'Uploading...' : label}
      </button>
      <input ref={ref} type="file" accept="image/jpeg,image/png" className="hidden" data-testid="image-input"
        onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
    </>
  );
}
