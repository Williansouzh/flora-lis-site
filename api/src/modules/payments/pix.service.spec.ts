import { PixService } from './pix.service';

function crc16(payload: string): string {
  let crc = 0xffff;
  for (const char of payload) {
    crc ^= char.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

describe('PixService', () => {
  const service = new PixService();

  it('gera BR Code de valor fixo com chave, valor, txid e CRC válidos', () => {
    const charge = service.buildCharge({
      amount: 12550,
      txid: 'order-123',
      key: '  pix@example.com  ',
      receiverName: 'Flôra & Lis Comércio',
      city: 'Fortaleza/CE',
    });

    expect(charge.key).toBe('pix@example.com');
    expect(charge.receiverName).toBe('Flôra & Lis Comércio');
    expect(charge.brcode).toContain('000201010212');
    expect(charge.brcode).toContain('0014br.gov.bcb.pix0115pix@example.com');
    expect(charge.brcode).toContain('5406125.50');
    expect(charge.brcode).toContain('5919Flora  Lis Comercio');
    expect(charge.brcode).toContain('6011FortalezaCE');
    expect(charge.brcode).toContain('62120508order123');

    const payloadWithoutCrc = charge.brcode.slice(0, -4);
    expect(payloadWithoutCrc.endsWith('6304')).toBe(true);
    expect(charge.brcode.slice(-4)).toBe(crc16(payloadWithoutCrc));
  });

  it('limita nome, cidade e txid conforme o padrão', () => {
    const charge = service.buildCharge({
      amount: 1,
      txid: 'abcdefghijklmnopqrstuvwxyz-123',
      key: '123e4567-e89b-12d3-a456-426614174000',
      receiverName: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      city: 'ABCDEFGHIJKLMNOP',
    });

    expect(charge.brcode).toContain('5925ABCDEFGHIJKLMNOPQRSTUVWXY');
    expect(charge.brcode).toContain('6015ABCDEFGHIJKLMNO');
    expect(charge.brcode).toContain('62290525abcdefghijklmnopqrstuvwxy');
  });

  it('usa *** quando o txid fica vazio após normalização', () => {
    const charge = service.buildCharge({
      amount: 100, txid: '---', key: 'pix@example.com',
      receiverName: 'Flora', city: 'Fortaleza',
    });
    expect(charge.brcode).toContain('62070503***');
  });

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    'recusa valor inválido: %s',
    (amount) => {
      expect(() => service.buildCharge({
        amount, txid: 'tx1', key: 'pix@example.com',
        receiverName: 'Flora', city: 'Fortaleza',
      })).toThrow(/valor.*positivo.*centavos/i);
    },
  );

  it.each(['', '   ', 'x'.repeat(78)])('recusa chave Pix inválida', (key) => {
    expect(() => service.buildCharge({
      amount: 100, txid: 'tx1', key, receiverName: 'Flora', city: 'Fortaleza',
    })).toThrow(/chave Pix.*1 e 77/i);
  });

  it.each([
    { receiverName: '***', city: 'Fortaleza' },
    { receiverName: 'Flora', city: '***' },
  ])('recusa recebedor sem nome ou cidade útil: %p', (fields) => {
    expect(() => service.buildCharge({
      amount: 100, txid: 'tx1', key: 'pix@example.com', ...fields,
    })).toThrow(/nome e cidade.*obrigatórios/i);
  });

  it('recusa valor que excede o campo EMV de 13 caracteres', () => {
    expect(() => service.buildCharge({
      amount: 1_000_000_000_000_00,
      txid: 'tx1', key: 'pix@example.com', receiverName: 'Flora', city: 'Fortaleza',
    })).toThrow(/excede o limite/i);
  });
});
