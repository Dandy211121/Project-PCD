import React from 'react';
import styles from './Skeleton.module.css';

export function Skeleton({ width = '100%', height = 16, style }) {
  return (
    <div
      className={styles.skeleton}
      aria-hidden="true"
      style={{ width, height, ...style }}
    />
  );
}
