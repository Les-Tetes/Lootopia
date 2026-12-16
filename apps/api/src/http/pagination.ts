// Pagination of every list (cahier § 8.6): `page` and `limit` (20 by default, 100 at most),
// answered as `{ data, meta: { page, limit, total } }`.
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;
// Keeps the number of rows to skip a small integer that the database accepts (100 million at most).
export const MAX_PAGE = 1_000_000;

export class PaginationQuery {
  @ApiPropertyOptional({ minimum: 1, maximum: MAX_PAGE, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE)
  public page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_PAGE_LIMIT, default: DEFAULT_PAGE_LIMIT })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_LIMIT)
  public limit = DEFAULT_PAGE_LIMIT;
}

// A page request already validated (a PaginationQuery, or built by the code).
export interface PageRequest {
  readonly page: number;
  readonly limit: number;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number };
}

// The rows to read for a page, in the shape of Prisma's `findMany({ skip, take })`.
export function toSkipTake({ page, limit }: PageRequest): { skip: number; take: number } {
  return { skip: (page - 1) * limit, take: limit };
}

export function paginate<T>(data: T[], total: number, { page, limit }: PageRequest): Paginated<T> {
  return { data, meta: { page, limit, total } };
}

// Reads a page and the total together: the two queries are independent, so they run at once
// instead of one after the other. `fetchRows` receives `{ skip, take }` and must sort on an
// indexed column. A deep page still makes the database skip every earlier row.
export async function findPage<T>(
  request: PageRequest,
  fetchRows: (range: { skip: number; take: number }) => T[] | Promise<T[]>,
  countRows: () => number | Promise<number>,
): Promise<Paginated<T>> {
  const [data, total] = await Promise.all([fetchRows(toSkipTake(request)), countRows()]);
  return paginate(data, total, request);
}
