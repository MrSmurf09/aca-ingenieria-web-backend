// libraries
import type { CSSProperties } from 'react';

// Palette of the platform (the frontend's graphite and blue-violet tokens). Mail clients have no CSS variables, so the values
// are written once here and every email style below is built from them.
export const MAIL_COLORS = {
  primary: '#4f5bd9',
  arsenic: '#12151c',
  dimGray: '#566079',
  muted: '#7a839b',
  brightGray: '#e3e6f0',
  cultured: '#f5f6fa',
  white: '#ffffff',
} as const;

// Mail clients load no web fonts: the system sans-serif that looks closest to the app's Geist.
const FONT_FAMILY = "'Geist', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
const BODY_TEXT: CSSProperties = { fontFamily: FONT_FAMILY, fontSize: '14px', lineHeight: '20px', margin: 0 };

// Emails are the one place inline styles are allowed (Outlook and most mobile clients drop <style> blocks); every
// email component takes its styles from here instead of writing literals.
export const MAIL_STYLES = {
  wrapper: { padding: '24px 12px', backgroundColor: MAIL_COLORS.cultured, fontFamily: FONT_FAMILY },
  card: {
    maxWidth: '560px',
    margin: '0 auto',
    borderRadius: '12px',
    backgroundColor: MAIL_COLORS.white,
    border: `1px solid ${MAIL_COLORS.brightGray}`,
  },
  accent: {
    padding: '3px 0',
    backgroundColor: MAIL_COLORS.primary,
    borderRadius: '12px 12px 0 0',
    fontSize: '0',
    lineHeight: '0',
  },
  header: { padding: '28px 32px 4px', textAlign: 'center' },
  title: {
    ...BODY_TEXT,
    fontSize: '22px',
    lineHeight: '28px',
    fontWeight: 500,
    color: MAIL_COLORS.arsenic,
  },
  greeting: { ...BODY_TEXT, marginTop: '8px', fontSize: '16px', color: MAIL_COLORS.primary, fontWeight: 500 },
  content: { padding: '16px 32px 8px' },
  paragraph: { ...BODY_TEXT, marginBottom: '16px', color: MAIL_COLORS.dimGray, textAlign: 'center' },
  codeLabel: {
    ...BODY_TEXT,
    marginBottom: '8px',
    fontSize: '12px',
    fontWeight: 500,
    color: MAIL_COLORS.muted,
    textAlign: 'center',
  },
  codeRow: { margin: '0 auto 24px' },
  codeBox: {
    ...BODY_TEXT,
    padding: '14px 0 14px 12px',
    fontFamily: "'SFMono-Regular', Menlo, Consolas, 'Courier New', monospace",
    fontSize: '32px',
    fontWeight: 700,
    lineHeight: '40px',
    letterSpacing: '12px',
    textAlign: 'center',
    color: MAIL_COLORS.arsenic,
    backgroundColor: MAIL_COLORS.cultured,
    border: `1px solid ${MAIL_COLORS.brightGray}`,
    borderBottom: `3px solid ${MAIL_COLORS.primary}`,
    borderRadius: '10px',
  },
  panelWrap: { padding: '0 32px 8px' },
  panel: {
    padding: '20px',
    backgroundColor: MAIL_COLORS.cultured,
    borderRadius: '8px',
  },
  panelTitle: { ...BODY_TEXT, marginBottom: '12px', fontSize: '16px', fontWeight: 700, color: MAIL_COLORS.arsenic },
  stepBullet: {
    width: '24px',
    fontFamily: FONT_FAMILY,
    fontSize: '12px',
    fontWeight: 700,
    lineHeight: '24px',
    textAlign: 'center',
    color: MAIL_COLORS.white,
    backgroundColor: MAIL_COLORS.primary,
    borderRadius: '12px',
  },
  stepColumn: { width: '24px', verticalAlign: 'top', paddingBottom: '10px' },
  panelTitleSpaced: {
    ...BODY_TEXT,
    margin: '8px 0 12px',
    fontSize: '16px',
    fontWeight: 700,
    color: MAIL_COLORS.arsenic,
  },
  stepText: { ...BODY_TEXT, padding: '0 0 10px 12px', color: MAIL_COLORS.arsenic },
  noteDot: { ...BODY_TEXT, width: '14px', verticalAlign: 'top', color: MAIL_COLORS.primary, fontWeight: 700 },
  noteText: { ...BODY_TEXT, padding: '0 0 6px', fontSize: '13px', color: MAIL_COLORS.dimGray },
  footer: {
    marginTop: '16px',
    padding: '16px 32px',
    textAlign: 'center',
    borderTop: `1px solid ${MAIL_COLORS.brightGray}`,
    backgroundColor: MAIL_COLORS.cultured,
  },
  footerText: {
    ...BODY_TEXT,
    marginBottom: '4px',
    fontSize: '12px',
    lineHeight: '16px',
    color: MAIL_COLORS.dimGray,
    textAlign: 'center',
  },
} satisfies Record<string, CSSProperties>;

// The call-to-action emails (an invitation with a button and its link); apart from MAIL_STYLES to keep each type small.
export const MAIL_ACTION_STYLES = {
  brandRow: { padding: '26px 32px 0' },
  brandMark: {
    ...BODY_TEXT,
    width: '34px',
    height: '34px',
    fontSize: '19px',
    fontWeight: 800,
    lineHeight: '34px',
    textAlign: 'center',
    color: MAIL_COLORS.white,
    backgroundColor: MAIL_COLORS.primary,
    borderRadius: '10px',
  },
  brandName: {
    ...BODY_TEXT,
    paddingLeft: '10px',
    fontSize: '19px',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    color: MAIL_COLORS.arsenic,
  },
  buttonWrap: { padding: '4px 32px 16px', textAlign: 'center' },
  button: {
    ...BODY_TEXT,
    display: 'inline-block',
    padding: '12px 28px',
    fontSize: '16px',
    fontWeight: 700,
    color: MAIL_COLORS.white,
    backgroundColor: MAIL_COLORS.primary,
    borderRadius: '10px',
    textDecoration: 'none',
  },
  smallNote: { ...BODY_TEXT, marginBottom: '8px', fontSize: '12px', color: MAIL_COLORS.muted, textAlign: 'center' },
} satisfies Record<string, CSSProperties>;
