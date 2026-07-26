import {
  Body,
  Controller,
  HttpCode,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { currentTenant } from 'src/common/tenant-context';
import { TenantsService } from '../tenants/tenants.service';
import { StorageUsageService } from './storage-usage.service';
import { ReleaseStorageDto, ReserveStorageDto } from './dto/storage.dto';

/**
 * Contador de uso de storage por loja. Consumido pelo BFF de upload: em vez de
 * listar todos os objetos do tenant a cada envio, a loja reserva/devolve bytes
 * contra um contador atômico. A QUOTA é resolvida aqui pelo plano — o cliente
 * nunca a informa.
 */
@ApiTags('storage')
@Controller('storage')
export class StorageController {
  constructor(
    private readonly usage: StorageUsageService,
    private readonly tenants: TenantsService,
  ) {}

  @Post('reserve')
  @Roles('master', 'gerente')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reserva atômica de quota de storage para um upload.' })
  async reserve(@Body() dto: ReserveStorageDto) {
    const quotaBytes = await this.quotaBytes();
    const result = await this.usage.reserve(
      dto.bytes,
      quotaBytes,
      dto.seedUsedBytes,
    );
    return { ...result, quotaBytes };
  }

  @Post('release')
  @Roles('master', 'gerente')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Devolve bytes reservados quando o upload falha após a reserva.',
  })
  async release(@Body() dto: ReleaseStorageDto) {
    return this.usage.release(dto.bytes);
  }

  /** Teto de storage do plano efetivo da loja atual (fonte da verdade). */
  private async quotaBytes(): Promise<number> {
    const ctx = currentTenant();
    const tenant = ctx ? await this.tenants.findById(ctx.tenantId) : null;
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    return this.tenants.limitsFor(tenant.effectivePlan).maxStorageBytes;
  }
}
