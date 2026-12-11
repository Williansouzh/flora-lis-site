import { model, type Model } from 'mongoose';
import { Tenant, TenantSchema, type TenantVirtuals } from './tenant.schema';

const TenantModel = model<Tenant, Model<Tenant, object, object, TenantVirtuals>>('TenantSchemaSpec', TenantSchema);
const DAY = 24 * 60 * 60 * 1000;

function tenant(fields: Record<string, unknown>) {
  return new TenantModel({ slug: 'loja', name: 'Loja', ...fields });
}

describe('Tenant: plano efetivo durante o teste gratuito', () => {
  it('teste comum libera o Profissional', () => {
    const t = tenant({ plan: 'free', trialEndsAt: new Date(Date.now() + 5 * DAY) });
    expect(t.trialPlan).toBe('pro');
    expect(t.effectivePlan).toBe('pro');
    expect(t.inTrial).toBe(true);
  });

  it('teste de cortesia libera o plano concedido', () => {
    const t = tenant({ plan: 'free', trialPlan: 'complete', trialEndsAt: new Date(Date.now() + 90 * DAY) });
    expect(t.effectivePlan).toBe('complete');
    expect(t.inTrial).toBe(true);
  });

  it('cortesia vencida volta ao Grátis', () => {
    const t = tenant({ plan: 'free', trialPlan: 'complete', trialEndsAt: new Date(Date.now() - DAY) });
    expect(t.effectivePlan).toBe('free');
    expect(t.inTrial).toBe(false);
  });

  it('assinatura paga prevalece sobre o plano do teste', () => {
    const t = tenant({ plan: 'essential', trialPlan: 'complete', trialEndsAt: new Date(Date.now() + 30 * DAY) });
    expect(t.effectivePlan).toBe('essential');
  });

  it('não aceita "free" como plano do teste', () => {
    const error = tenant({ trialPlan: 'free' }).validateSync();
    expect(error?.errors.trialPlan).toBeDefined();
  });
});
