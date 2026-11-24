import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import type { JwtUser } from '../auth/strategies/jwt.strategy';
import { CreateIngredientDto } from './dto/create-ingredient.dto';
import { UpdateIngredientDto } from './dto/update-ingredient.dto';
import { Ingredient } from './ingredient.entity';
import { AllowedUnitPair } from './ingredient-units';
import { IngredientsService } from './ingredients.service';
import { InventoryService, type PurchaseView } from '../inventory/inventory.service';
import { CreatePurchaseDto } from '../inventory/dto/create-purchase.dto';
import { PurchasesService } from '../purchases/purchases.service';

interface AuthedRequest extends Request {
  user: JwtUser;
}

@Controller('ingredients')
export class IngredientsController {
  constructor(
    private readonly service: IngredientsService,
    private readonly inventory: InventoryService,
    private readonly purchases: PurchasesService,
  ) {}

  /**
   * The ingredients of the business, with their costs.
   *
   * The employee needs to read them to put a price to a product, so the
   * readings belong to the staff of the business. The buyer has no business
   * there: the costs are not for the public catalog.
   */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  list(): Promise<Ingredient[]> {
    return this.service.list();
  }

  // Declared before GET /:id so "units" is not captured by the param route.
  @Get('units')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  listAllowedUnitPairs(): readonly AllowedUnitPair[] {
    return this.service.listAllowedUnitPairs();
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<Ingredient> {
    return this.service.findOne(id);
  }

  /**
   * Registers a purchase to a supplier.
   *
   * The purchase is the price of the ingredient from now on: the recipes
   * that use it are recalculated and their products are repriced. It also
   * creates the header of the purchase, with a single line: a purchase is
   * always a document.
   */
  @Post(':id/purchases')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  @HttpCode(201)
  createPurchase(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreatePurchaseDto,
    @Req() req: AuthedRequest,
  ): Promise<PurchaseView> {
    return this.purchases.registerPurchase(id, dto, req.user.id);
  }

  /**
   * The purchases of an ingredient, the most recent first.
   */
  @Get(':id/purchases')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  listPurchases(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<PurchaseView[]> {
    return this.inventory.listPurchases(id);
  }

  @Post()
  @HttpCode(201)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  create(@Body() dto: CreateIngredientDto): Promise<Ingredient> {
    return this.service.create(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateIngredientDto,
  ): Promise<Ingredient> {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(id);
  }
}
