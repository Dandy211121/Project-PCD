import React from 'react';
import styles from './ToggleSwitch.module.css';

export function ToggleSwitch({ checked, onChange, label, id }) {
  return (
    <label className={styles.row} htmlFor={id}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className={`${styles.track} ${checked ? styles.checked : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className={styles.thumb} />
      </button>
      {label && <span className={styles.label}>{label}</span>}
    </label>
  );
}
