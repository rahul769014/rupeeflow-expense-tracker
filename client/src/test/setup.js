import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// React Router's data router constructs a global Request with jsdom's AbortController.signal,
// which Node's undici Request rejects under jsdom. Strip the incompatible signal in tests.
const NativeRequest = globalThis.Request;
if (typeof NativeRequest === 'function') {
  globalThis.Request = class TestRequest extends NativeRequest {
    constructor(input, init) {
      if (init && 'signal' in init) {
        const { signal: _ignoredSignal, ...rest } = init;
        super(input, rest);
        return;
      }
      super(input, init);
    }
  };
}

afterEach(() => {
  cleanup();
});
