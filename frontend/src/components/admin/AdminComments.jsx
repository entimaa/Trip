import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { MessageCircle, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../UIProvider';
import { errorMessage } from '../../utils/assets';

/** Admin: latest tour comments with a delete button for moderation. */
export default function AdminComments() {
  const { API, authHeader } = useAuth();
  const { toast, confirm } = useUI();
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const load = useCallback(
    () =>
      axios
        .get(`${API}/comments/admin/latest`, authHeader())
        .then(({ data }) => setItems(data || []))
        .catch((e) => toast.error(errorMessage(e, 'Could not load comments'))),
    [API, authHeader, toast]
  );
  useEffect(() => {
    load();
  }, [load]);
  const remove = async (c) => {
    if (!(await confirm({ title: 'Delete this comment?', message: c.text, danger: true, confirmLabel: 'Delete' })))
      return;
    try {
      await axios.delete(`${API}/comments/${c.id}`, authHeader());
      toast.success('Comment deleted');
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not delete'));
    }
  };
  const q = query.toLowerCase();
  const list = items.filter((c) => !q || `${c.text} ${c.author?.name} ${c.tour?.title}`.toLowerCase().includes(q));
  return (
    <section className="adminPanel">
      <h3>
        <MessageCircle /> Tour comments
      </h3>
      <p className="muted">The latest 200 comments and replies. Deleting hides the text for everyone.</p>
      <input
        className="adminSearchInput"
        placeholder="Search comments, authors or tours…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="contactMessageList">
        {list.length ? (
          list.map((c) => (
            <article key={c.id} className="contactMessage">
              <div className="contactMessageHead">
                <div>
                  <b>
                    {c.author?.name} <small>({c.author?.role})</small> {c.isReply ? '· reply' : ''}
                  </b>
                  <small>
                    on{' '}
                    <Link to={`/tours/${c.tour?._id}#comments`} className="textLink">
                      {c.tour?.title || 'Deleted tour'}
                    </Link>{' '}
                    · {new Date(c.createdAt).toLocaleString()}
                  </small>
                </div>
                <button type="button" className="dangerIcon" onClick={() => remove(c)} aria-label="Delete comment">
                  <Trash2 size={16} />
                </button>
              </div>
              <p>{c.text}</p>
            </article>
          ))
        ) : (
          <p className="muted">No comments.</p>
        )}
      </div>
    </section>
  );
}
