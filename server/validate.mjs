import { statuses, today } from '../shared/patient.ts';

export function validatePatient(body) {
  const fields = {};
  function readText(key, label, limit, required = true) {
    const value = typeof body?.[key] === 'string' ? body[key].trim() : '';
    if (!value && required) fields[key] = 'Enter ' + label + '.';
    if (value.length > limit) fields[key] = 'Use ' + limit + ' characters or fewer.';
    return value;
  }

  const patient = {
    firstName: readText('firstName', 'a first name', 80),
    middleName: readText('middleName', 'a middle name', 80, false),
    lastName: readText('lastName', 'a last name', 80),
    dateOfBirth: readText('dateOfBirth', 'a date of birth', 10),
    status: body?.status,
    address: readText('address', 'an address', 300),
  };

  const birthday = patient.dateOfBirth;
  if (birthday) {
    const date = new Date(birthday + 'T00:00:00Z');
    if (!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(birthday) ||
        Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== birthday) {
      fields.dateOfBirth = 'Enter a valid date of birth.';
    } else if (birthday > today()) {
      fields.dateOfBirth = 'Date of birth must be today or earlier.';
    }
  }
  if (!statuses.includes(patient.status)) fields.status = 'Choose a patient status.';
  return { patient, fields };
}
