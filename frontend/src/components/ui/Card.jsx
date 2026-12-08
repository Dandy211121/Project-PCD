/**
 * Komponen wadah kartu (Card) untuk mengelompokkan blok konten, form, atau statistik.
 * Mendukung opsi bayangan lebih menonjol (`elevated`) dan padding lebih rapat (`compact`).
 */
import React from 'react';
import styles from './Card.module.css';

export function Card({
  children,
  elevated = false,
  compact = false,
  className = '',
  style,
  ...props
}) {
  return (
    <section
      className={`${styles.card} ${elevated ? styles.elevated : ''} ${compact ? styles.compact : ''} ${className}`}
      style={style}
      {...props}
    >
      {children}
    </section>
  );
}
