/**
 * Komponen tombol reusable dengan dukungan varian gaya
 * (primary, secondary, ghost, danger, linkDanger) dan ukuran (sm, md).
 */
import React from 'react';
import styles from './Button.module.css';

export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  type = 'button',
  className = '',
  ...props
}) {
  return (
    <button
      type={type}
      className={`${styles.btn} ${styles[variant]} ${styles[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
