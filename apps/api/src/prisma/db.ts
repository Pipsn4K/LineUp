import 'dotenv/config';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sqlite from '@prisma/orm-sqlite/runtime';
import { contractFromJson } from '@prisma/orm-sqlite/static';
import type { SqliteTransactionContext } from '@prisma/orm-sqlite/runtime';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

const databaseUrl = process.env['DATABASE_URL'] ?? './dev.db';
const databasePath = databaseUrl.startsWith('file:')
  ? fileURLToPath(new URL(databaseUrl, pathToFileURL(`${process.cwd()}/`)))
  : databaseUrl;

export const contract = contractFromJson<Contract>(contractJson);
export const db = sqlite({ contract, path: databasePath });
export type Transaction = SqliteTransactionContext<Contract>;
