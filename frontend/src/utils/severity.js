export const SEVERITY_META = {
  ringan: {
    key: 'ringan',
    label: 'Ringan',
    priority: 1,
    colorVar: 'var(--sev-ringan)',
    bgVar: 'var(--sev-ringan-bg)',
    borderVar: 'var(--sev-ringan-border)',
    textVar: 'var(--sev-ringan-text)',
  },
  sedang: {
    key: 'sedang',
    label: 'Sedang',
    priority: 2,
    colorVar: 'var(--sev-sedang)',
    bgVar: 'var(--sev-sedang-bg)',
    borderVar: 'var(--sev-sedang-border)',
    textVar: 'var(--sev-sedang-text)',
  },
  berat: {
    key: 'berat',
    label: 'Berat',
    priority: 3,
    colorVar: 'var(--sev-berat)',
    bgVar: 'var(--sev-berat-bg)',
    borderVar: 'var(--sev-berat-border)',
    textVar: 'var(--sev-berat-text)',
  },
  kritis: {
    key: 'kritis',
    label: 'Kritis',
    priority: 4,
    colorVar: 'var(--sev-kritis)',
    bgVar: 'var(--sev-kritis-bg)',
    borderVar: 'var(--sev-kritis-border)',
    textVar: 'var(--sev-kritis-text)',
  },
};

export const SEVERITY_RANK = {
  kritis: 4,
  berat: 3,
  sedang: 2,
  ringan: 1,
  normal: 0,
};

export const FEEDBACK_CLASSES = [
  { key: '0_normal_smooth', label: 'Tembok mulus (Normal)' },
  { key: '1_texture_porous', label: 'Tembok bermotif / bertekstur (Bukan retak)' },
  { key: '2_crack', label: 'Retak / mengelupas / spalling' },
  { key: '3_bukan_dinding', label: 'Bukan foto dinding' },
];

export const STRUCTURE_CATEGORIES = ['Beton', 'Jembatan', 'Dinding', 'Jalan'];

export function isCrack(inspection) {
  return !(inspection?.predicted_class || '').toLowerCase().includes('tidak ada retakan');
}

export function isPatternWall(inspection) {
  return (inspection?.predicted_class || '').toLowerCase().includes('pola tembok');
}

export function needsCheck(inspection) {
  return !isCrack(inspection) && !isPatternWall(inspection) && Boolean(inspection?.review_flag);
}

export function conditionLabel(inspection) {
  const cls = inspection?.predicted_class || '';
  if (needsCheck(inspection)) return 'Perlu dicek langsung';
  if (!isCrack(inspection)) {
    const detail = cls.match(/\((.*)\)/)?.[1];
    return detail ? `Tidak ada retakan (${detail.toLowerCase()})` : 'Tidak ada retakan';
  }
  return 'Retak';
}

export function formatPercent(value, digits = 1) {
  return `${((value || 0) * 100).toFixed(digits)}%`;
}
