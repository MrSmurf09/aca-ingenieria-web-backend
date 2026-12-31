// libraries
import { render } from '@react-email/components';

// components
import { SendVerificationCode } from './send-verification-code';

const BASE = {
  documentTitle: 'd',
  brand: 'Brand',
  title: 't',
  greeting: 'Hola',
  contactTitle: 'c',
  contactEmail: 'a@b.co',
  automaticNotice: 'n',
  intro: 'i',
  codeLabel: 'l',
  stepsTitle: 's',
  step1: '1',
  step2: '2',
  step3: '3',
  noticeTitle: 'nt',
  note1: 'a',
  note2: 'b {minutes}',
  note3: 'c',
  minutes: '10',
};

describe('SendVerificationCode', () => {
  it('renders one box per digit of the code it receives', async () => {
    const html = await render(<SendVerificationCode {...BASE} code="654321" />);

    expect([...html.matchAll(/>(\d)<\/td>/g)].map((match) => match[1]).join('')).toBe('654321');
  });

  it('does not compile without the code', () => {
    // @ts-expect-error `code` is required: a forgotten per-send value must fail the build, not ship a blank email.
    const element = <SendVerificationCode {...BASE} />;

    expect(element).toBeDefined();
  });
});
