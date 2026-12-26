import { z } from 'zod';

function toThousandths(quantity: number): number {
  return Math.round(quantity * 1000);
}

export function fromThousandths(thousandths: number): number {
  return thousandths / 1000;
}

export const quantitySchema = z
  .number()
  .positive('Quantity must be greater than zero')
  .transform((quantity, ctx) => {
    const thousandths = toThousandths(quantity);
    if (fromThousandths(thousandths) !== quantity) {
      ctx.addIssue({ code: 'custom', message: 'Quantity must have at most 3 decimal places' });
      return z.NEVER;
    }
    if (!Number.isSafeInteger(thousandths)) {
      ctx.addIssue({ code: 'custom', message: 'Quantity is too large' });
      return z.NEVER;
    }
    return thousandths;
  });
