import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { isUniqueViolation } from '../db/errors.js';
import { employees, products, stockMovements } from '../db/schema.js';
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
  | { ok: false; reason: 'product-not-found' }
  | { ok: false; reason: 'insufficient-stock'; available: number };

export interface MovementHistoryEntry extends StockMovement {
  stockLevelAfter: number;
}

export type MovementHistoryResult =
  { ok: true; movements: MovementHistoryEntry[] } | { ok: false; reason: 'product-not-found' };

export interface ProductStockLevel {
  product: Product;
  stockLevel: number;
}

export interface Stock {
  registerProduct(input: unknown): RegisterProductResult;
  findProduct(id: string): FindProductResult;
  listStockLevels(): ProductStockLevel[];
  recordReceipt(id: string, input: unknown, recordedBy: Employee): RecordMovementResult;
  recordWriteOff(id: string, input: unknown, recordedBy: Employee): RecordMovementResult;
  listMovements(id: string): MovementHistoryResult;
}

const stockLevelThousandthsSql = sql<number>`coalesce(sum(case ${stockMovements.type}
  when 'receipt' then ${stockMovements.quantityThousandths}
  else -${stockMovements.quantityThousandths} end), 0)`.mapWith(Number);

type DbTransaction = Parameters<Parameters<Db['transaction']>[0]>[0];
type Executor = Db | DbTransaction;

const PRODUCT_ID_PATTERN = /^[1-9][0-9]*$/;

function parseProductId(id: string): number | null {
  if (!PRODUCT_ID_PATTERN.test(id)) return null;
  const parsed = Number(id);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function createStock(db: Db, { now }: { now: () => Date }): Stock {
  function productExists(executor: Executor, productId: number): boolean {
    const row = executor
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, productId))
      .get();
    return row !== undefined;
  }

  function stockLevelThousandths(executor: Executor, productId: number): number {
    const row = executor
      .select({ total: stockLevelThousandthsSql })
      .from(stockMovements)
      .where(eq(stockMovements.productId, productId))
      .get();
    return row?.total ?? 0;
  }

  function recordMovement(
    type: MovementType,
    id: string,
    input: unknown,
    recordedBy: Employee,
  ): RecordMovementResult {
    const productId = parseProductId(id);
    if (productId === null) return { ok: false, reason: 'product-not-found' };

    return db.transaction(
      (tx): RecordMovementResult => {
        if (!productExists(tx, productId)) return { ok: false, reason: 'product-not-found' };

        const parsed = newMovementSchema.safeParse(input);
        if (!parsed.success) return { ok: false, reason: 'invalid', error: parsed.error };
        const { quantity: quantityThousandths, note } = parsed.data;

        if (type === 'write-off') {
          const available = stockLevelThousandths(tx, productId);
          if (quantityThousandths > available) {
            return {
              ok: false,
              reason: 'insufficient-stock',
              available: fromThousandths(available),
            };
          }
        }

        const [row] = tx
          .insert(stockMovements)
          .values({
            productId,
            type,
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
      { behavior: 'immediate' },
    );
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
        stockLevel: fromThousandths(stockLevelThousandths(db, productId)),
      };
    },

    listStockLevels() {
      const rows = db
        .select({
          ...productColumns,
          stockLevelThousandths: stockLevelThousandthsSql,
        })
        .from(products)
        .leftJoin(stockMovements, eq(stockMovements.productId, products.id))
        .groupBy(products.id)
        .orderBy(products.sku)
        .all();
      return rows.map(({ stockLevelThousandths, ...product }) => ({
        product,
        stockLevel: fromThousandths(stockLevelThousandths),
      }));
    },

    recordReceipt(id, input, recordedBy) {
      return recordMovement('receipt', id, input, recordedBy);
    },

    recordWriteOff(id, input, recordedBy) {
      return recordMovement('write-off', id, input, recordedBy);
    },

    listMovements(id) {
      const productId = parseProductId(id);
      if (productId === null || !productExists(db, productId)) {
        return { ok: false, reason: 'product-not-found' };
      }

      const rows = db
        .select({
          id: stockMovements.id,
          type: stockMovements.type,
          quantityThousandths: stockMovements.quantityThousandths,
          note: stockMovements.note,
          recordedAt: stockMovements.recordedAt,
          recordedBy: { id: employees.id, name: employees.name },
        })
        .from(stockMovements)
        .innerJoin(employees, eq(employees.id, stockMovements.recordedBy))
        .where(eq(stockMovements.productId, productId))
        .orderBy(stockMovements.id)
        .all();

      let levelThousandths = 0;
      const movements = rows.map(({ quantityThousandths, ...movement }) => {
        levelThousandths +=
          movement.type === 'receipt' ? quantityThousandths : -quantityThousandths;
        return {
          ...movement,
          quantity: fromThousandths(quantityThousandths),
          stockLevelAfter: fromThousandths(levelThousandths),
        };
      });
      return { ok: true, movements: movements.reverse() };
    },
  };
}
