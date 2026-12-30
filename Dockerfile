# Production image for the Spotify Lite API.
# Build from the repo root: docker build -t spotify-lite-api .

FROM node:24-slim AS build
WORKDIR /repo/server

COPY server/package.json server/package-lock.json ./
RUN npm ci --include=dev

COPY shared /repo/shared
COPY server/tsconfig.json server/tsconfig.typecheck.json ./
COPY server/src ./src
RUN npm run build

FROM node:24-slim AS runtime
WORKDIR /repo/server
ENV NODE_ENV=production

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /repo/server/dist ./dist
COPY server/sql ./sql
COPY server/media ./media

# Koyeb and Render send PORT. The API listens on 0.0.0.0.
EXPOSE 8000
CMD ["node", "dist/server/src/index.js"]
