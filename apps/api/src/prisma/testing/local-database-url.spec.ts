import { describe, expect, it } from '@jest/globals';

import { isLocalDatabaseUrl } from './local-database-url';

describe('isLocalDatabaseUrl', () => {
  it.each([
    'postgresql://user:password@localhost:5432/lootopia',
    'postgresql://user:password@127.0.0.1:5432/lootopia',
    'postgresql://user:password@[::1]:5432/lootopia',
    'postgresql://user:password@localhost:5432/lootopia?schema=public',
  ])('accepts a local database: %s', (url) => {
    expect(isLocalDatabaseUrl(url)).toBe(true);
  });

  it.each([
    'postgresql://user:password@db.example.com:5432/lootopia',
    'postgresql://user:password@localhost:5432/lootopia?host=db.example.com',
    'postgresql://user:password@localhost:5432/lootopia?hostaddr=203.0.113.10',
  ])('refuses a remote database: %s', (url) => {
    expect(isLocalDatabaseUrl(url)).toBe(false);
  });
});
