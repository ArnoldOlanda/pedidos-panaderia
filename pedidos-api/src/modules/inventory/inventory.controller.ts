import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtUser } from '../auth/strategies/jwt.strategy';
import { CreateCountDto } from './dto/create-count.dto';
import { CreateWasteDto } from './dto/create-waste.dto';
import { MovementsQueryDto } from './dto/movements-query.dto';
import { UpdateMinStockDto } from './dto/update-min-stock.dto';
import {
  InventoryService,
  type CountView,
  type InventoryItemView,
  type InventoryView,
  type MovementView,
  type WasteView,
} from './inventory.service';

interface AuthedRequest extends Request {
  user: JwtUser;
}

/**
 * The inventory of the business.
 *
 * The team reads it: knowing what is left of each ingredient is part of the
 * daily work. The minimum is the owner's number, so only the owner writes
 * it, the same way the waste and the count are his.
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
   * The ledger of the movements of the stock.
   */
  @Get('movements')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  movements(@Query() filters: MovementsQueryDto): Promise<MovementView[]> {
    return this.service.movements(filters);
  }

  /**
   * The counts of the store, the most recent first.
   */
  @Get('counts')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  counts(): Promise<CountView[]> {
    return this.service.listCounts();
  }

  /**
   * Registers a physical count of the store.
   */
  @Post('counts')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER')
  @HttpCode(201)
  count(
    @Body() dto: CreateCountDto,
    @Req() req: AuthedRequest,
  ): Promise<CountView> {
    return this.service.count(
      {
        countedAt: dto.countedAt ? dto.countedAt.toISOString() : null,
        notes: dto.notes ?? null,
        lines: dto.lines,
      },
      req.user.id,
    );
  }

  /**
   * Registers the waste of an ingredient.
   */
  @Post('waste')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER')
  @HttpCode(201)
  waste(
    @Body() dto: CreateWasteDto,
    @Req() req: AuthedRequest,
  ): Promise<WasteView> {
    return this.service.waste(
      {
        ingredientId: dto.ingredientId,
        quantity: dto.quantity,
        reason: dto.reason,
        notes: dto.notes ?? null,
      },
      req.user.id,
    );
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
