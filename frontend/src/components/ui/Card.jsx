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

export function CardHeader({ title, subtitle, action }) {
  return (
    <div className={styles.header}>
      <div>
        <h2 className={styles.title}>{title}</h2>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}
