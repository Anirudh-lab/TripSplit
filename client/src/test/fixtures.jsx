import { TripCtx, ToastProvider } from '../ui.jsx';

export const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n - 4);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export function makeTrip(overrides = {}) {
  return {
    id: 't1',
    name: 'Rajasthan',
    currency: 'INR',
    startDate: day(1),
    endDate: day(6),
    status: 'active',
    code: 'ABCDEF',
    members: [
      { id: 'aman', name: 'Aman', role: 'admin', joinedAt: `${day(1)}T00:00`, leftAt: null, color: '#4338ca' },
      { id: 'riya', name: 'Riya', role: 'member', joinedAt: `${day(1)}T00:00`, leftAt: null, color: '#c2410c' },
      { id: 'neha', name: 'Neha', role: 'member', joinedAt: `${day(4)}T14:30`, leftAt: null, color: '#047857' },
    ],
    stops: [
      { id: 's1', name: 'Delhi' },
      { id: 's2', name: 'Jaipur' },
    ],
    legs: {},
    expenses: [],
    payments: [],
    activity: [],
    ...overrides,
  };
}

export function Wrap({ trip, meId = 'riya', run = async () => true, children }) {
  const me = trip.members.find((m) => m.id === meId);
  const ctx = {
    trip,
    me,
    isAdmin: me.role === 'admin',
    closed: trip.status === 'closed',
    run,
    token: 'tok',
    reload: () => {},
    setTab: () => {},
    openAdd: () => {},
  };
  return (
    <ToastProvider>
      <TripCtx.Provider value={ctx}>{children}</TripCtx.Provider>
    </ToastProvider>
  );
}
