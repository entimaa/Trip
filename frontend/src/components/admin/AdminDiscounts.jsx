import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { CalendarRange, Pencil, Percent, Plus, Save, Trash2, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../UIProvider';
import { usePricing } from '../../context/PricingContext';
import { errorMessage } from '../../utils/assets';
import SaleHero from '../SaleHero';

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const EMPTY = {
  title: '',
  note: '',
  percent: 10,
  scope: 'all',
  tours: [],
  startsAt: today(),
  endsAt: plusDays(14),
  active: true,
  recurrence: 'none',
  monthDayFrom: 1,
  monthDayTo: 7,
  theme: 'crimson'
};
const THEMES = [
  ['crimson', 'Crimson'],
  ['midnight', 'Midnight gold'],
  ['sunset', 'Sunset']
];

/** Dates of the window a campaign would show now (for the live preview). */
function previewWindow(form) {
  if (form.recurrence !== 'monthly')
    return { startsAt: `${form.startsAt}T00:00:00Z`, endsAt: `${form.endsAt}T23:59:59Z` };
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + (now.getUTCDate() > Number(form.monthDayTo) ? 1 : 0);
  return {
    startsAt: new Date(Date.UTC(y, m, Number(form.monthDayFrom) || 1)).toISOString(),
    endsAt: new Date(Date.UTC(y, m, Number(form.monthDayTo) || 7, 23, 59, 59)).toISOString()
  };
}

function campaignState(c) {
  const now = Date.now();
  if (!c.active) return ['paused', 'Paused'];
  if (new Date(c.startsAt).getTime() > now) return ['scheduled', 'Scheduled'];
  if (new Date(c.endsAt).getTime() < now) return ['ended', 'Ended'];
  if (c.recurrence === 'monthly') {
    const day = new Date().getUTCDate();
    return day >= c.monthDayFrom && day <= c.monthDayTo
      ? ['live', 'Live now']
      : ['scheduled', `Next: day ${c.monthDayFrom}`];
  }
  return ['live', 'Live now'];
}

/** Admin: group-discount tiers + promotion campaigns (all tours or selected tours, with a note). */
export default function AdminDiscounts({ tours = [] }) {
  const { API, authHeader } = useAuth();
  const { toast, confirm } = useUI();
  const { reload: reloadPublic } = usePricing();
  const [group, setGroup] = useState({ enabled: true, tiers: [] });
  const [campaigns, setCampaigns] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [g, c] = await Promise.all([
        axios.get(`${API}/admin/discounts/group`, authHeader()),
        axios.get(`${API}/admin/discounts`, authHeader())
      ]);
      setGroup(g.data);
      setCampaigns(c.data || []);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not load discounts'));
    }
  }, [API, authHeader, toast]);
  useEffect(() => {
    load();
  }, [load]);

  const saveGroup = async () => {
    try {
      const { data } = await axios.put(`${API}/admin/discounts/group`, group, authHeader());
      setGroup(data);
      reloadPublic();
      toast.success('Group discounts saved');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save'));
    }
  };
  const setTier = (i, key, value) =>
    setGroup((g) => ({ ...g, tiers: g.tiers.map((t, idx) => (idx === i ? { ...t, [key]: value } : t)) }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const body = {
        ...form,
        percent: Number(form.percent),
        startsAt: `${form.startsAt}T00:00:00`,
        endsAt: `${form.endsAt}T23:59:59`
      };
      if (editingId) await axios.put(`${API}/admin/discounts/${editingId}`, body, authHeader());
      else await axios.post(`${API}/admin/discounts`, body, authHeader());
      toast.success(editingId ? 'Discount updated' : 'Discount created — travelers see it now');
      setForm(EMPTY);
      setEditingId(null);
      load();
      reloadPublic();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the discount'));
    } finally {
      setSaving(false);
    }
  };

  const edit = (c) => {
    setEditingId(c._id);
    setForm({
      title: c.title,
      note: c.note || '',
      percent: c.percent,
      scope: c.scope,
      tours: (c.tours || []).map((t) => t._id || t),
      startsAt: c.startsAt.slice(0, 10),
      endsAt: c.endsAt.slice(0, 10),
      active: c.active,
      recurrence: c.recurrence || 'none',
      monthDayFrom: c.monthDayFrom || 1,
      monthDayTo: c.monthDayTo || 7,
      theme: c.theme || 'crimson'
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const toggle = async (c) => {
    try {
      await axios.put(
        `${API}/admin/discounts/${c._id}`,
        { ...c, tours: (c.tours || []).map((t) => t._id || t), active: !c.active },
        authHeader()
      );
      load();
      reloadPublic();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not update'));
    }
  };
  const remove = async (c) => {
    if (
      !(await confirm({
        title: `Delete “${c.title}”?`,
        message: 'Bookings that already used this discount keep their price.',
        danger: true,
        confirmLabel: 'Delete'
      }))
    )
      return;
    try {
      await axios.delete(`${API}/admin/discounts/${c._id}`, authHeader());
      toast.success('Discount deleted');
      load();
      reloadPublic();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not delete'));
    }
  };

  return (
    <div className="adminDiscounts">
      <section className="adminPanel">
        <h3>
          <Users /> Group discounts (by number of travelers)
        </h3>
        <p className="muted">Applied automatically when a traveler books for a group. The best tier reached is used.</p>
        <label className="switchRow">
          <input
            type="checkbox"
            checked={group.enabled}
            onChange={(e) => setGroup({ ...group, enabled: e.target.checked })}
          />{' '}
          Group discounts are active
        </label>
        <div className="tierEditor">
          {group.tiers.map((t, i) => (
            <div key={i} className="tierRow">
              <label>
                From
                <input
                  type="number"
                  min="2"
                  max="20"
                  value={t.minTravelers}
                  onChange={(e) => setTier(i, 'minTravelers', e.target.value)}
                />
                travelers
              </label>
              <label>
                get
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={t.percent}
                  onChange={(e) => setTier(i, 'percent', e.target.value)}
                />
                % off
              </label>
              <button
                type="button"
                className="dangerIcon"
                aria-label="Remove tier"
                onClick={() => setGroup((g) => ({ ...g, tiers: g.tiers.filter((_, idx) => idx !== i) }))}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <div className="tierButtons">
            <button
              type="button"
              className="outlineBtn darkOutline"
              onClick={() =>
                setGroup((g) => ({
                  ...g,
                  tiers: [...g.tiers, { minTravelers: (Number(g.tiers.at(-1)?.minTravelers) || 2) + 2, percent: 5 }]
                }))
              }
            >
              <Plus size={16} /> Add tier
            </button>
            <button type="button" className="goldBtn" onClick={saveGroup}>
              <Save size={16} /> Save tiers
            </button>
          </div>
        </div>
      </section>

      <section className="adminPanel">
        <h3>
          <Percent /> {editingId ? 'Edit campaign' : 'New discount campaign'}
        </h3>
        <form className="campaignForm" onSubmit={submit}>
          <label className="field">
            Title
            <input
              required
              minLength={3}
              maxLength={120}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Winter offer"
            />
          </label>
          <label className="field">
            Discount %
            <input
              required
              type="number"
              min="1"
              max="90"
              value={form.percent}
              onChange={(e) => setForm({ ...form, percent: e.target.value })}
            />
          </label>
          <div className="field wide">
            Schedule
            <div className="scopeSwitch">
              <button
                type="button"
                className={form.recurrence === 'none' ? 'active' : ''}
                onClick={() => setForm({ ...form, recurrence: 'none' })}
              >
                One-time (from date to date)
              </button>
              <button
                type="button"
                className={form.recurrence === 'monthly' ? 'active' : ''}
                onClick={() => setForm({ ...form, recurrence: 'monthly' })}
              >
                Every month
              </button>
            </div>
            {form.recurrence === 'monthly' && (
              <div className="monthDays">
                Every month from day
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={form.monthDayFrom}
                  onChange={(e) => setForm({ ...form, monthDayFrom: e.target.value })}
                />
                to day
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={form.monthDayTo}
                  onChange={(e) => setForm({ ...form, monthDayTo: e.target.value })}
                />
                <small className="muted">— repeats between the start and end dates below</small>
              </div>
            )}
          </div>
          <label className="field">
            {form.recurrence === 'monthly' ? 'Repeat from' : 'Starts'}
            <input
              required
              type="date"
              value={form.startsAt}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
            />
          </label>
          <label className="field">
            {form.recurrence === 'monthly' ? 'Repeat until' : 'Ends'}
            <input
              required
              type="date"
              value={form.endsAt}
              min={form.startsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
            />
          </label>
          <label className="field wide">
            Note shown to travelers
            <textarea
              maxLength={500}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="e.g. Valid for departures booked before the end of the month. Combines with group discounts."
            />
          </label>
          <div className="field wide">
            Applies to
            <div className="scopeSwitch">
              <button
                type="button"
                className={form.scope === 'all' ? 'active' : ''}
                onClick={() => setForm({ ...form, scope: 'all', tours: [] })}
              >
                All tours
              </button>
              <button
                type="button"
                className={form.scope === 'tours' ? 'active' : ''}
                onClick={() => setForm({ ...form, scope: 'tours' })}
              >
                Selected tours
              </button>
            </div>
            {form.scope === 'tours' && (
              <div className="tourPicker">
                {tours.map((t) => (
                  <label key={t._id}>
                    <input
                      type="checkbox"
                      checked={form.tours.includes(t._id)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          tours: e.target.checked ? [...form.tours, t._id] : form.tours.filter((id) => id !== t._id)
                        })
                      }
                    />
                    {t.title} <small>{t.city}</small>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="field wide">
            Banner style
            <div className="themePicker">
              {THEMES.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  title={label}
                  aria-label={label}
                  className={`${key} ${form.theme === key ? 'active' : ''}`}
                  onClick={() => setForm({ ...form, theme: key })}
                />
              ))}
            </div>
          </div>
          <div className="wide salePreview">
            <small>Live preview — what travelers will see</small>
            <SaleHero
              compact
              preview={{
                title: form.title || 'Your campaign title',
                percent: Number(form.percent) || 0,
                scope: form.scope,
                note: form.note,
                theme: form.theme,
                recurrence: form.recurrence,
                ...previewWindow(form)
              }}
            />
          </div>
          <label className="switchRow wide">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />{' '}
            Active
          </label>
          <div className="wide campaignActions">
            {editingId && (
              <button
                type="button"
                className="outlineBtn darkOutline"
                onClick={() => {
                  setEditingId(null);
                  setForm(EMPTY);
                }}
              >
                Cancel
              </button>
            )}
            <button className="goldBtn" disabled={saving}>
              <Save size={16} /> {saving ? 'Saving…' : editingId ? 'Save changes' : 'Create discount'}
            </button>
          </div>
        </form>
      </section>

      <section className="adminPanel">
        <h3>
          <CalendarRange /> All campaigns
        </h3>
        {campaigns.length === 0 ? (
          <p className="muted">No campaigns yet.</p>
        ) : (
          <div className="campaignList">
            {campaigns.map((c) => {
              const [state, label] = campaignState(c);
              return (
                <article key={c._id} className={`campaignCard ${state}`}>
                  <div className="campaignPercent">-{c.percent}%</div>
                  <div className="campaignInfo">
                    <div className="campaignTitle">
                      <b>{c.title}</b> <em className={`campaignState ${state}`}>{label}</em>
                    </div>
                    <small>
                      {c.recurrence === 'monthly' && (
                        <b>
                          Every month, day {c.monthDayFrom}–{c.monthDayTo} ·{' '}
                        </b>
                      )}
                      {new Date(c.startsAt).toLocaleDateString('en-GB')} →{' '}
                      {new Date(c.endsAt).toLocaleDateString('en-GB')} ·{' '}
                      {c.scope === 'all'
                        ? 'All tours'
                        : `${c.tours?.length || 0} tour(s): ${(c.tours || []).map((t) => t.title).join(', ')}`}
                    </small>
                    {c.note && <p>📝 {c.note}</p>}
                  </div>
                  <div className="campaignButtons">
                    <button type="button" className="outlineBtn darkOutline" onClick={() => toggle(c)}>
                      {c.active ? 'Pause' : 'Activate'}
                    </button>
                    <button type="button" className="outlineBtn darkOutline" onClick={() => edit(c)}>
                      <Pencil size={15} />
                    </button>
                    <button type="button" className="dangerIcon" onClick={() => remove(c)} aria-label="Delete">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
