FROM node:26-slim AS base
WORKDIR /app

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

COPY package.json ./
COPY package-lock.json ./
COPY prisma.config.ts ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm ci --workspace=@teamplaner/shared --workspace=@teamplaner/api --include-workspace-root --no-audit --no-fund

COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN npm run build --workspace=@teamplaner/shared
RUN npm run contract:emit
RUN npm run build --workspace=@teamplaner/api

RUN mkdir -p /data

EXPOSE 3000

CMD ["sh", "-c", "npx prisma db init --no-advance-ref && node apps/api/dist/server.js"]
