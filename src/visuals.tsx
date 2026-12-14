import type { PatientStatus } from '../shared/patient';

const drawings = {
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  search: <><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></>,
  arrow: <path d="m9 6 6 6-6 6"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  flask: <><path d="M9 3h6m-5 0v7l-5 8a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-8V3M8 15h8"/></>,
  inquiry: <><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></>,
  onboarding: <><path d="M5 4h14v16H5zM8 8h8m-8 4h8m-8 4h5"/></>,
  active: <><circle cx="12" cy="12" r="8"/><path d="m8 12 3 3 5-6"/></>,
  churned: <><path d="M4 7h16v4H4zM6 11v8h12v-8m-8 3h4"/></>,
};

export function Icon({ name, size = 20 }: { name: keyof typeof drawings; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{drawings[name]}</svg>;
}

export function Brand() {
  return <span className="brand">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
    <span>Juniper<small>Provider workspace</small></span>
  </span>;
}

export function StatusBadge({ status }: { status: PatientStatus }) {
  return <span className={'status ' + status.toLowerCase()}><span aria-hidden="true" />{status}</span>;
}

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

export function formatBirthday(value: string) {
  return dateFormat.format(new Date(value + 'T00:00:00Z'));
}
