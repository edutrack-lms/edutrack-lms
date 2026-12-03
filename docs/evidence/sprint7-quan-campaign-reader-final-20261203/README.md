# Actual qualification for final VU reader

Application `142485503ce31f8e262ff4b3761b860944af5445`; collector source bound by exact file hashes in assessment.json. This separate attempt follows the 8 MiB VU tail-reader fix. The earlier 1 MiB qualification remains in its original directory and is not relabelled.

Actual small transport: 59/59 checks, 69 HTTP requests, zero HTTP errors. Resource capture: 16 samples over 20 seconds, zero omissions, all three role PSS/membership complete. Python 80/80 and workload controls 38/38 are separate controls, not product/load acceptance. Trusted native Go helper: 15 controls.

The owner reviewed actual telemetry under the authorized takeover; no independent peer is claimed. Hash-bound authorization permits telemetry capture only. Each official run still requires clean baseline, continuous VUs and resource review. Six official runs have not yet run; NFR-05 remains NOT_EVALUATED. NFR-01 remains FAIL.

Background PSS stays partial/unknown. Memory upper bounds do not imply reserved capacity. Credential-bearing fixture hashes and values are excluded. payload-manifest.json covers the 22 payload files, excluding this explanatory README.
