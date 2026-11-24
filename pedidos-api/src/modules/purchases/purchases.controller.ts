import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { PurchasesQueryDto } from './dto/purchases-query.dto';
import { PurchasesService, type PurchaseOrderView } from './purchases.service';

interface AuthedRequest extends Request {
  user: JwtUser;
}

/**
 * The purchases of the business.
 *
 * A purchase is a document of the business: the team reads it and the team
 * writes it. The buyer stays out of it, the same way the buyer stays out of
 * the costs of the catalog.
 */
@Controller('purchases')
export class PurchasesController {
  constructor(private readonly service: PurchasesService) {}

  /**
   * The purchases, the most recent first.
   */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  list(@Query() filters: PurchasesQueryDto): Promise<PurchaseOrderView[]> {
    return this.service.list(filters);
  }

  /**
   * One purchase, with its lines.
   */
  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<PurchaseOrderView> {
    return this.service.findOne(id);
  }

  /**
   * Registers a purchase with its lines.
   *
   * The header, its lines, the new price of the ingredients and the
   * repricing of the recipes are written together or not at all.
   */
  @Post()
  @HttpCode(201)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  create(
    @Body() dto: CreatePurchaseOrderDto,
    @Req() req: AuthedRequest,
  ): Promise<PurchaseOrderView> {
    return this.service.create(dto, req.user.id);
  }
}
