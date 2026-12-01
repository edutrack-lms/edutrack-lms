ARG NODE_BASE_IMAGE=node:22-bookworm-slim
ARG NGINX_BASE_IMAGE=nginx:stable-alpine

FROM ${NODE_BASE_IMAGE} AS build

WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=${VITE_API_URL}

# Runs prebuild (npm test) + tsc -b + vite build; test sources stay in build stage only.
RUN npm run build

FROM ${NGINX_BASE_IMAGE}

ARG RELEASE_ARTIFACT_LABEL=release
LABEL org.edutrack.artifact-label="${RELEASE_ARTIFACT_LABEL}"

COPY deploy/release/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist/ /usr/share/nginx/html/
RUN chmod -R a+rX /usr/share/nginx/html

EXPOSE 8080
