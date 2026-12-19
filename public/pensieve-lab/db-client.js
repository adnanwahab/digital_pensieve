/** Every UI, terminal and voice command uses this same Worker RPC client. */
export function createDatabase(options = {}) {
  const worker = new Worker(new URL('./db-worker.js', import.meta.url), { type: 'module', name: 'pensieve-sqlite' });
  let nextId = 0, closed = false, status;
  const pending = new Map();
  function invoke(method, payload = {}) {
    if (closed) return Promise.reject(new Error('Database connection is closed.'));
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, method, payload });
    });
  }
  worker.onmessage = ({ data }) => {
    const item = pending.get(data?.id);
    if (!item) return;
    pending.delete(data.id);
    if (data.error) {
      const error = new Error(data.error.message || 'Database operation failed.');
      error.name = data.error.name || 'Error';
      if (data.error.code) error.code = data.error.code;
      item.reject(error);
    } else item.resolve(data.result);
  };
  worker.onerror = event => {
    closed = true;
    const error = new Error(event.message || 'The SQLite worker could not load.');
    for (const item of pending.values()) item.reject(error);
    pending.clear();
  };
  const ready = invoke('init', options).then(value => (status = value));
  return {
    ready,
    get mode() { return status?.mode; },
    get status() { return status; },
    async request(method, payload = {}) {
      await ready;
      return invoke(method, payload);
    },
    close() {
      closed = true;
      worker.terminate();
      for (const item of pending.values()) item.reject(new Error('Database connection closed.'));
      pending.clear();
    },
  };
}
