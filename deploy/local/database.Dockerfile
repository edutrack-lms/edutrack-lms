FROM postgres:14-alpine
# Public SQL is copied into the image; no host checkout permissions are changed.
COPY migrations/ /docker-entrypoint-initdb.d/
RUN chmod -R a+rX /docker-entrypoint-initdb.d
