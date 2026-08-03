import { Injectable } from '@nestjs/common';

export interface PixChargeInput {
  /** Valor em centavos. */
  amount: number;
  /** Identificador da cobrança (txid). Alfanumérico, até 25 chars. */
  txid: string;
  /** Chave Pix DA LOJA — o dinheiro cai na conta dela, não da plataforma. */
  key: string;
  /** Nome do recebedor exibido no app do banco. */
  receiverName: string;
  /** Cidade do recebedor (exigida pelo padrão BR Code). */
  city: string;
}

export interface PixCharge {
  /** Payload "copia e cola" (BR Code / EMV) com o valor já embutido. */
  brcode: string;
  key: string;
  receiverName: string;
}

/**
 * Gera o BR Code (PIX "copia e cola") seguindo o padrão EMV®/BACEN — totalmente
 * offline, sem depender de PSP. O valor e o txid já vão embutidos no payload,
 * então o cliente copia uma única string e o app bancário preenche tudo.
 *
 * Multi-tenant: os dados do recebedor são SEMPRE os da loja (vêm das Settings
 * do tenant). Nunca leia chave Pix de configuração global aqui — isso faria o
 * pagamento do cliente cair na conta da plataforma.
 *
 * Referência: Manual de Padrões para Iniciação do PIX (EMV QRCPS-MPM).
 */
@Injectable()
export class PixService {
  buildCharge({ amount, txid, key, receiverName, city }: PixChargeInput): PixCharge {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new Error('O valor da cobrança Pix deve ser positivo e em centavos.');
    }
    const pixKey = key.trim();
    if (!pixKey || pixKey.length > 77) {
      throw new Error('A chave Pix deve ter entre 1 e 77 caracteres.');
    }
    const name = sanitize(receiverName, 25);
    const merchantCity = sanitize(city, 15);
    if (!name || !merchantCity) {
      throw new Error('Nome e cidade do recebedor Pix são obrigatórios.');
    }
    const reference = sanitizeTxid(txid);
    const value = (amount / 100).toFixed(2);
    if (value.length > 13) {
      throw new Error('O valor da cobrança excede o limite do BR Code Pix.');
    }

    const merchantAccount = tlv('00', 'br.gov.bcb.pix') + tlv('01', pixKey);
    const additionalData = tlv('05', reference);

    const payload =
      tlv('00', '01') + // Payload Format Indicator
      tlv('01', '12') + // Point of Initiation: 12 = uso único (valor fixo)
      tlv('26', merchantAccount) +
      tlv('52', '0000') + // Merchant Category Code
      tlv('53', '986') + // Moeda: BRL
      tlv('54', value) + // Valor
      tlv('58', 'BR') + // País
      tlv('59', name) + // Nome do recebedor
      tlv('60', merchantCity) + // Cidade
      tlv('62', additionalData);

    const withCrcMarker = `${payload}6304`;
    const brcode = `${withCrcMarker}${crc16(withCrcMarker)}`;

    return { brcode, key: pixKey, receiverName };
  }
}

/** Monta um campo EMV: ID (2) + comprimento (2) + valor. */
function tlv(id: string, value: string): string {
  const length = value.length.toString().padStart(2, '0');
  return `${id}${length}${value}`;
}

/** Remove acentos/símbolos e limita o tamanho (nome e cidade do recebedor). */
function sanitize(value: string, max: number): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .trim()
    .slice(0, max);
}

/** txid: apenas alfanumérico, até 25 chars; "***" quando vazio. */
function sanitizeTxid(value: string): string {
  const clean = value.replace(/[^A-Za-z0-9]/g, '').slice(0, 25);
  return clean.length > 0 ? clean : '***';
}

/** CRC16-CCITT (init 0xFFFF, polinômio 0x1021) — exigido pelo BR Code. */
function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
