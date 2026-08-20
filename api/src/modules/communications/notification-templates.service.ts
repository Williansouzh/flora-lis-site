import { BadRequestException, Injectable } from '@nestjs/common';
import {
  NOTIFICATION_TEMPLATE_KEYS,
  NotificationTemplateDocument,
  NotificationTemplateKey,
  TEMPLATE_PLACEHOLDERS,
} from './schemas/notification-template.schema';
import { NotificationTemplatesRepository } from './notification-templates.repository';

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export interface RenderedMessage {
  subject: string;
  body: string;
}

/**
 * Textos versionados das mensagens ao cliente.
 *
 * O texto que sai é sempre o de uma **versão publicada**, e a notificação
 * guarda qual foi. Editar não sobrescreve: publica a próxima versão.
 */
@Injectable()
export class NotificationTemplatesService {
  constructor(private readonly repo: NotificationTemplatesRepository) {}

  /** Versão em uso de cada chave. */
  active(): Promise<NotificationTemplateDocument[]> {
    return Promise.all(
      NOTIFICATION_TEMPLATE_KEYS.map((key) => this.repo.active(key)),
    );
  }

  activeFor(key: NotificationTemplateKey): Promise<NotificationTemplateDocument> {
    return this.repo.active(key);
  }

  versions(key: NotificationTemplateKey) {
    return this.repo.versions(key);
  }

  /** Versão exata que uma notificação registrou — nunca a vigente hoje. */
  version(key: NotificationTemplateKey, version: number) {
    return this.repo.find(key, version);
  }

  /** Publica a próxima versão do texto, validando as variáveis usadas. */
  async publish(
    key: NotificationTemplateKey,
    data: { subject: string; body: string },
    publishedBy: string | null,
  ): Promise<NotificationTemplateDocument> {
    const allowed = TEMPLATE_PLACEHOLDERS[key];
    const used = new Set([
      ...placeholdersOf(data.subject),
      ...placeholdersOf(data.body),
    ]);
    const unknown = [...used].filter((name) => !allowed.includes(name));
    if (unknown.length > 0) {
      throw new BadRequestException(
        `Variável não disponível para "${key}": ${unknown.join(', ')}. Use ${allowed
          .map((name) => `{{${name}}}`)
          .join(', ')}.`,
      );
    }
    return this.repo.publish(key, data, publishedBy);
  }

  /**
   * Substitui as variáveis. O que não foi informado vira string vazia — nunca
   * deixamos `{{customerName}}` chegar ao comprador.
   */
  render(
    template: Pick<NotificationTemplateDocument, 'subject' | 'body'>,
    variables: Record<string, string | number>,
  ): RenderedMessage {
    const replace = (text: string) =>
      text.replace(PLACEHOLDER, (_match, name: string) => {
        const value = variables[name];
        return value === undefined || value === null ? '' : String(value);
      });
    return {
      subject: replace(template.subject).trim().slice(0, 200),
      body: replace(template.body).trim(),
    };
  }
}

function placeholdersOf(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((match) => match[1]);
}
