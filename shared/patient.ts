export const statuses = ['Inquiry', 'Onboarding', 'Active', 'Churned'] as const;

export type PatientStatus = (typeof statuses)[number];

export interface PatientInput {
  firstName: string;
  middleName: string;
  lastName: string;
  dateOfBirth: string;
  status: PatientStatus;
  address: string;
}

export interface Patient extends PatientInput {
  id: number;
  version: number;
}

export type FieldErrors = Partial<Record<keyof PatientInput, string>>;

export function today() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return [date.getFullYear(), month, day].join('-');
}

export const nameFields = ['firstName', 'middleName', 'lastName'] as const;

export function normalizeName(value: string) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

export function fullName(patient: PatientInput) {
  return nameFields.map(key => normalizeName(patient[key])).filter(Boolean).join(' ');
}
