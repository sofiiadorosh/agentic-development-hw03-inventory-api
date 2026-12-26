import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { isUniqueViolation } from '../db/errors.js';
import { products, stockMovements } from '../db/schema.js';
import type { Employee } from '../employees/employee.js';
import type { MovementType } from './movement-types.js';
import { fromThousandths, quantitySchema } from './quantity.js';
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

export interface StockMovement {
  id: number;
  type: MovementType;
  quantity: number;
  note: string | null;
  recordedAt: Date;
  recordedBy: { id: number; name: string };
}

const MAX_NOTE_LENGTH = 500;

const newMovementSchema = z.object({
  quantity: quantitySchema,
  note: z
    .string()
    .trim()
    .max(MAX_NOTE_LENGTH, `Note must be at most ${MAX_NOTE_LENGTH} characters`)
    .optional(),
});

export type RegisterProductResult =
  | { ok: true; product: Product }
  | { ok: false; reason: 'invalid'; error: z.ZodError }
  | { ok: false; reason: 'sku-in-use' };

export type FindProductResult =
  { ok: true; product: Product; stockLevel: number } | { ok: false; reason: 'product-not-found' };

export type RecordMovementResult =
  | { ok: true; movement: StockMovement }
  | { ok: false; reason: 'invalid'; error: z.ZodError }
  | { ok: false; reason: 'product-not-found' };

export interface Stock {
  registerProduct(input: unknown): RegisterProductResult;
  findProduct(id: string): FindProductResult;
  recordReceipt(id: string, input: unknown, recordedBy: Employee): RecordMovementResult;
}

const PRODUCT_ID_PATTERN = /^[1-9][0-9]*$/;

function parseProductId(id: string): number | null {
  if (!PRODUCT_ID_PATTERN.test(id)) return null;
  const parsed = Number(id);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function createStock(db: Db, { now }: { now: () => Date }): Stock {
  function productExists(productId: number): boolean {
    const row = db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, productId))
      .get();
    return row !== undefined;
  }

  function stockLevelThousandths(productId: number): number {
    const row = db
      .select({
        total: sql<number>`coalesce(sum(case ${stockMovements.type}
          when 'receipt' then ${stockMovements.quantityThousandths}
          else -${stockMovements.quantityThousandths} end), 0)`.mapWith(Number),
      })
      .from(stockMovements)
      .where(eq(stockMovements.productId, productId))
      .get();
    return row?.total ?? 0;
  }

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
      return {
        ok: true,
        product,
        stockLevel: fromThousandths(stockLevelThousandths(productId)),
      };
    },

    recordReceipt(id, input, recordedBy) {
      const productId = parseProductId(id);
      if (productId === null || !productExists(productId)) {
        return { ok: false, reason: 'product-not-found' };
      }

      const parsed = newMovementSchema.safeParse(input);
      if (!parsed.success) return { ok: false, reason: 'invalid', error: parsed.error };
      const { quantity: quantityThousandths, note } = parsed.data;

      const [row] = db
        .insert(stockMovements)
        .values({
          productId,
          type: 'receipt',
          quantityThousandths,
          note: note || null,
          recordedBy: recordedBy.id,
          recordedAt: now(),
        })
        .returning()
        .all();
      if (!row) throw new Error('Insert returned no row');

      return {
        ok: true,
        movement: {
          id: row.id,
          type: row.type,
          quantity: fromThousandths(row.quantityThousandths),
          note: row.note,
          recordedAt: row.recordedAt,
          recordedBy: { id: recordedBy.id, name: recordedBy.name },
        },
      };
    },
  };
}
