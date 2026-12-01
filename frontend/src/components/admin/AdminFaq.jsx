import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { HelpCircle, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../UIProvider';
import { errorMessage } from '../../utils/assets';

const CATS = ['booking', 'discounts', 'payment', 'cancellation', 'guides', 'account'];
const EMPTY = { question: '', answer: '', category: 'booking', order: 0, published: true };

/** Admin: manage the questions of the public FAQ page. */
export default function AdminFaq() {
  const { API, authHeader } = useAuth();
  const { toast, confirm } = useUI();
  const [items, setItems] = useState([]);
  const [defaults, setDefaults] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);

  const load = useCallback(
    () =>
      axios
        .get(`${API}/faq/all`, authHeader())
        .then(({ data }) => {
          setItems(data.items || []);
          setDefaults(data.defaults || []);
        })
        .catch((e) => toast.error(errorMessage(e, 'Could not load FAQ'))),
    [API, authHeader, toast]
  );
  useEffect(() => {
    load();
  }, [load]);

  const submit = async (event) => {
    event.preventDefault();
    try {
      if (editingId) await axios.put(`${API}/faq/${editingId}`, form, authHeader());
      else await axios.post(`${API}/faq`, form, authHeader());
      toast.success('Question saved');
      setForm(EMPTY);
      setEditingId(null);
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save'));
    }
  };
  const importDefaults = async () => {
    try {
      await axios.post(`${API}/faq/import-defaults`, {}, authHeader());
      toast.success('Default questions imported — you can edit them now');
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not import'));
    }
  };
  const remove = async (item) => {
    if (
      !(await confirm({ title: 'Delete this question?', message: item.question, danger: true, confirmLabel: 'Delete' }))
    )
      return;
    try {
      await axios.delete(`${API}/faq/${item._id}`, authHeader());
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not delete'));
    }
  };

  return (
    <div className="adminFaq">
      <section className="adminPanel">
        <h3>
          <HelpCircle /> {editingId ? 'Edit question' : 'Add a question'}
        </h3>
        <form className="campaignForm" onSubmit={submit}>
          <label className="field wide">
            Question
            <input
              required
              minLength={5}
              maxLength={240}
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
            />
          </label>
          <label className="field wide">
            Answer
            <textarea
              required
              minLength={5}
              maxLength={3000}
              value={form.answer}
              onChange={(e) => setForm({ ...form, answer: e.target.value })}
            />
          </label>
          <label className="field">
            Category
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Order
            <input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} />
          </label>
          <label className="switchRow wide">
            <input
              type="checkbox"
              checked={form.published}
              onChange={(e) => setForm({ ...form, published: e.target.checked })}
            />{' '}
            Published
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
            <button className="goldBtn">
              <Save size={16} /> {editingId ? 'Save changes' : 'Add question'}
            </button>
          </div>
        </form>
      </section>
      <section className="adminPanel">
        <h3>Questions on the FAQ page</h3>
        {items.length === 0 && defaults.length > 0 && (
          <div className="notice">
            The FAQ page currently shows {defaults.length} built-in questions.{' '}
            <button type="button" className="textLink" onClick={importDefaults}>
              <Plus size={14} /> Import them to edit
            </button>
          </div>
        )}
        <div className="faqAdminList">
          {(items.length ? items : defaults).map((item) => (
            <article key={item._id} className={item.published === false ? 'unpublished' : ''}>
              <div>
                <em className="catChip">{item.category}</em>
                <b>{item.question}</b>
                <p>{item.answer}</p>
              </div>
              {!item.isDefault && (
                <div className="campaignButtons">
                  <button
                    type="button"
                    className="outlineBtn darkOutline"
                    onClick={() => {
                      setEditingId(item._id);
                      setForm({
                        question: item.question,
                        answer: item.answer,
                        category: item.category,
                        order: item.order || 0,
                        published: item.published !== false
                      });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    <Pencil size={15} />
                  </button>
                  <button type="button" className="dangerIcon" onClick={() => remove(item)} aria-label="Delete">
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
