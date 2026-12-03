// Preserve every official option, request, threshold and steady-window metric.
// The marker schedules independent telemetry after setup; teardown retains the
// generator instance until the final post-window sample. No tokens are logged.
import original, { options as officialOptions, setup as officialSetup } from './workload.js';
import { Counter, Gauge } from 'k6/metrics';
import exec from 'k6/execution';
import { sleep } from 'k6';
const ready = new Counter('s7_setup_complete');
const scenarioStart = new Gauge('s7_scenario_start_epoch_ms');
let scenarioMarked = false;
export const options = officialOptions;
export function setup() {
  const data = officialSetup();
  ready.add(1);
  return data;
}
export default function(data) {
  if (!scenarioMarked) {
    scenarioStart.add(exec.scenario.startTime);
    scenarioMarked = true;
  }
  return original(data);
}
export function teardown() { sleep(20); }
