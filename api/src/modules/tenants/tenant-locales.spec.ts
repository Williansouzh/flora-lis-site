import { TenantsController } from './tenants.controller';

/*
 * O idioma padrão é o servido na URL SEM prefixo — a vitrine responde nele de
 * qualquer forma. Uma loja cuja home não está entre os idiomas que ela declara
 * oferecer faria o seletor sumir justamente do idioma em que o visitante
 * chegou.
 */
describe('idiomas da vitrine', () => {
  const supported = (
    TenantsController as unknown as {
      supportedWithDefault: (
        r: string[],
        t: { defaultLocale: string },
      ) => string[];
    }
  ).supportedWithDefault;
  const tenant = { defaultLocale: 'pt-BR' } as never;

  it('garante o idioma padrão mesmo se o lojista o desmarcar', () => {
    expect(supported(['en-US'], tenant)).toEqual(['pt-BR', 'en-US']);
  });

  it('não duplica quando ele já está na lista', () => {
    expect(supported(['pt-BR', 'es-419'], tenant)).toEqual(['pt-BR', 'es-419']);
  });

  it('lista vazia deixa a loja monolíngue', () => {
    expect(supported([], tenant)).toEqual(['pt-BR']);
  });

  it('remove repetição', () => {
    expect(supported(['en-US', 'en-US'], tenant)).toEqual(['pt-BR', 'en-US']);
  });
});
