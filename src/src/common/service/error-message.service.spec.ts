import { ErrorMessageService } from './error-message.service';
import { ErrorEntry } from '../exceptions/app.exception';

describe('ErrorMessageService', () => {
  const service = new ErrorMessageService();
  const entry: ErrorEntry = {
    code: 'TEST-001',
    messages: { en: 'Try again in {seconds} seconds.', es: 'Inténtalo de nuevo en {seconds} segundos.' },
  };

  it('returns the text of the requested language and defaults to English', () => {
    expect(service.resolve(entry, 'es', { seconds: 5 })).toBe('Inténtalo de nuevo en 5 segundos.');
    expect(service.resolve(entry, undefined, { seconds: 5 })).toBe('Try again in 5 seconds.');
  });

  it('keeps a placeholder untouched when its param is missing', () => {
    expect(service.resolve(entry, 'en')).toBe('Try again in {seconds} seconds.');
  });
});
