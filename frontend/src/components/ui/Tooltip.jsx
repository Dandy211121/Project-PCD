import React from 'react';
import styles from './Tooltip.module.css';

export function Tooltip({ text, children }) {
  return (
    <span className={styles.wrap}>
      {children}
      <span className={styles.tip} role="tooltip">
        {text}
      </span>
    </span>
  );
}
