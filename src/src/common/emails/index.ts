// libraries
import type { ComponentType } from 'react';

// components
import { SendVerificationCode } from './send-verification-code';
import { Welcome } from './welcome';

// constants
import * as CONSTANTS_NODEMAILER from '../constants/services/nodemailer.json';

// One entry per template key of mail-templates.json; a new email is a new component plus its JSON entry here.
export const MAIL_COMPONENTS: Record<string, ComponentType<any>> = {
  [CONSTANTS_NODEMAILER.templateSendCode]: SendVerificationCode,
  [CONSTANTS_NODEMAILER.templateWelcome]: Welcome,
};
