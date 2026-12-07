import { runSimulationInline } from './simulation.js';

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ ok: true, result: await runSimulationInline(data) });
  } catch (error) {
    self.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
