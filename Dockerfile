# syntax=docker/dockerfile:1@sha256:4edf897a3ffa55b89f906fc8cc78afdb3f1834cc9c7083565e611a8a7d5fe99e

ARG BUN_IMAGE=oven/bun:1.4.3-alpine@sha256:629e17411f1f129dbec3af78d5af9c9f2a937435c80349437206c6b0b7422373
ARG NODE_IMAGE=node:24.22.1-alpine@sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53

# Build-only dependencies (dev + prod). Runs on the builder's native arch.
FROM --platform=$BUILDPLATFORM oven/bun:1.4.4-alpine@sha256:4cf82f5686b196504fe119db3fcd9185b191f82ece82c40680e597228ec6070a AS deps

WORKDIR /app

ENV BUN_INSTALL_CACHE_DIR=/var/cache/bun

COPY src/package.json src/bun.lock src/bunfig.toml ./

RUN --mount=type=cache,id=bun-cache,target=$BUN_INSTALL_CACHE_DIR \
  bun install --frozen-lockfile --ignore-scripts

# Production dependencies. Runs on the target arch so native modules
# (argon2, etc.) match the final image.
FROM oven/bun:1.4.4-alpine@sha256:4cf82f5686b196504fe119db3fcd9185b191f82ece82c40680e597228ec6070a AS deps-prod

WORKDIR /app

ENV BUN_INSTALL_CACHE_DIR=/var/cache/bun

COPY src/package.json src/bun.lock src/bunfig.toml ./

RUN --mount=type=cache,id=bun-cache,target=$BUN_INSTALL_CACHE_DIR \
  bun install --frozen-lockfile --production

# Bun installs the dependencies, Node compiles the app (Nest CLI) and runs it.
FROM --platform=$BUILDPLATFORM node:26.13.0-alpine@sha256:8996bb5821d62a8fd9bb27c1cb07462f3fdce6e47d640c6a881ead0b064ce216 AS build

WORKDIR /app

ENV PATH=/app/node_modules/.bin:$PATH

COPY --from=deps /app/node_modules ./node_modules
COPY src .

RUN node --run build

FROM node:26.13.0-alpine@sha256:8996bb5821d62a8fd9bb27c1cb07462f3fdce6e47d640c6a881ead0b064ce216 AS runtime

WORKDIR /app

ENV APP_ENV=production
ENV NODE_ENV=production
ENV PORT=8080

# Ordered from least to most frequently changing, to keep the layer cache useful.
COPY --chown=node:node --chmod=755 scripts/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY --chown=node:node src/package.json ./
COPY --from=deps-prod --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist

# Non-root, numeric uid/gid of the `node` user (resolvable by any host or orchestrator).
USER 1000:1000

EXPOSE 8080

# The entrypoint runs migrations and seeders before the app starts, hence the long start period.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD ["wget", "-q", "--spider", "http://localhost:8080/api/v1/health"]

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/main"]
