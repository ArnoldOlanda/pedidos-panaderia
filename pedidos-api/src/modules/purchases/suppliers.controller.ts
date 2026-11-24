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
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { SuppliersService, type SupplierView } from './suppliers.service';

/**
 * The catalog of the suppliers.
 *
 * It belongs to the business and it is written by the team: the buyer stays
 * out of it.
 */
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly service: SuppliersService) {}

  /**
   * The suppliers, with how many purchases each one has.
   */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  list(): Promise<SupplierView[]> {
    return this.service.list();
  }

  /**
   * Registers a supplier.
   */
  @Post()
  @HttpCode(201)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  create(@Body() dto: CreateSupplierDto): Promise<SupplierView> {
    return this.service.create(dto);
  }

  /**
   * Changes a supplier.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSupplierDto,
  ): Promise<SupplierView> {
    return this.service.update(id, dto);
  }

  /**
   * Removes a supplier that has no purchases registered.
   */
  @Delete(':id')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(id);
  }
}
