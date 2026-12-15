import { DatabaseSync } from 'node:sqlite';
import { normalizeName, statuses } from '../shared/patient.ts';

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
      address TEXT NOT NULL CHECK(length(address) BETWEEN 1 AND 300),
      version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS patients_birth_date ON patients(date_of_birth);
  `);

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }


  transaction(() => {
    const columns = db.prepare('PRAGMA table_info(patients)').all();
    if (!columns.some(column => column.name === 'version')) {
      db.exec('ALTER TABLE patients ADD COLUMN version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0)');
    }
  });

  const columns = 'id, first_name AS firstName, middle_name AS middleName, last_name AS lastName, date_of_birth AS dateOfBirth, status, address, version';
  const list = db.prepare(`SELECT ${columns} FROM patients ORDER BY first_name COLLATE NOCASE, last_name COLLATE NOCASE, id`);
  const onBirthday = db.prepare(`SELECT ${columns} FROM patients WHERE date_of_birth = ? ORDER BY id`);
  const byId = db.prepare(`SELECT ${columns} FROM patients WHERE id = ?`);
  const insert = db.prepare(`
    INSERT INTO patients (first_name, middle_name, last_name, date_of_birth, status, address)
    VALUES (?, ?, ?, ?, ?, ?) RETURNING ${columns}
  `);
  const update = db.prepare(`
    UPDATE patients SET first_name = ?, middle_name = ?, last_name = ?, date_of_birth = ?, status = ?, address = ?, version = version + 1
    WHERE id = ? AND version = ? RETURNING ${columns}
  `);

  function values({ firstName, middleName, lastName, dateOfBirth, status, address }) {
    return [firstName, middleName, lastName, dateOfBirth, status, address];
  }

  const insertPatient = patient => insert.get(...values(patient));

  function identity({ firstName, lastName, dateOfBirth }) {
    const name = value => normalizeName(value).toLowerCase();
    return JSON.stringify([name(firstName), name(lastName), dateOfBirth]);
  }


  if (seed) {
    transaction(() => {
      if (db.prepare('SELECT NOT EXISTS (SELECT 1 FROM patients) AS empty').get().empty) {
        seedPatients(insertPatient);
      }
    });
  }

  return {
    list: () => list.all(),
    create(patient, confirmedMatchIds) {
      return transaction(() => {
        const key = identity(patient);
        const matches = onBirthday.all(patient.dateOfBirth).filter(record => identity(record) === key);
        const confirmed = new Set(confirmedMatchIds);
        if (matches.some(match => !confirmed.has(match.id))) return { matches };
        return { patient: insertPatient(patient) };
      });
    },
    import(patients) {
      return transaction(() => {
        const seen = new Set(list.all().map(identity));
        const created = [];
        for (const patient of patients) {
          const key = identity(patient);
          if (seen.has(key)) continue;
          created.push(insertPatient(patient));
          seen.add(key);
        }
        return { created, skipped: patients.length - created.length };
      });
    },
    update(id, patient, version) {
      const saved = update.get(...values(patient), id, version);
      return saved ? { saved } : { current: byId.get(id) };
    },
    close: () => db.close(),
  };
}
