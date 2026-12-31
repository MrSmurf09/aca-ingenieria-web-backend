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
  it('renders the code as one contiguous text so copying it pastes only the digits', async () => {
    const html = await render(<SendVerificationCode {...BASE} code="654321" />);

    expect(html).toContain('>654321</p>');
  });

  it('does not compile without the code', () => {
    // @ts-expect-error `code` is required: a forgotten per-send value must fail the build, not ship a blank email.
    const element = <SendVerificationCode {...BASE} />;

    expect(element).toBeDefined();
  });
});
