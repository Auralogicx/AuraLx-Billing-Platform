/* Restricted "Sales & transport" view (v8 rs): sales lines and every trip. */
import { useScoped } from '../app/useScoped.js';
import { salesLines } from '../domain/index.js';
import { TripTable } from '../components/Trips.jsx';
import { SalesRegister } from './Stock.jsx';

export function SalesTransport() {
  const { view } = useScoped();
  return (
    <div className="app-section">
      <SalesRegister title="Sales" lines={salesLines(view).slice(0, 100)} />
      <TripTable />
    </div>
  );
}
