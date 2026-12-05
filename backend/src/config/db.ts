import knex, { Knex } from 'knex';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let dbConfig: Knex.Config;

if (env.DB_CLIENT === 'mysql') {
  dbConfig = {
    client: 'mysql2',
    connection: {
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
      connectTimeout: 15000,
      ...(env.DB_SSL ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {}),
    },
    pool: { min: 1, max: 10 },
  };
} else {
  const dbPath = process.env.VERCEL
    ? '/tmp/sksoftware.db'
    : path.resolve(__dirname, '../../', env.SQLITE_FILENAME);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  dbConfig = {
    client: 'better-sqlite3',
    connection: {
      filename: dbPath,
    },
    useNullAsDefault: true,
    pool: {
      afterCreate: (conn: any, cb: any) => {
        conn.pragma('foreign_keys = ON');
        cb();
      },
    },
  };
}

export const db = knex(dbConfig);

/**
 * Formats a Date or ISO string as 'YYYY-MM-DD HH:MM:SS'
 * Compatible with both SQLite and MySQL / TiDB Cloud strict DATETIME columns.
 */
export function toSqlDateTime(input: Date | string = new Date()): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) {
    return String(input).replace('T', ' ').slice(0, 19);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export default db;
