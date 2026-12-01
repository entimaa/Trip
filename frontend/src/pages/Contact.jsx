import { useState } from 'react';
import axios from 'axios';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock3, Mail, MessageSquareText, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API, errorMessage } from '../utils/assets';

export default function Contact() {
  const { user } = useAuth();
  const [form, setForm] = useState({ name: user?.name || '', email: user?.email || '', subject: '', message: '' });
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await axios.post(`${API}/contact`, form);
      setSent(true);
    } catch (err) {
      setError(errorMessage(err, 'Could not send your message'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="page contactPage">
      <div className="contactLayout">
        <section className="contactInfo">
          <span className="eyebrow dark">Support</span>
          <h2>We are here to help</h2>
          <p>
            Questions about a booking, a guide application or a payment? Send us a message and the TripStep team will
            get back to you.
          </p>
          <ul>
            <li>
              <Clock3 />{' '}
              <div>
                <b>Response time</b>
                <span>Usually within one working day</span>
              </div>
            </li>
            <li>
              <ShieldCheck />{' '}
              <div>
                <b>Booking issues</b>
                <span>Include your ticket number for a faster answer</span>
              </div>
            </li>
            <li>
              <Mail />{' '}
              <div>
                <b>Guides</b>
                <span>Ask about approval, tours or payouts</span>
              </div>
            </li>
          </ul>
        </section>
        <motion.div className="panel contactCard" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          {sent ? (
            <div className="resetDone">
              <CheckCircle2 size={56} />
              <h3>Message sent</h3>
              <p>
                Thank you, {form.name.split(' ')[0]}. We will reply to <b>{form.email}</b>.
              </p>
              <button
                type="button"
                className="goldBtn"
                onClick={() => {
                  setSent(false);
                  setForm({ ...form, subject: '', message: '' });
                }}
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={submit}>
              <h3>
                <MessageSquareText /> Send a message
              </h3>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="twoCols">
                <label className="field">
                  Name
                  <input name="name" required minLength={2} maxLength={100} value={form.name} onChange={change} />
                </label>
                <label className="field">
                  Email
                  <input name="email" type="email" required value={form.email} onChange={change} />
                </label>
              </div>
              <label className="field">
                Subject
                <input
                  name="subject"
                  required
                  minLength={2}
                  maxLength={180}
                  value={form.subject}
                  onChange={change}
                  placeholder="e.g. Question about ticket TS-1234"
                />
              </label>
              <label className="field">
                Message
                <textarea
                  name="message"
                  required
                  minLength={5}
                  maxLength={3000}
                  value={form.message}
                  onChange={change}
                />
              </label>
              <button className="goldBtn full" disabled={loading}>
                <Send size={17} /> {loading ? 'Sending…' : 'Send message'}
              </button>
            </form>
          )}
        </motion.div>
      </div>
    </main>
  );
}
