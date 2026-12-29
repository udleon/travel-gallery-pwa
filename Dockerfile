FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@12.5.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
ENV NODE_ENV=production JOURNEY_PRIVATE=1
RUN node demo.mjs && chown -R node:node /app/.demo
ENV DB_FILE_NAME=/app/.demo/Database/travel.db ARCHIVE_ROOT=/app/.demo
USER node
CMD ["node","node_modules/next/dist/bin/next","start","--hostname","0.0.0.0","--port","3000"]
