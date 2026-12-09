import React, { useEffect, useRef, useState } from 'react';
import { previewUsaplVegasPdf, printUsaplVegasPdf } from '../../utils/usaplVegasPdf.js';
import UsaplDivisionFactsModal from './UsaplDivisionFactsModal.jsx';

export default function UsaplVegasPdfPreviewModal({ getData, onClose }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [printing, setPrinting] = useState(false);
  const dataRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let builtUrl = '';
    dataRef.current = getData();
    previewUsaplVegasPdf(dataRef.current)
      .then((result) => {
        builtUrl = result.url;
        if (cancelled) URL.revokeObjectURL(result.url);
        else setPreview(result);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Could not build the PDF. Please try again.');
      });
    return () => {
      cancelled = true;
      if (builtUrl) URL.revokeObjectURL(builtUrl);
    };
    // Build once per open; getData is a fresh closure every render.
  }, []);

  const print = async () => {
    setError('');
    setPrinting(true);
    const target = window.open('', '_blank');
    try {
      await printUsaplVegasPdf(dataRef.current, target);
    } catch (err) {
      if (target && !target.closed) target.close();
      setError(err?.message || 'Could not open the print view.');
    } finally {
      setPrinting(false);
    }
  };

  const footer = (
    <>
      <button
        type="button"
        className="usapl-btn"
        disabled={!preview}
        onClick={() => preview?.save()}
      >
        Download PDF
      </button>
      <button
        type="button"
        className="usapl-btn-secondary"
        disabled={!preview || printing}
        onClick={print}
      >
        {printing ? 'Opening…' : 'Print'}
      </button>
      <button type="button" className="usapl-btn-secondary" onClick={onClose}>
        Close
      </button>
    </>
  );

  return (
    <UsaplDivisionFactsModal
      title="Seeding & rosters PDF"
      kicker="Preview"
      onClose={onClose}
      footer={footer}
      className="usapl-vegas-pdf-modal"
    >
      {error ? <p className="usapl-vegas-pdf-status is-error">{error}</p> : null}
      {!preview && !error ? <p className="usapl-vegas-pdf-status">Building preview…</p> : null}
      {preview ? (
        <>
          <iframe
            className="usapl-vegas-pdf-frame"
            src={`${preview.url}#view=FitH`}
            title="Vegas Cup seeding and rosters PDF preview"
          />
          <p className="usapl-vegas-pdf-hint">
            Preview not showing on your phone?{' '}
            <a href={preview.url} target="_blank" rel="noopener noreferrer">Open it in a new tab</a>.
          </p>
        </>
      ) : null}
    </UsaplDivisionFactsModal>
  );
}
