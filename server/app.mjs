import { readFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { openStore } from './store.mjs';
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

async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    request.resume();
    throw new RequestError(415, 'Send patient data as JSON.');
  }

  const chunks = [];
  let size = 0;
  // Drain oversize requests without continuing to buffer their content.
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= 8192) chunks.push(chunk);
  }
  if (size > 8192) throw new RequestError(413, 'Patient data is too large.');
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
      if (isCollection || item) {
        if (isCollection && request.method === 'GET') return json(response, 200, store.list());

        const creating = isCollection && request.method === 'POST';
        const updating = item && request.method === 'PUT';
        if (!creating && !updating) {
          response.setHeader('Allow', isCollection ? 'GET, POST' : 'PUT');
          return json(response, 405, { message: 'Method not allowed.' });
        }

        const { patient, fields } = validatePatient(await readJson(request));
        if (Object.keys(fields).length) {
          return json(response, 422, { message: 'Review the highlighted fields.', fields });
        }
        if (creating) return json(response, 201, store.create(patient));

        const id = Number(item[1]);
        const updated = Number.isSafeInteger(id) && store.update(id, patient);
        return updated
          ? json(response, 200, updated)
          : json(response, 404, { message: 'Patient record not found.' });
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
