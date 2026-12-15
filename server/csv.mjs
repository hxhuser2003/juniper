import { validatePatient } from './validate.mjs';

const headers = ['First name', 'Middle name', 'Last name', 'Date of birth', 'Status', 'Address'];
const keys = ['firstName', 'middleName', 'lastName', 'dateOfBirth', 'status', 'address'];
const field = /(?:"((?:[^"]|"")*)"|([^"\r\n,]*))(,|\r\n|\r|\n|$)/y;

export const csvMaxBytes = 256 * 1024;

export function readPatientsCsv(csv) {
  if (typeof csv !== 'string') throw new Error('Choose a CSV file.');
  const source = csv.replace(/^\uFEFF/, '');
  const rows = [];
  let cells = [];
  let cursor = 0;
  let rowNumber = 0;

  while (cursor < source.length || cells.length) {
    field.lastIndex = cursor;
    const match = field.exec(source);
    if (!match) throw new Error('Row ' + (rowNumber + 1) + ' contains invalid CSV quoting.');
    const [, quoted, plain, delimiter] = match;
    cells.push(quoted === undefined ? plain : quoted.replaceAll('""', '"'));
    cursor = field.lastIndex;
    if (delimiter === ',') continue;

    rowNumber++;
    if (cells.some(cell => cell.trim())) rows.push({ number: rowNumber, cells });
    cells = [];
    if (rows.length > 251) throw new Error('Import at most 250 patient records at a time.');
  }

  const header = rows.shift()?.cells.map(cell => cell.trim().toLowerCase()) ?? [];
  if (header.length !== headers.length || headers.some(label => !header.includes(label.toLowerCase()))) {
    throw new Error('Use the six column headings in the sample CSV.');
  }
  if (!rows.length) throw new Error('The file has no patient records.');

  const positions = headers.map(label => header.indexOf(label.toLowerCase()));
  return rows.map(({ cells, number }) => {
    if (cells.length !== header.length) throw new Error('Row ' + number + ' must have six columns.');
    const input = Object.fromEntries(keys.map((key, index) => [key, cells[positions[index]]]));
    const spreadsheetDate = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(input.dateOfBirth.trim());
    if (spreadsheetDate) {
      const [, year, month, day] = spreadsheetDate;
      input.dateOfBirth = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
    }
    const { fields, patient } = validatePatient(input);
    const message = Object.values(fields)[0];
    if (message) throw new Error('Row ' + number + ': ' + message);
    return patient;
  });
}

function csvCell(value) {
  const normalized = value.normalize('NFKC').trimStart();
  // A visible text prefix stays inert if a spreadsheet removes CSV quoting on save.
  const spreadsheetText = /^[=+@-]/u.test(normalized) || /^[\t\r\n]/u.test(value)
    ? 'Text: ' + value
    : value;
  return '"' + spreadsheetText.replaceAll('"', '""') + '"';
}

export function writePatientsCsv(patients) {
  const rows = [headers, ...patients.map(patient => keys.map(key => patient[key]))];
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
