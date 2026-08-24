import { RecipientLocaleService } from './recipient-locale.service';

type Found = { locale?: unknown } | null;

/** Mock do encadeamento `findOne().select().lean().exec()`. */
function model(result: Found | Error) {
  const exec = jest.fn(() =>
    result instanceof Error ? Promise.reject(result) : Promise.resolve(result),
  );
  const findOne = jest.fn(() => ({
    select: () => ({ lean: () => ({ exec }) }),
  }));
  return { model: { findOne } as never, findOne };
}

function service(customer: Found | Error, operator: Found | Error = null) {
  const c = model(customer);
  const o = model(operator);
  return {
    service: new RecipientLocaleService(c.model, o.model),
    customerFindOne: c.findOne,
    operatorFindOne: o.findOne,
  };
}

describe('RecipientLocaleService', () => {
  it('devolve a preferência salva do comprador', async () => {
    const { service: s } = service({ locale: 'es-419' });
    await expect(s.forCustomer('ana@test.com')).resolves.toBe('es-419');
  });

  it('devolve null quando o cliente nunca escolheu', async () => {
    const { service: s } = service({ locale: null });
    await expect(s.forCustomer('ana@test.com')).resolves.toBeNull();
  });

  it('devolve null quando o endereço não é de nenhum cliente', async () => {
    const { service: s } = service(null);
    await expect(s.forCustomer('ninguem@test.com')).resolves.toBeNull();
  });

  /*
   * Idioma que saiu do produto (ou que veio de um backup antigo) não pode
   * escapar daqui: quem recebe este valor o usa direto no `Intl`, e um código
   * inválido derrubaria a formatação inteira.
   */
  it('descarta um idioma que não é mais suportado', async () => {
    const { service: s } = service({ locale: 'fr-CA' });
    await expect(s.forCustomer('ana@test.com')).resolves.toBeNull();
  });

  it('normaliza o endereço antes de consultar', async () => {
    const { service: s, customerFindOne } = service(null);
    await s.forCustomer('  ANA@Test.com ');
    expect(customerFindOne).toHaveBeenCalledWith({ email: 'ana@test.com' });
  });

  /*
   * O mesmo endereço pode operar o painel e comprar na loja, com preferências
   * diferentes. Cruzar as duas mandaria o recibo no idioma do painel.
   */
  it('mantém as duas audiências separadas', async () => {
    const { service: s } = service({ locale: 'pt-BR' }, { locale: 'en-US' });
    await expect(s.forCustomer('ana@test.com')).resolves.toBe('pt-BR');
    await expect(s.forOperator('ana@test.com')).resolves.toBe('en-US');
  });

  /*
   * Este método decide um DETALHE de apresentação. Se o banco piscar, o e-mail
   * sai no idioma da loja — o que não pode acontecer é o e-mail não sair.
   */
  it('falha em silêncio quando a consulta quebra', async () => {
    const { service: s } = service(new Error('conexão perdida'));
    await expect(s.forCustomer('ana@test.com')).resolves.toBeNull();
  });
});
