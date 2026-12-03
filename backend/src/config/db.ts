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
      ...(env.DB_SSL ? { ssl: { rejectUnauthorized: true } } : {}),
    },
    pool: { min: 2, max: 10 },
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
export default db;
