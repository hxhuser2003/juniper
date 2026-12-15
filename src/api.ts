import type { FieldErrors, Patient, PatientInput } from '../shared/patient';

export class ApiError extends Error {
  fields: FieldErrors;
  matches: Patient[];
  current?: Patient;

  constructor(message: string, fields: FieldErrors = {}, matches: Patient[] = [], current?: Patient) {
    super(message);
    this.fields = fields;
    this.matches = matches;
    this.current = current;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const timeout = AbortSignal.timeout(10000);
  const signal = options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const response = await fetch('/api/patients' + path, { ...options, signal });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message ?? 'Something went wrong. Please try again.', body?.fields, body?.matches, body?.current);
  }
  return response.json();
}

export const listPatients = (signal: AbortSignal) => request<Patient[]>('', { signal });

export function savePatient(patient: PatientInput, record?: Pick<Patient, 'id' | 'version'>, confirmations?: { confirmedMatchIds?: number[]; confirmedNameSpacing: boolean }) {
  return request<Patient>(record ? '/' + record.id : '', {
    method: record ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...patient, ...confirmations, version: record?.version }),
  });
}

export function importPatients(csv: string) {
  return request<{ created: Patient[]; skipped: number }>('/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csv }),
  });
}
