import { NotFoundException } from '@nestjs/common';
import type { Model } from 'mongoose';
import type { MailService } from '../mail/mail.service';
import type { SettingsService } from '../settings/settings.service';
import { CustomOrdersService } from './custom-orders.service';
import type { CustomOrderRequestDocument } from './schemas/custom-order-request.schema';

function chainable(result: unknown) {
  const chain: Record<string, jest.Mock> = {};
  chain.sort = jest.fn(() => chain);
  chain.skip = jest.fn(() => chain);
  chain.limit = jest.fn(() => chain);
  chain.lean = jest.fn(() => chain);
  chain.exec = jest.fn().mockResolvedValue(result);
  return chain;
}

function build() {
  const model = {
    create: jest.fn(),
    find: jest.fn(),
    countDocuments: jest.fn(),
    findById: jest.fn(),
    findByIdAndUpdate: jest.fn(),
  } as unknown as Model<CustomOrderRequestDocument>;
  const mail = {
    sendCustomOrderRequest: jest.fn().mockResolvedValue(undefined),
  } as unknown as MailService;
  const settings = {
    getAlertEmails: jest.fn().mockResolvedValue(['loja@example.com']),
  } as unknown as SettingsService;
  const service = new CustomOrdersService(model, mail, settings);
  return { service, model, mail, settings };
}

const DTO = {
  customerName: 'Ana',
  customerPhone: '(11) 99999-9999',
  containerType: 'cesta_vime' as const,
  size: 'medio' as const,
};

describe('CustomOrdersService', () => {
  it('cria a solicitação com defaults e avisa a loja por email', async () => {
    const { service, model, mail, settings } = build();
    (model.create as jest.Mock).mockResolvedValue({
      id: 'req-1',
      customerName: 'Ana',
      customerPhone: '(11) 99999-9999',
      occasion: null,
      containerType: 'cesta_vime',
      size: 'medio',
      budgetRange: null,
      desiredDate: null,
      notes: '',
    });

    const result = await service.create(DTO);
    // A notificação é best-effort e roda depois do retorno — aguarda o microtask.
    await new Promise((resolve) => setImmediate(resolve));

    expect(model.create).toHaveBeenCalledWith(expect.objectContaining({
      customerName: 'Ana',
      status: 'pending',
      quotedPrice: null,
      colorPalette: [],
      flowerPreferences: [],
    }));
    expect(result).toMatchObject({ id: 'req-1' });
    expect(settings.getAlertEmails).toHaveBeenCalled();
    expect(mail.sendCustomOrderRequest).toHaveBeenCalledWith(
      'loja@example.com',
      expect.objectContaining({ customerName: 'Ana', containerType: 'cesta_vime' }),
    );
  });

  it('não envia email quando não há endereço de alerta configurado', async () => {
    const { service, model, mail, settings } = build();
    (model.create as jest.Mock).mockResolvedValue({ id: 'req-1' });
    (settings.getAlertEmails as jest.Mock).mockResolvedValue([]);

    await service.create(DTO);
    await new Promise((resolve) => setImmediate(resolve));

    expect(mail.sendCustomOrderRequest).not.toHaveBeenCalled();
  });

  it('a criação não falha quando o envio de email rejeita', async () => {
    const { service, model, mail } = build();
    (model.create as jest.Mock).mockResolvedValue({ id: 'req-1' });
    (mail.sendCustomOrderRequest as jest.Mock).mockRejectedValue(new Error('SMTP fora do ar'));

    await expect(service.create(DTO)).resolves.toMatchObject({ id: 'req-1' });
    await new Promise((resolve) => setImmediate(resolve));
  });

  it('converte data desejada informada para Date e mantém null quando ausente', async () => {
    const { service, model } = build();
    (model.create as jest.Mock).mockResolvedValue({ id: 'req-1' });

    await service.create({ ...DTO, desiredDate: '2026-09-10' });

    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({ desiredDate: new Date('2026-09-10') }),
    );
  });

  it('lista solicitações paginadas com filtro opcional de status', async () => {
    const { service, model } = build();
    const docs = [{ _id: { toString: () => 'req-1' }, status: 'pending' }];
    (model.find as jest.Mock).mockReturnValue(chainable(docs));
    (model.countDocuments as jest.Mock).mockResolvedValue(1);

    const result = await service.findAll(1, 20, 'pending');

    expect(model.find).toHaveBeenCalledWith({ status: 'pending' });
    expect(model.countDocuments).toHaveBeenCalledWith({ status: 'pending' });
    expect(result).toEqual({ items: [expect.objectContaining({ id: 'req-1' })], total: 1 });
  });

  it('lista todas as solicitações quando nenhum status é informado', async () => {
    const { service, model } = build();
    (model.find as jest.Mock).mockReturnValue(chainable([]));
    (model.countDocuments as jest.Mock).mockResolvedValue(0);

    await service.findAll();

    expect(model.find).toHaveBeenCalledWith({});
  });

  it('busca por id e recusa id inexistente', async () => {
    const { service, model } = build();
    (model.findById as jest.Mock).mockResolvedValueOnce({ id: 'req-1' });
    await expect(service.findById('req-1')).resolves.toMatchObject({ id: 'req-1' });

    (model.findById as jest.Mock).mockResolvedValueOnce(null);
    await expect(service.findById('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('atualiza somente os campos informados e recusa id inexistente', async () => {
    const { service, model } = build();
    (model.findByIdAndUpdate as jest.Mock).mockResolvedValueOnce({ id: 'req-1', status: 'quoted' });

    await service.update('req-1', {
      status: 'quoted', quotedPrice: 15000, adminNotes: 'Ligar até sexta.',
    });

    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      'req-1',
      { status: 'quoted', quotedPrice: 15000, adminNotes: 'Ligar até sexta.' },
      { new: true },
    );

    (model.findByIdAndUpdate as jest.Mock).mockResolvedValueOnce(null);
    await expect(service.update('missing', { status: 'rejected' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
