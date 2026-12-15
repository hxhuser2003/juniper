import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Patient } from '../shared/patient';
import { ApiError, importPatients } from './api';
import { Icon } from './visuals';

export function ImportDialog({ onClose, onImported }: {
  onClose: () => void;
  onImported: (result: { created: Patient[]; skipped: number }) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const submitted = useRef(false);
  const [source, setSource] = useState<File | 'sample'>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  function close() {
    if (!submitted.current) onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!source || submitted.current) return;
    if (source !== 'sample' && (!source.name.toLowerCase().endsWith('.csv') || source.size > 256 * 1024)) {
      setError('Choose a .csv file up to 256 KB.');
      return;
    }
    submitted.current = true;
    setBusy(true);
    setError('');
    try {
      let csv;
      if (source === 'sample') {
        const response = await fetch('/demo-patients.csv', { signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new ApiError('Could not load the sample CSV. Try again.');
        csv = await response.text();
      } else {
        csv = new TextDecoder('utf-8', { fatal: true }).decode(await source.arrayBuffer());
      }
      onImported(await importPatients(csv));
    } catch (error) {
      setError(error instanceof ApiError ? error.message
        : 'Could not confirm the import. Check the directory before trying again.');
    } finally {
      submitted.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="import-title" onCancel={event => { event.preventDefault(); close(); }}>
    <header className="dialog-head">
      <div>
        <h2 id="import-title">Import CSV</h2>
        <p>Use the sample or choose a CSV UTF-8 file with up to 250 fictional patients.</p>
      </div>
      <button className="icon-button" disabled={busy} onClick={close} aria-label="Close"><Icon name="close" /></button>
    </header>
    <form onSubmit={submit}>
      <div className="import-content">
        <div className="file-picker">
          <button type="button" className="button secondary" disabled={busy} onClick={() => {
            if (fileInput.current) fileInput.current.value = '';
            setSource('sample');
            setError('');
          }}>Use sample CSV</button>
          <a href="/demo-patients.csv" download="demo-patients.csv">Download sample CSV</a>
        </div>
        <div className="field">
          <label htmlFor="patient-csv">Patient CSV file</label>
          <div className="file-picker">
            <input ref={fileInput} id="patient-csv" className="sr-only" type="file" accept=".csv,text/csv" disabled={busy}
              aria-describedby="selected-csv" onChange={event => { setSource(event.target.files?.[0]); setError(''); }} />
            <label htmlFor="patient-csv" className="button secondary" aria-hidden="true">Choose CSV file</label>
            <span id="selected-csv" aria-live="polite">{source === 'sample' ? 'Sample CSV (36 fictional records)' : source?.name ?? 'No file selected'}</span>
          </div>
        </div>
        <p className="help-text">Save spreadsheets as CSV UTF-8 (.csv) and use YYYY-MM-DD for dates of birth. Rows that match a first name, last name, and date of birth are skipped.</p>
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
      <footer className="dialog-actions">
        <button className="button secondary" type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className="button primary" type="submit" disabled={busy || !source}>{busy ? 'Importing…' : 'Import patients'}</button>
      </footer>
    </form>
  </dialog>;
}
