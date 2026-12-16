// Pagination of every list (cahier § 8.6): `page` and `limit` (20 by default, 100 at most),
// answered as `{ data, meta: { page, limit, total } }`.
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;

export class PaginationQuery {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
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
