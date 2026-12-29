import type { RowDataPacket } from '../../../index.js';
import { describe, it, strict } from 'poku';
import { createConnection } from '../../common.test.mjs';

type TemporalLike = {
  readonly [Symbol.toStringTag]: `Temporal.${string}`;
  readonly epochMilliseconds?: number;
  toString(): string;
};

// The Node.js versions in CI have no global Temporal.
const standIn = (
  type: string,
  text: string,
  epochMilliseconds?: number
): TemporalLike & { toJSON(): string } => ({
  [Symbol.toStringTag]: `Temporal.${type}`,
  ...(epochMilliseconds === undefined ? {} : { epochMilliseconds }),
  toString: () => text,
  toJSON: () => text,
});

const epoch = Date.UTC(2027, 2, 29, 8, 40, 31, 293);

const cases: [
  type: string,
  column: string,
  text: string,
  epochMilliseconds: number | undefined,
  stored: string,
][] = [
  [
    'Instant',
    'DATETIME(3)',
    '2027-03-29T08:40:31.293023926Z',
    epoch,
    '2027-03-29 14:10:31.293',
  ],
  [
    'ZonedDateTime',
    'DATETIME(3)',
    '2027-03-29T10:40:31.293+02:00[Europe/Paris]',
    epoch,
    '2027-03-29 14:10:31.293',
  ],
  [
    'PlainDateTime',
    'DATETIME(3)',
    '2027-03-29T08:40:31.293',
    undefined,
    '2027-03-29 08:40:31.293',
  ],
  ['PlainDate', 'DATE', '2027-03-29', undefined, '2027-03-29'],
  ['PlainTime', 'TIME(3)', '08:40:31.293', undefined, '08:40:31.293'],
];

await describe('Bind Temporal values', async () => {
  const connection = createConnection({
    timezone: '+05:30',
    dateStrings: true,
  }).promise();

  for (const [type, column, text, epochMilliseconds, stored] of cases) {
    const value = standIn(type, text, epochMilliseconds);

    for (const method of ['query', 'execute'] as const) {
      await it(`${method}() stores a Temporal.${type}`, async () => {
        await connection.query('DROP TEMPORARY TABLE IF EXISTS temporal_bind');
        await connection.query(
          `CREATE TEMPORARY TABLE temporal_bind (bound ${column})`
        );
        const sql = 'INSERT INTO temporal_bind VALUES (?)';
        if (method === 'query') {
          await connection.query(sql, [value]);
        } else {
          await connection.execute(sql, [value]);
        }
        const [rows] = await connection.query<RowDataPacket[]>(
          'SELECT bound FROM temporal_bind'
        );

        strict.deepEqual(rows, [{ bound: stored }]);
      });
    }
  }

  await connection.end();
});
