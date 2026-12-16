import React, { useRef, useState } from 'react';
import { USAPL_VEGAS_PHOTO_LIMIT } from '../../data/usaplVegasPhotos.js';
import { deleteVegasWinnerPhoto, uploadVegasWinnerPhoto } from '../../services/usaplVegasPhotoUpload.js';

export default function UsaplAdminVegasPhotos({
  photos = [],
  year,
  disabled = false,
  onChange,
  onBusy,
}) {
  const inputRef = useRef(null);
  const sessionUrls = useRef(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const room = USAPL_VEGAS_PHOTO_LIMIT - photos.length;

  const addFiles = async (fileList) => {
    const files = [...fileList].slice(0, Math.max(0, room));
    if (!files.length) return;
    setBusy(true);
    onBusy?.(true);
    setError('');
    const added = [];
    try {
      for (const file of files) {
        const url = await uploadVegasWinnerPhoto(file, year);
        sessionUrls.current.add(url);
        added.push({ url, caption: '' });
      }
      onChange([...photos, ...added]);
    } catch (err) {
      if (added.length) onChange([...photos, ...added]);
      setError(err?.message || 'Could not upload that picture.');
    } finally {
      setBusy(false);
      onBusy?.(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const remove = async (url) => {
    onChange(photos.filter((photo) => photo.url !== url));
    if (!sessionUrls.current.has(url)) return;
    sessionUrls.current.delete(url);
    try {
      await deleteVegasWinnerPhoto(url);
    } catch {
      /* The public page never had this picture. */
    }
  };

  return (
    <div className="usapl-vegas-photo-admin">
      <h3>Team photos</h3>
      <p className="usapl-note">
        Add one picture, or a few. Save the public page to show them under “They are going to Vegas!”
      </p>
      <input
        ref={inputRef}
        className="usapl-vegas-photo-file"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={disabled || busy || room <= 0}
        onChange={(event) => addFiles(event.target.files || [])}
      />
      <button
        type="button"
        className="usapl-btn-secondary"
        disabled={disabled || busy || room <= 0}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? 'Adding pictures…' : room <= 0 ? 'Six pictures added' : 'Add pictures'}
      </button>
      {photos.length ? (
        <ul className="usapl-vegas-photo-admin-list">
          {photos.map((photo) => (
            <li key={photo.url}>
              <img src={photo.url} alt="" />
              <label>
                Caption
                <input
                  value={photo.caption}
                  maxLength={80}
                  placeholder="Team name"
                  disabled={disabled}
                  onChange={(event) => onChange(photos.map((item) => (
                    item.url === photo.url ? { ...item, caption: event.target.value } : item
                  )))}
                />
              </label>
              <button type="button" className="usapl-btn-secondary" disabled={disabled} onClick={() => remove(photo.url)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="usapl-note">{error}</p> : null}
    </div>
  );
}
