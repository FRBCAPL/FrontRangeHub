import React, { useEffect, useState } from 'react';
import { USAPL_VEGAS_PAGE_AFTER, USAPL_VEGAS_PAGE_BEFORE } from '../../data/usaplVegasPageMode.js';
import { USAPL_VEGAS_CUP } from '../../data/usaplVegasCup.js';
import { useUsaplVegasPage } from '../../hooks/useUsaplVegasPage.js';
import { deleteVegasWinnerPhoto } from '../../services/usaplVegasPhotoUpload.js';
import UsaplAdminVegasPhotos from './UsaplAdminVegasPhotos.jsx';

/**
 * Admin switch for the public Vegas Cup page.
 * Typed winner names override a finished bracket. Blank names use the bracket.
 */
export default function UsaplAdminVegasPageMode() {
  const page = useUsaplVegasPage();
  const [phase, setPhase] = useState(USAPL_VEGAS_PAGE_BEFORE);
  const [winnerOne, setWinnerOne] = useState('');
  const [placeOne, setPlaceOne] = useState('');
  const [winnerTwo, setWinnerTwo] = useState('');
  const [placeTwo, setPlaceTwo] = useState('');
  const [photos, setPhotos] = useState([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [savedNote, setSavedNote] = useState('');

  useEffect(() => {
    if (page.loading) return;
    setPhase(page.phase);
    setWinnerOne(page.winnerOne);
    setPlaceOne(page.placeOne || '');
    setWinnerTwo(page.winnerTwo);
    setPlaceTwo(page.placeTwo || '');
    setPhotos(page.photos || []);
  }, [page.loading, page.phase, page.winnerOne, page.placeOne, page.winnerTwo, page.placeTwo, page.photos]);

  const save = async () => {
    setSavedNote('');
    try {
      const previous = page.photos || [];
      await page.save({ phase, winnerOne, placeOne, winnerTwo, placeTwo, photos });
      const removed = previous.filter((photo) => !photos.some((next) => next.url === photo.url));
      await Promise.all(removed.map((photo) => deleteVegasWinnerPhoto(photo.url).catch(() => null)));
      setSavedNote(phase === USAPL_VEGAS_PAGE_AFTER
        ? 'Visitors now see the after Vegas Cup page.'
        : 'Visitors now see the before Vegas Cup page.');
    } catch {
      /* error is on the hook */
    }
  };

  return (
    <section className="usapl-card usapl-vegas-page-mode">
      <h2>Public page</h2>
      <p>
        Before is the season page. After is the winners page.
        Everything under “Every team has a chance to win a trip to Vegas” stays on both.
      </p>
      <div className="usapl-choice-row" role="group" aria-label="Vegas Cup public page">
        <button
          type="button"
          className={`usapl-choice ${phase === USAPL_VEGAS_PAGE_BEFORE ? 'selected' : ''}`}
          onClick={() => setPhase(USAPL_VEGAS_PAGE_BEFORE)}
        >
          Before Vegas Cup
        </button>
        <button
          type="button"
          className={`usapl-choice ${phase === USAPL_VEGAS_PAGE_AFTER ? 'selected' : ''}`}
          onClick={() => setPhase(USAPL_VEGAS_PAGE_AFTER)}
        >
          After Vegas Cup
        </button>
      </div>
      <div className="usapl-vegas-page-winners">
        <label>
          Winner 1
          <input
            value={winnerOne}
            maxLength={80}
            onChange={(event) => setWinnerOne(event.target.value)}
            placeholder="Team name"
          />
        </label>
        <label>
          Location
          <input
            value={placeOne}
            maxLength={80}
            onChange={(event) => setPlaceOne(event.target.value)}
            placeholder="Home bar"
          />
        </label>
        <label>
          Winner 2
          <input
            value={winnerTwo}
            maxLength={80}
            onChange={(event) => setWinnerTwo(event.target.value)}
            placeholder="Team name"
          />
        </label>
        <label>
          Location
          <input
            value={placeTwo}
            maxLength={80}
            onChange={(event) => setPlaceTwo(event.target.value)}
            placeholder="Home bar"
          />
        </label>
      </div>
      <p className="usapl-note">
        Type the two teams going to Vegas, and where they play, if the bracket did not finish.
        Leave both team names blank to use the finished bracket instead.
        The After page scrolls them in the same ticker as the division winners.
      </p>
      <UsaplAdminVegasPhotos
        photos={photos}
        year={page.year || USAPL_VEGAS_CUP.year}
        disabled={page.saving || page.tableMissing}
        onChange={setPhotos}
        onBusy={setPhotoBusy}
      />
      <button type="button" className="usapl-btn" disabled={page.saving || page.tableMissing || photoBusy} onClick={save}>
        {page.saving ? 'Saving…' : 'Save public page'}
      </button>
      {savedNote ? <p className="usapl-note">{savedNote}</p> : null}
      {page.error ? <p className="usapl-note">{page.error}</p> : null}
    </section>
  );
}
