// libraries
import { Button, Section, Text } from '@react-email/components';

// components
import { MailLayout, type MailBaseProps } from './mail-layout';

// styles
import { MAIL_ACTION_STYLES, MAIL_STYLES } from './mail-styles';

export interface WelcomeProps extends MailBaseProps {
  intro: string;
  ctaLabel: string;
  activationUrl: string;
  expiryNote: string;
  ignoreNote: string;
  hours: string;
}

export function Welcome({ intro, ctaLabel, activationUrl, expiryNote, ignoreNote, hours, ...base }: WelcomeProps) {
  return (
    <MailLayout {...base}>
      <Section style={MAIL_STYLES.content}>
        <Text style={MAIL_STYLES.paragraph}>{intro}</Text>
      </Section>
      <Section style={MAIL_ACTION_STYLES.buttonWrap}>
        <Button href={activationUrl} style={MAIL_ACTION_STYLES.button}>
          {ctaLabel}
        </Button>
      </Section>
      <Section style={MAIL_STYLES.content}>
        <Text style={MAIL_ACTION_STYLES.smallNote}>{expiryNote.replace('{hours}', hours)}</Text>
        <Text style={MAIL_ACTION_STYLES.smallNote}>{ignoreNote}</Text>
      </Section>
    </MailLayout>
  );
}
