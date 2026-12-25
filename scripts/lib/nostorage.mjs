// The site's taste code saves to localStorage; in these scripts it must only live in memory.
Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true })
