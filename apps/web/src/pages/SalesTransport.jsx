/* Restricted "Sales & transport" view (v8 rs): sales lines and every trip. */
import { useStore } from '../data/store.js';
import { salesLines } from '../domain/index.js';
import { TripTable } from '../components/Trips.jsx';
import { SalesRegister } from './Stock.jsx';

export function SalesTransport() {
  const { D } = useStore();
  return (
    <div className="app-section">
      <SalesRegister title="Sales" lines={salesLines(D).slice(0, 100)} />
      <TripTable />
    </div>
  );
}
