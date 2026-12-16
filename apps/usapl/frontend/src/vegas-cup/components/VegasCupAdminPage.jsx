import React from 'react';
import { useSearchParams } from 'react-router-dom';
import UsaplAdminSubnav from '../../components/usapl/UsaplAdminSubnav.jsx';
import UsaplAdminVegasPageMode from '../../components/usapl/UsaplAdminVegasPageMode.jsx';
import { USAPL_VEGAS_CUP } from '../../data/usaplVegasCup.js';
import VegasCupEventPicker from './VegasCupEventPicker.jsx';
import VegasCupEventView from './VegasCupEventView.jsx';
import './vegasCup.css';

/** Tournament director tool for the Vegas Cup (USAPL admins only). */
export default function VegasCupAdminPage() {
  const [params, setParams] = useSearchParams();
  const eventId = params.get('event');
  const year = USAPL_VEGAS_CUP.year;
  const open = (id) => setParams(id ? { event: id } : {});
  return (
    <div className="usapl-page vc-page">
      <UsaplAdminSubnav />
      <h1>Vegas Cup · Tournament director</h1>
      <UsaplAdminVegasPageMode />
      {eventId
        ? <VegasCupEventView key={eventId} eventId={eventId} year={year} onClose={() => open(null)} />
        : <VegasCupEventPicker year={year} onOpen={open} />}
    </div>
  );
}
