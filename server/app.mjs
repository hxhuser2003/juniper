import { readFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { openStore } from './store.mjs';
import { csvMaxBytes, readPatientsCsv, writePatientsCsv } from './csv.mjs';
import { validatePatient } from './validate.mjs';

const dist = new URL('../dist/', import.meta.url);
const contentTypes = { html: 'text/html', js: 'text/javascript', css: 'text/css' };

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(data));
}

async function readJson(request, maxBytes = 8192) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    request.resume();
    throw new RequestError(415, 'Send patient data as JSON.');
  }

  const chunks = [];
  let size = 0;
  // Drain oversize requests without continuing to buffer their content.
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= maxBytes) chunks.push(chunk);
  }
  if (size > maxBytes) throw new RequestError(413, 'Patient data is too large.');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new RequestError(400, 'The request contains invalid JSON.');
  }
}

export function createServer({ database, seed = true }) {
  const store = openStore(database, seed);
  const server = createHttpServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const path = request.url.split('?')[0];
    const isCollection = path === '/api/patients';
    const item = /^\/api\/patients\/([1-9][0-9]*)$/.exec(path);

    try {
      if (request.method === 'GET' && path === '/api/patients/export') {
        response.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="juniper-patients.csv"',
          'Cache-Control': 'no-store',
        });
        return response.end(writePatientsCsv(store.list()));
      }
      if (request.method === 'POST' && path === '/api/patients/import') {
        const body = await readJson(request, 6 * csvMaxBytes + 32);
        if (typeof body?.csv === 'string' && Buffer.byteLength(body.csv, 'utf8') > csvMaxBytes) {
          return json(response, 413, { message: 'Choose a CSV file under 256 KB.' });
        }
        let patients;
        try {
          patients = readPatientsCsv(body?.csv);
        } catch (error) {
          return json(response, 422, { message: error.message });
        }
        return json(response, 201, store.import(patients));
      }

      if (isCollection || item) {
        if (isCollection && request.method === 'GET') return json(response, 200, store.list());

        const creating = isCollection && request.method === 'POST';
        const updating = item && request.method === 'PUT';
        if (!creating && !updating) {
          response.setHeader('Allow', isCollection ? 'GET, POST' : 'PUT');
          return json(response, 405, { message: 'Method not allowed.' });
        }

        const body = await readJson(request);
        const { patient, fields } = validatePatient(body, { reviewNameSpacing: true });
        if (Object.keys(fields).length) {
          return json(response, 422, { message: 'Review the highlighted fields.', fields });
        }
        if (creating) {
          const ids = body.confirmedMatchIds ?? [];
          if (!Array.isArray(ids) || ids.some(id => !Number.isSafeInteger(id) || id < 1)) {
            return json(response, 422, { message: 'Review the possible matches before saving.' });
          }
          const created = store.create(patient, ids);
          return created.patient
            ? json(response, 201, created.patient)
            : json(response, 409, { message: 'A patient with this name and birthday already exists.', matches: created.matches });
        }

        const id = Number(item[1]);
        if (!Number.isSafeInteger(id)) return json(response, 404, { message: 'Patient record not found.' });
        if (!Number.isSafeInteger(body.version) || body.version < 1) {
          return json(response, 422, { message: 'Reload the patient record before editing.' });
        }

        const { saved, current } = store.update(id, patient, body.version);
        if (saved) return json(response, 200, saved);
        if (!current) return json(response, 404, { message: 'Patient record not found.' });
        return json(response, 409, {
          message: 'Someone updated this patient while you were editing. Your draft has been kept.',
          current,
        });
      }

      if (request.method === 'GET' && path === '/demo-patients.csv') {
        const content = await readFile(new URL('../public/demo-patients.csv', import.meta.url));
        response.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="demo-patients.csv"',
        });
        return response.end(content);
      }

      if (request.method === 'GET' && (path === '/' || /^\/assets\/[\w.-]+\.(js|css)$/.test(path))) {
        const filename = path === '/' ? 'index.html' : path.slice(1);
        const content = await readFile(new URL(filename, dist));
        response.writeHead(200, { 'Content-Type': contentTypes[filename.split('.').at(-1)] + '; charset=utf-8' });
        return response.end(content);
      }

      return json(response, 404, { message: 'Page not found.' });
    } catch (error) {
      if (error instanceof RequestError) return json(response, error.status, { message: error.message });
      if (error.code === 'ENOENT') return json(response, 503, { message: 'Build the frontend with npm run build first.' });
      console.error(error);
      return json(response, 500, { message: 'The server could not complete this request.' });
    }
  });
  server.on('close', () => store.close());
  return server;
}
