import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The lifecycle of the order of a small business:
 *
 * - `orders.businessId` is the business the order belongs to. It is the
 *   boundary of the authorization of the staff: the employees see the orders
 *   of the business, not only the ones of the products they published. It is
 *   backfilled from the creator of the product, which is the only business
 *   that could be behind an order until now.
 * - `orders.deliveryChannel` is **where** the order is delivered: `DELIVERY`
 *   (a domicilio, dispatched by the business) or `PICKUP` (recojo en tienda).
 * - `orders.paymentMethod` is **how** it is paid: `YAPE` or `CASH`. It is a
 *   different axis: Yape is a way to pay, not a way to deliver.
 * - `orders.paymentStatus` is what the business knows about the payment:
 *   `PENDING` until an employee confirms it (`PAID`), with `paidAt` sealing
 *   the moment.
 *
 * `status` keeps its meaning (the preparation/delivery state: PENDIENTE →
 * LISTO → ENTREGADO) and `ENTREGADO` covers "entregado" and "recogido",
 * depending on the channel.
 */
export class OrderLifecycle1700000013000 implements MigrationInterface {
  name = 'OrderLifecycle1700000013000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "orders_delivery_channel_enum" AS ENUM ('DELIVERY', 'PICKUP')
    `);
    await queryRunner.query(`
      CREATE TYPE "orders_payment_method_enum" AS ENUM ('YAPE', 'CASH')
    `);
    await queryRunner.query(`
      CREATE TYPE "orders_payment_status_enum" AS ENUM ('PENDING', 'PAID')
    `);

    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN "businessId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN "deliveryChannel" "orders_delivery_channel_enum" NOT NULL DEFAULT 'DELIVERY'`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN "paymentMethod" "orders_payment_method_enum" NOT NULL DEFAULT 'CASH'`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN "paymentStatus" "orders_payment_status_enum" NOT NULL DEFAULT 'PENDING'`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN "paidAt" TIMESTAMP WITH TIME ZONE`,
    );

    // The business of an order is the business of the staff that published
    // the product: until now that was the only possible owner of the order.
    await queryRunner.query(`
      UPDATE "orders" o
      SET "businessId" = u."businessId"
      FROM "products" p
      JOIN "users" u ON u.id = p."createdById"
      WHERE o."productId" = p.id
    `);

    const withoutBusiness = await queryRunner.query(`
      SELECT COUNT(*)::int AS count FROM "orders" WHERE "businessId" IS NULL
    `);
    const orphans = Number(withoutBusiness?.[0]?.count ?? 0);
    if (orphans > 0) {
      throw new Error(
        `Cannot apply OrderLifecycle: ${orphans} order(s) have no business. ` +
          `Delete the orphan orders first.`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "businessId" SET NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD CONSTRAINT "FK_orders_businessId"
      FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE RESTRICT
    `);

    // The board of the business lists the orders of the business filtered by
    // state and date, so the index follows that access path.
    await queryRunner.query(`
      CREATE INDEX "IDX_orders_businessId_createdAt"
      ON "orders" ("businessId", "createdAt" DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_orders_businessId_paymentStatus"
      ON "orders" ("businessId", "paymentStatus")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_orders_businessId_paymentStatus"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_orders_businessId_createdAt"`);
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "FK_orders_businessId"`,
    );
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "paidAt"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "paymentStatus"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "paymentMethod"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "deliveryChannel"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "businessId"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "orders_payment_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "orders_payment_method_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "orders_delivery_channel_enum"`);
  }
}
