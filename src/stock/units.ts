export const UNITS = ['pcs', 'kg', 'g', 'l', 'ml', 'm', 'pack'] as const;

export type Unit = (typeof UNITS)[number];
