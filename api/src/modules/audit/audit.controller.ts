import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { AuditService } from './audit.service';
import { AuditAction } from './schemas/audit-log.schema';

@ApiTags('audit')
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  /**
   * Trilha de auditoria da loja. Só `master`: o histórico expõe o que cada
   * membro da equipe fez, e um gerente não deve auditar os colegas.
   */
  @Get()
  @Roles('master')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Histórico de ações administrativas da loja.' })
  async list(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('action') action?: AuditAction,
  ) {
    return this.audit.list(
      Math.max(1, Number(page) || 1),
      Math.min(100, Number(limit) || 50),
      action,
    );
  }
}
