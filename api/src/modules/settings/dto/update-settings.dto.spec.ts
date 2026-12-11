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
