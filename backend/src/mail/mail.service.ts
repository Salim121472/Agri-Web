import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type MailMessage = {
  to: string;
  subject: string;
  text: string;
};

/**
 * Sends emails. For now it prints them in the API console, so you can copy the
 * verification and reset links while developing. A real email/SMS provider is added
 * later (see the "Later" row of the architecture in the project specification):
 * only the body of send() changes.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger('Mail');

  constructor(private readonly config: ConfigService) {}

  async send(message: MailMessage) {
    this.logger.log(`\n──── EMAIL to ${message.to} ────\nSubject: ${message.subject}\n\n${message.text}\n────────────────────────────`);
  }

  frontendLink(path: string) {
    return new URL(path, this.config.getOrThrow<string>('FRONTEND_URL')).toString();
  }

  appName() {
    return this.config.get<string>('APP_NAME') ?? 'Agribusiness';
  }
}