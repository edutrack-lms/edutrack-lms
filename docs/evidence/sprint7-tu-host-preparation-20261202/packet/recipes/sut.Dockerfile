FROM node@sha256:7c400d78797d8cbe3f6bb21d2227b86af4cd24b0014cc9f62ff989cc16de988e
WORKDIR /source/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && node -e "require('bcrypt');require('pg')" && npm ls --omit=dev --json > /dependency-tree.json
COPY backend/ /source/backend/
COPY migrations/ /source/migrations/
COPY tu-proc-probe /tu-proc-probe
USER 1000:1000
ENTRYPOINT ["node"]
CMD ["/source/backend/index.js"]
