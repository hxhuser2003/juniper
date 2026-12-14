import { DatabaseSync } from 'node:sqlite';
import { statuses } from '../shared/patient.ts';
import { seedPatients } from './seed.mjs';

export function openStore(filename, seed) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY,
      first_name TEXT NOT NULL CHECK(length(first_name) BETWEEN 1 AND 80),
      middle_name TEXT NOT NULL CHECK(length(middle_name) <= 80),
      last_name TEXT NOT NULL CHECK(length(last_name) BETWEEN 1 AND 80),
      date_of_birth TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN (${statuses.map(status => "'" + status + "'").join(', ')})),
      address TEXT NOT NULL CHECK(length(address) BETWEEN 1 AND 300)
    ) STRICT;
  `);

  const columns = 'id, first_name AS firstName, middle_name AS middleName, last_name AS lastName, date_of_birth AS dateOfBirth, status, address';
  const list = db.prepare(`SELECT ${columns} FROM patients ORDER BY first_name COLLATE NOCASE, last_name COLLATE NOCASE, id`);
  const insert = db.prepare(`
    INSERT INTO patients (first_name, middle_name, last_name, date_of_birth, status, address)
    VALUES (?, ?, ?, ?, ?, ?) RETURNING ${columns}
  `);
  const update = db.prepare(`
    UPDATE patients SET first_name = ?, middle_name = ?, last_name = ?, date_of_birth = ?, status = ?, address = ?
    WHERE id = ? RETURNING ${columns}
  `);

  function values({ firstName, middleName, lastName, dateOfBirth, status, address }) {
    return [firstName, middleName, lastName, dateOfBirth, status, address];
  }

  const create = patient => insert.get(...values(patient));
  db.exec('BEGIN IMMEDIATE');
  try {
    if (db.prepare('PRAGMA user_version').get().user_version === 0) {
      if (seed) seedPatients(create);
      db.exec('PRAGMA user_version = 1');
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    db.close();
    throw error;
  }

  return {
    list: () => list.all(),
    create,
    update: (id, patient) => update.get(...values(patient), id),
    close: () => db.close(),
  };
}
