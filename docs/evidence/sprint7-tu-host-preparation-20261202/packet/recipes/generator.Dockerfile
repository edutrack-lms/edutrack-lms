FROM grafana/k6@sha256:6a3ee54ac0e9ff5527923f6295257453dd88012f32f40dadf0eb1b638cbb21c7
COPY tu-proc-probe /tu-proc-probe
COPY topology-only.js /topology-only.js
USER 12345:12345
ENTRYPOINT ["k6"]
CMD ["run","--paused","--no-setup","--no-teardown","--no-usage-report","--address=127.0.0.1:6565","/topology-only.js"]
