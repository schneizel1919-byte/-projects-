import { useState, useEffect, useContext, useRef, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { PlayerContext } from '../context/PlayerContext';
import { SocketContext } from '../context/SocketContext';
import { formatUrl } from '../utils/formatUrl';
import { CAMERA_EASE, EXIT_EASE, DURATIONS } from '../motion/motionConfig';
import ColorModeToggle from '../components/ColorModeToggle';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import Spinner from '../components/Spinner';
import TTLTrackCard from '../components/TTLTrackCard';
import SyncedListeningBar from '../components/SyncedListeningBar';
import toast from 'react-hot-toast';
import './SocialPage.css';

// Parse @MM:SS or MM:SS timestamps inside chat bubbles into clickable jump chips
const TIMESTAMP_REGEX = /(@?\b\d{1,2}:\d{2}\b)/g;

function parseTimeToSeconds(token) {
  const clean = token.replace(/^@/, '');
  const [m, s] = clean.split(':').map(Number);
  if (!Number.isFinite(m) || !Number.isFinite(s) || s >= 60) return null;
  return m * 60 + s;
}

const TTL_PRESETS = [
  { minutes: 5, label: '5 DK' },
  { minutes: 15, label: '15 DK' },
  { minutes: 60, label: '1 SAAT' },
  { minutes: 360, label: '6 SAAT' },
  { minutes: 1440, label: '24 SAAT' },
  { minutes: 10080, label: '7 GÜN' },
];

const SocialPage = () => {
  const { friendId } = useParams();
  const { user, loading: authLoading } = useContext(AuthContext);
  const { currentTrack } = useContext(PlayerContext);
  const { socket, onlineUserIds } = useContext(SocketContext);
  const navigate = useNavigate();

  const [railTab, setRailTab] = useState('friends'); // 'friends' | 'requests' | 'discover'
  const [friends, setFriends] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const loadingOverview = Boolean(user) && !overviewLoaded;

  // User Discovery
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // Active Chat
  const [messages, setMessages] = useState([]);
  const [loadedChatId, setLoadedChatId] = useState(null);
  const loadingChat = Boolean(friendId) && loadedChatId !== friendId;
  const [messageText, setMessageText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const messagesEndRef = useRef(null);
  const displayedMessages = friendId && loadedChatId === friendId ? messages : [];

  // TTL Track Share Modal
  const [showShareModal, setShowShareModal] = useState(false);
  const [myTracks, setMyTracks] = useState([]);
  const [selectedTrackId, setSelectedTrackId] = useState('');
  const [selectedTtl, setSelectedTtl] = useState(60);
  const [shareNote, setShareNote] = useState('');
  const [sharingTrack, setSharingTrack] = useState(false);

  // Confirm Remove Friend
  const [confirmRemove, setConfirmRemove] = useState(false);

  // Real-time Typing, @MM:SS Jump Request & Synced Listening Session
  const [peerTyping, setPeerTyping] = useState(false);
  const typingTimerRef = useRef(null);
  const [trackJump, setTrackJump] = useState(null); // { messageId, time, nonce }
  const jumpCounterRef = useRef(0);
  const [listenSession, setListenSession] = useState(null);
  const [showListenModal, setShowListenModal] = useState(false);
  const [listenTrackId, setListenTrackId] = useState('');

  const activeFriend = friends.find((f) => String(f._id) === String(friendId)) || null;
  const isPeerOnline = Boolean(activeFriend && onlineUserIds.includes(String(activeFriend._id)));

  const fetchOverview = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await api.get('/api/social/friends');
      setFriends(data.friends || []);
      setIncoming(data.incoming || []);
      setOutgoing(data.outgoing || []);
    } catch {
      // handled by axios interceptor
    } finally {
      setOverviewLoaded(true);
    }
  }, [user]);

  const fetchUsers = useCallback(async (q = '') => {
    if (!user) return;
    setSearching(true);
    try {
      const { data } = await api.get(`/api/social/users/search?q=${encodeURIComponent(q)}`);
      setSearchResults(Array.isArray(data) ? data : []);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
    }
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api.get('/api/social/friends')
      .then(({ data }) => {
        if (!active) return;
        setFriends(data.friends || []);
        setIncoming(data.incoming || []);
        setOutgoing(data.outgoing || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setOverviewLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (railTab === 'discover' && user) {
      const timer = setTimeout(() => fetchUsers(searchQuery), 180);
      return () => clearTimeout(timer);
    }
  }, [railTab, searchQuery, user, fetchUsers]);

  // Load chat on friend switch + real-time Socket.io listeners (messages, typing, synced listening)
  useEffect(() => {
    if (!friendId || !user) return;
    let active = true;
    const loadChat = async () => {
      try {
        const { data } = await api.get(`/api/social/chat/${friendId}`);
        if (active) {
          setMessages(Array.isArray(data) ? data : []);
          setLoadedChatId(friendId);
        }
      } catch {
        if (active) {
          setMessages([]);
          setLoadedChatId(friendId);
        }
      }
    };
    loadChat();
    return () => {
      active = false;
    };
  }, [friendId, user]);

  useEffect(() => {
    if (!socket || !user) return;

    const myId = String(user._id);
    const activeConvKey = friendId ? [myId, String(friendId)].sort().join(':') : null;

    if (friendId) {
      socket.emit('listen:query', { friendId });
    }

    const onChatMessage = ({ message }) => {
      if (!message) return;
      if (activeConvKey && message.conversationKey === activeConvKey) {
        setMessages((prev) =>
          prev.some((m) => String(m._id) === String(message._id)) ? prev : [...prev, message]
        );
      }
      fetchOverview();
    };

    const onSocialRefresh = () => {
      fetchOverview();
    };

    const onTyping = ({ fromUserId, isTyping }) => {
      if (friendId && String(fromUserId) === String(friendId)) {
        setPeerTyping(Boolean(isTyping));
      }
    };

    const onListenState = ({ conversationKey, session }) => {
      if (activeConvKey && conversationKey === activeConvKey) {
        setListenSession(session || null);
      }
    };

    socket.on('chat:message', onChatMessage);
    socket.on('social:refresh', onSocialRefresh);
    socket.on('chat:typing', onTyping);
    socket.on('listen:state', onListenState);

    return () => {
      socket.off('chat:message', onChatMessage);
      socket.off('social:refresh', onSocialRefresh);
      socket.off('chat:typing', onTyping);
      socket.off('listen:state', onListenState);
    };
  }, [socket, user, friendId, fetchOverview]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [displayedMessages.length, friendId]);

  const handleSendRequest = async (recipientId) => {
    try {
      const { data } = await api.post('/api/social/friends/request', { recipientId });
      toast.success(data.message || 'İstek gönderildi.');
      await Promise.all([fetchOverview(true), fetchUsers(searchQuery)]);
    } catch {
      // handled by axios interceptor
    }
  };

  const handleAcceptRequest = async (requestId) => {
    try {
      await api.put(`/api/social/friends/request/${requestId}/accept`);
      toast.success('Arkadaşlık onaylandı.');
      await Promise.all([fetchOverview(true), fetchUsers(searchQuery)]);
    } catch {
      // handled
    }
  };

  const handleDeclineRequest = async (requestId) => {
    try {
      await api.put(`/api/social/friends/request/${requestId}/decline`);
      toast.success('İstek kaldırıldı.');
      await Promise.all([fetchOverview(true), fetchUsers(searchQuery)]);
    } catch {
      // handled
    }
  };

  const handleRemoveFriend = async () => {
    if (!activeFriend) return;
    try {
      await api.delete(`/api/social/friends/${activeFriend._id}`);
      toast.success('Arkadaşlıktan çıkarıldı.');
      navigate('/social');
      await fetchOverview(true);
    } catch {
      // handled
    }
  };

  const handleMessageInputChange = (val) => {
    setMessageText(val);
    if (!socket || !activeFriend) return;
    socket.emit('chat:typing', { toUserId: activeFriend._id, isTyping: val.trim().length > 0 });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socket.emit('chat:typing', { toUserId: activeFriend._id, isTyping: false });
    }, 1800);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!activeFriend || !messageText.trim() || sendingMsg) return;
    setSendingMsg(true);
    try {
      if (socket) socket.emit('chat:typing', { toUserId: activeFriend._id, isTyping: false });
      const { data } = await api.post(`/api/social/chat/${activeFriend._id}/message`, {
        text: messageText.trim(),
      });
      setMessages((prev) =>
        prev.some((m) => String(m._id) === String(data._id)) ? prev : [...prev, data]
      );
      setMessageText('');
      fetchOverview();
    } catch {
      // handled
    } finally {
      setSendingMsg(false);
    }
  };

  const handleOpenListenModal = async () => {
    setShowListenModal(true);
    try {
      const { data } = await api.get('/api/users/me/tracks');
      const list = Array.isArray(data) ? data : [];
      setMyTracks(list);
      if (list.length > 0 && !listenTrackId) {
        setListenTrackId(list[0]._id);
      }
    } catch {
      setMyTracks([]);
    }
  };

  const handleStartListeningSession = (e) => {
    e.preventDefault();
    if (!socket || !activeFriend) {
      toast.error('Canlı bağlantı kurulmadı.');
      return;
    }
    const chosen = myTracks.find((t) => String(t._id) === String(listenTrackId));
    if (!chosen || !chosen.audioUrl) {
      toast.error('Lütfen geçerli bir parça seçin.');
      return;
    }
    socket.emit('listen:start', {
      friendId: activeFriend._id,
      track: {
        _id: chosen._id,
        title: chosen.title,
        artistName: user?.name || 'SANATÇI',
        coverImageUrl: chosen.coverImageUrl || '',
        audioUrl: chosen.audioUrl,
      },
    });
    setShowListenModal(false);
    toast.success(`${activeFriend.name} ile senkron dinleme odası başlatıldı.`);
  };

  const handleJumpTimestamp = (seconds) => {
    // Jump the most recent active (unexpired) TTLTrackCard in this conversation
    const targetMsg = [...displayedMessages]
      .reverse()
      .find((m) => m.type === 'track_share' && m.sharedTrack && !m.sharedTrack.isExpired);
    if (!targetMsg) {
      toast.error('Sohbette aktif bir süreli parça bulunamadı.');
      return;
    }
    jumpCounterRef.current += 1;
    setTrackJump({ messageId: targetMsg._id, time: seconds, nonce: jumpCounterRef.current });
  };

  const renderMessageText = (text) => {
    const parts = String(text).split(TIMESTAMP_REGEX);
    return parts.map((part, idx) => {
      if (/^@?\d{1,2}:\d{2}$/.test(part)) {
        const secs = parseTimeToSeconds(part);
        if (secs !== null) {
          return (
            <button
              key={idx}
              type="button"
              className="social-timestamp-chip"
              onClick={() => handleJumpTimestamp(secs)}
              title={`${part.replace(/^@/, '')} saniyesine atla`}
            >
              {part.replace(/^@/, '')} ▸
            </button>
          );
        }
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const handleOpenShareModal = async () => {
    setShowShareModal(true);
    setShareNote('');
    setSelectedTtl(60);
    try {
      const { data } = await api.get('/api/users/me/tracks');
      const list = Array.isArray(data) ? data : [];
      setMyTracks(list);
      if (list.length > 0 && !selectedTrackId) {
        setSelectedTrackId(list[0]._id);
      }
    } catch {
      setMyTracks([]);
    }
  };

  const handleShareTrack = async (e) => {
    e.preventDefault();
    if (!activeFriend || !selectedTrackId) {
      toast.error('Lütfen paylaşılacak bir parça seçin.');
      return;
    }
    setSharingTrack(true);
    try {
      const { data } = await api.post(`/api/social/chat/${activeFriend._id}/share-track`, {
        trackId: selectedTrackId,
        ttlMinutes: selectedTtl,
        text: shareNote.trim(),
      });
      setMessages((prev) =>
        prev.some((m) => String(m._id) === String(data._id)) ? prev : [...prev, data]
      );
      setShowShareModal(false);
      toast.success('Süreli parça paylaşımı gönderildi.');
      fetchOverview();
    } catch {
      // handled
    } finally {
      setSharingTrack(false);
    }
  };

  if (authLoading || loadingOverview) {
    return (
      <div className="social-fullscreen-container" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Spinner size={28} />
      </div>
    );
  }

  return (
    <div className={`social-fullscreen-container ${currentTrack ? 'has-mini-player' : ''}`}>
      <div className="studio-grain-overlay" />

      <header className="social-top-bar">
        <div className="social-top-left">
          <Link to="/" className="social-brand-logo">[PROJECTS]</Link>
          <span className="social-top-crumb">AĞ // SOHBET & SÜRELİ PAYLAŞIM</span>
        </div>
        <div className="social-top-right">
          {user && (
            <Link to={`/profile/${user._id}`} className="social-self-badge" title="Aktif Oturum Hesabın">
              <span className="social-self-dot" />
              <span>OTURUM: {user.name}</span>
            </Link>
          )}
          <ColorModeToggle />
          <Link to="/" className="social-back-link">
            <span>←</span>
            <span>ARŞİV</span>
          </Link>
        </div>
      </header>

      <main className="social-stage">
        {/* LEFT RAIL */}
        <aside className="social-rail">
          <div className="social-rail-tabs">
            <button
              type="button"
              className={`social-rail-tab ${railTab === 'friends' ? 'is-active' : ''}`}
              onClick={() => setRailTab('friends')}
            >
              <span>ARKADAŞ</span>
              <span>({friends.length})</span>
            </button>
            <button
              type="button"
              className={`social-rail-tab ${railTab === 'requests' ? 'is-active' : ''}`}
              onClick={() => setRailTab('requests')}
            >
              <span>İSTEK</span>
              {incoming.length > 0 && <span className="social-tab-pill">{incoming.length}</span>}
            </button>
            <button
              type="button"
              className={`social-rail-tab ${railTab === 'discover' ? 'is-active' : ''}`}
              onClick={() => setRailTab('discover')}
            >
              <span>EKLE</span>
            </button>
          </div>

          <div className="social-rail-body">
            <AnimatePresence mode="wait" initial={false}>
              {railTab === 'friends' && (
                <motion.div
                  key="tab-friends"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0, transition: { duration: DURATIONS.tabIn, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, x: 10, transition: { duration: DURATIONS.tabOut, ease: EXIT_EASE } }}
                >
                  {friends.length === 0 ? (
                    <div className="social-rail-empty">
                      HENÜZ ARKADAŞIN YOK. &quot;EKLE&quot; SEKMESİNDEN SANATÇI ARAYIP İSTEK GÖNDEREBİLİRSİN.
                    </div>
                  ) : (
                    friends.map((f) => {
                      const isSelected = String(f._id) === String(friendId);
                      const isOnline = onlineUserIds.includes(String(f._id));
                      return (
                        <button
                          key={f._id}
                          type="button"
                          className={`social-friend-row ${isSelected ? 'is-active' : ''}`}
                          onClick={() => {
                            setPeerTyping(false);
                            setListenSession(null);
                            navigate(`/social/${f._id}`);
                          }}
                        >
                          <div className="social-avatar-wrap">
                            {f.profilePicture ? (
                              <img src={formatUrl(f.profilePicture)} alt="" className="social-avatar" />
                            ) : (
                              <div className="social-avatar">{f.name?.charAt(0) || 'U'}</div>
                            )}
                            {isOnline && <span className="social-online-dot" title="Çevrimiçi" />}
                          </div>
                          <div className="social-friend-info">
                            <div className="social-friend-name-row">
                              <span className="social-friend-name">{f.name}</span>
                              {f.unreadCount > 0 && (
                                <span className="social-unread-badge">{f.unreadCount}</span>
                              )}
                            </div>
                            <span className="social-friend-preview">
                              {f.lastMessage
                                ? f.lastMessage.type === 'track_share'
                                  ? `♪ ${f.lastMessage.trackTitle || 'SÜRELİ PARÇA'}`
                                  : f.lastMessage.text
                                : f.location || 'SOHBET BAŞLAT'}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </motion.div>
              )}

              {railTab === 'requests' && (
                <motion.div
                  key="tab-requests"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0, transition: { duration: DURATIONS.tabIn, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, x: -10, transition: { duration: DURATIONS.tabOut, ease: EXIT_EASE } }}
                >
                  <div className="social-section-label">GELEN İSTEKLER ({incoming.length})</div>
                  {incoming.length === 0 ? (
                    <div className="social-rail-empty">BEKLEYEN GELEN İSTEK YOK.</div>
                  ) : (
                    incoming.map((req) => (
                      <div key={req.requestId} className="social-user-card">
                        <div className="social-user-card-left">
                          {req.user.profilePicture ? (
                            <img src={formatUrl(req.user.profilePicture)} alt="" className="social-avatar" />
                          ) : (
                            <div className="social-avatar">{req.user.name?.charAt(0) || 'U'}</div>
                          )}
                          <div className="social-friend-info">
                            <Link to={`/profile/${req.user._id}`} className="social-friend-name">
                              {req.user.name}
                            </Link>
                            <span className="social-friend-preview">{req.user.email}</span>
                          </div>
                        </div>
                        <div className="social-user-card-actions">
                          <button
                            type="button"
                            className="social-mini-btn is-primary"
                            onClick={() => handleAcceptRequest(req.requestId)}
                          >
                            KABUL
                          </button>
                          <button
                            type="button"
                            className="social-mini-btn is-danger"
                            onClick={() => handleDeclineRequest(req.requestId)}
                          >
                            SİL
                          </button>
                        </div>
                      </div>
                    ))
                  )}

                  <div className="social-section-label">GÖNDERİLEN İSTEKLER ({outgoing.length})</div>
                  {outgoing.length === 0 ? (
                    <div className="social-rail-empty">GÖNDERİLMİŞ BEKLEYEN İSTEK YOK.</div>
                  ) : (
                    outgoing.map((req) => (
                      <div key={req.requestId} className="social-user-card">
                        <div className="social-user-card-left">
                          {req.user.profilePicture ? (
                            <img src={formatUrl(req.user.profilePicture)} alt="" className="social-avatar" />
                          ) : (
                            <div className="social-avatar">{req.user.name?.charAt(0) || 'U'}</div>
                          )}
                          <div className="social-friend-info">
                            <span className="social-friend-name">{req.user.name}</span>
                            <span className="social-friend-preview">ONAY BEKLENİYOR</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="social-mini-btn"
                          onClick={() => handleDeclineRequest(req.requestId)}
                        >
                          İPTAL
                        </button>
                      </div>
                    ))
                  )}
                </motion.div>
              )}

              {railTab === 'discover' && (
                <motion.div
                  key="tab-discover"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0, transition: { duration: DURATIONS.tabIn, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, x: -10, transition: { duration: DURATIONS.tabOut, ease: EXIT_EASE } }}
                >
                  <div className="social-search-box">
                    <input
                      type="text"
                      className="social-search-input"
                      placeholder="SANATÇI VEYA E-POSTA ARA..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  {searching ? (
                    <div style={{ padding: '28px' }}>
                      <Spinner size={20} />
                    </div>
                  ) : searchResults.length === 0 ? (
                    <div className="social-rail-empty">EŞLEŞEN SANATÇI BULUNAMADI.</div>
                  ) : (
                    searchResults.map((u) => (
                      <div key={u._id} className="social-user-card">
                        <div className="social-user-card-left">
                          {u.profilePicture ? (
                            <img src={formatUrl(u.profilePicture)} alt="" className="social-avatar" />
                          ) : (
                            <div className="social-avatar">{u.name?.charAt(0) || 'U'}</div>
                          )}
                          <div className="social-friend-info">
                            <Link to={`/profile/${u._id}`} className="social-friend-name">
                              {u.name}
                            </Link>
                            <span className="social-friend-preview">{u.location || u.email}</span>
                          </div>
                        </div>
                        <div className="social-user-card-actions">
                          {u.relation === 'accepted' ? (
                            <button
                              type="button"
                              className="social-mini-btn"
                              onClick={() => {
                                setRailTab('friends');
                                navigate(`/social/${u._id}`);
                              }}
                            >
                              SOHBET
                            </button>
                          ) : u.relation === 'pending_sent' ? (
                            <button
                              type="button"
                              className="social-mini-btn"
                              onClick={() => handleDeclineRequest(u.requestId)}
                            >
                              BEKLİYOR
                            </button>
                          ) : u.relation === 'pending_received' ? (
                            <button
                              type="button"
                              className="social-mini-btn is-primary"
                              onClick={() => handleAcceptRequest(u.requestId)}
                            >
                              KABUL ET
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="social-mini-btn is-primary"
                              onClick={() => handleSendRequest(u._id)}
                            >
                              + EKLE
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </aside>

        {/* RIGHT CHAT STAGE */}
        <section className="social-chat-stage">
          <AnimatePresence mode="wait" initial={false}>
            {!activeFriend ? (
              <motion.div
                key="chat-empty"
                className="social-chat-empty-state"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: 0.16, ease: CAMERA_EASE } }}
                exit={{ opacity: 0, transition: { duration: 0.1, ease: EXIT_EASE } }}
              >
                <span className="social-chat-empty-kicker">ENCRYPTED ARCHIVE COMMS</span>
                <h1 className="social-chat-empty-title">BİR SOHBET SEÇ VEYA ARKADAŞ EKLE.</h1>
                <p className="social-chat-empty-sub">
                  Arkadaşlarınla doğrudan mesajlaşabilir, yayınlanmamış demolarını belirlediğin süre boyunca
                  indirmeye kapalı olarak dinletebilirsin.
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setRailTab('discover')}
                >
                  SANATÇI ARA & EKLE
                </button>
              </motion.div>
            ) : (
              <motion.div
                key={`chat-${activeFriend._id}`}
                style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0, transition: { duration: 0.16, ease: CAMERA_EASE } }}
                exit={{ opacity: 0, x: -8, transition: { duration: 0.1, ease: EXIT_EASE } }}
              >
              <div className="social-chat-header">
                <div className="social-chat-peer">
                  {activeFriend.profilePicture ? (
                    <img src={formatUrl(activeFriend.profilePicture)} alt="" className="social-avatar" />
                  ) : (
                    <div className="social-avatar">{activeFriend.name?.charAt(0) || 'U'}</div>
                  )}
                  <div>
                    <Link to={`/profile/${activeFriend._id}`} className="social-chat-peer-name">
                      {activeFriend.name}
                    </Link>
                    <div className="social-chat-peer-sub">
                      {peerTyping ? (
                        <span className="social-typing-label">YAZIYOR...</span>
                      ) : isPeerOnline ? (
                        <span className="social-online-label">● ÇEVRİMİÇİ // CANLI HAT</span>
                      ) : (
                        activeFriend.location || 'ARKADAŞ // DOĞRUDAN HAT'
                      )}
                    </div>
                  </div>
                </div>

                <div className="social-chat-header-actions">
                  <button
                    type="button"
                    className={`social-mini-btn ${listenSession ? 'is-primary' : ''}`}
                    onClick={handleOpenListenModal}
                    title="Arkadaşınla aynı şarkıyı canlı senkron dinle"
                  >
                    {listenSession ? '● ODADA' : 'BİRLİKTE DİNLE'}
                  </button>
                  <Link to={`/profile/${activeFriend._id}`} className="social-mini-btn" style={{ display: 'inline-flex', alignItems: 'center' }}>
                    PROFİL
                  </Link>
                  <button
                    type="button"
                    className="social-mini-btn is-danger"
                    onClick={() => setConfirmRemove(true)}
                  >
                    ÇIKAR
                  </button>
                </div>
              </div>

              {/* Synchronized Listening Session Bar ("BİRLİKTE DİNLE") */}
              {listenSession && (
                <SyncedListeningBar
                  session={listenSession}
                  friendName={activeFriend.name}
                  onSync={(payload) => socket?.emit('listen:sync', { friendId: activeFriend._id, ...payload })}
                  onEnd={() => socket?.emit('listen:end', { friendId: activeFriend._id })}
                />
              )}

              <div className="social-messages-feed">
                {loadingChat ? (
                  <div style={{ margin: 'auto' }}>
                    <Spinner size={24} />
                  </div>
                ) : displayedMessages.length === 0 ? (
                  <div className="social-rail-empty" style={{ margin: 'auto', textAlign: 'center' }}>
                    HENÜZ MESAJ YOK. İLK MESAJI GÖNDER VEYA SÜRELİ BİR PARÇA PAYLAŞ.
                  </div>
                ) : (
                  displayedMessages.map((msg) => {
                    const isMine = String(msg.sender?._id || msg.sender) === String(user?._id);
                    const timeStr = new Date(msg.createdAt).toLocaleTimeString('tr-TR', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    });

                    return (
                      <motion.div
                        key={msg._id}
                        className={`social-msg-row ${isMine ? 'is-mine' : 'is-theirs'}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0, transition: { duration: 0.14, ease: CAMERA_EASE } }}
                      >
                        {msg.type === 'track_share' && msg.sharedTrack && (
                          <TTLTrackCard
                            sharedTrack={msg.sharedTrack}
                            isMine={isMine}
                            jumpRequest={trackJump?.messageId === msg._id ? trackJump : null}
                          />
                        )}
                        {msg.text && <div className="social-msg-bubble">{renderMessageText(msg.text)}</div>}
                        <span className="social-msg-time">{timeStr}</span>
                      </motion.div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <form onSubmit={handleSendMessage} className="social-composer">
                <button
                  type="button"
                  className="social-share-track-btn"
                  onClick={handleOpenShareModal}
                  title="TTL süreli, indirmeye kapalı müzik paylaş"
                >
                  + PARÇA PAYLAŞ (TTL)
                </button>
                <input
                  type="text"
                  className="social-msg-input"
                  placeholder="Mesaj yaz... (örn: @01:14 drop çok iyi)"
                  value={messageText}
                  onChange={(e) => handleMessageInputChange(e.target.value)}
                  maxLength={1000}
                />
                <button
                  type="submit"
                  className="social-send-btn"
                  disabled={sendingMsg || !messageText.trim()}
                >
                  GÖNDER
                </button>
              </form>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </main>

      {/* TTL Track Share Modal */}
      <Modal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title="SÜRELİ PARÇA PAYLAŞ (İNDİRME KAPALI)"
        maxWidth="520px"
      >
        <form onSubmit={handleShareTrack}>
          <p style={{ color: 'var(--text-muted)', fontSize: '12.5px', lineHeight: 1.6, marginBottom: '20px' }}>
            Seçtiğin parça yalnızca <strong>{activeFriend?.name}</strong> için belirlediğin süre boyunca
            sunucu üzerinden akışla (stream-only) dinlenebilir; indirme kapalıdır ve süre bitince erişim otomatik kapanır.
          </p>

          <label className="vault-modal-label"><span>ARŞİVİNDEN PARÇA SEÇ</span></label>
          {myTracks.length === 0 ? (
            <div style={{ padding: '14px', border: '1px solid var(--gray-border)', fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--text-dim)', marginBottom: '18px' }}>
              PAYLAŞABİLECEĞİN KAYITLI PARÇA YOK. ÖNCE ARŞİVİNE PARÇA YÜKLE.
            </div>
          ) : (
            <select
              className="input-field"
              value={selectedTrackId}
              onChange={(e) => setSelectedTrackId(e.target.value)}
              required
            >
              {myTracks.map((tr) => (
                <option key={tr._id} value={tr._id}>
                  {tr.title} — {tr.projectTitle}
                </option>
              ))}
            </select>
          )}

          <label className="vault-modal-label"><span>ERİŞİM SÜRESİ (TTL)</span></label>
          <div className="ttl-options-grid">
            {TTL_PRESETS.map((opt) => (
              <button
                key={opt.minutes}
                type="button"
                className={`ttl-option-chip ${selectedTtl === opt.minutes ? 'is-selected' : ''}`}
                onClick={() => setSelectedTtl(opt.minutes)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="vault-modal-label"><span>NOT (OPSİYONEL)</span></label>
          <input
            className="vault-modal-input"
            type="text"
            placeholder="Örn: Yeni mix demosu, sadece kulaklıkla dinle..."
            value={shareNote}
            onChange={(e) => setShareNote(e.target.value)}
            maxLength={300}
          />

          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%' }}
            disabled={sharingTrack || myTracks.length === 0 || !selectedTrackId}
          >
            {sharingTrack ? 'GÖNDERİLİYOR...' : 'SÜRELİ PAYLAŞIMI GÖNDER'}
          </button>
        </form>
      </Modal>

      {/* Synced Listening Session Modal ("BİRLİKTE DİNLE") */}
      <Modal
        isOpen={showListenModal}
        onClose={() => setShowListenModal(false)}
        title="SENKRON DİNLEME ODASI BAŞLAT"
        maxWidth="480px"
      >
        <form onSubmit={handleStartListeningSession}>
          <p style={{ color: 'var(--text-muted)', fontSize: '12.5px', lineHeight: 1.6, marginBottom: '20px' }}>
            Seçtiğin parça hem sende hem <strong>{activeFriend?.name}</strong> ekranında aynı saniyede
            senkron çalar. Biriniz duraklattığında veya waveform üzerinden sardığında diğeri de anında senkronlanır.
          </p>
          <label className="vault-modal-label"><span>PARÇA SEÇ</span></label>
          {myTracks.length === 0 ? (
            <div style={{ padding: '14px', border: '1px solid var(--gray-border)', fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--text-dim)', marginBottom: '18px' }}>
              ARŞİVİNDE KAYITLI PARÇA YOK.
            </div>
          ) : (
            <select
              className="input-field"
              value={listenTrackId}
              onChange={(e) => setListenTrackId(e.target.value)}
              required
            >
              {myTracks.map((tr) => (
                <option key={tr._id} value={tr._id}>
                  {tr.title} — {tr.projectTitle}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%' }}
            disabled={myTracks.length === 0 || !listenTrackId}
          >
            CANLI ODAYI BAŞLAT
          </button>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmRemove}
        title="ARKADAŞLIKTAN ÇIKAR"
        message={`${activeFriend?.name || 'Bu kullanıcı'} arkadaş listenden çıkarılsın mı?`}
        confirmLabel="ÇIKAR"
        onConfirm={handleRemoveFriend}
        onClose={() => setConfirmRemove(false)}
      />
    </div>
  );
};

export default SocialPage;
