import { Types } from 'mongoose';
import { toApiEntity } from './schema.helpers';

describe('toApiEntity', () => {
  it('preserva o contrato JSON sem hidratar nem alterar o objeto original', () => {
    const _id = new Types.ObjectId();
    const source = {
      _id,
      __v: 3,
      tenantId: new Types.ObjectId(),
      passwordHash: 'segredo',
      sessionVersion: 7,
      name: 'Buquê',
      createdAt: new Date('2026-07-23T12:00:00.000Z'),
    };

    const result = toApiEntity(source);

    expect(result).toEqual({
      id: _id.toString(),
      name: 'Buquê',
      createdAt: source.createdAt,
    });
    expect(source).toHaveProperty('_id', _id);
    expect(source).toHaveProperty('tenantId');
    expect(result).not.toHaveProperty('_id');
    expect(result).not.toHaveProperty('tenantId');
    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('sessionVersion');
  });
});
