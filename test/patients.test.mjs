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

async function start(database, seed = false) {
  const server = createServer({ database, seed });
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
    assert.equal(patient.version, 1);
    assert.equal(patient.firstName, 'Jamie');
    assert.equal(patient.dateOfBirth, sample.dateOfBirth);
    assert.equal(patient.middleName, '');
    const edited = await write(app.url + '/' + patient.id, 'PUT', { ...patient, status: 'Active' });
    assert.equal(edited.status, 200);
    await app.close();
    app = await start(database);
    const rows = await (await fetch(app.url)).json();
    assert.deepEqual(rows, [{ ...patient, status: 'Active', version: 2 }]);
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
    assert.equal((await write(app.url + '/123', 'PUT', { ...sample, version: 1 })).status, 404);
    assert.deepEqual(await (await fetch(app.url)).json(), []);
  } finally {
    await app.close();
  }
});

const csvHeader = 'First name,Middle name,Last name,Date of birth,Status,Address';

test('CSV imports spreadsheet dates and quoted data, skips repeated matches and exports safely', async () => {
  const app = await start(':memory:');
  try {
    const csv = '\uFEFF' + csvHeader + '\r\nCasey,,O\'Neil,2016/2/29,Active,"10 Sample Way, Apt ""2""\nDemo City"';
    const imported = await write(app.url + '/import', 'POST', { csv });
    assert.equal(imported.status, 201);
    const { created } = await imported.json();
    assert.equal(created.length, 1);
    assert.equal(created[0].dateOfBirth, '2016-02-29');
    const repeat = await write(app.url + '/import', 'POST', { csv: csv.replace('2016/2/29', '2016-02-29') });
    assert.equal((await repeat.json()).skipped, 1);
    await write(app.url, 'POST', { ...sample, firstName: '=1+1' });
    const exported = await fetch(app.url + '/export');
    assert.match(exported.headers.get('content-type'), /^text\/csv/);
    assert.equal(exported.headers.get('cache-control'), 'no-store');
    const text = await exported.text();
    assert.match(text, /"Text: =1\+1"/);
    assert.match(text, /Apt ""2""/);
  } finally {
    await app.close();
  }
});

test('a bad CSV row rejects the batch and a possible duplicate requires confirmation', async () => {
  const app = await start(':memory:');
  try {
    const csv = csvHeader + '\nJamie,,Sample,2016-02-29,Inquiry,Test Street\nCasey,,Demo,2019/2/29,Active,Test Street';
    const rejected = await write(app.url + '/import', 'POST', { csv });
    assert.equal(rejected.status, 422);
    assert.match((await rejected.json()).message, /Row 3/);
    assert.deepEqual(await (await fetch(app.url)).json(), []);

    assert.equal((await write(app.url, 'POST', sample)).status, 201);
    const duplicate = await write(app.url, 'POST', { ...sample, firstName: 'jamie', middleName: 'Different' });
    assert.equal(duplicate.status, 409);
    const { matches } = await duplicate.json();
    assert.equal(matches.length, 1);
    assert.equal(matches[0].dateOfBirth, sample.dateOfBirth);
    assert.equal((await write(app.url, 'POST', { ...sample, confirmedMatchIds: [matches[0].id] })).status, 201);
  } finally {
    await app.close();
  }
});

test('normalizes extra name spacing and asks manual entry to confirm multiword names', async () => {
  const app = await start(':memory:');
  try {
    const body = { ...sample, firstName: '  Ana   María ', lastName: '  López  ' };
    const rejected = await write(app.url, 'POST', body);
    assert.equal(rejected.status, 422);
    assert.match((await rejected.json()).fields.firstName, /spaces/);
    const givenName = await write(app.url, 'POST', { ...body, confirmedNameSpacing: true });
    assert.equal(givenName.status, 201);
    const patient = await givenName.json();
    assert.equal(patient.firstName, 'Ana María');
    assert.equal(patient.lastName, 'López');
    const nonLatin = await write(app.url, 'POST', { ...sample, firstName: '\u79C0\u82F1', lastName: '\u9648' });
    assert.equal(nonLatin.status, 201);
  } finally {
    await app.close();
  }
});

test('starter data survives restart and a CSV adds to the existing directory', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'patient-starters-'));
  const file = join(folder, 'patients.sqlite');
  let app;
  try {
    app = await start(file, true);
    const initial = await (await fetch(app.url)).json();
    assert.equal(initial.length, 8);
    const download = await fetch(new URL('/demo-patients.csv', app.url));
    assert.equal(download.status, 200);
    assert.match(download.headers.get('content-type'), /^text\/csv/);
    assert.equal(download.headers.get('content-disposition'), 'attachment; filename="demo-patients.csv"');
    const csv = await download.text();
    const result = await write(app.url + '/import', 'POST', { csv });
    assert.equal((await result.json()).created.length, 36);
    await app.close();
    app = await start(file, true);
    const all = await (await fetch(app.url)).json();
    assert.equal(all.length, 44);
    assert.ok(initial.every(patient => all.some(record => record.id === patient.id)));
  } finally {
    await app?.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test('simultaneous edits reject the stale version and allow an explicitly reviewed retry', async () => {
  const app = await start(':memory:');
  try {
    const record = await (await write(app.url, 'POST', sample)).json();
    assert.equal(record.version, 1);
    const url = app.url + '/' + record.id;
    const outcomes = await Promise.all([
      write(url, 'PUT', { ...record, status: 'Active' }),
      write(url, 'PUT', { ...record, status: 'Onboarding' }),
    ]);
    assert.deepEqual(outcomes.map(response => response.status).sort(), [200, 409]);
    const saved = await outcomes.find(response => response.ok).json();
    const conflict = await outcomes.find(response => response.status === 409).json();
    assert.equal(saved.version, 2);
    assert.deepEqual(conflict.current, saved);
    assert.deepEqual(await (await fetch(app.url)).json(), [saved]);

    const retried = await write(url, 'PUT', { ...conflict.current, address: '500 Example Street' });
    assert.equal(retried.status, 200);
    assert.deepEqual(await retried.json(), { ...saved, address: '500 Example Street', version: 3 });
  } finally {
    await app.close();
  }
});
