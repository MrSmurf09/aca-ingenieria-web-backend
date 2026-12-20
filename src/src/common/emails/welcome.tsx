// libraries
import { Section, Text } from '@react-email/components';

// components
import { MailLayout, type MailBaseProps } from './mail-layout';

// styles
import { MAIL_STYLES } from './mail-styles';

export interface WelcomeProps extends MailBaseProps {
  intro: string;
}

export function Welcome({ intro, ...base }: WelcomeProps) {
  return (
    <MailLayout {...base}>
      <Section style={MAIL_STYLES.content}>
        <Text style={MAIL_STYLES.paragraph}>{intro}</Text>
      </Section>
    </MailLayout>
  );
}
