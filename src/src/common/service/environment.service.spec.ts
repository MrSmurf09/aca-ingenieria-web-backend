import { EnvironmentService } from './environment.service';

describe('EnvironmentService', () => {
  const service = new EnvironmentService();
  const original = process.env;

  beforeEach(() => {
    process.env = { ...original };
  });

  afterAll(() => {
    process.env = original;
  });

  it('getRequired fails when the variable is missing or too short', () => {
    delete process.env.SECRET_KEY;
    expect(() => service.getRequired('SECRET_KEY', 32)).toThrow('SECRET_KEY');

    process.env.SECRET_KEY = 'short';
    expect(() => service.getRequired('SECRET_KEY', 32)).toThrow('at least 32');
  });

  it('getRequired returns a long enough value', () => {
    process.env.SECRET_KEY = 'x'.repeat(32);
    expect(service.getRequired('SECRET_KEY', 32)).toHaveLength(32);
  });

  it('getInt uses the fallback when unset and rejects values out of range', () => {
    delete process.env.TTL;
    expect(service.getInt('TTL', 900, 1, 900)).toBe(900);

    process.env.TTL = '600';
    expect(service.getInt('TTL', 900, 1, 900)).toBe(600);

    process.env.TTL = '901';
    expect(() => service.getInt('TTL', 900, 1, 900)).toThrow('between 1 and 900');

    process.env.TTL = 'abc';
    expect(() => service.getInt('TTL', 900, 1, 900)).toThrow();
  });

  it('getRatio uses the fallback when unset and rejects values outside 0..1', () => {
    delete process.env.RATIO;
    expect(service.getRatio('RATIO', 0.1)).toBe(0.1);

    process.env.RATIO = '0.5';
    expect(service.getRatio('RATIO', 0.1)).toBe(0.5);
    process.env.RATIO = '0';
    expect(service.getRatio('RATIO', 0.1)).toBe(0);

    process.env.RATIO = '1.5';
    expect(() => service.getRatio('RATIO', 0.1)).toThrow('between 0 and 1');
    process.env.RATIO = 'abc';
    expect(() => service.getRatio('RATIO', 0.1)).toThrow('RATIO');
  });

  it('getBoolean reads true/false, uses the fallback when unset and rejects anything else', () => {
    delete process.env.FLAG;
    expect(service.getBoolean('FLAG', false)).toBe(false);
    expect(service.getBoolean('FLAG', true)).toBe(true);

    process.env.FLAG = 'true';
    expect(service.getBoolean('FLAG', false)).toBe(true);
    process.env.FLAG = 'FALSE';
    expect(service.getBoolean('FLAG', true)).toBe(false);

    process.env.FLAG = 'yes';
    expect(() => service.getBoolean('FLAG', false)).toThrow('FLAG');
  });
});
