export interface RuntimeStorage {
  initialize(): Promise<void>;
}

export function createRuntimeStorage(): RuntimeStorage {
  return {
    async initialize() {
      return Promise.resolve();
    }
  };
}

