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
import { CategoriesService, type CategoryView } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

/**
 * The catalog of the categories.
 *
 * The list is public: the buyer needs it to filter the catalog. The
 * writes belong to the team of the business, the same team that writes the
 * products.
 */
@Controller('categories')
export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

  /**
   * The categories, with how many products of the public catalog each one
   * has.
   */
  @Get()
  list(): Promise<CategoryView[]> {
    return this.service.list();
  }

  /**
   * Registers a category.
   */
  @Post()
  @HttpCode(201)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  create(@Body() dto: CreateCategoryDto): Promise<CategoryView> {
    return this.service.create(dto);
  }

  /**
   * Changes a category: its name and its place in the catalog.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCategoryDto,
  ): Promise<CategoryView> {
    return this.service.update(id, dto);
  }

  /**
   * Removes a category. The products that were in it are left without one.
   */
  @Delete(':id')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(id);
  }
}
