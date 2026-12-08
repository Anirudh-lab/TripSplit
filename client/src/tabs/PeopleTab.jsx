// People tab: invites (link, QR, code), the member list, identity switching and the activity feed.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useTrip, Avatar, useToast, copyText } from '../ui.jsx';
import { api, fmtDay, dayNumber, timeAgo, savedTrips, switchIdentity, forgetTrip } from '../api.js';
import { go } from '../router.js';
import AddMember from '../components/AddMember.jsx';
import ManageMember from '../components/ManageMember.jsx';
import TripSettings from '../components/TripSettings.jsx';
export default function PeopleTab() {
  const { trip, me, isAdmin, closed, run, token } = useTrip();
  const toast = useToast();
  const [qr, setQr] = useState('');
  const [modal, setModal] = useState(null);
  const invite = `${window.location.origin}/#/join/${trip.code}`;
  useEffect(() => {
    QRCode.toDataURL(invite, { margin: 1, width: 220, color: { dark: '#161a33' } })
      .then(setQr)
      .catch(() => {});
  }, [invite]);
  const share = async () => {
    const text = `Join "${trip.name}" on TripSplit — code ${trip.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: trip.name, text, url: invite });
        return;
      } catch {
        /* cancelled */
      }
    }
    copyText(invite, toast, 'Invite link copied');
  };
  const deviceLink = async (m) => {
    try {
      const r = await api(`/trips/${trip.id}/members/${m.id}/link`, { token });
      copyText(
        `${window.location.origin}/#/t/${trip.id}?k=${r.token}`,
        toast,
        `Personal link for ${m.name} copied — keep it private`,
      );
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const identities = Object.entries(savedTrips()[trip.id]?.identities || {}).filter(
    ([id]) => id !== me.id && trip.members.some((m) => m.id === id),
  );
  const name = (id) => trip.members.find((m) => m.id === id)?.name;

  return (
    <div className="two-col">
      <div className="stack" style={{ marginTop: 0 }}>
        <div className="card">
          <div className="card-title">
            <h2>Invite friends</h2>
            {isAdmin && (
              <button
                className="btn sm ghost"
                onClick={() =>
                  confirm('Generate a new code? The old link will stop working.') &&
                  run('POST', '/regenerate-code', null, 'New invite code generated')
                }
              >
                ↻ New code
              </button>
            )}
          </div>
          {closed ? (
            <div className="banner warn">The trip is closed, so nobody new can join.</div>
          ) : (
            <div className="row wrap" style={{ gap: 16, alignItems: 'flex-start' }}>
              {qr && (
                <img
                  src={qr}
                  alt="QR code to join the trip"
                  width={140}
                  height={140}
                  style={{ borderRadius: 12, border: '1px solid var(--border)' }}
                />
              )}
              <div className="col grow" style={{ minWidth: 200 }}>
                <div className="muted small bold">JOIN CODE</div>
                <div className="code-box">{trip.code}</div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <button className="btn primary sm grow" onClick={share}>
                    📤 Share invite link
                  </button>
                  <button className="btn ghost sm" onClick={() => copyText(invite, toast, 'Invite link copied')}>
                    Copy link
                  </button>
                </div>
                <div className="hint">
                  People can join any time — their join date is recorded, and they aren't charged for earlier expenses.
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">
            <h2>
              Travellers <span className="muted">({trip.members.filter((m) => !m.leftAt).length} active)</span>
            </h2>
            {isAdmin && !closed && (
              <button className="btn sm primary" onClick={() => setModal({ type: 'add' })}>
                ＋ Add person
              </button>
            )}
          </div>
          <div className="list">
            {trip.members.map((m) => (
              <div key={m.id} className="item" style={{ flexWrap: 'wrap' }}>
                <Avatar member={m} size="lg" />
                <div className="grow">
                  <div className="row wrap" style={{ gap: 6 }}>
                    <b>{m.name}</b>
                    {m.id === me.id && <span className="pill">you</span>}
                    {m.role === 'admin' && <span className="pill blue">Admin</span>}
                    {m.leftAt ? (
                      <span className="pill red">Left {fmtDay(m.leftAt)}</span>
                    ) : (
                      <span className="pill green">Active</span>
                    )}
                  </div>
                  <div className="muted small">
                    Joined {fmtDay(m.joinedAt)}
                    {m.joinedAt?.slice(0, 10) > trip.startDate
                      ? ` (Day ${dayNumber(trip, m.joinedAt)})`
                      : ' (from the start)'}
                  </div>
                </div>
                {(isAdmin || m.id === me.id) && (
                  <button className="btn sm ghost" onClick={() => setModal({ type: 'member', m })}>
                    Manage
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {identities.length > 0 && (
          <div className="card">
            <div className="card-title">
              <h2>Switch identity</h2>
              <span className="muted small">on this device</span>
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              {identities.map(([id, v]) => (
                <button key={id} className="btn sm ghost" onClick={() => switchIdentity(trip.id, v.token)}>
                  Act as {name(id)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="stack" style={{ marginTop: 0 }}>
        {isAdmin && <TripSettings />}
        <div className="card">
          <div className="card-title">
            <h2>Activity</h2>
            <span className="pill">live</span>
          </div>
          {!trip.activity?.length ? (
            <div className="muted small">Nothing yet.</div>
          ) : (
            <div style={{ maxHeight: 420, overflow: 'auto' }} tabIndex={0} role="region" aria-label="Activity feed">
              {trip.activity.slice(0, 60).map((a) => {
                const who = trip.members.find((m) => m.id === a.who);
                return (
                  <div key={a.id} className="activity-item">
                    {who ? (
                      <Avatar member={who} size="sm" />
                    ) : (
                      <span className="avatar sm" style={{ background: '#94a3b8' }}>
                        •
                      </span>
                    )}
                    <div className="grow">
                      {a.text}
                      <div className="muted tiny">{timeAgo(a.at)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="card">
          <div className="row between wrap" style={{ gap: 8 }}>
            <span className="small muted">
              You are <b>{me.name}</b> on this device.
            </span>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn sm ghost" onClick={() => deviceLink(me)}>
                🔗 My device link
              </button>
              <button
                className="btn sm ghost"
                onClick={() => {
                  if (
                    confirm('Remove this trip from this device? Save your device link first if you want to come back.')
                  ) {
                    forgetTrip(trip.id);
                    go('/');
                  }
                }}
              >
                Leave device
              </button>
            </div>
          </div>
        </div>
      </div>

      {modal?.type === 'add' && <AddMember onClose={() => setModal(null)} />}
      {modal?.type === 'member' && (
        <ManageMember
          m={trip.members.find((x) => x.id === modal.m.id) || modal.m}
          onClose={() => setModal(null)}
          onLink={deviceLink}
        />
      )}
    </div>
  );
}
