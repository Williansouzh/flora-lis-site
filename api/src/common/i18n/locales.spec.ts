import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  negotiateAcceptLanguage,
  negotiateLocale,
  SUPPORTED_LOCALES,
} from './locales';

describe('locales', () => {
  it('expõe os três idiomas com pt-BR como padrão', () => {
    expect(SUPPORTED_LOCALES).toEqual(['pt-BR', 'en-US', 'es-419']);
    expect(DEFAULT_LOCALE).toBe('pt-BR');
  });

  describe('negotiateLocale', () => {
    it('aceita correspondência exata', () => {
      expect(negotiateLocale('en-US')).toBe('en-US');
    });

    it('resolve aliases declarados', () => {
      expect(negotiateLocale('pt-PT')).toBe('pt-BR');
      expect(negotiateLocale('en-GB')).toBe('en-US');
      expect(negotiateLocale('es-MX')).toBe('es-419');
      // Peninsular cai no latino conscientemente.
      expect(negotiateLocale('es-ES')).toBe('es-419');
    });

    it('cai na mesma língua quando a região é desconhecida', () => {
      expect(negotiateLocale('es-BO')).toBe('es-419');
      expect(negotiateLocale('pt-MZ')).toBe('pt-BR');
    });

    it('devolve null — nunca lança — para entrada inválida', () => {
      expect(negotiateLocale('zz-ZZ')).toBeNull();
      expect(negotiateLocale('')).toBeNull();
      expect(negotiateLocale('   ')).toBeNull();
      expect(negotiateLocale(undefined)).toBeNull();
      expect(negotiateLocale('../../etc/passwd')).toBeNull();
    });

    it('respeita o conjunto que a LOJA oferece', () => {
      // Loja monolíngue não serve inglês ao navegador de um turista.
      expect(negotiateLocale('en-US', ['pt-BR'])).toBeNull();
      expect(negotiateLocale('en-GB', ['pt-BR', 'en-US'])).toBe('en-US');
    });
  });

  describe('negotiateAcceptLanguage', () => {
    it('respeita a ordem de qualidade', () => {
      expect(negotiateAcceptLanguage('es-MX;q=0.9,en-US;q=1.0')).toBe('en-US');
      expect(negotiateAcceptLanguage('en-US;q=0.2,es-MX;q=0.8')).toBe('es-419');
    });

    it('ignora entradas com q=0', () => {
      expect(negotiateAcceptLanguage('en-US;q=0,pt-BR;q=0.5')).toBe('pt-BR');
    });

    it('trata curinga e header ausente', () => {
      expect(negotiateAcceptLanguage('*')).toBe('pt-BR');
      expect(negotiateAcceptLanguage(null)).toBeNull();
      expect(negotiateAcceptLanguage('zz,yy')).toBeNull();
    });

    it('limita o trabalho para um header hostil', () => {
      const hostile = Array.from({ length: 500 }, (_, i) => `xx-${i}`).join(',');
      expect(negotiateAcceptLanguage(`${hostile},pt-BR`)).toBeNull();
    });

    it('filtra pelos locales da loja', () => {
      expect(negotiateAcceptLanguage('en-US,pt-BR', ['pt-BR'])).toBe('pt-BR');
    });
  });

  describe('isSupportedLocale', () => {
    it('valida sem lançar', () => {
      expect(isSupportedLocale('pt-BR')).toBe(true);
      expect(isSupportedLocale('es-419')).toBe(true);
      expect(isSupportedLocale('es-ES')).toBe(false);
      expect(isSupportedLocale(null)).toBe(false);
      expect(isSupportedLocale(42)).toBe(false);
    });
  });
});
