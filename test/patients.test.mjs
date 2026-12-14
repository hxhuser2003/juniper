import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createServer } from '../server/app.mjs';

const sample = {
  firstName: ' Jamie ', middleName: '', lastName: 'Sample',
  dateOfBirth: '2016-02-29', status: 'Inquiry', address: '100 Example Way\nDemo City, CA',
};

async function start(database) {
  const server = createServer({ database, seed: false });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: 'http://127.0.0.1:' + server.address().port + '/api/patients',
    close: async () => { server.close(); await once(server, 'close'); },
  };
}

function write(url, method, body) {
  return fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('creates and edits a patient, then reads the updated record after restart', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'patient-directory-'));
  const database = join(folder, 'patients.sqlite');
  let app;
  try {
    app = await start(database);
    assert.deepEqual(await (await fetch(app.url)).json(), []);
    const created = await write(app.url, 'POST', sample);
    assert.equal(created.status, 201);
    const patient = await created.json();
    assert.equal(patient.firstName, 'Jamie');
    assert.equal(patient.dateOfBirth, sample.dateOfBirth);
    assert.equal(patient.middleName, '');
    const edited = await write(app.url + '/' + patient.id, 'PUT', { ...patient, status: 'Active' });
    assert.equal(edited.status, 200);
    await app.close();
    app = await start(database);
    const rows = await (await fetch(app.url)).json();
    assert.deepEqual(rows, [{ ...patient, status: 'Active' }]);
  } finally {
    await app?.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test('rejects invalid input and handles unknown records', async () => {
  const app = await start(':memory:');
  try {
    const invalid = await write(app.url, 'POST', { ...sample, dateOfBirth: '2019-02-29', status: 'Pending', address: ' ' });
    assert.equal(invalid.status, 422);
    assert.deepEqual(Object.keys((await invalid.json()).fields).sort(), ['address', 'dateOfBirth', 'status']);
    assert.equal((await write(app.url + '/123', 'PUT', sample)).status, 404);
    assert.deepEqual(await (await fetch(app.url)).json(), []);
  } finally {
    await app.close();
  }
});
