import React, { useState } from 'react';
import { downloadUsaplVegasPdf, printUsaplVegasPdf } from '../../utils/usaplVegasPdf.js';
import UsaplVegasPdfPreviewModal from './UsaplVegasPdfPreviewModal.jsx';

export default function UsaplVegasPdfActions({ getData, disabled = false }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);

  const run = async (kind) => {
    setError('');
    setBusy(kind);
    const target = kind === 'print' ? window.open('', '_blank') : null;
    try {
      if (kind === 'print') await printUsaplVegasPdf(getData(), target);
      else await downloadUsaplVegasPdf(getData());
    } catch (err) {
      if (target && !target.closed) target.close();
      setError(err?.message || 'Could not build the PDF. Please try again.');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="usapl-seed-pdf">
      <div className="usapl-seed-pdf-copy">
        <center><strong>Captains:</strong></center>
        <center><span>Preview, save, or print the tournament rosters.</span></center>
      </div>
      <div className="usapl-seed-pdf-actions">
        <button
          type="button"
          className="usapl-btn usapl-seed-pdf-btn"
          disabled={disabled || Boolean(busy)}
          onClick={() => setPreviewOpen(true)}
        >
          Preview
        </button>
        <button
          type="button"
          className="usapl-btn-secondary usapl-seed-pdf-btn"
          disabled={disabled || Boolean(busy)}
          onClick={() => run('download')}
        >
          {busy === 'download' ? 'Building…' : 'Download PDF'}
        </button>
        <button
          type="button"
          className="usapl-btn-secondary usapl-seed-pdf-btn"
          disabled={disabled || Boolean(busy)}
          onClick={() => run('print')}
        >
          {busy === 'print' ? 'Building…' : 'Print'}
        </button>
      </div>
      {error ? <p className="usapl-seed-pdf-error">{error}</p> : null}
      {previewOpen ? (
        <UsaplVegasPdfPreviewModal getData={getData} onClose={() => setPreviewOpen(false)} />
      ) : null}
    </div>
  );
}
