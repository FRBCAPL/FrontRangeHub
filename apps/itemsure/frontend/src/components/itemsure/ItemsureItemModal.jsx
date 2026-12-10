import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { listCatalog } from '../../services/itemsureItemService.js';
import { detailsLine, variantLabelFor } from '../../utils/itemsureItemDetails.js';
import { useItemsureWorkspace } from '../../hooks/useItemsureWorkspace.js';
import useItemPlaces from '../../hooks/useItemPlaces.js';
import useItemStock from '../../hooks/useItemStock.js';
import { SITE } from '../../data/itemsureTerms.js';
import { addQuantity, itemSummary, visibleSlots } from '../../utils/itemsureItemStock.js';
import { canonicalQuantity, displayQuantity } from '../../utils/itemsureQuantity.js';
import { topUpCanWait } from '../../utils/itemsureItemLook.js';
import { settleSlot } from '../../utils/itemsureTopOff.js';
import { removeEmptyPlace, restorePlace } from '../../services/itemsurePlaceCleanup.js';
import { findBalance, NO_AREA_LABEL, parseSlotKey, slotKey, slotOptions } from '../../utils/itemsureStock.js';
import { ErrorNote, LoadFailed, Modal, Tip } from './ItemsureUi.jsx';
import ItemsureItemPlaceRow from './ItemsureItemPlaceRow.jsx';
import ItemsureItemHistory from './ItemsureItemHistory.jsx';
import ItemsureUndoBar from './ItemsureUndoBar.jsx';
import ItemsureItemSummary from './ItemsureItemSummary.jsx';
import ItemsureItemCountButton from './ItemsureItemCountButton.jsx';
import ItemsureItemInfo from './ItemsureItemInfo.jsx';
import ItemsureItemEditModal from './ItemsureItemEditModal.jsx';
import ItemsureTabs from './ItemsureTabs.jsx';
import useOpenCounts from '../../hooks/useOpenCounts.js';
import useSuppliers from '../../hooks/useSuppliers.js';
import useSupplierPrices from '../../hooks/useSupplierPrices.js';
import useItemAlwaysWith from '../../hooks/useItemAlwaysWith.js';
import ItemsurePlacePicker from './ItemsurePlacePicker.jsx';
import useItemUsage from '../../hooks/useItemUsage.js';
import useLoosePieces from '../../hooks/useLoosePieces.js';
import { looseText } from '../../utils/itemsureLoose.js';
import ItemsureItemAction, { ACTION_TITLES } from './ItemsureItemAction.jsx';
import ItemsureItemClover from './ItemsureItemClover.jsx';
import ItemsureItemCloverNote from './ItemsureItemCloverNote.jsx';
import usePosConnected from '../../hooks/usePosConnected.js';
import useItemCloverUses from '../../hooks/useItemCloverUses.js';
import { cloverUsesFor } from '../../utils/itemsureItemClover.js';
import { cheapestSupplierId, formatPrice } from '../../utils/itemsureSupplierPrices.js';
import { packagingForCatalogItem } from '../../utils/itemsureAlwaysWith.js';

/**
 * Everything about one item in a window: a summary, then tabs for its places, history, and
 * details. Setting an amount or levels swaps the window's content, with a way back.
 */
export default function ItemsureItemModal({ itemId, onClose }) {
  const { organization, features, can } = useItemsureWorkspace();
  const piecesFor = useLoosePieces();
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [action, setAction] = useState(null);
  const [done, setDone] = useState(null);
  const [removeError, setRemoveError] = useState('');
  const [toggled, setToggled] = useState(() => new Set());
  const [chosenTab, setChosenTab] = useState('');
  const [editingDetails, setEditingDetails] = useState(false);
  const clearDone = useCallback(() => setDone(null), []);
  const places = useItemPlaces(organization.id);
  const canView = can('inventory.view');
  const canHistory = can('inventory.activity');
  const { stock } = useItemStock(organization.id, canView);
  const usage = useItemUsage(organization.id, itemId, canView && canHistory);
  const openCounts = useOpenCounts(organization.id, can('counts.view') || can('counts.edit'));
  const suppliers = useSuppliers(organization.id);
  const prices = useSupplierPrices(organization.id);
  const alwaysWith = useItemAlwaysWith(organization.id);
  const cloverConnected = usePosConnected(organization.id);
  const clover = useItemCloverUses(cloverConnected ? organization.id : null);
  const allowed = {
    set: can('inventory.adjust') && can('counts.approve'),
    adjust: can('inventory.adjust'),
    levels: can('inventory.targets.manage'),
    items: can('items.manage'),
  };

  const load = useCallback(async () => {
    try {
      setCatalog(await listCatalog(organization.id));
      setLoadError('');
    } catch (e) {
      setLoadError(e.message);
    }
  }, [organization.id]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    setAction(null);
    setToggled(new Set());
    setChosenTab('');
    setEditingDetails(false);
  }, [itemId]);

  const raw = catalog?.items.find((i) => i.id === itemId) || null;
  const cloverNeedsMatch = Boolean(
    cloverConnected
    && clover.data?.posItems?.length
    && raw
    && !raw.notSoldInPos
    && !cloverUsesFor(raw.id, clover.data.posItems, clover.data.links).length,
  );
  const tabs = [
    canView && { id: 'stock', label: 'Stock' },
    canHistory && { id: 'history', label: 'History' },
    { id: 'details', label: 'Details' },
    cloverConnected && {
      id: 'clover',
      label: 'Clover',
      badge: cloverNeedsMatch ? 'Match' : null,
      badgeTip: cloverNeedsMatch ? 'Not linked to a Clover button yet' : null,
    },
  ].filter(Boolean);
  const tab = tabs.some((t) => t.id === chosenTab) ? chosenTab : (tabs[0]?.id || 'details');
  const item = useMemo(() => {
    if (!raw) return null;
    const unit = catalog.units.find((u) => u.id === raw.base_unit_id);
    return {
      id: raw.id,
      name: raw.name,
      unitName: unit?.name || raw.unitName,
      unitSymbol: unit?.symbol || unit?.name || raw.unitName,
      precision: unit?.precision_scale ?? 0,
      loose: piecesFor(raw.id),
    };
  }, [raw, catalog, piecesFor]);
  const amountText = (text) => (item?.loose && looseText(text, item.loose, item.unitName)) || null;

  const sources = { places: places.placesFor(itemId) || [], balances: stock?.balances || [], targets: stock?.targets || [], locations: places.locations };
  const groups = visibleSlots(itemId, sources);
  const fullSummary = itemSummary(itemId, sources);
  const summary = topUpCanWait(fullSummary, raw?.topoffPercent) ? { ...fullSummary, status: 'above_minimum' } : fullSummary;
  const slotCount = groups.reduce((n, g) => n + g.slots.length, 0);
  const shown = new Set(groups.flatMap((g) => g.slots.map((s) => slotKey(s.locationId, s.storageAreaId))));
  const otherPlaces = slotOptions(places.locations, { spots: features.spots }).filter((o) => !shown.has(o.key));
  // With a single place it starts open; otherwise rows start closed.
  const isOpen = (key) => (slotCount === 1 ? !toggled.has(key) : toggled.has(key));
  const toggle = (key) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const labelFor = (slot) => {
    const location = places.locations.find((l) => l.id === slot.locationId);
    if (slot.storageAreaId) return `${location?.name} \u00b7 ${slot.areaName}`;
    const hasSpots = (location?.storageAreas || []).some((a) => a.is_active);
    const sharesLocation = groups.some((g) => g.location.id === slot.locationId && g.slots.length > 1);
    return hasSpots || sharesLocation ? `${location?.name} \u00b7 ${NO_AREA_LABEL}` : location?.name || SITE;
  };
  const rowLabel = (slot, group) => (group.slots.length > 1 ? slot.areaName || NO_AREA_LABEL : labelFor(slot));
  const groupTotal = (group) =>
    group.slots.reduce((sum, s) => (s.quantity === null ? sum : addQuantity(sum, s.quantity)), null);
  const openOther = (key) => {
    if (!key) return;
    const { locationId, storageAreaId } = parseSlotKey(key);
    const location = places.locations.find((l) => l.id === locationId);
    const area = location?.storageAreas.find((a) => a.id === storageAreaId);
    // A hidden place may still hold a recorded 0; the database checks against it.
    const balance = findBalance(stock?.balances || [], itemId, locationId, storageAreaId || null);
    const quantity = balance ? canonicalQuantity(balance.quantity_text) : null;
    setAction({ kind: 'set', slot: { locationId, storageAreaId, areaName: area?.name || '', quantity, target: null } });
  };

  const finish = (result) => {
    setAction(null);
    if (result?.undo) setDone(result);
  };
  const editItem = can('items.manage') && raw ? () => setEditingDetails(true) : null;
  const afterEditSaved = useCallback(async () => {
    await Promise.all([load(), suppliers.reload(), prices.reload()]);
  }, [load, suppliers, prices]);

  const removePlace = async (slot) => {
    setRemoveError('');
    const label = labelFor(slot);
    try {
      const saved = await removeEmptyPlace(organization.id, raw.id, slot);
      await places.reload();
      setDone({
        message: `Removed ${label}.`,
        undo: async () => {
          await restorePlace(organization.id, raw.id, slot, saved);
          await places.reload();
        },
      });
    } catch (e) {
      setRemoveError(`Could not remove ${label}: ${e.message}`);
    }
  };

  const keptAt = groups
    .map((g) => (g.slots.length > 1 ? `${g.location.name} \u00b7 ${g.slots.map((s) => s.areaName || NO_AREA_LABEL).join(', ')}` : labelFor(g.slots[0])))
    .join('; ');
  const showDetails = Boolean(catalog && features.details && catalog.detailsAvailable);
  const subtitle = raw && !action
    ? [showDetails && detailsLine(raw), raw.categoryName, !raw.is_active && 'Archived'].filter(Boolean).join(' \u00b7 ')
    : null;
  const title = action ? ACTION_TITLES[action.kind] : (raw?.name || 'Item');
  const mainSupplier = raw ? suppliers.supplierFor(raw.id) : null;
  const supplierNote = (() => {
    if (!raw || !prices.available || !mainSupplier) return '';
    const ids = suppliers.supplierIdsFor(raw.id);
    const priceMap = prices.priceMapFor(raw.id);
    const cheapId = cheapestSupplierId(mainSupplier.id, ids, priceMap);
    const price = cheapId ? priceMap.get(cheapId) : null;
    if (price == null) return '';
    const cheapName = suppliers.suppliers.find((s) => s.id === cheapId)?.name;
    if (cheapId !== mainSupplier.id && cheapName) return `from ${formatPrice(price)} at ${cheapName}`;
    return `from ${formatPrice(price)}`;
  })();
  const singlePlace = slotCount === 1;

  let body;
  if (loadError) body = <LoadFailed message={loadError} onRetry={load} />;
  else if (!catalog) body = <p className="isu-muted">Loading…</p>;
  else if (!raw) body = <p className="isu-muted">This item was not found. It may have been deleted.</p>;
  else if (action) {
    body = (
      <ItemsureItemAction
        action={action}
        item={item}
        itemName={raw.name}
        placeName={labelFor(action.slot)}
        organizationId={organization.id}
        openCounts={openCounts}
        usage={usage}
        onDone={finish}
        onBack={() => setAction(null)}
      />
    );
  } else {
    body = (
      <div className="isu-stack isu-item-modal">
        {cloverConnected ? (
          <ItemsureItemCloverNote
            organizationId={organization.id}
            itemId={raw.id}
            itemName={raw.name}
            notSoldInPos={raw.notSoldInPos}
            data={clover.data}
            hidden={tab === 'clover'}
            canEdit={can('items.manage')}
            onMatch={() => setChosenTab('clover')}
            onChanged={async () => { await load(); await clover.reload(); }}
          />
        ) : null}

        {canView ? (
          <ItemsureItemSummary
            item={raw}
            summary={summary}
            pieces={item.loose}
            usage={usage}
            unitSymbol={item.unitSymbol}
            placeCount={stock ? slotCount : null}
            supplier={mainSupplier}
            supplierNote={supplierNote}
          >
            <ItemsureItemCountButton organizationId={organization.id} item={raw} counts={openCounts} keptAt={groups} precision={item.precision} can={can} />
          </ItemsureItemSummary>
        ) : (
          <p className="isu-muted">Your role doesn&apos;t include seeing stock amounts.</p>
        )}

        {tabs.length > 1 ? <ItemsureTabs tabs={tabs} selected={tab} onSelect={setChosenTab} label="Item sections" /> : null}
        {tab === 'details' && editItem ? (
          <div className="isu-item-tab-actions">
            <Tip label="Name, category, counted-in, suppliers">
              <button type="button" className="isu-btn isu-btn--ghost isu-btn--sm" onClick={editItem}>Edit details</button>
            </Tip>
          </div>
        ) : null}

        {tab === 'stock' ? (
          <section className="isu-stack" aria-label="Where it is">
            {stock === null ? <p className="isu-muted">Loading amounts…</p> : null}
            {stock && !groups.length ? (
              <p className="isu-muted">
                Not kept anywhere yet.{allowed.set ? ' Use the button below to pick where, and set how many are there.' : ''}
              </p>
            ) : null}
            <ErrorNote message={removeError} />
            <ul className="isu-place-list">
              {groups.map((g) => (
                <React.Fragment key={g.location.id}>
                  {g.slots.length > 1 ? (
                    <li className="isu-place-location-total">
                      <strong>{g.location.name}</strong>
                      <span>
                        {groupTotal(g) === null ? 'no amounts yet' : amountText(groupTotal(g))
                          ? <><strong>{amountText(groupTotal(g))}</strong> in {g.slots.length} spots</>
                          : <><strong>{displayQuantity(groupTotal(g))}</strong> {item.unitSymbol} in {g.slots.length} spots</>}
                      </span>
                    </li>
                  ) : null}
                  {g.slots.map((slot) => (
                    <ItemsureItemPlaceRow
                      key={slot.key}
                      item={item}
                      slot={settleSlot(slot, raw.topoffPercent)}
                      label={singlePlace ? (keptAt || rowLabel(slot, g)) : rowLabel(slot, g)}
                      can={allowed}
                      perDay={usage ? usage.forSlot(slot.locationId, slot.storageAreaId) : null}
                      open={isOpen(slot.key)}
                      onToggle={() => toggle(slot.key)}
                      onAction={(kind, s) => (kind === 'removePlace' ? removePlace(s) : setAction({ kind, slot: s }))}
                      actionsOnly={singlePlace}
                    />
                  ))}
                </React.Fragment>
              ))}
            </ul>
            {stock && allowed.set ? (
              <ItemsurePlacePicker label="Set an amount somewhere else" options={otherPlaces} onPick={openOther} />
            ) : null}
          </section>
        ) : null}

        {tab === 'history' ? (
          <section className="isu-stack" aria-label="History">
            <ItemsureItemHistory organizationId={organization.id} itemId={raw.id} locations={places.locations} pieces={item.loose} unitName={item.unitName} />
          </section>
        ) : null}

        {tab === 'details' ? (
          <ItemsureItemInfo
            organizationId={organization.id}
            item={raw}
            unitName={item.unitName}
            showPackaging={features.packaging}
            variantLabel={showDetails ? variantLabelFor(organization) : ''}
            canManagePrices={can('items.manage')}
            categories={catalog.categories}
            catalogItems={catalog.items}
            alwaysWith={alwaysWith}
            canManageAlwaysWith={can('items.manage')}
          />
        ) : null}

        {tab === 'clover' ? (
          <ItemsureItemClover
            organizationId={organization.id}
            itemId={raw.id}
            canEdit={can('items.manage')}
            data={clover.data}
            loadError={clover.error}
            reload={async () => { await load(); await clover.reload(); }}
            packagingAttached={
              alwaysWith.available
                ? packagingForCatalogItem(
                  alwaysWith.byItem,
                  raw,
                  catalog.categories,
                  new Map(catalog.items.map((i) => [i.id, i])),
                )
                : []
            }
          />
        ) : null}
      </div>
    );
  }

  return (
    <>
      <Modal
        open
        title={title}
        subtitle={subtitle}
        headStart={editItem && !action && !editingDetails ? (
          <Tip label="Edit catalog details" side="bottom">
            <button type="button" className="isu-btn isu-btn--ghost isu-btn--sm" onClick={editItem}>Edit</button>
          </Tip>
        ) : null}
        onClose={onClose}
        backClose={false}
        className="isu-modal--item"
        ariaLabel={action ? title : (raw?.name || 'Item')}
      >
        {body}
      </Modal>
      {editingDetails && raw && catalog ? (
        <ItemsureItemEditModal
          key={raw.id}
          item={raw}
          catalog={catalog}
          suppliers={suppliers}
          supplierPrices={prices}
          onClose={() => setEditingDetails(false)}
          onSaved={afterEditSaved}
          onCatalogChanged={load}
        />
      ) : null}
      <ItemsureUndoBar done={done} onClose={clearDone} />
    </>
  );
}
