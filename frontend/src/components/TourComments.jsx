import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { BadgeCheck, CornerDownRight, MessageCircle, Pencil, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useUI } from './UIProvider';
import { errorMessage, imageOrFallback } from '../utils/assets';

function timeAgo(value) {
  const s = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} d ago`;
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function Avatar({ author }) {
  const initials = (author.name || '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return author.image ? (
    <img className="commentAvatar" src={imageOrFallback(author.image)} alt="" />
  ) : (
    <span className="commentAvatar initials">{initials}</span>
  );
}

function RoleBadge({ comment }) {
  if (comment.isTourGuide)
    return (
      <em className="roleBadge guide">
        <BadgeCheck size={12} /> Tour guide
      </em>
    );
  if (comment.author.role === 'admin')
    return (
      <em className="roleBadge admin">
        <ShieldCheck size={12} /> TripStep team
      </em>
    );
  return null;
}

function Composer({ placeholder, onSend, autoFocus, initial = '', submitLabel = 'Send', onCancel }) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (text.trim().length < 2) return;
    setBusy(true);
    const ok = await onSend(text.trim());
    setBusy(false);
    if (ok) setText('');
  };
  return (
    <form className="commentComposer" onSubmit={submit}>
      <textarea
        rows={2}
        maxLength={1000}
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e);
        }}
      />
      <div className="composerActions">
        <small>{text.length}/1000</small>
        {onCancel && (
          <button type="button" className="textLink" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button className="goldBtn small" disabled={busy || text.trim().length < 2}>
          <Send size={15} /> {busy ? 'Sending…' : submitLabel}
        </button>
      </div>
    </form>
  );
}

function CommentItem({ comment, me, onReply, onEdit, onDelete, isReply }) {
  const [editing, setEditing] = useState(false);
  const mine = me && comment.author.id === me.id;
  const canDelete = mine || me?.role === 'admin';
  if (comment.isDeleted)
    return (
      <div className="commentItem deleted">
        <p>This comment was deleted.</p>
      </div>
    );
  return (
    <div className={`commentItem ${isReply ? 'reply' : ''} ${comment.isTourGuide ? 'fromGuide' : ''}`}>
      <Avatar author={comment.author} />
      <div className="commentBody">
        <div className="commentHead">
          <b>{comment.author.name}</b>
          <RoleBadge comment={comment} />
          <small>
            {timeAgo(comment.createdAt)}
            {comment.editedAt ? ' · edited' : ''}
          </small>
        </div>
        {editing ? (
          <Composer
            initial={comment.text}
            submitLabel="Save"
            autoFocus
            onCancel={() => setEditing(false)}
            onSend={async (text) => {
              const ok = await onEdit(comment, text);
              if (ok) setEditing(false);
              return ok;
            }}
          />
        ) : (
          <p>{comment.text}</p>
        )}
        {!editing && (
          <div className="commentActions">
            {me && !isReply && (
              <button type="button" onClick={() => onReply(comment)}>
                <CornerDownRight size={14} /> Reply
              </button>
            )}
            {mine && (
              <button type="button" onClick={() => setEditing(true)}>
                <Pencil size={14} /> Edit
              </button>
            )}
            {canDelete && (
              <button type="button" className="danger" onClick={() => onDelete(comment)}>
                <Trash2 size={14} /> Delete
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Comments and conversation threads under a tour. Anyone can read; signed-in users can write. */
export default function TourComments({ tourId }) {
  const { user, API, authHeader } = useAuth();
  const { toast, confirm } = useUI();
  const [data, setData] = useState({ count: 0, threads: [] });
  const [replyTo, setReplyTo] = useState(null);
  const [loading, setLoading] = useState(true);
  const me = user ? { id: String(user.id || user._id), role: user.role } : null;

  const load = useCallback(
    () =>
      axios
        .get(`${API}/comments/tour/${tourId}`)
        .then(({ data: d }) => setData(d))
        .catch(() => {})
        .finally(() => setLoading(false)),
    [API, tourId]
  );
  useEffect(() => {
    load();
    const t = window.setInterval(load, 20000);
    return () => window.clearInterval(t);
  }, [load]);

  const send = async (text, parentId) => {
    try {
      await axios.post(`${API}/comments`, { tourId, text, parentId }, authHeader());
      setReplyTo(null);
      await load();
      return true;
    } catch (error) {
      toast.error(errorMessage(error, 'Could not send your comment'));
      return false;
    }
  };
  const edit = async (comment, text) => {
    try {
      await axios.put(`${API}/comments/${comment.id}`, { text }, authHeader());
      await load();
      return true;
    } catch (error) {
      toast.error(errorMessage(error, 'Could not edit the comment'));
      return false;
    }
  };
  const remove = async (comment) => {
    const ok = await confirm({
      title: 'Delete this comment?',
      message: 'It will be removed for everyone.',
      danger: true,
      confirmLabel: 'Delete'
    });
    if (!ok) return;
    try {
      await axios.delete(`${API}/comments/${comment.id}`, authHeader());
      toast.success('Comment deleted');
      load();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not delete the comment'));
    }
  };

  return (
    <section className="detailSection commentsSection" id="comments">
      <div className="sectionHeadingRow">
        <div>
          <span className="eyebrow dark">Questions & comments</span>
          <h2>Ask the guide or other travelers</h2>
        </div>
        <b className="ratingSummary">
          <MessageCircle /> {data.count}
        </b>
      </div>
      {user ? (
        <Composer
          placeholder="Ask about the meeting point, the pace, what to bring…  (Ctrl+Enter to send)"
          onSend={(text) => send(text)}
        />
      ) : (
        <p className="commentLogin">
          <Link to="/login" className="textLink">
            Log in
          </Link>{' '}
          to ask a question or join a conversation.
        </p>
      )}
      {loading ? (
        <div className="skeleton line" />
      ) : data.threads.length === 0 ? (
        <p className="mutedText">No questions yet. Be the first to ask!</p>
      ) : (
        <div className="commentThreads">
          {data.threads.map((thread) => (
            <article key={thread.id} className="commentThread">
              <CommentItem comment={thread} me={me} onReply={setReplyTo} onEdit={edit} onDelete={remove} />
              {(thread.replies.length > 0 || replyTo?.id === thread.id) && (
                <div className="commentReplies">
                  {thread.replies.map((reply) => (
                    <CommentItem
                      key={reply.id}
                      comment={reply}
                      me={me}
                      isReply
                      onReply={setReplyTo}
                      onEdit={edit}
                      onDelete={remove}
                    />
                  ))}
                  {replyTo?.id === thread.id && (
                    <Composer
                      autoFocus
                      placeholder={`Reply to ${thread.author.name}…`}
                      submitLabel="Reply"
                      onCancel={() => setReplyTo(null)}
                      onSend={(text) => send(text, thread.id)}
                    />
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
