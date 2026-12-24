import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

type MailMessage = {
  to: string;
  subject: string;
  text: string;
};

/** Give up when the email server does not answer, so a page never waits for minutes. */
const TIMEOUT_MS = 15_000;

/**
 * Sends emails (verify email, reset password, staff invitation) through any SMTP server:
 * Gmail, Brevo, your hosting company… The settings are SMTP_* and MAIL_FROM in .env.
 *
 * Without SMTP settings the emails are printed in the API console, so the links can be copied
 * while developing. In production the settings are required (see env.validation.ts), because
 * these links open accounts and must never be written to a log.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger('Mail');
  private readonly transporter: Transporter | null;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST');
    const port = this.config.get<number>('SMTP_PORT') ?? 587;
    const user = this.config.get<string>('SMTP_USER');

    this.transporter = host
      ? createTransport({
          host,
          port,
          // Port 465 is encrypted from the start. The other ports switch to encryption after connecting.
          secure: port === 465,
          // Never send the password over a connection that is not encrypted.
          requireTLS: Boolean(user) && port !== 465,
          auth: user ? { user, pass: this.config.get<string>('SMTP_PASS') } : undefined,
          connectionTimeout: TIMEOUT_MS,
          greetingTimeout: TIMEOUT_MS,
          socketTimeout: TIMEOUT_MS,
        })
      : null;
  }

  /** Checks the settings when the API starts, so a wrong password shows up at once in the console. */
  onModuleInit() {
    if (!this.transporter) {
      this.logger.warn('No SMTP settings in .env: emails are only printed in this console.');
      return;
    }
    this.transporter
      .verify()
      .then(() => this.logger.log(`Emails are sent through ${this.config.get<string>('SMTP_HOST')}`))
      .catch((error: Error) => this.logger.error(`The SMTP settings in .env do not work: ${error.message}`));
  }

  /** Sends one email and waits for the server to accept it. Throws when that fails. */
  async send(message: MailMessage) {
    if (!this.transporter) {
      this.logger.log(`\n──── EMAIL to ${message.to} ────\nSubject: ${message.subject}\n\n${message.text}\n────────────────────────────`);
      return;
    }

    try {
      await this.transporter.sendMail({
        from: { name: this.appName(), address: this.fromAddress() },
        to: message.to,
        subject: message.subject,
        text: message.text,
      });
    } catch (error) {
      this.logger.error(`"${message.subject}" to ${message.to} was not sent: ${(error as Error).message}`);
      throw new ServiceUnavailableException('The email could not be sent. Please try again later.');
    }
  }

  /**
   * Sends without waiting. For public pages (sign up, forgot password): they answer equally fast
   * whether or not the email exists, so nobody can find out who has an account. A problem is
   * written to the console, and the person can ask for a new link.
   */
  sendInBackground(message: MailMessage) {
    // send() has already logged the problem.
    void this.send(message).catch(() => undefined);
  }

  frontendLink(path: string) {
    return new URL(path, this.config.getOrThrow<string>('FRONTEND_URL')).toString();
  }

  appName() {
    return this.config.get<string>('APP_NAME') ?? 'Agribusiness';
  }

  private fromAddress() {
    return this.config.get<string>('MAIL_FROM') ?? this.config.getOrThrow<string>('SMTP_USER');
  }
}