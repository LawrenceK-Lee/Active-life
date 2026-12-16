import {
  checkPassword,
  PASSWORD_RULES,
  WEAK_PASSWORD_FALLBACK,
  weakPasswordMessage,
} from './password';

const metIds = (pw: string) =>
  checkPassword(pw)
    .rules.filter((r) => r.met)
    .map((r) => r.id);

describe('PASSWORD_RULES', () => {
  it('lists the four rules in order with their labels', () => {
    expect(PASSWORD_RULES.map((r) => r.label)).toEqual([
      'At least 8 characters',
      'A lowercase letter',
      'An uppercase letter',
      'A number',
    ]);
  });
});

describe('checkPassword', () => {
  it('fails every rule for an empty password', () => {
    const res = checkPassword('');
    expect(res.ok).toBe(false);
    expect(res.rules.every((r) => !r.met)).toBe(true);
  });

  it.each([
    ['Abc1234', 'length'],
    ['ABCDEFG1', 'lower'],
    ['abcdefg1', 'upper'],
    ['Abcdefgh', 'digit'],
  ])('%s fails only the %s rule', (pw, failing) => {
    const res = checkPassword(pw);
    expect(res.ok).toBe(false);
    expect(res.rules.filter((r) => !r.met).map((r) => r.id)).toEqual([failing]);
  });

  it('passes when all rules are met', () => {
    expect(checkPassword('Abcdefg1').ok).toBe(true);
    expect(metIds('Abcdefg1')).toEqual(['length', 'lower', 'upper', 'digit']);
  });

  it('handles unicode and spaces without crashing', () => {
    expect(() => checkPassword('🔒 ñandú ÉCOLE ٣')).not.toThrow();
    // Non-ASCII letters/digits don't count towards the ASCII classes the server checks.
    expect(metIds('ÉÉÉÉ éééé')).toEqual(['length']);
    expect(checkPassword('Pass word 1 🔒').ok).toBe(true);
  });
});

describe('weakPasswordMessage', () => {
  const CHARS =
    'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789.';
  const CHARS_SYMBOLS =
    'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789, !@#$%^&*()_+-=[]{};\'\\:"|<>?,./`~.';

  it('maps the length reason', () => {
    expect(weakPasswordMessage('Password should be at least 8 characters.', ['length'])).toBe(
      'Password must be at least 8 characters.',
    );
  });

  it('maps the characters reason (letters + digits)', () => {
    expect(weakPasswordMessage(CHARS, ['characters'])).toBe(
      'Password needs a lowercase letter, an uppercase letter and a number.',
    );
  });

  it('adds "and a symbol" when the server lists symbols', () => {
    expect(weakPasswordMessage(CHARS_SYMBOLS, ['characters'])).toBe(
      'Password needs a lowercase letter, an uppercase letter, a number and a symbol.',
    );
  });

  it('maps the pwned reason', () => {
    expect(weakPasswordMessage('Password is known to be weak and easy to guess', ['pwned'])).toBe(
      'This password has appeared in a data breach. Please choose a different one.',
    );
  });

  it('infers reasons from the message when none are given', () => {
    expect(weakPasswordMessage(CHARS)).toBe(
      'Password needs a lowercase letter, an uppercase letter and a number.',
    );
    expect(weakPasswordMessage('Password should be at least 8 characters.', [])).toBe(
      'Password must be at least 8 characters.',
    );
  });

  it('combines several reasons', () => {
    expect(weakPasswordMessage(CHARS, ['length', 'characters'])).toBe(
      'Password must be at least 8 characters. Password needs a lowercase letter, an uppercase letter and a number.',
    );
  });

  it('falls back for anything else', () => {
    expect(weakPasswordMessage('Weak password')).toBe(WEAK_PASSWORD_FALLBACK);
    expect(weakPasswordMessage('', ['something-new'])).toBe(WEAK_PASSWORD_FALLBACK);
  });
});
