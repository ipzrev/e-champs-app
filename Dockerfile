# e-Champs: сервер API + мини-приложение в одном контейнере.
# Сервер отдаёт собранный фронтенд с того же домена, поэтому API вызывается по относительному адресу.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY . .
ARG VITE_API_URL=/
ARG VITE_TG_APP_LINK=
ARG VITE_MAX_APP_LINK=
ENV VITE_API_URL=$VITE_API_URL VITE_TG_APP_LINK=$VITE_TG_APP_LINK VITE_MAX_APP_LINK=$VITE_MAX_APP_LINK
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    WEB_DIST=/app/apps/web/dist \
    DATABASE_PATH=/data/echamps.sqlite \
    UPLOAD_DIR=/data/uploads
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --workspace @echamps/server && npm cache clean --force
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/apps/web/dist apps/web/dist
RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "apps/server/dist/index.js"]
