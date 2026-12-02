// Preserve every official option, request, threshold and steady-window metric.
// The marker schedules independent telemetry after setup; teardown retains the
// generator instance until the final post-window sample. No tokens are logged.
import original, { options as officialOptions, setup as officialSetup } from './workload.js';
import { Counter } from 'k6/metrics';
import { sleep } from 'k6';
const ready = new Counter('s7_setup_complete');
export const options = officialOptions;
export function setup() {
  const data = officialSetup();
  ready.add(1);
  return data;
}
export default function(data) { return original(data); }
export function teardown() { sleep(20); }
