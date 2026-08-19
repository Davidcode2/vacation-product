import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { MemoryProductStore, PostgresProductStore } from './store.js';

const config = loadConfig();
const store = config.DATABASE_URL ? new PostgresProductStore(config.DATABASE_URL) : new MemoryProductStore();
const app = await buildApp(config, {store});
await app.listen({host: '0.0.0.0', port: config.API_PORT});
