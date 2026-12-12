import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateSettingsDto } from './update-settings.dto';

async function errorsFor(theme: object) {
  const dto = plainToInstance(UpdateSettingsDto, { theme });
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  return errors.flatMap((e) => (e.children ?? []).map((c) => c.property));
}

describe('UpdateSettingsDto: marca do cabeçalho (headerBrand)', () => {
  it.each(['auto', 'logo', 'name', 'both'])('aceita "%s"', async (headerBrand) => {
    expect(await errorsFor({ headerBrand })).toEqual([]);
  });

  it('recusa valor desconhecido', async () => {
    expect(await errorsFor({ headerBrand: 'banner' })).toContain('headerBrand');
  });

  it('é opcional: tema sem o campo continua válido', async () => {
    expect(await errorsFor({ logoUrl: '/uploads/x.webp' })).toEqual([]);
  });
});

describe('UpdateSettingsDto: modelos de cartão (giftCardTemplates)', () => {
  const valid = {
    id: 'rosas-brancas',
    name: 'Rosas brancas',
    frontImage: '/cartoes/redoute-rosas-brancas.jpg',
    backImage: '',
    finish: 'printed',
    textBox: { x: 12, y: 16, w: 76, h: 70 },
    inkColor: '#3b2a24',
    widthMm: 100,
    heightMm: 140,
    active: true,
  };

  async function templateErrors(giftCardTemplates: object[]) {
    const dto = plainToInstance(UpdateSettingsDto, { giftCardTemplates });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    return errors.length;
  }

  it('aceita um modelo completo, com verso vazio (papel padrão)', async () => {
    expect(await templateErrors([valid])).toBe(0);
  });

  it('aceita foto em URL https', async () => {
    expect(
      await templateErrors([{ ...valid, frontImage: 'https://cdn.loja.com/cartao.jpg' }]),
    ).toBe(0);
  });

  it.each([
    ['id com espaço', { id: 'rosas brancas' }],
    ['foto em http', { frontImage: 'http://cdn.loja.com/c.jpg' }],
    ['foto em javascript:', { backImage: 'javascript:alert(1)' }],
    ['acabamento desconhecido', { finish: 'bordado' }],
    ['cor fora do formato', { inkColor: 'azul' }],
    ['área de texto pequena demais', { textBox: { x: 0, y: 0, w: 5, h: 70 } }],
    ['cartão de 3 metros', { widthMm: 3000 }],
  ])('recusa %s', async (_label, override) => {
    expect(await templateErrors([{ ...valid, ...override }])).toBeGreaterThan(0);
  });

  it('recusa mais de 8 modelos', async () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ ...valid, id: `m-${i}` }));
    expect(await templateErrors(many)).toBeGreaterThan(0);
  });
});
