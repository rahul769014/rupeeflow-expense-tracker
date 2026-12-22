import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { getEnv, validateRequiredEnv } from '../src/config/env.js';
import { isInternalAiConversationEnabled } from '../src/services/aiConversationService.js';

const tracked = ['NODE_ENV', 'MONGO_URI', 'JWT_SECRET', 'CLIENT_URL', 'TRUST_PROXY', 'MONEY_GUIDE_CHAT_INTERNAL_ENABLED'];
const saved = new Map(tracked.map((key) => [key, process.env[key]]));

function setProd(overrides = {}) {
  process.env.NODE_ENV = 'production';
  process.env.MONGO_URI = 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest';
  process.env.JWT_SECRET = randomBytes(32).toString('base64url');
  process.env.CLIENT_URL = 'https://rupeeflow.example';
  process.env.TRUST_PROXY = 'loopback';
  delete process.env.MONEY_GUIDE_CHAT_INTERNAL_ENABLED;
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

afterEach(() => {
  for (const [key, value] of saved) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('production configuration guard', () => {
  it('accepts a strong secret, explicit HTTPS origin, and explicit trusted proxy list', () => {
    setProd({ CLIENT_URL: 'https://app.example,https://admin.example', TRUST_PROXY: '10.0.0.0/8,loopback' });
    const env = validateRequiredEnv();
    expect(env.clientOrigins).toEqual(['https://app.example', 'https://admin.example']);
    expect(env.trustProxy).toEqual(['10.0.0.0/8', 'loopback']);
  });

  it('fails closed for weak JWT secrets without echoing the configured value', () => {
    const secret = 'x'.repeat(64);
    setProd({ JWT_SECRET: secret });
    expect(() => validateRequiredEnv()).toThrow(/JWT_SECRET .*strong, randomly generated/);
    try { validateRequiredEnv(); } catch (error) { expect(error.message).not.toContain(secret); }
  });

  it.each(['http://app.example', 'https://app.example/path', 'https://app.example?x=1'])('rejects non-origin production URL %s', (origin) => {
    setProd({ CLIENT_URL: origin });
    expect(() => validateRequiredEnv()).toThrow(/CLIENT_URL .*HTTPS origins only/);
  });

  it('requires explicit proxy configuration and rejects unbounded trust', () => {
    setProd({ TRUST_PROXY: undefined });
    expect(() => validateRequiredEnv()).toThrow(/TRUST_PROXY/);
    setProd({ TRUST_PROXY: '0.0.0.0/0' });
    expect(() => validateRequiredEnv()).toThrow(/TRUST_PROXY/);
  });

  it('rejects internal chat enabled in production and does not enable it behind a loopback proxy', () => {
    setProd({ MONEY_GUIDE_CHAT_INTERNAL_ENABLED: 'true' });
    expect(() => validateRequiredEnv()).toThrow(/MONEY_GUIDE_CHAT_INTERNAL_ENABLED/);
    expect(isInternalAiConversationEnabled(process.env, '127.0.0.1')).toBe(false);
    expect(getEnv().isProduction).toBe(true);
  });
});
