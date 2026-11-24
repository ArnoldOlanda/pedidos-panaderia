import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The lines of an order.
 *
 * An order was one product: `orders.productId`, `orders.quantity`,
 * `orders.unitPrice` and `orders.productName` lived in the order itself.
 * A cart is a purchase of **several** products, so the order becomes the
 * header (the buyer, the channel, the payment, the state) and the products
 * move to their own rows.
 *
 * - `order_items` is one row per product of the purchase: how many, and the
 *   **snapshot** of the price and the name of the day. The catalog can be
 *   repriced later; the order keeps what was charged.
 * - `order_items.position` is the place of the line in the cart: the first
 *   product the buyer added is the first line. It is what makes the revert
 *   deterministic: the lines of one order are written in the same
 *   transaction and share the same `createdAt`, so ordering by the moment
 *   alone would let a random uuid decide which line survives.
 * - The price is stored **once**: the order no longer carries its own
 *   `unitPrice`/`productName`, because two truths of the price is the defect
 *   that `catalogo-permanente` already paid for.
 *
 * The `down` is **best effort**: an order with several lines cannot be
 * expressed in the old model (one product per order), so it comes back with
 * its **first** line. The rows of the lines are gone after the revert.
 */
export class OrderItems1700000017000 implements MigrationInterface {
  name = 'OrderItems1700000017000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "orderId" uuid NOT NULL,
        "productId" uuid NOT NULL,
        "position" int NOT NULL DEFAULT 0,
        "quantity" int NOT NULL,
        "unitPrice" double precision NOT NULL,
        "productName" varchar(200) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_order_items_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_order_items_orderId" FOREIGN KEY ("orderId")
          REFERENCES "orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_order_items_productId" FOREIGN KEY ("productId")
          REFERENCES "products"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_order_items_quantity_positive" CHECK ("quantity" > 0),
        CONSTRAINT "CHK_order_items_position_nonnegative" CHECK ("position" >= 0)
      )
    `);
    // The lines of an order are read together, and the orders of a product
    // are read together: the indexes follow those two access paths.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_items_orderId"
      ON "order_items" ("orderId")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_items_productId"
      ON "order_items" ("productId")
    `);

    // The place of the line in the cart. It is added here and not in the
    // `CREATE TABLE` because a base that already has the table (the
    // migration applied by an earlier version of it) does not have the
    // column: without this, the code would ask for a column that is not
    // there.
    await queryRunner.query(`
      ALTER TABLE "order_items"
      ADD COLUMN IF NOT EXISTS "position" int NOT NULL DEFAULT 0
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'CHK_order_items_position_nonnegative'
            AND conrelid = 'order_items'::regclass
        ) THEN
          ALTER TABLE "order_items"
            ADD CONSTRAINT "CHK_order_items_position_nonnegative"
            CHECK ("position" >= 0);
        END IF;
      END $$;
    `);

    // Every order that exists becomes one line: the order it was, with the
    // price and the name it was charged.
    //
    // The copy only happens when the order **still has** its product: a base
    // that is already migrated does not have those columns anymore, and the
    // query would not even parse. The copy is also only for the orders that
    // do not have a line yet, so applying the migration again does not
    // duplicate them.
    const hasProductColumns = await queryRunner.query(`
      SELECT COUNT(*)::int AS count
      FROM information_schema.columns
      WHERE table_name = 'orders' AND column_name = 'productId'
    `);
    if (Number(hasProductColumns?.[0]?.count ?? 0) > 0) {
      await queryRunner.query(`
        INSERT INTO "order_items"
          ("orderId", "productId", "position", "quantity", "unitPrice", "productName", "createdAt")
        SELECT o."id", o."productId", 0, o."quantity", o."unitPrice", o."productName", o."createdAt"
        FROM "orders" o
        WHERE NOT EXISTS (SELECT 1 FROM "order_items" i WHERE i."orderId" = o."id")
      `);

      const missing = await queryRunner.query(`
        SELECT COUNT(*)::int AS count FROM "orders" o
        WHERE NOT EXISTS (SELECT 1 FROM "order_items" i WHERE i."orderId" = o."id")
      `);
      const orphans = Number(missing?.[0]?.count ?? 0);
      if (orphans > 0) {
        throw new Error(
          `Cannot apply OrderItems: ${orphans} order(s) have no line. ` +
            `The backfill did not cover every order.`,
        );
      }
    }

    // The order keeps the buyer, the channel, the payment and the state.
    // The product and its price move to the lines.
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "FK_orders_productId"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_orders_productId"`);
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "CHK_orders_quantity_positive"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "productName"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "unitPrice"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "quantity"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "productId"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The columns come back nullable first: the rows are filled from the
    // lines, and only then do they become mandatory.
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "productId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "quantity" int`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "unitPrice" double precision`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "productName" varchar(200)`,
    );

    // An order with several lines cannot go back to the old model: the
    // **first** line is the one that comes back, and the first line is the
    // one the buyer put in the cart first (`position`).
    //
    // The `position` column is read only when it is there: the migration can
    // be reverted on a base that was migrated by the previous version of it
    // (the one without `position`), and the revert still has to work.
    const hasPosition = await queryRunner.query(`
      SELECT COUNT(*)::int AS count
      FROM information_schema.columns
      WHERE table_name = 'order_items' AND column_name = 'position'
    `);
    const positionColumn =
      Number(hasPosition?.[0]?.count ?? 0) > 0 ? '"position", ' : '';

    await queryRunner.query(`
      UPDATE "orders" o
      SET "productId" = i."productId",
          "quantity" = i."quantity",
          "unitPrice" = i."unitPrice",
          "productName" = i."productName"
      FROM (
        SELECT DISTINCT ON ("orderId")
          "orderId", "productId", "quantity", "unitPrice", "productName"
        FROM "order_items"
        ORDER BY "orderId", ${positionColumn}"createdAt", "id"
      ) i
      WHERE i."orderId" = o."id"
    `);

    const withoutLine = await queryRunner.query(`
      SELECT COUNT(*)::int AS count FROM "orders"
      WHERE "productId" IS NULL
    `);
    const orphans = Number(withoutLine?.[0]?.count ?? 0);
    if (orphans > 0) {
      throw new Error(
        `Cannot revert OrderItems: ${orphans} order(s) have no line to ` +
          `rebuild the product from. The orders of a cart cannot be ` +
          `expressed in the one-product-per-order model.`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "productId" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "quantity" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "unitPrice" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "productName" SET NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD CONSTRAINT "CHK_orders_quantity_positive" CHECK ("quantity" > 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD CONSTRAINT "FK_orders_productId" FOREIGN KEY ("productId")
      REFERENCES "products"("id") ON DELETE RESTRICT
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_orders_productId" ON "orders" ("productId")
    `);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_order_items_productId"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_order_items_orderId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "order_items"`);
  }
}
