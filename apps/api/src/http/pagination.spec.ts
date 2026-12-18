import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';

import { findPage, paginate, PaginationQuery, toLimitOffset } from './pagination';
import { createValidationPipe } from './validation';

async function parseQuery(query: Record<string, string>): Promise<PaginationQuery> {
  return (await createValidationPipe().transform(query, {
    type: 'query',
    metatype: PaginationQuery,
  })) as PaginationQuery;
}

describe('PaginationQuery', () => {
  it('defaults to page 1 and 20 items', async () => {
    await expect(parseQuery({})).resolves.toEqual({ page: 1, limit: 20 });
  });

  it('accepts page 1 and the maximum limit of 100', async () => {
    await expect(parseQuery({ page: '1', limit: '100' })).resolves.toEqual({ page: 1, limit: 100 });
  });

  it('accepts a limit of 1', async () => {
    await expect(parseQuery({ limit: '1' })).resolves.toEqual({ page: 1, limit: 1 });
  });

  it('refuses a limit above 100', async () => {
    await expect(parseQuery({ limit: '101' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a limit of 0', async () => {
    await expect(parseQuery({ limit: '0' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses page 0', async () => {
    await expect(parseQuery({ page: '0' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts the last page allowed', async () => {
    await expect(parseQuery({ page: '1000000' })).resolves.toEqual({ page: 1_000_000, limit: 20 });
  });

  it('refuses a page beyond the last page allowed', async () => {
    await expect(parseQuery({ page: '1000001' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a page that is not an integer', async () => {
    await expect(parseQuery({ page: '1.5' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('paginate', () => {
  it('returns the data with the page, the limit and the total', () => {
    expect(paginate(['a', 'b'], 42, { page: 3, limit: 2 })).toEqual({
      data: ['a', 'b'],
      meta: { page: 3, limit: 2, total: 42 },
    });
  });
});

describe('toLimitOffset', () => {
  it('skips the rows of the previous pages', () => {
    expect(toLimitOffset({ page: 3, limit: 20 })).toEqual({ limit: 20, offset: 40 });
  });
});

describe('findPage', () => {
  it('reads the rows of the page and the total, and answers the paginated shape', async () => {
    const fetchRows = jest
      .fn<(range: { limit: number; offset: number }) => string[]>()
      .mockReturnValue(['c', 'd']);

    await expect(findPage({ page: 2, limit: 2 }, fetchRows, () => 10)).resolves.toEqual({
      data: ['c', 'd'],
      meta: { page: 2, limit: 2, total: 10 },
    });
    expect(fetchRows).toHaveBeenCalledWith({ limit: 2, offset: 2 });
  });

  it('starts the count before the rows are read', async () => {
    const events: string[] = [];
    const fetchRows = async (): Promise<string[]> => {
      events.push('rows start');
      await new Promise((resolve) => setTimeout(resolve, 5));
      events.push('rows end');
      return [];
    };
    const countRows = (): number => {
      events.push('count start');
      return 0;
    };

    await findPage({ page: 1, limit: 20 }, fetchRows, countRows);

    expect(events.slice(0, 2)).toEqual(['rows start', 'count start']);
  });
});
