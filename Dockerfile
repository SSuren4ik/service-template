# Build stage: compile TypeScript with dev dependencies.
FROM node:22-alpine AS build

WORKDIR /home/node/app
ENV NODE_ENV=development

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY --chown=node:node . .
RUN npm run build

# Runtime stage: production dependencies and compiled output only. Source,
# tests, local databases and the host `.env` never reach the image (see
# .dockerignore). Migrations are compiled into `dist/database/migrations` and
# applied by the app on startup.
FROM node:22-alpine AS runtime

WORKDIR /home/node/app
ENV NODE_ENV=production

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
    && npm cache clean --force

COPY --from=build --chown=node:node /home/node/app/dist ./dist

# The service never runs as root.
USER node

EXPOSE 3000
CMD ["node", "dist/main.js"]
