import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { currentTenant } from 'src/common/tenant-context';
import { MailQueue, type MailMessage } from './mail.queue';

@Injectable()
export class MailTransport implements OnModuleInit {
  private readonly logger = new Logger(MailTransport.name);
  private transporter: Transporter | null = null;
  private readonly from: string;
  private readonly enabled: boolean;

  constructor(config: ConfigService, private readonly queue: MailQueue) {
    const host = config.get<string>('smtpHost');
    this.from = config.get<string>('smtpFrom') ?? 'Flora & Lis <noreply@floraelis.com.br>';
    this.enabled = !!host;
    if (!host) { this.logger.warn('SMTP_HOST não configurado — emails desabilitados.'); return; }
    this.transporter = nodemailer.createTransport({
      host, port: config.get<number>('smtpPort') ?? 587, secure: config.get<boolean>('smtpSecure') ?? false,
      auth: { user: config.get<string>('smtpUser'), pass: config.get<string>('smtpPass') },
    });
    this.logger.log(`Email habilitado via ${host}`);
  }

  get isEnabled(): boolean { return this.enabled; }

  onModuleInit(): void {
    if (!this.queue.isEnabled) return;
    this.queue.process((message) => this.deliver(message, true));
    this.logger.log('Envio de e-mail em segundo plano (fila) ativo.');
  }

  async send(to: string, subject: string, html: string, throwOnFailure = false): Promise<void> {
    if (!this.enabled || !this.transporter) return;
    const message: MailMessage = { from: this.buildFrom(), to, subject, html };
    if (!throwOnFailure && this.queue.isEnabled) {
      try { await this.queue.add(message); return; }
      catch (error) {
        this.logger.warn(`Fila de e-mail indisponível, enviando inline: ${error instanceof Error ? error.message : 'erro desconhecido'}`);
      }
    }
    await this.deliver(message, throwOnFailure);
  }

  private async deliver(message: MailMessage, throwOnFailure = false): Promise<void> {
    if (!this.transporter) return;
    try { await this.transporter.sendMail(message); }
    catch (error) {
      this.logger.error(`Falha ao enviar email para ${message.to}`, error as Error);
      if (throwOnFailure) throw error;
    }
  }

  private buildFrom(): string {
    const tenant = currentTenant();
    if (!tenant) return this.from;
    const address = this.from.match(/<([^>]+)>/)?.[1] ?? this.from;
    const name = tenant.name.replace(/["<>\\]/g, '').trim();
    return name ? `"${name}" <${address}>` : this.from;
  }
}
