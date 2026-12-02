# Build only from owner-reviewed, locally available digest-pinned official bases.
# The build context is generated from an allowlist; never use the app checkout.
ARG DOCKER_CLI_BASE
ARG PYTHON_BASE
FROM ${DOCKER_CLI_BASE} AS cli
FROM ${PYTHON_BASE}
COPY --from=cli /usr/local/bin/docker /usr/local/bin/docker
COPY monitor.py role_cgroups.py preflight.py /opt/edutrack/scripts/process-monitor/
COPY tu-proc-probe /opt/monitor/tu-proc-probe
RUN chmod 0555 /opt/monitor/tu-proc-probe
ENV PYTHONDONTWRITEBYTECODE=1
USER 1000:1000
ENTRYPOINT ["python3", "/opt/edutrack/scripts/process-monitor/preflight.py"]
