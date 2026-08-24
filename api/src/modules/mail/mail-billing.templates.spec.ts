import {
  cartRecoveryTemplate,
  onboardingNudgeTemplate,
  paymentFailedTemplate,
  planDowngradedTemplate,
  trialEndingTemplate,
  welcomeTemplate,
} from './mail-billing.templates';
import { catalogFor } from 'src/common/i18n/catalog';
import type { LocaleContext } from 'src/common/i18n/locale-context';
import type { Locale } from 'src/common/i18n/locales';

function ctx(locale: Locale = 'pt-BR'): LocaleContext {
  return {
    locale,
    currency: 'BRL',
    timeZone: 'America/Sao_Paulo',
    storeName: 'Loja & Cia',
    t: catalogFor(locale),
  };
}

const billing = {
  name: 'Ana <script>',
  storeName: 'Loja & Cia',
  billingUrl: 'https://app.test/plano?a=1&b=2',
};

describe('billing mail templates', () => {
  it.each([
    [1, 'ainda hoje'],
    [2, 'nos próximos 2 dias'],
  ])('renders payment deadline %s', (daysLeft, text) => {
    const message = paymentFailedTemplate(ctx(), { ...billing, daysLeft });
    expect(message.subject).toContain('Loja & Cia');
    expect(message.html).toContain(text);
    expect(message.html).toContain('Ana &lt;script&gt;');
    expect(message.html).toContain('Loja &amp; Cia');
  });

  it.each([
    [1, 'amanhã'],
    [5, 'em 5 dias'],
  ])('renders trial deadline %s', (daysLeft, text) => {
    const message = trialEndingTemplate(ctx(), { ...billing, daysLeft });
    expect(message.subject).toContain(text);
    expect(message.html).toContain(text);
  });

  it('renders downgrade and welcome actions', () => {
    expect(planDowngradedTemplate(ctx(), billing).html).toContain(
      'Reativar o Profissional',
    );
    expect(
      welcomeTemplate(ctx(), { ...billing, setupUrl: 'https://app.test/setup' })
        .html,
    ).toContain('Configurar minha loja');
  });

  it('renders recovery and onboarding actions', () => {
    expect(
      cartRecoveryTemplate(ctx(), {
        ...billing,
        orderUrl: 'https://app.test/order',
      }).html,
    ).toContain('Concluir meu pedido');
    expect(
      onboardingNudgeTemplate(ctx(), {
        ...billing,
        setupUrl: 'https://app.test/setup',
      }).html,
    ).toContain('Concluir a configuração');
  });

  it('só cita cupom na recuperação quando a loja emitiu um', () => {
    const semCupom = cartRecoveryTemplate(ctx(), {
      ...billing,
      orderUrl: 'https://app.test/order',
    }).html;
    expect(semCupom).not.toContain('separamos o cupom');

    const comCupom = cartRecoveryTemplate(ctx(), {
      ...billing,
      orderUrl: 'https://app.test/order',
      couponCode: 'VOLTE10',
      couponLabel: '10% de desconto',
    }).html;
    expect(comCupom).toContain('VOLTE10');
    expect(comCupom).toContain('(10% de desconto)');
  });

  it('cupom sem rótulo não deixa parêntese vazio na mensagem', () => {
    const html = cartRecoveryTemplate(ctx(), {
      ...billing,
      orderUrl: 'https://app.test/order',
      couponCode: 'VOLTE10',
    }).html;
    expect(html).toContain('VOLTE10');
    expect(html).not.toContain('()');
  });

  it('escapa o código do cupom em vez de injetá-lo cru', () => {
    const html = cartRecoveryTemplate(ctx(), {
      ...billing,
      orderUrl: 'https://app.test/order',
      couponCode: '<script>alert(1)</script>',
    }).html;
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('rejects unsafe action URLs in every family', () => {
    expect(() =>
      paymentFailedTemplate(ctx(), {
        ...billing,
        billingUrl: 'javascript:alert(1)',
        daysLeft: 2,
      }),
    ).toThrow();
    expect(() =>
      cartRecoveryTemplate(ctx(), { ...billing, orderUrl: 'data:text/html,x' }),
    ).toThrow();
  });
});
