import type { FieldErrors, Patient, PatientInput } from '../shared/patient';

export class ApiError extends Error {
  fields: FieldErrors;

  constructor(message: string, fields: FieldErrors = {}) {
    super(message);
    this.fields = fields;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const timeout = AbortSignal.timeout(10000);
  const signal = options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const response = await fetch('/api/patients' + path, { ...options, signal });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message ?? 'Something went wrong. Please try again.', body?.fields);
  }
  return response.json();
}

export const listPatients = (signal: AbortSignal) => request<Patient[]>('', { signal });

export function savePatient(patient: PatientInput, id?: number) {
  return request<Patient>(id === undefined ? '' : '/' + id, {
    method: id === undefined ? 'POST' : 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patient),
  });
}
