import 'dotenv/config';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { defineConfig as ormConfig } from '@prisma/orm-sqlite/config';
import { definePrismaConfig } from 'prisma/config';

function connectionPath(value: string | undefined) {
  if (!value) return undefined;
  if (!value.startsWith('file:')) return value;
  return fileURLToPath(new URL(value, pathToFileURL(`${process.cwd()}/`)));
}

export default definePrismaConfig({
  orm: ormConfig({
    contract: "./apps/api/src/prisma/contract.prisma",
    db: {
      connection: connectionPath(process.env['DATABASE_URL']),
    },
  }),
});
