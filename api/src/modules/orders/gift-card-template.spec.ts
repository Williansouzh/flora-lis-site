import { BadRequestException } from '@nestjs/common';
import { resolveGiftCardTemplate } from './gift-card-template';
import type { GiftCardTemplate } from '../settings/schemas/settings.schema';

const template: GiftCardTemplate = {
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

describe('resolveGiftCardTemplate', () => {
  it('sem modelo escolhido, o cartão é só texto', () => {
    expect(resolveGiftCardTemplate([template], undefined)).toBeNull();
  });

  it('copia o modelo sem o campo active', () => {
    const snapshot = resolveGiftCardTemplate([template], 'rosas-brancas');
    expect(snapshot).toEqual({
      id: 'rosas-brancas',
      name: 'Rosas brancas',
      frontImage: '/cartoes/redoute-rosas-brancas.jpg',
      backImage: '',
      finish: 'printed',
      textBox: { x: 12, y: 16, w: 76, h: 70 },
      inkColor: '#3b2a24',
      widthMm: 100,
      heightMm: 140,
    });
    expect(snapshot).not.toHaveProperty('active');
  });

  it('a cópia não muda quando a loja edita o modelo depois', () => {
    const live = { ...template, textBox: { ...template.textBox } };
    const snapshot = resolveGiftCardTemplate([live], 'rosas-brancas');
    live.name = 'Outro nome';
    live.textBox.x = 40;
    expect(snapshot?.name).toBe('Rosas brancas');
    expect(snapshot?.textBox.x).toBe(12);
  });

  it('recusa um modelo que não existe', () => {
    expect(() => resolveGiftCardTemplate([template], 'nao-existe')).toThrow(
      BadRequestException,
    );
  });

  it('recusa um modelo desligado pela loja', () => {
    expect(() =>
      resolveGiftCardTemplate([{ ...template, active: false }], 'rosas-brancas'),
    ).toThrow(BadRequestException);
  });
});
