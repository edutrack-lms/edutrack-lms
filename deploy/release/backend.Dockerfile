ARG NODE_BASE_IMAGE=node:22-bookworm-slim
FROM ${NODE_BASE_IMAGE}

WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

WORKDIR /app
COPY backend/ ./backend/

ENV NODE_ENV=production
RUN chmod -R a+rX /app/backend

ARG RELEASE_ARTIFACT_LABEL=release
LABEL org.edutrack.artifact-label="${RELEASE_ARTIFACT_LABEL}"
USER node
EXPOSE 3000
CMD ["node", "backend/index.js"]
