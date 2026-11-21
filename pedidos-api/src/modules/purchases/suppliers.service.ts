import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { IngredientPurchase } from '../inventory/ingredient-purchase.entity';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { PurchaseOrder } from './purchase-order.entity';
import { purchaseLineTotal } from './purchase-line';
import { Supplier } from './supplier.entity';

/**
 * A supplier of the catalog, as the panel sees it.
 *
 * The numbers are the ones of the history of the supplier: how many
 * purchases were made to it, when was the last one and how much was spent.
 */
export interface SupplierView {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  /** How many purchases were registered to this supplier. */
  purchasesCount: number;
  /** The day of the last purchase, or `null` when there is none. */
  lastPurchaseAt: string | null;
  /** How much was spent, in money. */
  totalSpent: number;
  createdAt: string;
}

const NAME_TAKEN = 'Ya existe un proveedor con ese nombre';
const HAS_PURCHASES =
  'El proveedor tiene compras registradas: no se puede eliminar';

/**
 * The catalog of the suppliers.
 *
 * A supplier is not deleted when it has purchases registered: the history
 * of what was bought is not broken by a supplier that changes its name or
 * disappears from the list.
 */
@Injectable()
export class SuppliersService {
  constructor(
    @InjectRepository(Supplier)
    private readonly suppliers: Repository<Supplier>,
    @InjectRepository(PurchaseOrder)
    private readonly orders: Repository<PurchaseOrder>,
    @InjectRepository(IngredientPurchase)
    private readonly purchases: Repository<IngredientPurchase>,
  ) {}

  /**
   * The catalog, with the numbers of every supplier.
   */
  async list(): Promise<SupplierView[]> {
    const rows = await this.suppliers.find({ order: { name: 'ASC' } });
    return this.withStats(rows);
  }

  /**
   * Registers a supplier.
   *
   * The name is unique without case mattering: "Panadería" and "panaderia"
   * are the same shop.
   */
  async create(dto: CreateSupplierDto): Promise<SupplierView> {
    const name = this.normalizeName(dto.name);
    await this.assertNameIsFree(name);
    const supplier = this.suppliers.create({
      name,
      phone: this.optionalText(dto.phone),
      notes: this.optionalText(dto.notes),
    });
    const saved = await this.suppliers.save(supplier);
    const [view] = await this.withStats([saved]);
    return view;
  }

  /**
   * Changes a supplier.
   *
   * What is not sent stays as it is; `null` clears the phone or the notes.
   */
  async update(id: string, dto: UpdateSupplierDto): Promise<SupplierView> {
    const supplier = await this.findOne(id);
    if (dto.name !== undefined && dto.name !== null) {
      const name = this.normalizeName(dto.name);
      await this.assertNameIsFree(name, id);
      supplier.name = name;
    }
    if (dto.phone !== undefined) {
      supplier.phone = this.optionalText(dto.phone);
    }
    if (dto.notes !== undefined) {
      supplier.notes = this.optionalText(dto.notes);
    }
    const saved = await this.suppliers.save(supplier);
    const [view] = await this.withStats([saved]);
    return view;
  }

  /**
   * Removes a supplier.
   *
   * A supplier with purchases registered is not removed: the purchases
   * keep the name of the shop the day they were made, and the answer is a
   * 409 with a message that says why.
   */
  async remove(id: string): Promise<void> {
    await this.findOne(id);
    const purchases = await this.orders.count({ where: { supplierId: id } });
    if (purchases > 0) {
      throw new ConflictException(HAS_PURCHASES);
    }
    await this.suppliers.delete({ id });
  }

  /**
   * The supplier of the catalog with that name, without case mattering.
   *
   * It is how a purchase typed by hand finds the shop it was made to.
   */
  async findByName(name: string): Promise<Supplier | null> {
    return this.findByNameExcept(name);
  }

  private async findOne(id: string): Promise<Supplier> {
    const supplier = await this.suppliers.findOne({ where: { id } });
    if (!supplier) {
      throw new NotFoundException('El proveedor no existe');
    }
    return supplier;
  }

  private async findByNameExcept(
    name: string,
    exceptId?: string,
  ): Promise<Supplier | null> {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const query = this.suppliers
      .createQueryBuilder('s')
      .where('LOWER(s."name") = LOWER(:name)', { name: trimmed });
    if (exceptId) {
      query.andWhere('s."id" != :id', { id: exceptId });
    }
    return query.getOne();
  }

  /**
   * Refuses a name that is already taken by another supplier.
   */
  private async assertNameIsFree(
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const existing = await this.findByNameExcept(name, exceptId);
    if (existing && existing.id !== exceptId) {
      throw new ConflictException(NAME_TAKEN);
    }
  }

  private normalizeName(name: string): string {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      throw new BadRequestException('El nombre del proveedor es obligatorio');
    }
    return trimmed;
  }

  /**
   * An optional text: what is not written stays empty.
   */
  private optionalText(value?: string | null): string | null {
    if (value === undefined || value === null) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  /**
   * The catalog with the numbers of every supplier: how many purchases,
   * when was the last one and how much was spent.
   */
  private async withStats(rows: Supplier[]): Promise<SupplierView[]> {
    if (rows.length === 0) return [];

    const orders = await this.orders.find({
      where: { supplierId: In(rows.map((row) => row.id)) },
    });
    const orderIds = orders.map((order) => order.id);
    const lines = orderIds.length
      ? await this.purchases.find({
          where: { purchaseOrderId: In(orderIds) },
          relations: { ingredient: true },
        })
      : [];

    const ordersBySupplier = new Map<string, PurchaseOrder[]>();
    for (const order of orders) {
      const own = ordersBySupplier.get(order.supplierId ?? '') ?? [];
      own.push(order);
      ordersBySupplier.set(order.supplierId ?? '', own);
    }

    const linesByOrder = new Map<string, IngredientPurchase[]>();
    for (const line of lines) {
      const own = linesByOrder.get(line.purchaseOrderId) ?? [];
      own.push(line);
      linesByOrder.set(line.purchaseOrderId, own);
    }

    return rows.map((supplier) => {
      const own = ordersBySupplier.get(supplier.id) ?? [];
      let lastPurchaseAt: string | null = null;
      let totalSpent = 0;
      for (const order of own) {
        const stamp = order.purchasedAt.toISOString();
        if (lastPurchaseAt === null || stamp > lastPurchaseAt) {
          lastPurchaseAt = stamp;
        }
        for (const line of linesByOrder.get(order.id) ?? []) {
          totalSpent += purchaseLineTotal(line);
        }
      }
      return {
        id: supplier.id,
        name: supplier.name,
        phone: supplier.phone ?? null,
        notes: supplier.notes ?? null,
        purchasesCount: own.length,
        lastPurchaseAt,
        totalSpent,
        createdAt: supplier.createdAt.toISOString(),
      };
    });
  }
}
