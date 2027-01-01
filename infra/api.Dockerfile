# Build from the repository root: docker build -f infra/api.Dockerfile .
FROM node:24-bookworm-slim AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
COPY packages/contracts/package.json packages/contracts/
RUN npm ci --workspace @iqamat/api --workspace @iqamat/contracts --include-workspace-root=false
COPY packages/contracts packages/contracts
COPY apps/api apps/api
RUN npm run build --workspace @iqamat/api

FROM node:24-bookworm-slim AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
COPY packages/contracts/package.json packages/contracts/
RUN npm ci --omit=dev --workspace @iqamat/api --include-workspace-root=false

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=deps /repo/node_modules node_modules
COPY --from=build /repo/apps/api/package.json apps/api/package.json
COPY --from=build /repo/apps/api/dist apps/api/dist
COPY database/migrations database/migrations
USER node
WORKDIR /repo/apps/api
# Migrations use the same image: node dist/migrate.js
CMD ["node", "dist/server.js"]
