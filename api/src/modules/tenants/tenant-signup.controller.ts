import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import { Public } from 'src/common/decorators/public.decorator';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { SignupTenantDto } from './dto/signup-tenant.dto';
import { TRIAL_DAYS, type TenantDocument } from './schemas/tenant.schema';
import { TenantsService } from './tenants.service';

@ApiTags('tenants')
@Controller('tenants')
export class TenantsController {
  constructor(
    private readonly tenants: TenantsService,
    private readonly users: UsersService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /** Cria atomicamente a loja e seu primeiro administrador lógico. */
  @Post('signup')
  @Public()
  @HttpCode(201)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Cadastro de nova loja (tenant) na plataforma.' })
  async signup(@Body() dto: SignupTenantDto) {
    const tenant = await this.tenants.create({
      name: dto.storeName,
      slug: dto.slug,
      referralCode: dto.referralCode,
    });

    try {
      const passwordHash = await bcrypt.hash(dto.password, 10);
      await runWithTenant(tenantStoreOf(tenant), () =>
        this.users.create({
          name: dto.adminName,
          email: dto.email.toLowerCase().trim(),
          passwordHash,
          role: 'master',
        }),
      );
    } catch (error) {
      await this.tenants.remove(tenant.id as string);
      throw error;
    }

    await this.tenants.startTrial(tenant.id as string, TRIAL_DAYS);

    const platformDomain =
      this.config.get<string>('platformDomain') ?? 'floraelis.com.br';
    await this.mail.sendWelcome(dto.email.toLowerCase().trim(), {
      name: dto.adminName,
      storeName: dto.storeName,
      setupUrl: `https://${tenant.slug}.${platformDomain}/admin/comecar`,
    });

    if (dto.personality) {
      await this.tenants.update(tenant.id as string, {
        profile: {
          personality: dto.personality,
          occasions: [],
          goal: null,
          region: '',
        },
      });
    }

    const withTrial =
      (await this.tenants.findById(tenant.id as string)) ?? tenant;
    return { tenant: this.toSafeTenant(withTrial) };
  }

  private toSafeTenant(tenant: TenantDocument) {
    return {
      id: tenant.id as string,
      name: tenant.name,
      slug: tenant.slug,
      customDomain: tenant.customDomain,
      customDomainStatus: tenant.customDomainStatus,
      status: tenant.status,
      plan: tenant.plan,
      effectivePlan: tenant.effectivePlan,
      inTrial: tenant.inTrial,
      trialEndsAt: tenant.trialEndsAt,
      pastDueSince: tenant.pastDueSince,
      onboardingCompleted: tenant.onboardingCompleted,
      goLiveAt: tenant.goLiveAt ? tenant.goLiveAt.toISOString() : null,
      live: tenant.isLive,
      profile: {
        personality: tenant.profile?.personality ?? null,
        occasions: tenant.profile?.occasions ?? [],
        goal: tenant.profile?.goal ?? null,
        region: tenant.profile?.region ?? '',
      },
    };
  }
}
