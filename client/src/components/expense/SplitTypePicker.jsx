// Equal / Exact / Shares switch, as an accessible radio group.
import { SPLIT_TYPES } from './expenseDraft.js';

export default function SplitTypePicker({ value, onChange }) {
  return (
    <div className="seg" role="radiogroup" aria-label="Split type">
      {SPLIT_TYPES.map(([k, l]) => (
        <button
          type="button"
          key={k}
          role="radio"
          aria-checked={value === k}
          className={value === k ? 'on' : ''}
          onClick={() => onChange(k)}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
