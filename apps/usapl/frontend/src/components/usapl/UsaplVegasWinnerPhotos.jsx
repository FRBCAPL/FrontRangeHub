import React, { useEffect, useState } from 'react';

export default function UsaplVegasWinnerPhotos({ photos = [] }) {
  const [openIndex, setOpenIndex] = useState(null);
  const open = openIndex == null ? null : photos[openIndex];

  useEffect(() => {
    if (openIndex == null) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setOpenIndex(null);
      if (event.key === 'ArrowRight') setOpenIndex((index) => (index + 1) % photos.length);
      if (event.key === 'ArrowLeft') {
        setOpenIndex((index) => (index - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openIndex, photos.length]);

  if (!photos.length) return null;

  return (
    <div className="usapl-vegas-photos">
      {photos.map((photo, index) => (
        <figure key={photo.url}>
          <button type="button" onClick={() => setOpenIndex(index)}>
            <img src={photo.url} alt={photo.caption || 'Vegas Cup winning team'} />
          </button>
          {photo.caption ? <figcaption>{photo.caption}</figcaption> : null}
        </figure>
      ))}
      {open ? (
        <div
          className="usapl-vegas-photo-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={open.caption || 'Vegas Cup winning team'}
          onClick={() => setOpenIndex(null)}
        >
          <button type="button" className="usapl-vegas-photo-close" onClick={() => setOpenIndex(null)}>
            Close
          </button>
          <img
            src={open.url}
            alt={open.caption || 'Vegas Cup winning team'}
            onClick={(event) => event.stopPropagation()}
          />
          {open.caption ? <p>{open.caption}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
