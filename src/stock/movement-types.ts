export const MOVEMENT_TYPES = ['receipt', 'write-off'] as const;

export type MovementType = (typeof MOVEMENT_TYPES)[number];
