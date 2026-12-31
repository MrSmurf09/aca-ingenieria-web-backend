// libraries
import { Body, Column, Container, Head, Html, Row, Section, Text } from '@react-email/components';
import type { ReactNode } from 'react';

// styles
import { MAIL_ACTION_STYLES, MAIL_STYLES } from './mail-styles';

export interface MailBaseProps {
  documentTitle: string;
  brand: string;
  title: string;
  greeting?: string;
  contactTitle: string;
  contactEmail: string;
  automaticNotice: string;
}

// Shared frame of every email: accent band, title (and optional greeting), the template's body and the footer with
// the contact line. Styles come from mail-styles.ts (inline: the one place the project allows it).
export function MailLayout({
  documentTitle,
  brand,
  title,
  greeting,
  contactTitle,
  contactEmail,
  automaticNotice,
  children,
}: MailBaseProps & { children: ReactNode }) {
  return (
    <Html lang="es">
      <Head>
        <title>{documentTitle}</title>
      </Head>
      <Body>
        <Section style={MAIL_STYLES.wrapper}>
          <Container style={MAIL_STYLES.card}>
            <Section style={MAIL_STYLES.accent} />
            <Section style={MAIL_ACTION_STYLES.brandRow}>
              <Row>
                <Column style={{ width: '34px' }}>
                  <Text style={MAIL_ACTION_STYLES.brandMark}>{brand.charAt(0)}</Text>
                </Column>
                <Column>
                  <Text style={MAIL_ACTION_STYLES.brandName}>{brand}</Text>
                </Column>
              </Row>
            </Section>
            <Section style={MAIL_STYLES.header}>
              <Text style={MAIL_STYLES.title}>{title}</Text>
              {greeting && <Text style={MAIL_STYLES.greeting}>{greeting}</Text>}
            </Section>
            {children}
            <Section style={MAIL_STYLES.footer}>
              <Text style={MAIL_STYLES.footerText}>{contactTitle}</Text>
              <Text style={MAIL_STYLES.footerText}>{contactEmail}</Text>
              <Text style={MAIL_STYLES.footerText}>{automaticNotice}</Text>
            </Section>
          </Container>
        </Section>
      </Body>
    </Html>
  );
}
