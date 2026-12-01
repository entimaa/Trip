import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Bell, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function timeAgo(value) {
  const seconds = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** Bell icon with unread counter and a dropdown list. Polls every 30 seconds. */
export default function NotificationBell() {
  const { API, authHeader, token } = useAuth();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await axios.get(`${API}/notifications`, authHeader());
      setItems(Array.isArray(data) ? data : []);
    } catch {
      /* keep the previous list */
    }
  }, [API, authHeader, token]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const close = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const unread = items.filter((item) => !item.read).length;

  const openItem = async (item) => {
    setOpen(false);
    if (!item.read) {
      setItems((list) => list.map((x) => (x._id === item._id ? { ...x, read: true } : x)));
      axios.put(`${API}/notifications/${item._id}/read`, {}, authHeader()).catch(() => {});
    }
    if (item.link) navigate(item.link);
  };

  const readAll = async () => {
    setItems((list) => list.map((x) => ({ ...x, read: true })));
    axios.put(`${API}/notifications/read-all`, {}, authHeader()).catch(() => {});
  };

  return (
    <div className="bellWrap" ref={ref}>
      <button
        type="button"
        className="bellBtn"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
      >
        <Bell size={19} />
        {unread > 0 && <span className="bellCount">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="bellMenu" role="menu">
          <div className="bellHead">
            <b>Notifications</b>
            {unread > 0 && (
              <button type="button" onClick={readAll}>
                <CheckCheck size={15} /> Mark all read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="bellEmpty">You are all caught up.</p>
          ) : (
            <ul>
              {items.slice(0, 20).map((item) => (
                <li key={item._id}>
                  <button type="button" className={item.read ? '' : 'unread'} onClick={() => openItem(item)}>
                    <b>{item.title}</b>
                    <span>{item.message}</span>
                    <small>{timeAgo(item.createdAt)}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
