FROM node:25-slim AS base
WORKDIR /app

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm install --workspace=@teamplaner/shared --workspace=@teamplaner/api --include-workspace-root

COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN npm run build --workspace=@teamplaner/shared
RUN npx --workspace=@teamplaner/api prisma generate
RUN npm run build --workspace=@teamplaner/api

RUN mkdir -p /data

EXPOSE 3000

CMD ["sh", "-c", "npx --workspace=@teamplaner/api prisma db push --skip-generate && node apps/api/dist/server.js"]
