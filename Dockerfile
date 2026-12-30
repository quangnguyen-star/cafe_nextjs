# syntax=docker/dockerfile:1
# cafe-nextjs-59gm — Next.js. Listens on $PORT (default 3000).
FROM node:20-alpine AS deps
WORKDIR /app
RUN corepack enable
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* .npmrc* ./
# The org's private registries (FLEET_NPMRC), mounted for the install only — never a layer.
RUN --mount=type=secret,id=npmrc,required=false npm_config_userconfig=/run/secrets/npmrc sh -c 'if [ -f pnpm-lock.yaml ]; then pnpm install --frozen-lockfile; \
    elif [ -f yarn.lock ]; then yarn install --frozen-lockfile; \
    else npm ci; fi'

FROM node:20-alpine AS build
WORKDIR /app
RUN apk add --no-cache openssl && corepack enable
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN node_modules/.bin/prisma generate
RUN if [ -f pnpm-lock.yaml ]; then pnpm run build; \
    elif [ -f yarn.lock ]; then yarn build; \
    else npm run build; fi
# What the runtime stage needs, gathered into /out. With `output: "standalone"` in next.config
# that is the small self-contained server Next.js wrote; without it, the build with its
# node_modules, served by `next start` — so an app is never asked to change its own config.
RUN mkdir /out && if [ -d .next/standalone ]; then \
      cp -a .next/standalone/. /out/ && mkdir -p /out/.next && cp -a .next/static /out/.next/static \
      && touch /out/.fleet-standalone; \
    else \
      cp -a package.json node_modules .next /out/ \
      && for f in next.config.js next.config.mjs next.config.cjs next.config.ts; do \
           if [ -f "$f" ]; then cp "$f" /out/; fi; done; \
    fi \
    && if [ -d public ]; then cp -a public /out/public; fi \
    && cp -a prisma /out/prisma

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# Prisma's query engine loads libssl at runtime; the bare Alpine image has none.
RUN apk add --no-cache openssl
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /out ./
USER app
EXPOSE 3000
CMD ["sh", "-c", "if [ -z \"$NEXTAUTH_SECRET\" ]; then [ -s \"$HOME/.nextauth-secret\" ] || (umask 077; head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \\n' > \"$HOME/.nextauth-secret\"); export NEXTAUTH_SECRET=$(cat \"$HOME/.nextauth-secret\"); fi; node_modules/.bin/prisma db push --skip-generate; if [ -f .fleet-standalone ]; then exec node server.js; else exec node_modules/.bin/next start -H 0.0.0.0 -p \"$PORT\"; fi"]
