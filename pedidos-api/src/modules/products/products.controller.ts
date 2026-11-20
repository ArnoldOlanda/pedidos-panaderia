import {
  Body,
  Controller,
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
import { ProductsService } from './products.service';
import type { CatalogProduct, PanelProduct } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductListingDto } from './dto/update-product-listing.dto';
import { UpdateProductStockDto } from './dto/update-product-stock.dto';
import { UpdateProductVisibilityDto } from './dto/update-product-visibility.dto';

interface AuthedRequest extends Request {
  user: JwtUser;
}

@Controller('products')
export class ProductsController {
  constructor(private readonly service: ProductsService) {}

  /**
   * The public catalog: the permanent entries of the menu.
   *
   * The exhausted ones are in it, marked as such; the hidden ones are out.
   */
  @Get('catalog')
  listCatalog(): Promise<CatalogProduct[]> {
    return this.service.listCatalog();
  }

  /**
   * The catalog of the business, for the panel.
   *
   * Every employee of the business sees the whole catalog with its numbers
   * (cost, price and profit) and can move the products in and out of it.
   */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  listPanel(): Promise<PanelProduct[]> {
    return this.service.listPanel();
  }

  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<CatalogProduct> {
    return this.service.findOnePublic(id);
  }

  /**
   * Publishes a product.
   *
   * The price comes from the recipe: the client does not send it.
   */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  @HttpCode(201)
  create(
    @Body() dto: CreateProductDto,
    @Req() req: AuthedRequest,
  ): Promise<PanelProduct> {
    return this.service.create(dto, req.user.id);
  }

  /**
   * Changes the listing of a product: its name, its photograph and its
   * description.
   *
   * The price is not part of it: it comes from the recipe. The visibility
   * and the stock control have their own routes.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  @HttpCode(200)
  updateListing(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateProductListingDto,
  ): Promise<PanelProduct> {
    return this.service.updateListing(id, dto);
  }

  /**
   * Moves a product in the catalog: visible, hidden or exhausted.
   */
  @Patch(':id/visibility')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  @HttpCode(200)
  setVisibility(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateProductVisibilityDto,
  ): Promise<PanelProduct> {
    return this.service.setVisibility(id, dto);
  }

  /**
   * Turns the stock control of the product on or off.
   *
   * With the control on, the product is sold with the units of its
   * production batches; with it off, it is ordered as it always was.
   */
  @Patch(':id/stock')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  @HttpCode(200)
  setStockTracked(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateProductStockDto,
  ): Promise<PanelProduct> {
    return this.service.setStockTracked(id, dto);
  }
}
