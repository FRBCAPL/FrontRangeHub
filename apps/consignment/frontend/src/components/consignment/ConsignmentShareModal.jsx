import React, { useState } from 'react';
import { facebookShareUrl, shareItemPost, shareItemText, shareItemUrl } from '../../utils/consignmentShare.js';
import ConsignmentModal from './ConsignmentModal.jsx';
import './consignment-share.css';

/** Share an item: Facebook (they still tap Post), this device's share sheet, or copy the link. */
export default function ConsignmentShareModal({ item, onClose }) {
  const url = shareItemUrl(item);
  const text = shareItemText(item);
  const post = shareItemPost(item);
  const [note, setNote] = useState('Facebook leaves the message box empty. Post on Facebook copies the cue’s words so you can paste them in.');
  const canDeviceShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  async function copyText(value) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch { /* try the older copy path below */ }
    try {
      const area = document.createElement('textarea');
      area.value = value;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }

  async function postOnFacebook() {
    const copied = await copyText(post);
    setNote(copied
      ? 'Copied. In Facebook, click the message box and paste (Ctrl+V). Nothing is posted until you tap Post.'
      : 'Select the words below and paste them into the Facebook box.');
    window.open(facebookShareUrl(item.item_number), '_blank', 'noopener,noreferrer');
  }

  async function copyLink() {
    const copied = await copyText(url);
    setNote(copied ? 'Link copied. Paste it into a text, an email, or a Facebook post.' : 'Select the words below and copy them.');
  }

  async function shareOnDevice() {
    try {
      await navigator.share({ title: item.name || 'Shop item', text, url });
      onClose();
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setNote('Sharing from this device did not open. Copy the link instead.');
    }
  }

  return (
    <ConsignmentModal titleId="cs-share-title" onClose={onClose}>
      <div className="cs-modal-card cs-share-modal">
        <div className="cs-share-head">
          <div>
            <h2 id="cs-share-title">Share this item</h2>
            <p className="cs-meta">{item.name}</p>
          </div>
          <button type="button" className="cs-how-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="cs-share-actions">
          <button type="button" className="cs-btn" onClick={postOnFacebook}>
            Post on Facebook
          </button>
          {canDeviceShare ? (
            <button type="button" className="cs-btn-secondary" onClick={shareOnDevice}>Other apps</button>
          ) : null}
          <button type="button" className="cs-btn-secondary" onClick={copyLink}>Copy link</button>
        </div>
        <textarea className="cs-share-url cs-share-post" readOnly value={post} aria-label="Words to paste into Facebook" onFocus={(e) => e.target.select()} />
        <p className="cs-share-note">{note}</p>
      </div>
    </ConsignmentModal>
  );
}
