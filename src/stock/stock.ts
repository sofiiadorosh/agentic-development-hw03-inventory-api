import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { isUniqueViolation } from '../db/errors.js';
import { products } from '../db/schema.js';
import { UNITS, type Unit } from './units.js';

const MAX_NAME_LENGTH = 200;

export interface Product {
  id: number;
  name: string;
  sku: string;
  unit: Unit;
}

const productColumns = {
  id: products.id,
  name: products.name,
  sku: products.sku,
  unit: products.unit,
};

const newProductSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name must not be empty')
    .max(MAX_NAME_LENGTH, `Name must be at most ${MAX_NAME_LENGTH} characters`),
  sku: z
    .string()
    .trim()
    .min(1, 'SKU must not be empty')
    .transform((sku) => sku.toUpperCase()),
  unit: z.enum(UNITS),
});

export type RegisterProductResult =
  | { ok: true; product: Product }
  | { ok: false; reason: 'invalid'; error: z.ZodError }
  | { ok: false; reason: 'sku-in-use' };

export type FindProductResult =
  { ok: true; product: Product; stockLevel: number } | { ok: false; reason: 'product-not-found' };

export interface Stock {
  registerProduct(input: unknown): RegisterProductResult;
  /** Takes the id as it came in the URL: anything but a positive integer is not found. */
  findProduct(id: string): FindProductResult;
}

const PRODUCT_ID_PATTERN = /^[1-9][0-9]*$/;

function parseProductId(id: string): number | null {
  if (!PRODUCT_ID_PATTERN.test(id)) return null;
  const parsed = Number(id);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function createStock(db: Db, { now }: { now: () => Date }): Stock {
  return {
    registerProduct(input) {
      const parsed = newProductSchema.safeParse(input);
      if (!parsed.success) return { ok: false, reason: 'invalid', error: parsed.error };

      try {
        const [product] = db
          .insert(products)
          .values({ ...parsed.data, createdAt: now() })
          .returning(productColumns)
          .all();
        if (!product) throw new Error('Insert returned no row');
        return { ok: true, product };
      } catch (err) {
        if (isUniqueViolation(err)) return { ok: false, reason: 'sku-in-use' };
        throw err;
      }
    },

    findProduct(id) {
      const productId = parseProductId(id);
      if (productId === null) return { ok: false, reason: 'product-not-found' };

      const product = db
        .select(productColumns)
        .from(products)
        .where(eq(products.id, productId))
        .get();
      if (!product) return { ok: false, reason: 'product-not-found' };
      // No Stock Movements can be recorded yet, so every Product's Stock Level is zero.
      return { ok: true, product, stockLevel: 0 };
    },
  };
}
