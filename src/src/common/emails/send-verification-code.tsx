// libraries
import { Column, Row, Section, Text } from '@react-email/components';
import { Fragment } from 'react';

// components
import { MailLayout, type MailBaseProps } from './mail-layout';

// styles
import { MAIL_STYLES } from './mail-styles';

// Six 44 px boxes and five 6 px gaps (the widths in mail-styles.ts): the table is as wide as the digits so it centers.
const CODE_WIDTH = 294;

export interface SendVerificationCodeProps extends MailBaseProps {
  intro: string;
  codeLabel: string;
  code: string;
  stepsTitle: string;
  step1: string;
  step2: string;
  step3: string;
  noticeTitle: string;
  note1: string;
  note2: string;
  note3: string;
  minutes: string;
  name?: string;
}

export function SendVerificationCode({
  intro,
  codeLabel,
  code,
  stepsTitle,
  step1,
  step2,
  step3,
  noticeTitle,
  note1,
  note2,
  note3,
  minutes,
  name,
  ...base
}: SendVerificationCodeProps) {
  const steps = [step1, step2, step3];
  const notes = [note1, note2.replace('{minutes}', minutes), note3];

  return (
    <MailLayout {...base} greeting={name ? `${base.greeting}, ${name}` : base.greeting}>
      <Section style={MAIL_STYLES.content}>
        <Text style={MAIL_STYLES.paragraph}>{intro}</Text>
        <Text style={MAIL_STYLES.codeLabel}>{codeLabel}</Text>
      </Section>
      <Section width={CODE_WIDTH} style={MAIL_STYLES.codeRow}>
        <Row>
          {[...code].map((digit, index) => (
            <Fragment key={index}>
              {index > 0 && <Column style={MAIL_STYLES.codeGap} />}
              <Column style={MAIL_STYLES.codeDigit}>{digit}</Column>
            </Fragment>
          ))}
        </Row>
      </Section>
      <Section style={MAIL_STYLES.panelWrap}>
        <Section style={MAIL_STYLES.panel}>
          <Text style={MAIL_STYLES.panelTitle}>{stepsTitle}</Text>
          {steps.map((step, index) => (
            <Row key={index}>
              <Column style={MAIL_STYLES.stepColumn}>
                <div style={MAIL_STYLES.stepBullet}>{index + 1}</div>
              </Column>
              <Column>
                <Text style={MAIL_STYLES.stepText}>{step}</Text>
              </Column>
            </Row>
          ))}
          <Text style={MAIL_STYLES.panelTitleSpaced}>{noticeTitle}</Text>
          {notes.map((note, index) => (
            <Row key={index}>
              <Column style={MAIL_STYLES.noteDot}>&bull;</Column>
              <Column>
                <Text style={MAIL_STYLES.noteText}>{note}</Text>
              </Column>
            </Row>
          ))}
        </Section>
      </Section>
    </MailLayout>
  );
}
