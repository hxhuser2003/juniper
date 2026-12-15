import { useEffect, useRef, useState } from 'react';
import { fullName, statuses, type Patient, type PatientStatus } from '../shared/patient';
import { listPatients } from './api';
import { ImportDialog } from './ImportDialog';
import { PatientDialog } from './PatientDialog';
import { Brand, formatBirthday, Icon, StatusBadge } from './visuals';

const statusIcons = { Inquiry: 'inquiry', Onboarding: 'onboarding', Active: 'active', Churned: 'churned' } as const;
const avatarColors = ['fern', 'lilac', 'sand', 'sky', 'rose'];

function initials(patient: Patient) {
  return [patient.firstName, patient.lastName].map(name => Array.from(name)[0]).join('').toUpperCase();
}

function searchKey(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function App() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<PatientStatus | 'All'>('All');
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<Patient | 'new' | 'import' | null>(null);
  const [notice, setNotice] = useState('');
  const addButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    listPatients(controller.signal).then(rows => {
      setPatients(rows);
      setLoad('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setLoad('error');
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 6000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const counts = { Inquiry: 0, Onboarding: 0, Active: 0, Churned: 0 };
  const tokens = searchKey(query).trim().split(/\s+/).filter(Boolean);
  const filtersApplied = filter !== 'All' || tokens.length > 0;
  const visible = patients.filter(patient => {
    counts[patient.status] += 1;
    const name = searchKey(fullName(patient));
    return (filter === 'All' || patient.status === filter) && tokens.every(token => name.includes(token));
  }).sort((a, b) => a.firstName.localeCompare(b.firstName) || a.lastName.localeCompare(b.lastName) || a.id - b.id);

  function openDialog(patient: Patient | 'new' | 'import', button: HTMLElement) {
    opener.current = button;
    setDialog(patient);
  }

  function closeDialog() {
    setDialog(null);
    requestAnimationFrame(() => {
      const button = opener.current;
      if (button?.isConnected) button.focus();
      else addButton.current?.focus();
    });
  }

  function receiveLatest(patient: Patient) {
    setPatients(current => current.map(row => row.id === patient.id ? patient : row));
  }

  function handleSaved(patient: Patient, isNew: boolean) {
    setPatients(current => {
      if (isNew) return [...current, patient];
      return current.map(row => row.id === patient.id ? patient : row);
    });
    if (isNew) {
      setFilter('All');
      setQuery('');
    }
    setNotice(isNew ? 'Patient added.' : 'Patient updated.');
    closeDialog();
  }

  function handleImported({ created, skipped }: { created: Patient[]; skipped: number }) {
    setPatients(current => [...current, ...created]);
    setFilter('All');
    setQuery('');
    setNotice('Imported ' + created.length + (created.length === 1 ? ' patient.' : ' patients.') +
      (skipped ? ' Skipped ' + skipped + (skipped === 1 ? ' possible duplicate.' : ' possible duplicates.') : ''));
    closeDialog();
  }

  function clearFilters() {
    setQuery('');
    setFilter('All');
    searchInput.current?.focus();
  }

  return <div className="workspace">
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Workspace">
        <a className="nav-link" href="/" aria-current="page"><Icon name="users" size={18} />Patients</a>
      </nav>
      <div className="sidebar-footer">
        <Icon name="flask" size={17} />
        <div><strong>Demo workspace</strong><small>Fictional patient data only</small></div>
      </div>
    </aside>

    <main className="main">
      <div className="main-content">
        <header className="hero">
          <h1>Patient directory</h1>
          <button ref={addButton} className="button hero-add" disabled={load !== 'ready'}
            onClick={event => openDialog('new', event.currentTarget)}>
            <Icon name="plus" size={19} />Add patient
          </button>
        </header>

        <section className="overview" aria-label="Patient counts by status">
          {statuses.map(status => <button key={status} type="button"
            disabled={load !== 'ready'} aria-pressed={filter === status}
            className={'stat ' + status.toLowerCase()}
            onClick={() => setFilter(current => current === status ? 'All' : status)}>
            <span className="stat-icon"><Icon name={statusIcons[status]} size={17} /></span>
            <span className="stat-copy"><span>{status}</span><strong>{load === 'ready' ? counts[status] : '—'}</strong></span>
          </button>)}
        </section>

        <section className="records" aria-labelledby="records-title" aria-busy={load === 'loading'}>
          <div className="records-head">
            <h2 id="records-title" className="section-title">Patient records</h2>
            {load === 'ready' && <div className="csv-actions">
              <button type="button" className="button secondary" onClick={event => openDialog('import', event.currentTarget)}>Import CSV</button>
              {patients.length > 0 && <a className="button secondary" href="/api/patients/export" download>Export CSV</a>}
            </div>}
            <div className="toolbar">
              <div className="search">
                <Icon name="search" size={18} />
                <input ref={searchInput} type="search" aria-label="Search by patient name" placeholder="Search by name"
                  disabled={load !== 'ready'} value={query} onChange={event => setQuery(event.target.value)} />
              </div>
              <select aria-label="Filter by status" value={filter} disabled={load !== 'ready'}
                onChange={event => setFilter(event.target.value as typeof filter)}>
                <option value="All">All statuses</option>
                {statuses.map(status => <option key={status}>{status}</option>)}
              </select>
            </div>
            {load === 'ready' && <div className="filter-summary">
              <p role="status">
                {filtersApplied ? visible.length + ' of ' : ''}{patients.length}
                {patients.length === 1 ? ' patient' : ' patients'}
              </p>
              {filtersApplied && <button type="button" className="clear-filters" onClick={clearFilters}>Clear filters</button>}
            </div>}
          </div>

          {load === 'loading' && <div className="empty" role="status"><p>Loading patients…</p></div>}
          {load === 'error' && <div className="empty">
            <h3>Couldn’t load patient records</h3>
            <p role="alert">Check your connection and try again.</p>
            <button className="button secondary" onClick={() => { setLoad('loading'); setAttempt(n => n + 1); }}>Retry</button>
          </div>}
          {load === 'ready' && (visible.length ? <table>
            <thead><tr>
              <th scope="col">Patient name</th><th className="birthday" scope="col">Date of birth</th>
              <th scope="col">Status</th><th className="address" scope="col">Address</th>
            </tr></thead>
            <tbody>
              {visible.map(patient => <tr key={patient.id}>
                <td>
                  <button className="patient-link" onClick={event => openDialog(patient, event.currentTarget)}>
                    <span className={'avatar ' + avatarColors[patient.id % avatarColors.length]} aria-hidden="true">{initials(patient)}</span>
                    <span>{fullName(patient)}</span><Icon name="arrow" size={15} />
                  </button>
                </td>
                <td className="birthday">{formatBirthday(patient.dateOfBirth)}</td>
                <td><StatusBadge status={patient.status} /></td>
                <td className="address multiline">{patient.address}</td>
              </tr>)}
            </tbody>
          </table> : <div className="empty">
            <h3>{patients.length ? 'No matching patients' : 'No patient records yet'}</h3>
            <p>{patients.length ? 'Try a different name or status.' : 'Import a CSV or add a fictional patient to get started.'}</p>
          </div>)}
        </section>
      </div>
    </main>

    <div className="notifications" role="status">{notice && <div className="toast"><Icon name="check" size={18} />{notice}</div>}</div>
    {dialog === 'import' && <ImportDialog onClose={closeDialog} onImported={handleImported} />}
    {dialog && dialog !== 'import' && <PatientDialog
      key={dialog === 'new' ? 'new' : dialog.id}
      patient={dialog === 'new' ? undefined : dialog}
      onClose={closeDialog}
      onSaved={handleSaved}
      onReadLatest={receiveLatest}
    />}
  </div>;
}
