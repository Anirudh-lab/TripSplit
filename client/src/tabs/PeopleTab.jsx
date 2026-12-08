import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useTrip, Avatar, Modal, Button, useToast, copyText } from '../ui.jsx';
import { api, fmtDay, dayNumber, timeAgo, today, localNow, savedTrips, switchIdentity, forgetTrip } from '../api.js';
import { go } from '../App.jsx';

export default function PeopleTab() {
  const { trip, me, isAdmin, closed, run, token } = useTrip();
  const toast = useToast();
  const [qr, setQr] = useState('');
  const [modal, setModal] = useState(null);
  const invite = `${window.location.origin}/#/join/${trip.code}`;
  useEffect(() => { QRCode.toDataURL(invite, { margin: 1, width: 220, color: { dark: '#161a33' } }).then(setQr).catch(() => {}); }, [invite]);
  const share = async () => {
    const text = `Join "${trip.name}" on TripSplit — code ${trip.code}`;
    if (navigator.share) { try { await navigator.share({ title: trip.name, text, url: invite }); return; } catch { /* cancelled */ } }
    copyText(invite, toast, 'Invite link copied');
  };
  const deviceLink = async (m) => {
    try {
      const r = await api(`/trips/${trip.id}/members/${m.id}/link`, { token });
      copyText(`${window.location.origin}/#/t/${trip.id}?k=${r.token}`, toast, `Personal link for ${m.name} copied — keep it private`);
    } catch (e) { toast(e.message, 'error'); }
  };
  const identities = Object.entries(savedTrips()[trip.id]?.identities || {}).filter(([id]) => id !== me.id && trip.members.some((m) => m.id === id));
  const name = (id) => trip.members.find((m) => m.id === id)?.name;

  return (
    <div className="two-col">
      <div className="stack" style={{ marginTop: 0 }}>
        <div className="card">
          <div className="card-title"><h2>Invite friends</h2>{isAdmin && <button className="btn sm ghost" onClick={() => confirm('Generate a new code? The old link will stop working.') && run('POST', '/regenerate-code', null, 'New invite code generated')}>↻ New code</button>}</div>
          {closed ? <div className="banner warn">The trip is closed, so nobody new can join.</div> : (
            <div className="row wrap" style={{ gap: 16, alignItems: 'flex-start' }}>
              {qr && <img src={qr} alt="QR code to join the trip" width={140} height={140} style={{ borderRadius: 12, border: '1px solid var(--border)' }} />}
              <div className="col grow" style={{ minWidth: 200 }}>
                <div className="muted small bold">JOIN CODE</div>
                <div className="code-box">{trip.code}</div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <button className="btn primary sm grow" onClick={share}>📤 Share invite link</button>
                  <button className="btn ghost sm" onClick={() => copyText(invite, toast, 'Invite link copied')}>Copy link</button>
                </div>
                <div className="hint">People can join any time — their join date is recorded, and they aren't charged for earlier expenses.</div>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">
            <h2>Travellers <span className="muted">({trip.members.filter((m) => !m.leftAt).length} active)</span></h2>
            {isAdmin && !closed && <button className="btn sm primary" onClick={() => setModal({ type: 'add' })}>＋ Add person</button>}
          </div>
          <div className="list">
            {trip.members.map((m) => (
              <div key={m.id} className="item" style={{ flexWrap: 'wrap' }}>
                <Avatar member={m} size="lg" />
                <div className="grow">
                  <div className="row wrap" style={{ gap: 6 }}>
                    <b>{m.name}</b>{m.id === me.id && <span className="pill">you</span>}
                    {m.role === 'admin' && <span className="pill blue">Admin</span>}
                    {m.leftAt ? <span className="pill red">Left {fmtDay(m.leftAt)}</span> : <span className="pill green">Active</span>}
                  </div>
                  <div className="muted small">Joined {fmtDay(m.joinedAt)}{m.joinedAt?.slice(0, 10) > trip.startDate ? ` (Day ${dayNumber(trip, m.joinedAt)})` : ' (from the start)'}</div>
                </div>
                {(isAdmin || m.id === me.id) && (
                  <button className="btn sm ghost" onClick={() => setModal({ type: 'member', m })}>Manage</button>
                )}
              </div>
            ))}
          </div>
        </div>

        {identities.length > 0 && (
          <div className="card">
            <div className="card-title"><h2>Switch identity</h2><span className="muted small">on this device</span></div>
            <div className="row wrap" style={{ gap: 8 }}>
              {identities.map(([id, v]) => <button key={id} className="btn sm ghost" onClick={() => switchIdentity(trip.id, v.token)}>Act as {name(id)}</button>)}
            </div>
          </div>
        )}
      </div>

      <div className="stack" style={{ marginTop: 0 }}>
        {isAdmin && <TripSettings />}
        <div className="card">
          <div className="card-title"><h2>Activity</h2><span className="pill">live</span></div>
          {!trip.activity?.length ? <div className="muted small">Nothing yet.</div> : (
            <div style={{ maxHeight: 420, overflow: 'auto' }} tabIndex={0} role="region" aria-label="Activity feed">
              {trip.activity.slice(0, 60).map((a) => {
                const who = trip.members.find((m) => m.id === a.who);
                return (
                  <div key={a.id} className="activity-item">
                    {who ? <Avatar member={who} size="sm" /> : <span className="avatar sm" style={{ background: '#94a3b8' }}>•</span>}
                    <div className="grow">{a.text}<div className="muted tiny">{timeAgo(a.at)}</div></div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="card">
          <div className="row between wrap" style={{ gap: 8 }}>
            <span className="small muted">You are <b>{me.name}</b> on this device.</span>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn sm ghost" onClick={() => deviceLink(me)}>🔗 My device link</button>
              <button className="btn sm ghost" onClick={() => { if (confirm('Remove this trip from this device? Save your device link first if you want to come back.')) { forgetTrip(trip.id); go('/'); } }}>Leave device</button>
            </div>
          </div>
        </div>
      </div>

      {modal?.type === 'add' && <AddMember onClose={() => setModal(null)} />}
      {modal?.type === 'member' && <ManageMember m={trip.members.find((x) => x.id === modal.m.id) || modal.m} onClose={() => setModal(null)} onLink={deviceLink} />}
    </div>
  );
}

function AddMember({ onClose }) {
  const { trip, run } = useTrip();
  const t = today();
  const [name, setName] = useState('');
  const [joined, setJoined] = useState(t < trip.startDate ? trip.startDate : t > trip.endDate ? trip.endDate : t);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const ok = await run('POST', '/members', { name, joinedAt: joined, nowLocal: localNow() }, `${name} added`);
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal title="Add a person" onClose={onClose} footer={<Button className="btn primary block" busy={busy} onClick={save} disabled={!name.trim()}>Add</Button>}>
      <label className="field">Name<input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Karan" /></label>
      <label className="field">Joined the trip on<input className="input" type="date" value={joined} onChange={(e) => setJoined(e.target.value)} /></label>
      <div className="hint">For friends without the app yet. You can send them their personal device link later from "Manage".</div>
    </Modal>
  );
}

function ManageMember({ m, onClose, onLink }) {
  const { trip, me, isAdmin, run } = useTrip();
  const [name, setName] = useState(m.name);
  const [joined, setJoined] = useState(m.joinedAt?.slice(0, 10) || trip.startDate);
  const t = today();
  const [left, setLeft] = useState(m.leftAt?.slice(0, 10) || (t > trip.endDate ? trip.endDate : t < trip.startDate ? trip.startDate : t));
  const [busy, setBusy] = useState('');
  const act = async (key, ...args) => { setBusy(key); const r = await run(...args); setBusy(''); return r; };
  const saveDetails = async () => {
    const body = { name };
    if (isAdmin && joined !== m.joinedAt?.slice(0, 10)) body.joinedAt = joined;
    if (await act('save', 'PATCH', `/members/${m.id}`, body, 'Saved')) onClose();
  };
  const leave = async () => {
    const r = await act('leave', 'POST', `/members/${m.id}/leave`, { leftAt: left });
    if (r) {
      alert(`${m.name} is marked as left from ${fmtDay(left)}.` + (r.adjusted?.length ? `\nRemoved from ${r.adjusted.length} later expense(s): ${r.adjusted.join(', ')}` : '') + (r.needsReview?.length ? `\nPlease review manually: ${r.needsReview.join(', ')}` : ''));
      onClose();
    }
  };
  return (
    <Modal title={m.id === me.id ? 'Your profile' : `Manage ${m.name}`} onClose={onClose}>
      <label className="field">Name<input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      {isAdmin && <label className="field">Joined on<input className="input" type="date" value={joined} onChange={(e) => setJoined(e.target.value)} /><span className="hint">Only expenses on or after this date include them by default.</span></label>}
      <Button className="btn primary" busy={busy === 'save'} onClick={saveDetails}>Save</Button>
      <hr style={{ border: 'none', borderTop: '1px solid var(--border)', width: '100%' }} />
      {m.leftAt ? (
        <div className="row between wrap"><span className="small">Left on <b>{fmtDay(m.leftAt)}</b></span><Button className="btn sm success" busy={busy === 'rejoin'} onClick={() => act('rejoin', 'POST', `/members/${m.id}/rejoin`, null, `${m.name} is active again`)}>Mark active again</Button></div>
      ) : (
        <div className="col">
          <label className="field">{m.id === me.id ? 'Leaving early? Last day on the trip' : 'Mark as left — last day on the trip'}<input className="input" type="date" value={left} onChange={(e) => setLeft(e.target.value)} /></label>
          <span className="hint">They won't be charged for expenses dated after this day. Equal/share splits already entered for later days are adjusted automatically.</span>
          <Button className="btn danger" busy={busy === 'leave'} onClick={leave}>Mark {m.id === me.id ? 'me' : m.name} as left</Button>
        </div>
      )}
      {isAdmin && m.id !== me.id && (
        <>
          <hr style={{ border: 'none', borderTop: '1px solid var(--border)', width: '100%' }} />
          <div className="row wrap" style={{ gap: 8 }}>
            <Button className="btn sm ghost" busy={busy === 'role'} onClick={() => act('role', 'PATCH', `/members/${m.id}`, { role: m.role === 'admin' ? 'member' : 'admin' }, 'Role updated')}>{m.role === 'admin' ? 'Remove admin' : 'Make admin'}</Button>
            <button className="btn sm ghost" onClick={() => onLink(m)}>🔗 Copy their device link</button>
            <Button className="btn sm danger" busy={busy === 'del'} onClick={async () => { if (confirm(`Remove ${m.name} entirely?`) && await act('del', 'DELETE', `/members/${m.id}`, null, `${m.name} removed`)) onClose(); }}>Remove</Button>
          </div>
        </>
      )}
    </Modal>
  );
}

function TripSettings() {
  const { trip, run } = useTrip();
  const [f, setF] = useState({ name: trip.name, startDate: trip.startDate, endDate: trip.endDate, currency: trip.currency, budget: trip.budget ? (trip.budget / 100).toString() : '' });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const save = async () => { setBusy(true); await run('PATCH', '', f, 'Trip settings saved'); setBusy(false); };
  return (
    <div className="card">
      <div className="card-title"><h2>Trip settings</h2><button className="btn sm ghost" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Edit'}</button></div>
      {!open ? <div className="muted small">{trip.currency} · {fmtDay(trip.startDate)} – {fmtDay(trip.endDate)}{trip.budget ? ` · budget ${(trip.budget / 100).toLocaleString('en-IN')}` : ''}</div> : (
        <div className="col" style={{ gap: 12 }}>
          <label className="field">Name<input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <div className="grid2">
            <label className="field">Start<input className="input" type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></label>
            <label className="field">End<input className="input" type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></label>
            <label className="field">Currency<select className="input" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'THB', 'JPY', 'AUD', 'CAD'].map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="field">Budget<input className="input" inputMode="decimal" value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} placeholder="none" /></label>
          </div>
          <Button className="btn primary" busy={busy} onClick={save}>Save settings</Button>
        </div>
      )}
    </div>
  );
}
