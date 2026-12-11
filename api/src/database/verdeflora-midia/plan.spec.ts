import { InvalidPlanError, MediaPlan, formatBytes, parsePlan, planWork, productDocument } from './plan';

const f = (n: number) => `${String(n).padStart(8, '0')}-aaaa-bbbb-cccc-${String(n).padStart(12, '0')}`;
const photo = (n: number) => `${f(n)}.webp`;
const clip = (n: number) => `${f(n)}.mp4`;

function plan(): MediaPlan {
  return {
    tenantSlug: 'verdeflora-buques',
    excluded: [{ file: 'outra-conta.jpg', reason: 'outra conta' }],
    products: [
      { slug: 'buque-a', name: 'Buquê A', category: 'romance', shortDescription: 'Rosas vermelhas com gipsófila.', description: 'Buquê de rosas vermelhas com gipsófila.', images: [photo(1), photo(2)], videos: [] },
      { slug: 'buque-b', name: 'Buquê B', category: 'eventos', shortDescription: 'Buquê de noiva com rosas brancas.', description: 'Buquê de noiva com rosas brancas e folhagem.', images: [photo(3)], videos: [{ file: clip(4), poster: photo(3), durationSec: 18.4, bytes: 4_000_000 }] },
    ],
    files: [
      { name: photo(1), bytes: 100_000 }, { name: photo(2), bytes: 120_000 },
      { name: photo(3), bytes: 90_000 }, { name: clip(4), bytes: 4_000_000 },
    ],
    totalBytes: 4_310_000,
  };
}

describe('parsePlan', () => {
  it('aceita um plano consistente', () => {
    expect(parsePlan(plan()).products).toHaveLength(2);
  });

  it.each<[string, (p: MediaPlan) => void, RegExp]>([
    ['slug repetido', (p) => { p.products[1].slug = 'buque-a'; }, /Slug repetido/],
    ['slug inválido', (p) => { p.products[0].slug = 'Buquê A'; }, /Slug inválido/],
    ['categoria inventada', (p) => { (p.products[0] as { category: string }).category = 'flores'; }, /categoria inválida/],
    ['descrição curta demais', (p) => { p.products[0].shortDescription = 'curta'; }, /fora dos limites/],
    ['produto sem foto', (p) => { p.products[0].images = []; }, /sem foto/],
    ['4 vídeos', (p) => { p.products[1].videos = Array(4).fill(p.products[1].videos[0]); }, /mais de 3 vídeos/],
    ['vídeo de 31 s', (p) => { p.products[1].videos[0].durationSec = 31; }, /fora de 0,5–30 s/],
    ['arquivo que não está na lista', (p) => { p.products[0].images = [photo(99)]; }, /não está na lista/],
    ['nome de arquivo fora do padrão', (p) => { p.files[0].name = '../../etc/passwd'; }, /Nome de arquivo inválido/],
    ['tamanho zero', (p) => { p.files[0].bytes = 0; }, /Tamanho inválido/],
  ])('recusa %s', (_name, mutate, message) => {
    const broken = plan();
    mutate(broken);
    expect(() => parsePlan(broken)).toThrow(InvalidPlanError);
    expect(() => parsePlan(broken)).toThrow(message);
  });

  it('recusa plano vazio e sem loja', () => {
    expect(() => parsePlan(null)).toThrow(/vazio/);
    expect(() => parsePlan({ ...plan(), tenantSlug: '' })).toThrow(/tenantSlug/);
    expect(() => parsePlan({ ...plan(), products: [] })).toThrow(/sem produtos/);
  });
});

describe('planWork (idempotência)', () => {
  it('primeira rodada: cria tudo e sobe tudo (a capa compartilhada conta uma vez)', () => {
    const work = planWork(plan(), new Set(), new Set());
    expect(work.products.map((p) => p.action)).toEqual(['create', 'create']);
    expect(work.needed).toHaveLength(4);
    expect(work.bytesToUpload).toBe(4_310_000);
  });

  it('segunda rodada: nada a criar, nada a subir', () => {
    const stored = new Set(plan().files.map((x) => x.name));
    const work = planWork(plan(), new Set(['buque-a', 'buque-b']), stored);
    expect(work.products.map((p) => p.action)).toEqual(['skip-exists', 'skip-exists']);
    expect(work.toUpload).toEqual([]);
    expect(work.bytesToUpload).toBe(0);
  });

  it('rodada interrompida: arquivos já no storage não contam cota de novo', () => {
    const work = planWork(plan(), new Set(['buque-a']), new Set([photo(3)]));
    expect(work.products.map((p) => p.action)).toEqual(['skip-exists', 'create']);
    expect(work.toUpload.map((x) => x.name)).toEqual([clip(4)]);
    expect(work.alreadyStored.map((x) => x.name)).toEqual([photo(3)]);
    expect(work.bytesToUpload).toBe(4_000_000);
  });

  it('produto que a dona já editou (slug existe) nunca é sobrescrito', () => {
    const work = planWork(plan(), new Set(['buque-b']), new Set());
    expect(work.products[1].action).toBe('skip-exists');
    expect(work.needed.map((x) => x.name)).toEqual([photo(1), photo(2)]);
  });
});

describe('productDocument', () => {
  it('é rascunho: inativo, sem preço, sem estoque, e os caminhos usam o tenant', () => {
    const doc = productDocument(plan().products[1], '6b1b5449c14141b41a69af98');
    expect(doc).toMatchObject({ isActive: false, price: 0, stock: 0, isFeatured: false, discountPrice: null, category: 'eventos' });
    expect(doc.images).toEqual([`/uploads/6b1b5449c14141b41a69af98/${photo(3)}`]);
    expect(doc.videos).toEqual([{ url: `/uploads/6b1b5449c14141b41a69af98/${clip(4)}`, posterUrl: `/uploads/6b1b5449c14141b41a69af98/${photo(3)}`, durationSec: 18.4 }]);
  });
});

describe('formatBytes', () => {
  it('formata KB e MB', () => {
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
