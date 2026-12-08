// Pre-filled demo trip mirroring the problem statement's sample scenario.
// Dates are relative to today so the trip is "in progress": Day 4 (Neha joins) is today.
import { legKey } from '../shared/logic.js';

export function buildDemoTrip({ rid, joinCode, colors }) {
  const today = new Date();
  const day = (n) => {
    const d = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + (n - 4)));
    return d.toISOString().slice(0, 10);
  };
  const mk = (name, role, joinDay, i) => ({
    id: rid(8),
    name,
    role,
    joinedAt: `${day(joinDay)}T${joinDay === 1 ? '00:00' : '14:30'}`,
    leftAt: null,
    token: rid(24),
    color: colors[i],
    createdAt: new Date().toISOString(),
  });
  const [aman, riya, karan, neha] = [
    mk('Aman', 'admin', 1, 0),
    mk('Riya', 'member', 1, 1),
    mk('Karan', 'member', 1, 2),
    mk('Neha', 'member', 4, 3),
  ];
  const st = (name, lat, lng, arrival, departure, notes = '') => ({
    id: rid(8),
    name,
    lat,
    lng,
    arrival,
    departure,
    notes,
    rev: 1,
  });
  const stops = [
    st('Delhi', 28.6139, 77.209, null, `${day(1)}T06:00`, 'Meet at New Delhi Railway Station, Gate 1'),
    st('Jaipur', 26.9124, 75.7873, `${day(1)}T10:30`, `${day(3)}T09:00`, 'Hotel near Hawa Mahal. Amber Fort on Day 2.'),
    st('Ajmer', 26.4499, 74.6399, `${day(3)}T11:30`, `${day(3)}T16:00`, 'Added on Day 3 — quick visit to Ajmer Sharif'),
    st('Pushkar', 26.4897, 74.5511, `${day(3)}T17:00`, `${day(5)}T08:00`, 'Sunset at Savitri Temple; Neha joins here'),
    st('Udaipur', 24.5854, 73.7125, `${day(5)}T15:00`, `${day(6)}T20:00`, 'Lake Pichola boat ride'),
  ];
  const legs = {
    [legKey(stops[0].id, stops[1].id)]: { mode: 'train', notes: 'Shatabdi Express' },
    [legKey(stops[1].id, stops[2].id)]: { mode: 'car' },
    [legKey(stops[2].id, stops[3].id)]: { mode: 'car' },
    [legKey(stops[3].id, stops[4].id)]: { mode: 'bus', notes: 'Overnight sleeper' },
  };
  const ex = (title, rupees, category, d, paidBy, participants, extra = {}) => ({
    id: rid(9),
    title,
    amount: Math.round(rupees * 100),
    category,
    date: day(d),
    paidBy: paidBy.id,
    splitType: 'equal',
    participants: participants.map((p) => p.id),
    exact: null,
    shares: null,
    fixed: false,
    notes: '',
    stopId: null,
    createdBy: paidBy.id,
    createdAt: new Date().toISOString(),
    rev: 1,
    ...extra,
  });
  const three = [aman, riya, karan],
    four = [aman, riya, karan, neha];
  const expenses = [
    ex('Jaipur hotel booking (2 nights)', 9000, 'stay', 1, aman, three, {
      fixed: true,
      notes: 'Pre-booked, shared by the original three',
      stopId: stops[1].id,
    }),
    ex('Delhi → Jaipur train tickets', 2850, 'transport', 1, aman, three, { fixed: true }),
    ex('Dinner at Chokhi Dhani', 2400, 'food', 2, riya, three, { stopId: stops[1].id }),
    ex('Amber Fort entry + guide', 1350, 'activities', 2, karan, three, { stopId: stops[1].id }),
    ex('Cab Jaipur → Ajmer → Pushkar', 3200, 'transport', 3, karan, three),
    ex('Scooter rental in Pushkar', 1200, 'transport', 4, karan, four, { stopId: stops[3].id }),
    ex('Lunch at Pushkar lake café', 1730, 'food', 4, neha, four, {
      splitType: 'exact',
      exact: { [aman.id]: 45000, [riya.id]: 38000, [karan.id]: 52000, [neha.id]: 38000 },
      notes: 'Everyone paid for what they ordered',
    }),
    ex('Udaipur hotel (pre-booked)', 4800, 'stay', 5, riya, four, { fixed: true, stopId: stops[4].id }),
    ex('Pushkar → Udaipur sleeper bus', 2600, 'transport', 5, aman, four),
  ];
  const trip = {
    id: rid(10),
    code: joinCode(),
    name: 'Rajasthan Trip (Demo)',
    currency: 'INR',
    startDate: day(1),
    endDate: day(6),
    status: 'active',
    createdAt: new Date().toISOString(),
    closedAt: null,
    budget: 4500000,
    demo: true,
    members: [aman, riya, karan, neha],
    stops,
    legs,
    expenses,
    payments: [],
    activity: [],
  };
  const t0 = Date.now();
  const act = (mins, who, text) =>
    trip.activity.push({ id: rid(6), at: new Date(t0 - mins * 60000).toISOString(), who: who.id, text });
  act(1, neha, 'Neha added expense "Lunch at Pushkar lake café" (₹1,730)');
  act(2, karan, 'Karan added expense "Scooter rental in Pushkar" (₹1,200)');
  act(3, neha, `Neha joined the trip (counted from ${day(4)})`);
  act(60 * 24, aman, 'Aman added stop Ajmer between Jaipur and Pushkar');
  act(60 * 48, riya, 'Riya added expense "Dinner at Chokhi Dhani" (₹2,400)');
  act(60 * 72, aman, 'Aman created the trip');
  return trip;
}
