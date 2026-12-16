import { supabase } from '@shared/config/supabase.js';
import { USAPL_TENANT_ID } from '../data/usaplConstants.js';
import { USAPL_VEGAS_CUP } from '../data/usaplVegasCup.js';
import { normalizeVegasPagePhase } from '../data/usaplVegasPageMode.js';
import { normalizeVegasPhotos } from '../data/usaplVegasPhotos.js';

const TABLE = 'usapl_vegas_page';
const PAGE_COLUMNS = 'year, phase, winner_one, winner_one_place, winner_two, winner_two_place, updated_at';
const PAGE_COLUMNS_WITH_PHOTOS = `${PAGE_COLUMNS.replace(', updated_at', ', winner_photos, updated_at')}`;

function missingPhotosColumn(error) {
  return /winner_photos/i.test(String(error?.message || error || ''));
}

export const USAPL_VEGAS_PAGE_SQL =
  'Run supabase-migrations/usapl-vegas-page-2026-12.sql in the Supabase SQL editor, then refresh.';

export function isUsaplVegasPageTableError(error) {
  const msg = String(error?.message || error || '');
  return /usapl_vegas_page|could not find the table|schema cache/i.test(msg);
}

export function rowToVegasPage(row) {
  return {
    year: Number(row?.year) || USAPL_VEGAS_CUP.year,
    phase: normalizeVegasPagePhase(row?.phase),
    winnerOne: String(row?.winner_one || '').trim(),
    placeOne: String(row?.winner_one_place || '').trim(),
    winnerTwo: String(row?.winner_two || '').trim(),
    placeTwo: String(row?.winner_two_place || '').trim(),
    photos: normalizeVegasPhotos(row?.winner_photos),
    updatedAt: row?.updated_at || '',
  };
}

function clip(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function emptyVegasPage(year = USAPL_VEGAS_CUP.year) {
  return {
    year,
    phase: 'before',
    winnerOne: '',
    placeOne: '',
    winnerTwo: '',
    placeTwo: '',
    photos: [],
    updatedAt: '',
  };
}

async function readVegasPage(year, columns) {
  return supabase
    .from(TABLE)
    .select(columns)
    .eq('tenant_id', USAPL_TENANT_ID)
    .eq('year', year)
    .maybeSingle();
}

export async function getUsaplVegasPage(year = USAPL_VEGAS_CUP.year) {
  let { data, error } = await readVegasPage(year, PAGE_COLUMNS_WITH_PHOTOS);
  if (error && missingPhotosColumn(error)) {
    ({ data, error } = await readVegasPage(year, PAGE_COLUMNS));
  }
  if (error) throw error;
  return data ? rowToVegasPage(data) : emptyVegasPage(year);
}

export async function saveUsaplVegasPage({
  year = USAPL_VEGAS_CUP.year,
  phase,
  winnerOne,
  placeOne,
  winnerTwo,
  placeTwo,
  photos,
}) {
  const savedPhotos = normalizeVegasPhotos(photos);
  const row = {
    tenant_id: USAPL_TENANT_ID,
    year,
    phase: normalizeVegasPagePhase(phase),
    winner_one: clip(winnerOne),
    winner_one_place: clip(placeOne),
    winner_two: clip(winnerTwo),
    winner_two_place: clip(placeTwo),
    winner_photos: savedPhotos,
    updated_at: new Date().toISOString(),
  };
  let { data, error } = await supabase
    .from(TABLE)
    .upsert(row, { onConflict: 'tenant_id,year' })
    .select(PAGE_COLUMNS_WITH_PHOTOS)
    .single();
  if (error && missingPhotosColumn(error) && savedPhotos.length === 0) {
    const { winner_photos, ...withoutPhotos } = row;
    ({ data, error } = await supabase
      .from(TABLE)
      .upsert(withoutPhotos, { onConflict: 'tenant_id,year' })
      .select(PAGE_COLUMNS)
      .single());
  }
  if (error) throw error;
  return rowToVegasPage(data);
}
