import React from 'react';
import styles from './Slider.module.css';

export function Slider({ label, value, min = 0, max = 100, step = 1, unit = '', onChange }) {
  return (
    <div className={styles.sliderWrap}>
      {label && (
        <div className={styles.header}>
          <span>{label}</span>
          <span className="mono-num">
            {value}
            {unit}
          </span>
        </div>
      )}
      <input
        type="range"
        className={styles.range}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
