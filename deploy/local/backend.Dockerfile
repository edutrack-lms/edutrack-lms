FROM node:22-bookworm-slim
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev
WORKDIR /app
COPY backend/ ./backend/
COPY scripts/local/ ./scripts/local/
COPY scripts/lib/sprint5-demo-data.js ./scripts/lib/sprint5-demo-data.js
COPY scripts/seed-sprint5-demo.js ./scripts/seed-sprint5-demo.js
# Only public build-context source/dependencies; runtime secrets are mounted later.
RUN chmod -R a+rX /app/backend /app/scripts
USER node
EXPOSE 3000
CMD ["node", "scripts/local/start-backend.cjs"]
