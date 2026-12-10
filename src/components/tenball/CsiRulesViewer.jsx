import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjs from 'pdfjs-dist/build/pdf';
import { CSI_RULES_PAGE, CSI_RULES_PDF } from './csiOfficialRules';
import useBackClose from '@shared/hooks/useBackClose.js';
import styles from './CsiRulesViewer.module.css';

// Avoid Vite `?url` worker imports (breaks dep optimizer → white screen).
pdfjs.GlobalWorkerOptions.workerSrc =
  `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.js`;

const ZOOM_MIN = 0.75;
const ZOOM_MAX = 2.5;
const ZOOM_STEP = 0.25;

/**
 * In-app CSI PDF viewer — starts at a game section page.
 * Streams CSI’s hosted PDF (CORS *); does not redistribute the file.
 */
const CsiRulesViewer = ({ section, onClose }) => {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const pdfRef = useRef(null);
  const renderTaskRef = useRef(null);
  const [page, setPage] = useState(section?.pdfPage || section?.page || 1);
  const [pageCount, setPageCount] = useState(0);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [error, setError] = useState('');
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  // 1 = fit page width; higher zooms in (stage scrolls).
  const [zoom, setZoom] = useState(1);
  useBackClose(Boolean(section), onClose);

  useEffect(() => {
    if (!section) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') {
        setPage((p) => Math.min((pdfRef.current?.numPages || p), p + 1));
      }
      if (event.key === 'ArrowLeft') setPage((p) => Math.max(1, p - 1));
      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setZoom((z) => Math.min(ZOOM_MAX, Math.round((z + ZOOM_STEP) * 100) / 100));
      }
      if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        setZoom((z) => Math.max(ZOOM_MIN, Math.round((z - ZOOM_STEP) * 100) / 100));
      }
      if (event.key === '0') {
        event.preventDefault();
        setZoom(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [section, onClose]);

  useEffect(() => {
    if (!section) return undefined;
    let cancelled = false;
    setStatus('loading');
    setError('');
    setPage(section.pdfPage || section.page || 1);
    setZoom(1);

    (async () => {
      try {
        const task = pdfjs.getDocument({ url: CSI_RULES_PDF, withCredentials: false });
        const pdf = await task.promise;
        if (cancelled) {
          pdf.destroy();
          return;
        }
        pdfRef.current = pdf;
        setPageCount(pdf.numPages);
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        setError(String(err?.message || err || 'Could not load CSI PDF'));
      }
    })();

    return () => {
      cancelled = true;
      try {
        pdfRef.current?.destroy?.();
      } catch {
        /* isolate */
      }
      pdfRef.current = null;
    };
  }, [section]);

  useEffect(() => {
    if (!section || !stageRef.current) return undefined;
    const el = stageRef.current;
    let timer = 0;
    const sync = () => {
      const pad = 28;
      const next = {
        w: Math.max(0, el.clientWidth - pad),
        h: Math.max(0, el.clientHeight - pad)
      };
      setStageSize((prev) => (
        Math.abs(prev.w - next.w) < 2 && Math.abs(prev.h - next.h) < 2 ? prev : next
      ));
    };
    const syncSoon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(sync, 60);
    };
    sync();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSoon) : null;
    ro?.observe(el);
    window.addEventListener('resize', syncSoon);
    return () => {
      window.clearTimeout(timer);
      ro?.disconnect();
      window.removeEventListener('resize', syncSoon);
    };
  }, [section, status]);

  useEffect(() => {
    if (status !== 'ready' || !pdfRef.current || !canvasRef.current) return undefined;
    if (stageSize.w < 40) return undefined;
    let cancelled = false;

    (async () => {
      try {
        // pdf.js forbids overlapping renders on the same canvas.
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            /* isolate */
          }
          renderTaskRef.current = null;
        }

        const pdf = pdfRef.current;
        const safePage = Math.min(Math.max(1, page), pdf.numPages);
        const pdfPage = await pdf.getPage(safePage);
        if (cancelled) return;
        const base = pdfPage.getViewport({ scale: 1 });
        const fitWidth = stageSize.w / base.width;
        const scale = Math.min(2.75, Math.max(0.4, fitWidth * zoom));
        const viewport = pdfPage.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const ctx = canvas.getContext('2d', { alpha: false });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const task = pdfPage.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) renderTaskRef.current = null;
      } catch (err) {
        const name = err?.name || '';
        const msg = String(err?.message || err || '');
        // Expected when zoom/page changes cancel the previous paint.
        if (
          cancelled
          || name === 'RenderingCancelledException'
          || /cancel/i.test(msg)
          || /multiple render/i.test(msg)
        ) {
          return;
        }
        setStatus('error');
        setError(msg || 'Could not render page');
      }
    })();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          /* isolate */
        }
        renderTaskRef.current = null;
      }
    };
  }, [status, page, stageSize.w, zoom]);

  if (!section) return null;

  const zoomPct = Math.round(zoom * 100);

  return createPortal(
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={styles.card}
        role="dialog"
        aria-modal="true"
        aria-label={`CSI ${section.section} ${section.title}`}
        onClick={(event) => event.stopPropagation()}
      >
        <header className={styles.header}>
          <div>
            <h2>CSI {section.section} — {section.title}</h2>
            <p className={styles.sub}>
              Official Rules PDF · printed p. {section.page}
              {section.alsoGeneral ? ' · General Rules (§1) also apply' : ''}
            </p>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className={styles.toolbar}>
          <button
            type="button"
            className={styles.navBtn}
            disabled={page <= 1 || status !== 'ready'}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span className={styles.pageLabel}>
            {status === 'ready' ? `Page ${page} / ${pageCount}` : '…'}
          </span>
          <button
            type="button"
            className={styles.navBtn}
            disabled={page >= pageCount || status !== 'ready'}
            onClick={() => setPage((p) => Math.min(pageCount || p, p + 1))}
          >
            Next
          </button>

          <span className={styles.zoomGroup} aria-label="Zoom">
            <button
              type="button"
              className={styles.navBtn}
              disabled={status !== 'ready' || zoom <= ZOOM_MIN}
              onClick={() => setZoom((z) => Math.max(ZOOM_MIN, Math.round((z - ZOOM_STEP) * 100) / 100))}
              aria-label="Zoom out"
            >
              −
            </button>
            <button
              type="button"
              className={styles.navBtn}
              disabled={status !== 'ready'}
              onClick={() => setZoom(1)}
              title="Fit page width"
            >
              {zoomPct}%
            </button>
            <button
              type="button"
              className={styles.navBtn}
              disabled={status !== 'ready' || zoom >= ZOOM_MAX}
              onClick={() => setZoom((z) => Math.min(ZOOM_MAX, Math.round((z + ZOOM_STEP) * 100) / 100))}
              aria-label="Zoom in"
            >
              +
            </button>
          </span>

          <a
            className={styles.external}
            href={CSI_RULES_PAGE}
            target="_blank"
            rel="noopener noreferrer"
          >
            CSI rules site
          </a>
        </div>

        <div
          className={`${styles.stage}${zoom > 1 ? ` ${styles.stageScroll}` : ''}`}
          ref={stageRef}
        >
          {status === 'loading' && <p className={styles.status}>Loading official CSI rules…</p>}
          {status === 'error' && (
            <div className={styles.status}>
              <p>Could not open the PDF here ({error}).</p>
              <p>
                <a href={CSI_RULES_PAGE} target="_blank" rel="noopener noreferrer">
                  Download from the CSI rules page
                </a>
                {' '}— {section.title} starts at printed page {section.page}.
              </p>
            </div>
          )}
          {status === 'ready' && (
            <canvas ref={canvasRef} className={styles.canvas} />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CsiRulesViewer;
