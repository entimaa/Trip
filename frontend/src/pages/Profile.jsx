import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useSearchParams } from 'react-router-dom';
import { Camera, KeyRound, Save, ShieldAlert, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../components/UIProvider';
import PasswordField from '../components/PasswordField';
import { errorMessage, imageOrFallback, passwordRuleError } from '../utils/assets';

const listToText = (value) => (Array.isArray(value) ? value.join(', ') : value || '');
const roleLabel = { tourist: 'Traveler', guide: 'Local guide', admin: 'Administrator' };

function ImageUpload({ value, onUploaded, label, round = false }) {
  const { API, authHeader } = useAuth();
  const { toast } = useUI();
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  const upload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast.error('The image must be smaller than 5 MB');
    const body = new FormData();
    body.append('image', file);
    setBusy(true);
    try {
      const { data } = await axios.post(`${API}/auth/upload-image`, body, authHeader());
      onUploaded(data.url);
      toast.info('Image uploaded — remember to save your profile');
    } catch (error) {
      toast.error(errorMessage(error, 'Upload failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`imageUpload ${round ? 'round' : ''}`}>
      <img src={imageOrFallback(value)} alt="" />
      <button type="button" className="outlineBtn darkOutline" disabled={busy} onClick={() => input.current?.click()}>
        <Camera size={16} /> {busy ? 'Uploading…' : label}
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={upload} />
    </div>
  );
}

export default function Profile() {
  const { user, API, authHeader, updateStoredUser, saveAuth } = useAuth();
  const { toast, confirm } = useUI();
  const [params] = useSearchParams();
  const isGuide = user?.role === 'guide';
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    image: user?.image || '',
    coverImage: '',
    bio: '',
    languages: '',
    cities: '',
    specialties: '',
    pricePerDay: '',
    experienceYears: ''
  });
  const [original, setOriginal] = useState(null);
  const [approvalStatus, setApprovalStatus] = useState(user?.approvalStatus);
  const [saving, setSaving] = useState(false);
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    if (!isGuide) return;
    axios
      .get(`${API}/guides/me`, authHeader())
      .then(({ data }) => {
        setApprovalStatus(data.approvalStatus);
        const loaded = {
          name: data.name || '',
          phone: data.phone || '',
          image: data.image || '',
          coverImage: data.coverImage || '',
          bio: data.bio || '',
          languages: listToText(data.languages),
          cities: listToText(data.cities),
          specialties: listToText(data.specialties),
          pricePerDay: data.pricePerDay ?? '',
          experienceYears: data.experienceYears ?? ''
        };
        setForm(loaded);
        setOriginal(loaded);
      })
      .catch((error) => toast.error(errorMessage(error, 'Could not load your profile')));
  }, [isGuide, API, authHeader, toast]);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const save = async (event) => {
    event.preventDefault();
    // Guides: send only the fields that changed, so editing the phone alone does not trigger a new review.
    const changed =
      isGuide && original
        ? Object.keys(form).filter((key) => String(form[key]) !== String(original[key]))
        : Object.keys(form);
    if (isGuide && !changed.length) return toast.info('Nothing to save');
    const publicChange = changed.some((key) => key !== 'phone');
    if (isGuide && publicChange && approvalStatus === 'approved') {
      const ok = await confirm({
        title: 'Send profile for review?',
        message:
          'Changing your public profile sends it back to the administrator for approval. Your tours are hidden until it is approved again.',
        confirmLabel: 'Save and send for review'
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      if (isGuide) {
        const body = Object.fromEntries(
          changed.map((key) => [
            key,
            ['pricePerDay', 'experienceYears'].includes(key) ? Number(form[key] || 0) : form[key]
          ])
        );
        const { data } = await axios.put(`${API}/guides/me`, body, authHeader());
        setApprovalStatus(data.approvalStatus);
        setOriginal(form);
        updateStoredUser({
          name: data.name,
          image: data.image,
          phone: data.phone,
          approvalStatus: data.approvalStatus,
          isApproved: data.isApproved
        });
      } else {
        const { data } = await axios.put(
          `${API}/auth/me`,
          { name: form.name, phone: form.phone, image: form.image },
          authHeader()
        );
        updateStoredUser(data.user);
      }
      toast.success('Profile saved');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save your profile'));
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    const rule = passwordRuleError(passwords.next);
    if (rule) return toast.error(rule);
    if (passwords.next !== passwords.confirm) return toast.error('New passwords do not match');
    setChanging(true);
    try {
      const { data } = await axios.put(
        `${API}/auth/change-password`,
        { currentPassword: passwords.current, newPassword: passwords.next },
        authHeader()
      );
      saveAuth({ token: data.token, user: data.user });
      setPasswords({ current: '', next: '', confirm: '' });
      toast.success('Password changed. Other devices were signed out.');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not change password'));
    } finally {
      setChanging(false);
    }
  };

  return (
    <main className="page profilePage">
      <div className="pageTitle">
        <span className="eyebrow dark">My account</span>
        <h2>Profile & security</h2>
        <p>
          Signed in as <b>{user?.email}</b> · {roleLabel[user?.role] || user?.role}
        </p>
      </div>

      {params.get('welcome') && isGuide && (
        <p className="notice">
          Welcome to TripStep! Complete your profile with a photo and bio — an administrator will review it before your
          tours go live.
        </p>
      )}
      {isGuide && (
        <div className={`approvalBanner ${approvalStatus || 'pending'}`}>
          {approvalStatus === 'approved' ? <ShieldCheck /> : <ShieldAlert />}
          <div>
            <b>Guide status: {approvalStatus || 'pending'}</b>
            <p>
              {approvalStatus === 'approved'
                ? 'Your profile is verified and visible to travelers.'
                : approvalStatus === 'rejected'
                  ? 'Your profile was not approved. Update it and save to request a new review.'
                  : 'Your profile is waiting for administrator review.'}
            </p>
          </div>
        </div>
      )}

      <div className="profileLayout">
        <form className="panel profileForm" onSubmit={save}>
          <h3>
            <UserRound /> {isGuide ? 'Public guide profile' : 'Personal details'}
          </h3>
          <ImageUpload
            value={form.image}
            round
            label="Change photo"
            onUploaded={(url) => setForm((f) => ({ ...f, image: url }))}
          />
          <div className="twoCols">
            <label className="field">
              Full name
              <input name="name" required minLength={2} value={form.name} onChange={change} />
            </label>
            <label className="field">
              Phone{isGuide && <small> (shared only after payment)</small>}
              <input name="phone" value={form.phone} onChange={change} placeholder="+972 50 123 4567" />
            </label>
          </div>
          {isGuide && (
            <>
              <label className="field">Cover image</label>
              <ImageUpload
                value={form.coverImage}
                label="Change cover"
                onUploaded={(url) => setForm((f) => ({ ...f, coverImage: url }))}
              />
              <label className="field">
                Bio
                <textarea name="bio" value={form.bio} onChange={change} maxLength={5000} />
              </label>
              <div className="twoCols">
                <label className="field">
                  Languages
                  <input name="languages" value={form.languages} onChange={change} placeholder="English, Arabic" />
                </label>
                <label className="field">
                  Cities
                  <input name="cities" value={form.cities} onChange={change} placeholder="Paris, Rome" />
                </label>
              </div>
              <label className="field">
                Specialties
                <input
                  name="specialties"
                  value={form.specialties}
                  onChange={change}
                  placeholder="History, Food tours"
                />
              </label>
              <div className="twoCols">
                <label className="field">
                  Price per day (USD)
                  <input name="pricePerDay" type="number" min="0" value={form.pricePerDay} onChange={change} />
                </label>
                <label className="field">
                  Experience years
                  <input
                    name="experienceYears"
                    type="number"
                    min="0"
                    max="80"
                    value={form.experienceYears}
                    onChange={change}
                  />
                </label>
              </div>
            </>
          )}
          <button className="goldBtn" disabled={saving}>
            <Save size={17} /> {saving ? 'Saving…' : 'Save profile'}
          </button>
        </form>

        <form className="panel profileForm" onSubmit={changePassword}>
          <h3>
            <KeyRound /> Change password
          </h3>
          <p className="muted">
            Use at least 8 characters with letters and numbers. Other signed-in devices will be signed out.
          </p>
          <PasswordField
            value={passwords.current}
            onChange={(v) => setPasswords((p) => ({ ...p, current: v }))}
            placeholder="Current password"
          />
          <PasswordField
            value={passwords.next}
            onChange={(v) => setPasswords((p) => ({ ...p, next: v }))}
            placeholder="New password"
            autoComplete="new-password"
            showStrength
          />
          <PasswordField
            value={passwords.confirm}
            onChange={(v) => setPasswords((p) => ({ ...p, confirm: v }))}
            placeholder="Confirm new password"
            autoComplete="new-password"
          />
          <button className="goldBtn" disabled={changing}>
            {changing ? 'Updating…' : 'Update password'}
          </button>
        </form>
      </div>
    </main>
  );
}
