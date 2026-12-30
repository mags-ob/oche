# Builds on the runner's own chip: nothing here is compiled for one, and SQLite comes with a copy for each.
FROM --platform=$BUILDPLATFORM node:24-slim AS build
WORKDIR /oche
COPY package.json package-lock.json .npmrc ./
COPY rules/package.json rules/
COPY server/package.json server/
COPY app/package.json app/
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
LABEL org.opencontainers.image.source=https://github.com/mags-ob/oche
WORKDIR /oche
ENV NODE_ENV=production HOST=0.0.0.0 OCHE_DB=/data/oche.db OCHE_BACKUPS=/data/backups
COPY --from=build /oche/package.json ./
COPY --from=build /oche/node_modules node_modules
COPY --from=build /oche/rules rules
COPY --from=build /oche/server server
COPY --from=build /oche/app/dist app/dist
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD ["node", "-e", "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server/src/index.ts"]
