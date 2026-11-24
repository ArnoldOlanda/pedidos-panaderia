import {
  Body,
  Controller,
  Delete,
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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import type { JwtUser } from '../auth/strategies/jwt.strategy';
import {
  ProductionService,
  type BatchView,
  type BatchWasteView,
  type CostReportRow,
} from './production.service';
import { CreateBatchDto } from './dto/create-batch.dto';
import { CreateBatchWasteDto } from './dto/create-batch-waste.dto';
import { ProductionBatch } from './production-batch.entity';

interface AuthedRequest extends Request {
  user: JwtUser;
}

/**
 * The production of the business.
 *
 * It is the staff of the business that registers it: the batches are the
 * work of the kitchen, and the buyer never sees them.
 */
@Controller('production')
export class ProductionController {
  constructor(private readonly service: ProductionService) {}

  /**
   * Registers a batch of production.
   */
  @Post('batches')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  @HttpCode(201)
  create(
    @Body() dto: CreateBatchDto,
    @Req() req: AuthedRequest,
  ): Promise<ProductionBatch> {
    return this.service.create(dto, {
      id: req.user.id,
      businessId: req.user.businessId,
    });
  }

  /**
   * The batches of the business, the one that expires first on top.
   */
  @Get('batches')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  list(
    @Query('productId') productId: string | undefined,
    @Req() req: AuthedRequest,
  ): Promise<BatchView[]> {
    return this.service.list(
      { id: req.user.id, businessId: req.user.businessId },
      productId,
    );
  }

  /**
   * What the production really cost.
   */
  @Get('costs')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  costs(@Req() req: AuthedRequest): Promise<CostReportRow[]> {
    return this.service.costReport({
      id: req.user.id,
      businessId: req.user.businessId,
    });
  }

  /**
   * Writes off units of a batch: they cannot be sold anymore.
   */
  @Post('batches/:id/waste')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER')
  @HttpCode(201)
  writeOffBatch(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateBatchWasteDto,
    @Req() req: AuthedRequest,
  ): Promise<BatchWasteView> {
    return this.service.writeOffBatch(
      id,
      {
        quantity: dto.quantity,
        reason: dto.reason,
        notes: dto.notes ?? null,
      },
      { id: req.user.id, businessId: req.user.businessId },
    );
  }

  /**
   * Removes a batch that was loaded wrong.
   *
   * A batch with reservations does not go: those units are already
   * promised to an order.
   */
  @Delete('batches/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  @HttpCode(204)
  async remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: AuthedRequest,
  ): Promise<void> {
    await this.service.remove(id, {
      id: req.user.id,
      businessId: req.user.businessId,
    });
  }
}
