/** Public shop link Facebook can fetch. Humans are sent on to the item page. */
export const SHOP_ORIGIN = 'https://frontrangepool.com';
export const SHARE_SITE_NAME = 'Front Range Pool Hub';

const TAX_RATE = 0.0825;

const CONDITIONS = {
  new: 'New',
  like_new: 'Like new',
  excellent: 'Excellent',
  good: 'Good',
  fair: 'Fair',
  project: 'Project / needs work',
};

export function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function dollars(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return '';
  const hasCents = Math.round(value * 100) % 100 !== 0;
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  });
}

/** Same total the shop shows: the before-tax price plus 8.25%. */
function buyerTotal(amount) {
  const base = Number(amount);
  if (!Number.isFinite(base) || base <= 0) return 0;
  const tax = Math.round(base * TAX_RATE * 100) / 100;
  return Math.round((base + tax) * 100) / 100;
}

function clip(text, max) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trim()}…`;
}

/** Title, description, and photo Facebook shows on the post. */
export function shareCard(item) {
  const name = String(item?.name || '').trim() || 'Shop item';
  const descriptionText = clip(item?.description, 220);
  const brand = [item?.brand, item?.model].map((part) => String(part || '').trim()).filter(Boolean).join(' ');
  const condition = CONDITIONS[item?.condition] || '';
  const total = dollars(buyerTotal(item?.selling_price));
  const priceLine = total ? (item?.price_tax_included ? `${total} tax included` : `${total} with tax`) : '';
  const facts = [brand, condition, priceLine].filter(Boolean).join(' · ');
  const description = [descriptionText, facts, 'For sale at the Front Range Pool Hub shop, Legends Brews & Cues, Colorado Springs.']
    .filter(Boolean)
    .join(' ');
  const photos = Array.isArray(item?.photo_urls) ? item.photo_urls : [];
  const image = photos.map((url) => String(url || '').trim()).find((url) => /^https:\/\//i.test(url)) || '';
  return { title: name, description, image };
}

export function shopItemUrl(itemNumber) {
  return `${SHOP_ORIGIN}/#/consignment/item/${encodeURIComponent(itemNumber)}`;
}

export function sharePageHtml({ title, description, image, pageUrl, shopUrl, siteName = SHARE_SITE_NAME }) {
  const imageTag = image ? `<meta property="og:image" content="${escapeHtml(image)}">` : '';
  const go = JSON.stringify(shopUrl);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta property="og:site_name" content="${escapeHtml(siteName)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(pageUrl)}">
${imageTag}
<meta name="twitter:card" content="summary_large_image">
<script>location.replace(${go});</script>
</head>
<body>
<p>${escapeHtml(title)}</p>
<p>${escapeHtml(description)}</p>
<p><a href="${escapeHtml(shopUrl)}">View this item</a></p>
</body>
</html>`;
}
