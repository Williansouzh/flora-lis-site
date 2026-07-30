import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { currentTenant } from 'src/common/tenant-context';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import { TenantsService } from '../tenants/tenants.service';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { UpdateFiscalProfileDto } from './dto/update-fiscal-profile.dto';
import { FiscalProfile, FiscalProfileDocument } from './schemas/fiscal-profile.schema';

@Injectable()
export class FiscalProfileService {
  constructor(
    @InjectModel(FiscalProfile.name) private readonly profiles: Model<FiscalProfileDocument>,
    @InjectModel(Product.name) private readonly products: Model<ProductDocument>,
    private readonly encryption: SecretEncryptionService,
    private readonly tenants: TenantsService,
  ) {}

  async get() {
    const profile = await this.profiles.findOne().exec();
    if (!profile) return {
      profile: null,
      allowed: this.allowed(),
      readiness: ['CNPJ ausente', 'certificado A1 ausente', 'endereço fiscal ausente'],
    };
    return {
      profile: this.publicProfile(profile),
      allowed: this.allowed(),
      readiness: await this.validateReadiness(profile),
    };
  }

  async save(dto: UpdateFiscalProfileDto) {
    this.assertAllowed();
    if (dto.environment === 'producao' && dto.draftMode) {
      throw new BadRequestException('Desative o modo rascunho antes de selecionar produção.');
    }
    const current = await this.profiles.findOne().exec();
    const tenantId = currentTenant()?.tenantId;
    if (!tenantId) throw new BadRequestException('Loja não resolvida.');
    const secret = (field: string, incoming?: string, previous = '') =>
      incoming?.trim()
        ? this.encryption.encrypt(incoming.trim(), `fiscal:${tenantId}:${field}`)
        : previous;
    const data = {
      ...dto,
      certificateA1: secret('certificateA1', dto.certificateA1, current?.certificateA1),
      certificatePassword: secret('certificatePassword', dto.certificatePassword, current?.certificatePassword),
      csc: secret('csc', dto.csc, current?.csc),
    };
    const profile = await this.profiles.findOneAndUpdate({}, { $set: data }, { upsert: true, new: true, runValidators: true }).exec();
    const readiness = await this.validateReadiness(profile);
    if (dto.enabled && readiness.length) {
      profile.enabled = false;
      await profile.save();
      throw new BadRequestException(`Configuração fiscal incompleta: ${readiness.join('; ')}`);
    }
    return { profile: this.publicProfile(profile), allowed: true, readiness };
  }

  async operational(): Promise<FiscalProfileDocument | null> {
    if (!this.allowed()) return null;
    return this.profiles.findOne({ enabled: true, draftMode: false }).exec();
  }

  async validateReadiness(profile: FiscalProfileDocument): Promise<string[]> {
    const errors: string[] = [];
    for (const [key, label] of Object.entries({
      cnpj: 'CNPJ', razaoSocial: 'razão social', inscricaoEstadual: 'inscrição estadual',
      regime: 'regime tributário', street: 'logradouro', number: 'número',
      neighborhood: 'bairro', city: 'cidade', state: 'UF', zipCode: 'CEP',
      certificateA1: 'certificado A1', certificatePassword: 'senha do certificado',
      csc: 'CSC', cscId: 'ID do CSC',
    })) if (!String(profile.get(key) ?? '').trim()) errors.push(`${label} ausente`);
    const incomplete = await this.products.countDocuments({
      isActive: true,
      $or: [{ ncm: '' }, { cfop: '' }, { origem: '' }, { unidade: '' }, {
        $and: [{ csosn: '' }, { cst: '' }],
      }],
    });
    if (incomplete) errors.push(`${incomplete} produto(s) ativo(s) sem tributação completa`);
    return errors;
  }

  decrypt(profile: FiscalProfileDocument, field: 'certificateA1' | 'certificatePassword' | 'csc') {
    return this.encryption.decrypt(profile[field], `fiscal:${currentTenant()?.tenantId}:${field}`).plaintext;
  }

  private allowed() {
    const tenant = currentTenant();
    return Boolean(tenant && this.tenants.limitsFor(tenant.plan).allowFiscal);
  }
  private assertAllowed() {
    if (!this.allowed()) throw new ForbiddenException('Emissão fiscal está disponível no plano Profissional.');
  }
  private publicProfile(profile: FiscalProfileDocument) {
    const value = profile.toJSON() as Record<string, unknown>;
    delete value.certificateA1; delete value.certificatePassword; delete value.csc;
    return {
      ...value,
      hasCertificate: Boolean(profile.certificateA1),
      hasCertificatePassword: Boolean(profile.certificatePassword),
      hasCsc: Boolean(profile.csc),
    };
  }
}
