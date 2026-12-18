import {
  deliverableEmail,
  generatePlaceholderEmail,
  isPlaceholderEmail,
  isValidCpf,
  normalizeCpf,
} from '../lib/tutorContact';

describe('tutorContact', () => {
  it('validates CPF check digits', () => {
    expect(isValidCpf('123.456.789-09')).toBe(true);
    expect(isValidCpf('52998224725')).toBe(true);
    expect(isValidCpf('123.456.789-01')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('1234567890')).toBe(false);
  });

  it('keeps only CPF digits', () => {
    expect(normalizeCpf(' 529.982.247-25 ')).toBe('52998224725');
    expect(normalizeCpf(undefined)).toBe('');
  });

  it('generates unique placeholder e-mails that are never delivered', () => {
    const a = generatePlaceholderEmail();
    const b = generatePlaceholderEmail();
    expect(a).not.toBe(b);
    expect(isPlaceholderEmail(a)).toBe(true);
    expect(deliverableEmail(a)).toBe('');
    expect(deliverableEmail('tutor@exemplo.com')).toBe('tutor@exemplo.com');
    expect(isPlaceholderEmail('tutor@exemplo.com')).toBe(false);
  });
});
