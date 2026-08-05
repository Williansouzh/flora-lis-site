import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Ip,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { PlanFeature } from 'src/common/decorators/plan-feature.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import { AuditService } from '../audit/audit.service';
import { LoyaltyAccountsService } from './loyalty-accounts.service';
import { LoyaltyLedgerService } from './loyalty-ledger.service';
import { LoyaltyProgramService } from './loyalty-program.service';
import { LoyaltyService } from './loyalty.service';
import { AdjustLoyaltyDto } from './dto/adjust-loyalty.dto';
import { UpdateLoyaltyProgramDto } from './dto/update-loyalty-program.dto';

@ApiTags('loyalty')
@ApiBearerAuth()
@Controller('loyalty')
export class LoyaltyController {
  constructor(
    private readonly programs: LoyaltyProgramService,
    private readonly accounts: LoyaltyAccountsService,
    private readonly ledger: LoyaltyLedgerService,
    private readonly loyalty: LoyaltyService,
    private readonly audit: AuditService,
  ) {}

  // ——————————————————————— Painel da loja ———————————————————————

  @Get('program')
  @Roles(...ADMIN_ROLES)
  @PlanFeature('allowLoyalty')
  @ApiOperation({ summary: 'Configuração do programa de fidelidade (admin).' })
  async getProgram() {
    return { program: await this.programs.get() };
  }

  @Put('program')
  @Roles(...ADMIN_ROLES)
  @PlanFeature('allowLoyalty')
  @ApiOperation({ summary: 'Atualiza o programa de fidelidade (admin).' })
  async updateProgram(
    @Body() dto: UpdateLoyaltyProgramDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const program = await this.programs.update(dto);
    await this.audit.record({
      action: 'loyalty.program_updated',
      actor: user,
      ip,
      entity: 'loyaltyProgram',
      entityId: program.id as string,
      changedFields: Object.keys(dto),
      summary: 'Programa de fidelidade atualizado',
    });
    return { program };
  }

  @Get('accounts')
  @Roles(...ADMIN_ROLES)
  @PlanFeature('allowLoyalty')
  @ApiOperation({ summary: 'Clientes do programa, do mais valioso ao menos (admin).' })
  async listAccounts(@Query() query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { items, total } = await this.accounts.findAllPaginated(page, limit);
    return { accounts: items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  /**
   * Passivo em aberto. O cashback distribuído é dívida da loja em mercadoria —
   * o lojista precisa enxergar o número antes de aumentar o percentual.
   */
  @Get('liability')
  @Roles(...ADMIN_ROLES)
  @PlanFeature('allowLoyalty')
  @ApiOperation({ summary: 'Passivo de cashback e pontos em aberto (admin).' })
  async liability() {
    const program = await this.programs.get();
    const balances = await this.accounts.outstandingLiability();
    return {
      cashbackCents: balances.cashback,
      points: balances.points,
      /** Quanto os pontos valem se todos forem resgatados hoje. */
      pointsCents: balances.points * program.pointCentsValue,
      totalCents: balances.cashback + balances.points * program.pointCentsValue,
    };
  }

  @Post('accounts/:id/adjust')
  @Roles(...ADMIN_ROLES)
  @PlanFeature('allowLoyalty')
  @ApiOperation({ summary: 'Ajusta manualmente o saldo de um cliente (admin).' })
  async adjust(
    @Param('id') id: string,
    @Body() dto: AdjustLoyaltyDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    if (dto.amount === 0) {
      throw new BadRequestException('O ajuste precisa ser diferente de zero.');
    }
    const account = await this.accounts.findById(id);
    const dedupeKey = `admin:${dto.idempotencyKey ?? randomUUID()}`;

    if (dto.amount > 0) {
      const program = await this.programs.get();
      await this.ledger.credit({
        accountId: account.id as string,
        kind: dto.kind,
        amount: dto.amount,
        reason: 'admin_adjustment',
        sourceType: 'admin',
        sourceId: user.sub,
        dedupeKey,
        expiresAt: LoyaltyProgramService.expiryFor(
          dto.kind === 'cashback'
            ? program.cashbackExpiryDays
            : program.pointsExpiryDays,
        ),
        description: dto.reason,
      });
    } else {
      await this.ledger.debit({
        accountId: account.id as string,
        kind: dto.kind,
        amount: Math.abs(dto.amount),
        reason: 'admin_adjustment',
        sourceType: 'admin',
        sourceId: user.sub,
        dedupeKey,
        description: dto.reason,
      });
    }

    await this.audit.record({
      action: 'loyalty.adjusted',
      actor: user,
      ip,
      entity: 'loyaltyAccount',
      entityId: account.id as string,
      changedFields: [dto.kind],
      summary: `Ajuste de ${dto.amount} (${dto.kind}) em ${account.email}: ${dto.reason}`,
    });

    return { account: await this.accounts.findById(id) };
  }

  // ——————————————————————— Área do cliente ———————————————————————

  /**
   * Carteira do cliente autenticado.
   *
   * Exige login de propósito: uma rota que devolvesse saldo por e-mail seria
   * enumeração de clientes da loja (e, com o resgate, gasto do saldo alheio).
   * O ACÚMULO continua funcionando para quem compra como convidado — só a
   * leitura e o resgate pedem conta.
   */
  @Get('me')
  @Roles('customer')
  @ApiOperation({ summary: 'Carteira, nível e jardim do cliente autenticado.' })
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.loyalty.walletFor(user.sub, user.email);
  }

  @Get('me/statement')
  @Roles('customer')
  @ApiOperation({ summary: 'Extrato de pontos e cashback do cliente.' })
  async statement(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const account = await this.accounts.ensure({ email: user.email, customerId: user.sub });
    const { items, total } = await this.ledger.statement(account.id as string, page, limit);
    return { entries: items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  @Post('me/opt-in')
  @Roles('customer')
  @ApiOperation({ summary: 'Adere ao programa de fidelidade.' })
  async optIn(@CurrentUser() user: AuthenticatedUser) {
    const account = await this.accounts.ensure({
      email: user.email,
      name: user.name,
      customerId: user.sub,
    });
    return { account: await this.accounts.optIn(account.id as string) };
  }

  @Post('me/opt-out')
  @Roles('customer')
  @ApiOperation({ summary: 'Sai do programa e zera o saldo acumulado.' })
  async optOut(@CurrentUser() user: AuthenticatedUser) {
    const account = await this.accounts.ensure({ email: user.email, customerId: user.sub });
    return { account: await this.accounts.optOut(account.id as string) };
  }
}
