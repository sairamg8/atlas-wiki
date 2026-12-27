import * as styles from './habit-form.css';

/** A label and a menu of the habit form. */
export const Choice = ({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [number | null, string][];
  value: number | null;
  onChange: (value: number | null) => void;
}) => (
  <label className={styles.choice}>
    {label}
    <select
      className={styles.select}
      value={value ?? ''}
      onChange={e =>
        onChange(e.target.value === '' ? null : Number(e.target.value))
      }
    >
      {options.map(([option, text]) => (
        <option key={text} value={option ?? ''}>
          {text}
        </option>
      ))}
    </select>
  </label>
);
