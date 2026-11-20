import { PASSWORD_MIN_LENGTH } from '../auth/dto/password.dto';
import {
  GENERATED_PASSWORD_LENGTH,
  generatePassword,
  generatePasswords,
} from './password-generator';

describe('the password generator', () => {
  it('makes a password of sixteen characters', () => {
    expect(generatePassword()).toHaveLength(GENERATED_PASSWORD_LENGTH);
  });

  it('passes the password policy of the application', () => {
    const password = generatePassword();

    expect(password.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/[0-9]/);
    expect(password).toMatch(/[^A-Za-z0-9]/);
  });

  it('never uses the characters that can be confused with each other', () => {
    // A password with a zero and an uppercase O is a password that gets
    // written wrong the first time it is dictated.
    for (let i = 0; i < 200; i += 1) {
      const password = generatePassword();
      expect(password).not.toMatch(/[0O]/);
      expect(password).not.toMatch(/[1lI]/);
    }
  });

  it('makes a different password every time', () => {
    const passwords = new Set(
      Array.from({ length: 50 }, () => generatePassword()),
    );

    expect(passwords.size).toBe(50);
  });

  it('makes as many passwords as it is asked for', () => {
    expect(generatePasswords(3)).toHaveLength(3);
    expect(generatePasswords(0)).toHaveLength(0);
    expect(generatePasswords(-2)).toHaveLength(0);
  });
});
