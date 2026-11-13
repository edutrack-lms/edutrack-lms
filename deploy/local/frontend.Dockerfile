FROM node:22-bookworm-slim AS build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ENV VITE_API_URL=/api/v1
RUN npm run build

FROM nginx:stable-alpine
COPY deploy/local/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist/ /usr/share/nginx/html/
COPY tests/fixtures/lesson-120s.mp4 /usr/share/nginx/html/fixtures/lesson-120s.mp4
RUN chmod -R a+rX /usr/share/nginx/html
EXPOSE 8080
