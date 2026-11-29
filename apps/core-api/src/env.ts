import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

// npm executa scripts no workspace; src e dist têm a mesma profundidade em relação à raiz.
config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
