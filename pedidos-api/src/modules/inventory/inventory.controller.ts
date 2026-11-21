import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UpdateMinStockDto } from './dto/update-min-stock.dto';
import {
  InventoryService,
  type InventoryItemView,
  type InventoryView,
} from './inventory.service';

/**
 * The inventory of the business.
 *
 * The team reads it: knowing what is left of each ingredient is part of the
 * daily work. The minimum is the owner's number, so only the owner writes
 * it, the same way the waste and the count of P3 are his.
 */
@Controller('inventory')
export class InventoryController {
  constructor(private readonly service: InventoryService) {}

  /**
   * The whole inventory: what is left of each ingredient, what it is worth
   * and what has to be bought.
   */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  overview(): Promise<InventoryView> {
    return this.service.overview();
  }

  /**
   * The minimum of one ingredient.
   */
  @Patch('ingredients/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER')
  setMinStock(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateMinStockDto,
  ): Promise<InventoryItemView> {
    return this.service.setMinStock(id, dto.minStock);
  }
}
