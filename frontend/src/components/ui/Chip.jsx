import React from 'react';
import styles from './Chip.module.css';

export function Chip({ children, active = false, onClick, className = '' }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`${styles.chip} ${active ? styles.active : ''} ${className}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
