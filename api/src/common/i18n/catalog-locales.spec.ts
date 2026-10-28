import { SUPPORTED_LOCALES } from './locales';
import { translate, translateHtml } from './catalog';
import ptBR from 'src/messages/pt-BR/mail.json';

function keys(o: unknown, p = ''): string[] {
  if (typeof o === 'string') return [p];
  if (!o || typeof o !== 'object') return [];
  return Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k));
}

/*
 * Toda chave, em todo idioma, com um jogo de parâmetros plausível. O que isso
 * pega e o gate de arquivo não pega: ICU que COMPILA mas quebra ao formatar —
 * um `select` sem ramo `other`, um plural com categoria inexistente no idioma.
 */
const PARAMS = {
  store: 'Flora',
  name: 'Ana',
  status: 'Entregue',
  emoji: '✅',
  count: 2,
  points: 3,
  amount: 'R$ 10',
  when: 'amanhã',
  deadline: 'hoje',
  time: '14:30',
  tier: 'Ouro',
  benefits: 'frete grátis',
  occasion: 'Dia das Mães',
  date: '12/05',
  code: 'ABC',
  discount: '10%',
  label: '10%',
  program: 'seu clube',
  customerName: 'Ana',
  total: 'R$ 10',
  itemCount: 2,
  daysLeft: 3,
  tone: 'romantico',
  cheer: '🌸 ',
  key: 'x',
};

describe('catálogo de e-mail compila em todos os idiomas', () => {
  it.each(SUPPORTED_LOCALES)('%s formata todas as chaves', (locale) => {
    const raw: string[] = [];
    for (const key of keys(ptBR)) {
      const text = translate(locale, key, PARAMS);
      const html = translateHtml(locale, key, PARAMS);
      // Sobrou `{` = o formatjs recusou e devolveu a mensagem crua.
      if (text.includes('{') || html.includes('{')) raw.push(key);
    }
    expect(raw).toEqual([]);
  });
});
