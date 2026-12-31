import { BadRequestException, Injectable } from '@nestjs/common';

//Libraries
import * as nodemailer from 'nodemailer';
import { createElement } from 'react';
import { render } from '@react-email/components';

// Constants - Messages
import * as CONSTANTS from '../constants/services/nodemailer.json';
import * as MAIL_TEMPLATES from '../constants/services/mail-templates.json';

// Emails
import { MAIL_COMPONENTS } from '../emails';

// External Service
import { EnvironmentService } from './environment.service';

interface MailTemplateEntry {
  subject: string;
  texts: Record<string, string>;
}

@Injectable()
export class NodemailerService {
  private transporter: nodemailer.Transporter;

  constructor(private readonly environmentService: EnvironmentService) {
    this.transporter = nodemailer.createTransport({
      host: this.environmentService.get('HOST_MAIL'),
      port: Number(this.environmentService.get('PORT_MAIL')),
      secure: false,
      // Outside `local` (where the mail sink has no TLS) the connection must upgrade to TLS or fail: otherwise anyone
      // on the path could strip the upgrade and read the SMTP password. Certificates stay verified (the default).
      requireTLS: this.environmentService.get('APP_ENV') !== 'local',
      auth: {
        user: this.environmentService.get('USER_PROVIDER_MAIL'),
        pass: this.environmentService.get('PASSWORD_PROVIDER_MAIL'),
      },
    });
    this.transporter.verify((error, success) => {
      if (error) console.log(`transporter.verify ${error}`);
      if (success) console.log(CONSTANTS.successfulConnectionMailing);
    });
  }

  async sendEmail(to: string, subject: string, html: string): Promise<void> {
    try {
      await this.transporter.sendMail({ from: this.environmentService.get('USER_PROVIDER_MAIL'), to, subject, html });
    } catch (error) {
      throw new BadRequestException(CONSTANTS.sendEmail, { cause: error });
    }
  }

  // Each email is a React Email component (common/emails): typed props instead of {{placeholders}}. Every text
  // comes from mail-templates.json (one language, reused across templates through `common`), the styles from
  // the look from common/emails/mail-styles.ts (inline styles, allowed only in emails), the contact address is the sender's own
  // (USER_PROVIDER_MAIL), and `params` adds the per-send values such as the code.
  async getHtmlTemplate(
    templateType: string,
    params: Record<string, string | number> = {}
  ): Promise<{ template: string; subject: string }> {
    const entry = (MAIL_TEMPLATES.templates as Record<string, MailTemplateEntry>)[templateType];
    const component = MAIL_COMPONENTS[templateType];
    if (!entry || !component) throw new BadRequestException('Invalid email template type');

    const props = {
      ...MAIL_TEMPLATES.common,
      ...entry.texts,
      contactEmail: this.environmentService.get('USER_PROVIDER_MAIL'),
      ...Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value)])),
    };

    return { template: await render(createElement(component, props)), subject: entry.subject };
  }
}
