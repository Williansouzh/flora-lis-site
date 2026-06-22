import { PartialType } from '@nestjs/swagger';
import { CreateProductDto } from './create-product.dto';

/** Atualização parcial de produto (todos os campos opcionais). */
export class UpdateProductDto extends PartialType(CreateProductDto) {}
