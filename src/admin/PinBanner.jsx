import { Link } from 'react-router-dom';
import { useAdminAuth } from './adminAuthCore';

// Shown while the PIN is still the initial one (the backend reports mustChangePin).
export default function PinBanner() {
  const { mustChangePin } = useAdminAuth();
  if (!mustChangePin) return null;
  return (
    <div role="alert" className="bg-amber-100 border-b border-amber-300 px-4 py-2 text-sm text-amber-900">
      You are still using the initial PIN. <Link to="/admin/change-pin" className="font-bold underline">Change your PIN</Link> now.
    </div>
  );
}
