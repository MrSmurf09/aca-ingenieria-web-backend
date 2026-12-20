// libraries
import { BadRequestException } from '@nestjs/common';

// services
import { EnvironmentService } from './environment.service';
import { NodemailerService } from './nodemailer.service';

// constants
import * as MAIL_TEMPLATES from '../constants/services/mail-templates.json';
import * as CONSTANTS_NODEMAILER from '../constants/services/nodemailer.json';
import { MAIL_COLORS } from '../emails/mail-styles';

// No real SMTP connection: only the template rendering is under test.
vi.mock('nodemailer', () => ({
  createTransport: () => ({ verify: vi.fn(), sendMail: vi.fn() }),
}));

// Each digit of the code sits in its own cell, so the code is not one contiguous string in the HTML.
const digitsInOrder = (code: string) => new RegExp([...code].map((digit) => `>${digit}</td>`).join('.*'), 's');

describe('NodemailerService.getHtmlTemplate', () => {
  const SENDER = 'sender@example.com';
  const service = new NodemailerService({ get: vi.fn().mockReturnValue(SENDER) } as unknown as EnvironmentService);
  const CODE_PARAMS = { code: '123456', name: 'Ana', minutes: 10 };

  it('fills the verification template with its stored texts, the shared ones and the code', async () => {
    const { template, subject } = await service.getHtmlTemplate(CONSTANTS_NODEMAILER.templateSendCode, CODE_PARAMS);
    const entry = MAIL_TEMPLATES.templates['send-verification-code'];

    expect(subject).toBe(entry.subject);
    expect(template).toMatch(digitsInOrder('123456'));
    expect(template).toContain(entry.texts.title);
    expect(template).toContain(entry.texts.intro);
    expect(template).toContain(entry.texts.step1);
    expect(template).toContain(MAIL_TEMPLATES.common.contactTitle);
    expect(template).toContain(MAIL_TEMPLATES.common.automaticNotice);
    expect(template).not.toMatch(/{{\w+}}|{minutes}/);
  });

  it('greets the user by name and states the real code lifetime', async () => {
    const { template } = await service.getHtmlTemplate(CONSTANTS_NODEMAILER.templateSendCode, CODE_PARAMS);

    expect(template).toContain('Hola, Ana');
    expect(template).toContain('vence a los 10 minutos');
  });

  it('styles the email inline with the platform palette and gives the sender as the contact address', async () => {
    const { template } = await service.getHtmlTemplate(CONSTANTS_NODEMAILER.templateSendCode, CODE_PARAMS);

    expect(template).toMatch(/^<!DOCTYPE html/);
    expect(template).toContain('lang="es"');
    expect(template).toContain(`style="`);
    expect(template).toContain(MAIL_COLORS.primary);
    expect(template).toContain(SENDER);
  });

  it('escapes HTML in a per-send value instead of injecting it', async () => {
    const { template } = await service.getHtmlTemplate(CONSTANTS_NODEMAILER.templateSendCode, {
      ...CODE_PARAMS,
      name: '<b>Ana</b>',
    });

    expect(template).toContain('&lt;b&gt;Ana&lt;/b&gt;');
    expect(template).not.toContain('<b>Ana</b>');
  });

  it('renders the welcome email from the same shared values, with no per-send params', async () => {
    const { template, subject } = await service.getHtmlTemplate(CONSTANTS_NODEMAILER.templateWelcome);

    expect(subject).toBe(MAIL_TEMPLATES.templates.welcome.subject);
    expect(template).toContain(MAIL_TEMPLATES.templates.welcome.texts.intro);
    expect(template).toContain(SENDER);
    expect(template).not.toMatch(/{{\w+}}/);
  });

  it('rejects a template type that has no stored texts', async () => {
    await expect(service.getHtmlTemplate('unknown')).rejects.toThrow(BadRequestException);
  });
});
