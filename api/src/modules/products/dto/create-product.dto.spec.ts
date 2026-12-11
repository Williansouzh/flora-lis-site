import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateProductDto } from './create-product.dto';
import { UpdateProductDto } from './update-product.dto';

const OPTIONS = { whitelist: true, forbidNonWhitelisted: true };

/** O que o formulário do painel envia para um produto novo sem nota fiscal. */
const fromPanel = {
  sku: '', barcode: '', name: 'Buquê de rosas', slug: '',
  shortDescription: 'Doze rosas vermelhas', description: 'Doze rosas vermelhas com folhagem.',
  category: 'buques', price: 14900, images: ['/images/products/paixao-vermelha.png'],
  stock: 5, isActive: true, isFeatured: false,
  ncm: '', cest: '', origem: '', cfop: '', csosn: '', cst: '', unidade: 'UN',
};

async function fieldsWithErrors(Dto: typeof CreateProductDto | typeof UpdateProductDto, body: object) {
  const errors = await validate(plainToInstance(Dto, body), OPTIONS);
  return errors.map((error) => error.property);
}

describe('CreateProductDto: campos opcionais em branco', () => {
  // Em 11/12 a primeira cliente não conseguiu cadastrar produto: o painel
  // manda '' nos campos não preenchidos e a API recusava com 400.
  it('aceita código de barras e campos fiscais vazios, como o painel envia', async () => {
    expect(await fieldsWithErrors(CreateProductDto, fromPanel)).toEqual([]);
  });

  it('continua recusando valores mal formados', async () => {
    const body = { ...fromPanel, barcode: '123', ncm: '1234', cest: '12', origem: '9', cfop: '12', csosn: '1', cst: '1' };
    expect((await fieldsWithErrors(CreateProductDto, body)).sort()).toEqual(
      ['barcode', 'cest', 'cfop', 'csosn', 'cst', 'ncm', 'origem'],
    );
  });

  it('aceita valores bem formados', async () => {
    const body = { ...fromPanel, barcode: '7891234567895', ncm: '06031100', cest: '1234567', origem: '0', cfop: '5102', csosn: '102', cst: '00' };
    expect(await fieldsWithErrors(CreateProductDto, body)).toEqual([]);
  });

  it('na edição, vazio apaga o campo em vez de dar erro', async () => {
    expect(await fieldsWithErrors(UpdateProductDto, { barcode: '', ncm: '' })).toEqual([]);
  });
});

describe('CreateProductDto: vídeos curtos', () => {
  const video = {
    url: '/uploads/6b1b5449c14141b41a69af98/0b9f2c1e-7a4d-4f3e-9c1a-2d5b8e6f7a10.mp4',
    posterUrl: '/uploads/6b1b5449c14141b41a69af98/5d1c3a9e-2b7f-4c60-8e1d-9a4f6b2c3d11.webp',
    durationSec: 18.4,
  };

  it('vídeos são opcionais: o payload antigo continua válido', async () => {
    expect(await fieldsWithErrors(CreateProductDto, fromPanel)).toEqual([]);
  });

  it('aceita um vídeo com pôster', async () => {
    expect(await fieldsWithErrors(CreateProductDto, { ...fromPanel, videos: [video] })).toEqual([]);
  });

  it('aceita webm', async () => {
    const webm = { ...video, url: video.url.replace('.mp4', '.webm') };
    expect(await fieldsWithErrors(CreateProductDto, { ...fromPanel, videos: [webm] })).toEqual([]);
  });

  it.each([
    ['URL fora do armazenamento da loja', { url: 'https://evil.example/x.mp4' }],
    ['extensão que não é vídeo', { url: video.url.replace('.mp4', '.exe') }],
    ['pôster que não é imagem do upload', { posterUrl: 'https://evil.example/p.png' }],
    ['duração acima de 30 s', { durationSec: 31 }],
    ['duração zero', { durationSec: 0 }],
    ['duração em texto', { durationSec: '10' }],
  ])('recusa %s', async (_label, patch) => {
    expect(await fieldsWithErrors(CreateProductDto, { ...fromPanel, videos: [{ ...video, ...patch }] })).toEqual(['videos']);
  });

  it('recusa mais de 3 vídeos por produto', async () => {
    expect(
      await fieldsWithErrors(CreateProductDto, { ...fromPanel, videos: [video, video, video, video] }),
    ).toEqual(['videos']);
  });

  it('a atualização parcial também aceita vídeos', async () => {
    expect(await fieldsWithErrors(UpdateProductDto, { videos: [video] })).toEqual([]);
    expect(await fieldsWithErrors(UpdateProductDto, { videos: [] })).toEqual([]);
  });
});
