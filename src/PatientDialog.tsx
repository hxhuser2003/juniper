import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fullName, statuses, today, type FieldErrors, type Patient, type PatientInput } from '../shared/patient';
import { ApiError, savePatient } from './api';
import { formatBirthday, Icon, StatusBadge } from './visuals';

const blank: PatientInput = {
  firstName: '', middleName: '', lastName: '', dateOfBirth: '', status: 'Inquiry', address: '',
};

interface Props {
  patient?: Patient;
  onClose: () => void;
  onSaved: (patient: Patient, isNew: boolean) => void;
}

export function PatientDialog({ patient, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const editHeading = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState(!patient);
  const [draft, setDraft] = useState<PatientInput>(patient ?? blank);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLInputElement>('#firstName')?.focus();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (!saving && message) {
      const invalidField = dialog.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      const alert = dialog.current?.querySelector<HTMLElement>('[role="alert"]');
      (invalidField ?? alert)?.focus();
    }
  }, [message, saving]);

  function update<Key extends keyof PatientInput>(key: Key, value: PatientInput[Key]) {
    setDraft(current => ({ ...current, [key]: value }));
    setErrors(current => ({ ...current, [key]: undefined }));
  }

  function close() {
    if (!submitting.current) onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setErrors({});
    setMessage('');
    try {
      onSaved(await savePatient(draft, patient?.id), !patient);
    } catch (error) {
      setMessage(error instanceof ApiError
        ? error.message
        : 'Could not confirm the save. Your entries are still here. Check the directory before trying again.');
      if (error instanceof ApiError) setErrors(error.fields);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  function fieldProps(key: keyof PatientInput) {
    return {
      id: key,
      value: draft[key],
      'aria-invalid': errors[key] ? true : undefined,
      'aria-describedby': errors[key] ? key + '-error' : undefined,
    };
  }

  function fieldError(key: keyof PatientInput) {
    return errors[key] && <small id={key + '-error'} className="field-error">{errors[key]}</small>;
  }

  return <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); close(); }}>
    <header className="dialog-head">
      <div>
        <h2 ref={editHeading} tabIndex={-1} id="dialog-title">
          {editing ? (patient ? 'Edit patient' : 'Add patient') : fullName(patient!)}
        </h2>
        {editing && <p>{patient ? 'Update the patient’s record.' : 'Enter a fictional patient’s information.'}</p>}
      </div>
      <button className="icon-button" onClick={close} disabled={saving} aria-label="Close"><Icon name="close" /></button>
    </header>
    {editing ? <form onSubmit={submit}>
      <fieldset className="dialog-content fields" disabled={saving}>
        <legend className="sr-only">Patient information</legend>
        <fieldset className="field-group name-group">
          <legend>Name</legend>
          <div className="field-grid">
            <div className="field">
              <label htmlFor="firstName">First name</label>
              <input {...fieldProps('firstName')} required maxLength={80} onChange={e => update('firstName', e.target.value)} />
              {fieldError('firstName')}
            </div>
            <div className="field">
              <label htmlFor="middleName">Middle name <span>Optional</span></label>
              <input {...fieldProps('middleName')} maxLength={80} onChange={e => update('middleName', e.target.value)} />
              {fieldError('middleName')}
            </div>
            <div className="field">
              <label htmlFor="lastName">Last name</label>
              <input {...fieldProps('lastName')} required maxLength={80} onChange={e => update('lastName', e.target.value)} />
              {fieldError('lastName')}
            </div>
          </div>
        </fieldset>
        <fieldset className="field-group">
          <legend>Birth date and status</legend>
          <div className="field-grid">
            <div className="field">
              <label htmlFor="dateOfBirth">Date of birth</label>
              <input {...fieldProps('dateOfBirth')} required type="date" min="1000-01-01" max={today()} onChange={e => update('dateOfBirth', e.target.value)} />
              {fieldError('dateOfBirth')}
            </div>
            <div className="field">
              <label htmlFor="status">Status</label>
              <select {...fieldProps('status')} onChange={e => {
                const status = statuses.find(value => value === e.target.value);
                if (status) update('status', status);
              }}>{statuses.map(status => <option key={status}>{status}</option>)}</select>
              {fieldError('status')}
            </div>
          </div>
        </fieldset>
        <fieldset className="field-group">
          <legend>Address</legend>
          <div className="field-grid">
            <div className="field full">
              <label htmlFor="address">Full address</label>
              <textarea {...fieldProps('address')} rows={3} required maxLength={300} onChange={e => update('address', e.target.value)} />
              {fieldError('address')}
            </div>
          </div>
        </fieldset>
        {message && <p role="alert" tabIndex={-1} className="field-error full">{message}</p>}
      </fieldset>
      <footer className="dialog-actions">
        <button className="button secondary" type="button" onClick={close} disabled={saving}>Cancel</button>
        <button className="button primary" type="submit" disabled={saving}>{saving ? 'Saving…' : patient ? 'Save changes' : 'Add patient'}</button>
      </footer>
    </form> : patient && <>
      <dl className="dialog-content details">
        <div><dt>First name</dt><dd>{patient.firstName}</dd></div>
        <div><dt>Middle name</dt><dd>{patient.middleName || '—'}</dd></div>
        <div><dt>Last name</dt><dd>{patient.lastName}</dd></div>
        <div><dt>Date of birth</dt><dd>{formatBirthday(patient.dateOfBirth)}</dd></div>
        <div><dt>Status</dt><dd><StatusBadge status={patient.status} /></dd></div>
        <div className="full"><dt>Address</dt><dd className="multiline">{patient.address}</dd></div>
      </dl>
      <footer className="dialog-actions">
        <button className="button secondary" onClick={close}>Close</button>
        <button className="button primary" onClick={() => {
          setEditing(true);
          requestAnimationFrame(() => editHeading.current?.focus());
        }}>Edit patient</button>
      </footer>
    </>}
  </dialog>;
}
