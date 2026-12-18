// Queries of the failed login counters (RG-18), table blocage_connexion. Every one uses its primary key,
// a keyed hash of the (e-mail typed, IP address) pair: see loginPairKey in login-throttle.ts.
import { Injectable } from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

export interface AttemptLimits {
  now: Date;
  // A counter whose first failure is not after this date starts again from zero.
  windowStart: Date;
  // End of the block set by the last failure allowed.
  blockEnd: Date;
  maxFailures: number;
}

@Injectable()
export class LoginThrottleRepository {
  public constructor(private readonly database: DatabaseService) {}

  /*
  Counts an attempt as a failure and sets the block at the last one allowed, in ONE atomic statement:
  attempts sent together wait for each other on the row. False when the pair is blocked (no row written).
  An expired block is always older than the window, so its counter starts again.
  */
  public async reserveAttempt(key: string, limits: AttemptLimits): Promise<boolean> {
    const rows = await this.database.query(
      `INSERT INTO blocage_connexion AS b (cle, echecs, premier_echec_le)
       VALUES ($1, 1, $2::timestamptz)
       ON CONFLICT (cle) DO UPDATE SET
         echecs = CASE WHEN b.premier_echec_le <= $3::timestamptz THEN 1 ELSE b.echecs + 1 END,
         premier_echec_le = CASE WHEN b.premier_echec_le <= $3::timestamptz
           THEN $2::timestamptz ELSE b.premier_echec_le END,
         bloque_jusqu_au = CASE WHEN b.premier_echec_le > $3::timestamptz AND b.echecs + 1 >= $5
           THEN $4::timestamptz END
       WHERE b.bloque_jusqu_au IS NULL OR b.bloque_jusqu_au <= $2::timestamptz
       RETURNING 1`,
      [key, limits.now, limits.windowStart, limits.blockEnd, limits.maxFailures],
    );
    return rows.length > 0;
  }

  public async findBlockEnd(key: string): Promise<Date | undefined> {
    const [row] = await this.database.query<{ blockedUntil: Date | null }>(
      'SELECT bloque_jusqu_au AS "blockedUntil" FROM blocage_connexion WHERE cle = $1',
      [key],
    );
    return row?.blockedUntil ?? undefined;
  }

  // Takes back one reserved attempt, with the block it may have set.
  public async cancelAttempt(key: string): Promise<void> {
    await this.database.query(
      `UPDATE blocage_connexion SET echecs = echecs - 1, bloque_jusqu_au = NULL
       WHERE cle = $1 AND echecs > 0`,
      [key],
    );
  }

  public async reset(key: string): Promise<void> {
    await this.database.query('DELETE FROM blocage_connexion WHERE cle = $1', [key]);
  }
}
