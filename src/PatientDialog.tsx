import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fullName, nameFields, normalizeName, statuses, type FieldErrors, type Patient, type PatientInput } from '../shared/patient';
import { ApiError, savePatient } from './api';
import { formatBirthday, Icon, StatusBadge } from './visuals';

const blank: PatientInput = {
  firstName: '', middleName: '', lastName: '', dateOfBirth: '', status: 'Inquiry', address: '',
};

interface Props {
  patient?: Patient;
  onClose: () => void;
  onSaved: (patient: Patient, isNew: boolean) => void;
  onReadLatest: (patient: Patient) => void;
}

export function PatientDialog({ patient, onClose, onSaved, onReadLatest }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const editHeading = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState(!patient);
  const [base, setBase] = useState(patient);
  const [conflict, setConflict] = useState<Patient>();
  const [draft, setDraft] = useState<PatientInput>(patient ?? blank);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState('');
  const [matches, setMatches] = useState<Patient[]>([]);
  const [reviewing, setReviewing] = useState<Patient>();
  const [confirmedNameSpacing, setConfirmedNameSpacing] = useState(false);
  const needsNameReview = nameFields.some(key => normalizeName(draft[key]).includes(' '));
  const shown = reviewing ?? base;
  const showForm = editing && !reviewing;
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLInputElement>('#firstName')?.focus();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (!saving && message && !reviewing) {
      const invalidField = dialog.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      const alert = dialog.current?.querySelector<HTMLElement>('[role="alert"]');
      (invalidField ?? alert)?.focus();
    }
  }, [message, saving, reviewing]);

  function update<Key extends keyof PatientInput>(key: Key, value: PatientInput[Key]) {
    if (nameFields.some(field => field === key)) setConfirmedNameSpacing(false);
    setDraft(current => ({ ...current, [key]: value }));
    setErrors(current => ({ ...current, [key]: undefined }));
    if (matches.length && (key === 'firstName' || key === 'lastName' || key === 'dateOfBirth')) {
      setMatches([]);
      setMessage('');
    }
  }

  function close() {
    if (!submitting.current) onClose();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!matches.length && !conflict) void save();
  }

  async function save(confirmedMatchIds?: number[]) {
    if (submitting.current || conflict) return;
    submitting.current = true;
    setSaving(true);
    setErrors({});
    setMessage('');
    try {
      onSaved(await savePatient(draft, base, { confirmedMatchIds, confirmedNameSpacing }), !patient);
    } catch (error) {
      setMessage(error instanceof ApiError
        ? error.message
        : 'Could not confirm the save. Your entries are still here. Check the directory before trying again.');
      if (error instanceof ApiError) {
        setErrors(error.fields);
        setMatches(error.matches);
        if (error.current) {
          setConflict(error.current);
          onReadLatest(error.current);
        }
      }
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  function review(record: Patient) {
    setReviewing(record);
    requestAnimationFrame(() => editHeading.current?.focus());
  }

  function useLatest(record: Patient) {
    setDraft(record);
    setBase(record);
    setConflict(undefined);
    setReviewing(undefined);
    setMessage('');
    setConfirmedNameSpacing(false);
    requestAnimationFrame(() => editHeading.current?.focus());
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
          {showForm ? (patient ? 'Edit patient' : 'Add patient') : fullName(shown!)}
        </h2>
        {showForm
          ? <p>{patient ? 'Update the patient’s record.' : 'Enter a fictional patient’s information.'}</p>
          : shown && <p className="patient-summary">{formatBirthday(shown.dateOfBirth)} <StatusBadge status={shown.status} /></p>}
      </div>
      <button className="icon-button" onClick={close} disabled={saving} aria-label="Close"><Icon name="close" /></button>
    </header>
    {showForm ? <form onSubmit={submit} noValidate>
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
          {needsNameReview && <label className="name-review">
            <input type="checkbox" checked={confirmedNameSpacing} onChange={event => {
              setConfirmedNameSpacing(event.target.checked);
              if (event.target.checked) {
                setErrors(current => Object.fromEntries(Object.entries(current)
                  .filter(([, error]) => !error?.startsWith('Check the spaces'))));
              }
            }} />
            I checked that the spaces within the name are intentional.
          </label>}
        </fieldset>
        <fieldset className="field-group">
          <legend>Birth date and status</legend>
          <div className="field-grid birth-status-grid">
            <div className="field">
              <label htmlFor="dateOfBirth">Date of birth</label>
              <input {...fieldProps('dateOfBirth')} required type="text" inputMode="text" maxLength={10}
                placeholder="YYYY-MM-DD" spellCheck={false}
                aria-describedby={errors.dateOfBirth ? 'dateOfBirth-error date-format' : 'date-format'}
                onChange={e => update('dateOfBirth', e.target.value)} />
              <small className="help-text" id="date-format">Example: 2017-04-12</small>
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
        {message && <p role="alert" tabIndex={-1} className={(matches.length || conflict) ? 'match-warning' : 'field-error full'}>
          {matches.length ? 'Possible duplicate. Review the existing record or choose Create anyway.' : message}
        </p>}
        {conflict && <button className="button secondary review-latest" type="button"
          onClick={() => review(conflict)}>Review latest record</button>}
        {matches.length > 0 && <ul className="matches">
          {matches.map(match => <li key={match.id}>
            <div><strong>{fullName(match)}</strong><span>{formatBirthday(match.dateOfBirth)}</span>
              <StatusBadge status={match.status} /></div>
            <button type="button" className="button secondary" onClick={() => review(match)}>View existing</button>
          </li>)}
        </ul>}
      </fieldset>
      <footer className="dialog-actions">
        <button className="button secondary" type="button" onClick={close} disabled={saving}>Cancel</button>
        {matches.length > 0
          ? <button className="button primary" type="button" disabled={saving}
              onClick={() => void save(matches.map(match => match.id))}>{saving ? 'Saving…' : 'Create anyway'}</button>
          : <button className="button primary" type="submit" disabled={saving || !!conflict}>
              {saving ? 'Saving…' : patient ? 'Save changes' : 'Add patient'}
            </button>}

      </footer>
    </form> : shown && <>
      <dl className="dialog-content details">
        <div><dt>First name</dt><dd>{shown.firstName}</dd></div>
        <div><dt>Middle name</dt><dd>{shown.middleName || '—'}</dd></div>
        <div><dt>Last name</dt><dd>{shown.lastName}</dd></div>
        <div className="full"><dt>Address</dt><dd className="multiline">{shown.address}</dd></div>
      </dl>
      <footer className="dialog-actions">
        <button className="button secondary" onClick={close}>Close</button>
        {reviewing
          ? <>
            <button className={conflict ? 'button secondary' : 'button primary'}
              onClick={() => setReviewing(undefined)}>Back to draft</button>
            {conflict && <button className="button primary"
              onClick={() => useLatest(reviewing)}>Replace draft with latest</button>}
          </>
          : <button className="button primary" onClick={() => {
              setEditing(true);
              requestAnimationFrame(() => editHeading.current?.focus());
            }}>Edit patient</button>}
      </footer>
    </>}
  </dialog>;
}
