import { TokenEncryptionService } from './token-encryption.service';

describe('TokenEncryptionService', () => {
  const original = process.env.TOKEN_ENCRYPTION_KEY;

  afterEach(() => {
    if (original) {
      process.env.TOKEN_ENCRYPTION_KEY = original;
    } else {
      delete process.env.TOKEN_ENCRYPTION_KEY;
    }
  });

  it('encrypts and decrypts token', () => {
    process.env.TOKEN_ENCRYPTION_KEY = 'test-key-that-is-long-enough-for-demo';
    const service = new TokenEncryptionService();
    const encrypted = service.encrypt('secret-token');
    expect(encrypted).not.toBe('secret-token');
    expect(service.decrypt(encrypted)).toBe('secret-token');
  });

  it('fails when encryption key is missing', () => {
    delete process.env.TOKEN_ENCRYPTION_KEY;
    const service = new TokenEncryptionService();
    expect(() => service.encrypt('secret-token')).toThrow('TOKEN_ENCRYPTION_KEY is required');
  });
});
