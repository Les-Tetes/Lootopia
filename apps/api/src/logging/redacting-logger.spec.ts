import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { RedactingLogger } from './redacting-logger';

function captureStream(stream: NodeJS.WriteStream): () => string {
  const write = jest.spyOn(stream, 'write').mockReturnValue(true);
  return () => write.mock.calls.map(([chunk]) => String(chunk)).join('');
}

describe('RedactingLogger', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('masks a message logged as text', () => {
    const output = captureStream(process.stdout);
    const logger = new RedactingLogger({ colors: false });

    logger.log('invitation sent to jane@example.com');

    expect(output()).toContain('invitation sent to [EMAIL]');
    expect(output()).not.toContain('jane@example.com');
  });

  it('masks the message and the stack trace of an error', () => {
    const output = captureStream(process.stderr);
    const logger = new RedactingLogger({ colors: false });

    logger.error('login failed with password=hunter2', 'Error: at jane@example.com', 'Auth');

    expect(output()).toContain('login failed with password=[REDACTED]');
    expect(output()).toContain('Error: at [EMAIL]');
    expect(output()).not.toMatch(/hunter2|jane@example\.com/u);
  });

  it('masks an error object, as Nest logs it when a module fails to start', () => {
    const output = captureStream(process.stderr);
    const logger = new RedactingLogger({ colors: false });

    logger.error(new Error('cannot reach postgresql://user:s3cret@db:5432/lootopia'));

    expect(output()).toContain('postgresql://user:[REDACTED]@db:5432/lootopia');
    expect(output()).not.toContain('s3cret');
  });

  it('masks the structured parameters logged after the message', () => {
    const output = captureStream(process.stdout);
    const logger = new RedactingLogger({ colors: false });

    logger.log('login blocked', { email: 'jane@example.com', password: 'hunter2' });

    expect(output()).toContain('[EMAIL]');
    expect(output()).toContain('password: [REDACTED]');
    expect(output()).not.toMatch(/hunter2|jane@example\.com/u);
  });

  it('masks a value passed as the context', () => {
    const output = captureStream(process.stdout);
    const logger = new RedactingLogger({ colors: false });

    logger.log('login blocked', 'jane@example.com');

    expect(output()).toContain('[[EMAIL]]');
    expect(output()).not.toContain('jane@example.com');
  });

  it('refuses the JSON mode, which would print the logs without redaction', () => {
    const output = captureStream(process.stdout);
    const logger = new RedactingLogger({ json: true });

    expect(() => {
      logger.log('login failed with password=hunter2');
    }).toThrow('RedactingLogger prints text only');
    expect(output()).not.toContain('hunter2');
  });
});
