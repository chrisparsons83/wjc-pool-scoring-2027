# One image for both compose services. The site serves the build in dist/. The poller and the
# sync-sheets command run from src/, so it ships too.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# No install scripts: npm would compile better-sqlite3, which already ships a binary for this platform.
RUN npm ci --ignore-scripts
COPY tsconfig.json vite.config.ts ./
COPY src/ src/
RUN npm run build

FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:24-alpine
# The deploy prunes this project's old images by this label.
LABEL org.opencontainers.image.title=wjc-pool-scoring
WORKDIR /app
ENV NODE_ENV=production NPM_CONFIG_UPDATE_NOTIFIER=false
COPY package.json ./
COPY --from=prod-deps /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY src/ src/
COPY drizzle/ drizzle/
USER node
EXPOSE 3000
# --static is relative to the entry file's directory.
CMD ["node_modules/.bin/srvx", "serve", "--prod", "--entry", "dist/server/server.js", "--static", "../client"]
