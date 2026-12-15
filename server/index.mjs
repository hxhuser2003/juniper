import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createServer } from './app.mjs';

const database = resolve(process.env.PATIENT_DB || 'data/patients.sqlite');
mkdirSync(dirname(database), { recursive: true });

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3000);
const server = createServer({ database });
server.listen(port, host, () => {
  console.log('Patient Directory is running at http://' + host + ':' + server.address().port);
});
