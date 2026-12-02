FROM edutrack-s7-tu-permission-base-c4f486b538c9430c88114a76db599740:exact
USER 0:0
COPY public-source-manifest.json /tu-public-source-manifest.json
COPY repair-public-dirs.cjs /tu-source-permissions.cjs
RUN node /tu-source-permissions.cjs repair /tu-public-source-manifest.json /source
USER 1000:1000
RUN node /tu-source-permissions.cjs verify /tu-public-source-manifest.json /source /tu-proc-probe
