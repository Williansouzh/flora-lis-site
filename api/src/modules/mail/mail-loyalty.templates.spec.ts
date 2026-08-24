import { catalogFor } from 'src/common/i18n/catalog';
import type { LocaleContext } from 'src/common/i18n/locale-context';
import type { Locale } from 'src/common/i18n/locales';
import {
  cashbackExpiringTemplate,
  occasionReminderTemplate,
  reviewInviteTemplate,
  tierReachedTemplate,
  winBackTemplate,
  type MailTone,
} from './mail-loyalty.templates';

function ctx(locale: Locale = 'pt-BR', currency = 'BRL'): LocaleContext {
  return {
    locale,
    currency,
    timeZone: 'America/Sao_Paulo',
    storeName: 'Flora & Lis',
    t: catalogFor(locale),
  };
}

const base = {
  name: 'Ana',
  storeName: 'Flora & Lis',
  storeUrl: 'https://x.test',
};

describe('templates de fidelização', () => {
  /*
   * A promessa do tom `sobrio` é de PRODUTO, não de estilo: quem comprou uma
   * coroa fúnebre não pode receber confete. Vale para todos os templates, e é
   * por isso que o teste varre o conjunto em vez de um caso.
   */
  it('o tom sóbrio não celebra em nenhum template', () => {
    const c = ctx();
    const messages = [
      reviewInviteTemplate(c, {
        ...base,
        reviewUrl: 'https://x.test/r',
        points: 30,
        tone: 'sobrio',
      }),
      tierReachedTemplate(c, {
        ...base,
        tierName: 'Ouro',
        benefits: 'frete grátis',
        tone: 'sobrio',
      }),
      winBackTemplate(c, {
        ...base,
        couponCode: 'VOLTA10',
        discountLabel: '10%',
        tone: 'sobrio',
      }),
    ];

    for (const message of messages) {
      const text = `${message.subject} ${message.html}`;
      expect(text).not.toMatch(/[🌸🌿🎉]/u);
      expect(text).not.toContain('Oba');
      expect(text).not.toContain('Que bom ter você');
    }
  });

  it.each<[MailTone, string]>([
    ['romantico', 'Que bom ter você por aqui, Ana'],
    ['festivo', 'Oba, Ana'],
    ['corporativo', 'Olá, Ana'],
  ])('o tom %s escolhe a saudação', (tone, greeting) => {
    const message = tierReachedTemplate(ctx(), {
      ...base,
      tierName: 'Ouro',
      benefits: 'frete grátis',
      tone,
    });
    expect(message.html).toContain(greeting);
  });

  /* Tom desconhecido vindo do banco não pode derrubar o envio. */
  it('cai no tom padrão quando o valor não existe', () => {
    const message = tierReachedTemplate(ctx(), {
      ...base,
      tierName: 'Ouro',
      benefits: 'frete grátis',
      tone: 'inventado' as MailTone,
    });
    expect(message.html).toContain('Que bom ter você por aqui, Ana');
  });

  it('formata o saldo na moeda da loja, no idioma de quem lê', () => {
    const message = cashbackExpiringTemplate(ctx('en-US', 'USD'), {
      ...base,
      amountCents: 4550,
      daysLeft: 3,
    });
    expect(message.subject).toContain('$45.50');
  });

  it.each([
    [1, 'amanhã'],
    [5, 'em 5 dias'],
  ])('flexiona o prazo do saldo (%s dia(s))', (daysLeft, text) => {
    const message = cashbackExpiringTemplate(ctx(), {
      ...base,
      amountCents: 1000,
      daysLeft,
    });
    expect(message.subject).toContain(text);
    expect(message.html).toContain(text);
  });

  it('menciona a ocasião só quando o histórico tem uma', () => {
    const withOccasion = cashbackExpiringTemplate(ctx(), {
      ...base,
      amountCents: 1000,
      daysLeft: 3,
      occasion: 'o aniversário da sua mãe',
    });
    const without = cashbackExpiringTemplate(ctx(), {
      ...base,
      amountCents: 1000,
      daysLeft: 3,
    });
    expect(withOccasion.html).toContain('o aniversário da sua mãe');
    expect(without.html).not.toContain('Pelo seu histórico');
  });

  it('flexiona os pontos da avaliação e omite o bloco quando não há', () => {
    const one = reviewInviteTemplate(ctx(), {
      ...base,
      reviewUrl: 'https://x.test/r',
      points: 1,
    });
    const many = reviewInviteTemplate(ctx(), {
      ...base,
      reviewUrl: 'https://x.test/r',
      points: 30,
    });
    const none = reviewInviteTemplate(ctx(), {
      ...base,
      reviewUrl: 'https://x.test/r',
      points: 0,
    });
    expect(one.html).toContain('1 ponto<');
    expect(many.html).toContain('30 pontos');
    expect(none.html).not.toContain('desconto na próxima compra');
  });

  it('inclui o cupom da ocasião apenas quando existe', () => {
    const data = {
      ...base,
      occasion: 'Dia das Mães',
      date: '12/05',
    };
    expect(
      occasionReminderTemplate(ctx(), { ...data, couponCode: 'MAES15' }).html,
    ).toContain('MAES15');
    expect(occasionReminderTemplate(ctx(), data).html).not.toContain(
      'Separamos o cupom',
    );
  });

  /*
   * Escape com nome de loja e cupom hostis. O valor interpolado é dado de
   * usuário; a ênfase `<b>` da mensagem é do catálogo. Um sobrevive como
   * texto, a outra como tag — e é essa distinção que `t.html` existe para
   * manter.
   */
  it('escapa o dado do usuário sem matar a ênfase da mensagem', () => {
    const message = winBackTemplate(ctx(), {
      ...base,
      storeName: '<script>alert(1)</script>',
      couponCode: '<b>HACK</b>',
      discountLabel: '10%',
    });
    expect(message.html).toContain('&lt;script&gt;');
    expect(message.html).not.toContain('<script>');
    expect(message.html).toContain('&lt;b&gt;HACK');
    expect(message.html).toContain('<strong>');
  });
});
