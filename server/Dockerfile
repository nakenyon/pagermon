# Build stage. sqlite3 comes with a ready-made binary for Alpine on amd64 and
# arm64, so nothing is compiled and no build tools are needed.
FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
# Fail the build, on every platform, if the database driver doesn't load.
RUN node -e "new (require('sqlite3').Database)(':memory:').get('select 1', e => { if (e) throw e; })"

# Runtime stage
FROM node:24-alpine
RUN apk add --no-cache sqlite

WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY . .

COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

VOLUME ["/data"]
EXPOSE 3000

ENTRYPOINT ["/docker-entrypoint.sh"]
