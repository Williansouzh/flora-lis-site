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
