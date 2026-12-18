import { describe, expect, it } from '@jest/globals';

import { describeError } from './describe-error';

describe('describeError', () => {
  it('gives the class and the code of an error, not its message', () => {
    const error = Object.assign(new Error('550 <camille@example.org> rejected'), {
      code: 'EENVELOPE',
    });

    expect(describeError(error)).toBe('Error EENVELOPE');
  });

  it('gives the class alone when the error has no code', () => {
    expect(describeError(new TypeError('camille@example.org'))).toBe('TypeError');
  });

  it('says "unknown error" for a thrown value that is not an Error', () => {
    expect(describeError('camille@example.org')).toBe('unknown error');
  });
});
