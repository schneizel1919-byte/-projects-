const fs = require('fs');
const path = require('path');
const User = require('../models/User');
const Track = require('../models/Track');
const FriendRequest = require('../models/FriendRequest');
const Message = require('../models/Message');
const { UPLOADS_DIR } = require('../utils/fileCleanup');
const {
  buildHmacShareToken,
  verifyHmacShareToken,
} = require('../utils/hmacShareToken');
const { emitToUser } = require('../socket/socketServer');

const MIME_MAP = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
};

const TTL_LABEL_MAP = {
  5: '5 DK',
  15: '15 DK',
  60: '1 SAAT',
  360: '6 SAAT',
  1440: '24 SAAT',
  10080: '7 GÜN',
};

function makeConversationKey(idA, idB) {
  return [String(idA), String(idB)].sort().join(':');
}

function formatTtlLabel(minutes) {
  if (TTL_LABEL_MAP[minutes]) return TTL_LABEL_MAP[minutes];
  if (minutes < 60) return `${minutes} DK`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} SAAT`;
  return `${Math.round(minutes / 1440)} GÜN`;
}

// Structured JSON security event log (ELK-compatible per BLG403 Spec 3.3.2 & 5.3)
function logSecurityEvent(reason, req, extra = {}) {
  console.warn(
    JSON.stringify({
      level: 'WARN',
      event: 'HMAC_SHARE_ACCESS_DENIED',
      reason,
      userId: req.user?._id ? String(req.user._id) : null,
      method: req.method,
      path: req.originalUrl,
      ip: req.ip,
      timestamp: new Date().toISOString(),
      ...extra,
    })
  );
}

// Never expose raw audioUrl, tokenHash, or nonce to clients;
// Deterministically re-derive signed HMAC-SHA256 token only while active (unexpired).
function sanitizeMessage(msgDoc) {
  const obj = msgDoc.toObject ? msgDoc.toObject() : { ...msgDoc };
  if (obj.sharedTrack) {
    const expiresAt = obj.sharedTrack.expiresAt ? new Date(obj.sharedTrack.expiresAt) : null;
    const isExpired = !expiresAt || Date.now() > expiresAt.getTime();
    let streamToken = null;
    if (!isExpired && obj.sharedTrack.tokenHash && obj.sharedTrack.nonce && obj.sharedTrack.trackId) {
      const senderId = obj.sender?._id || obj.sender;
      const recipientId = obj.recipient?._id || obj.recipient;
      const derived = buildHmacShareToken({
        trackId: obj.sharedTrack.trackId,
        senderId,
        recipientId,
        expiresAt,
        nonce: obj.sharedTrack.nonce,
      });
      if (derived.tokenHash === obj.sharedTrack.tokenHash) {
        streamToken = derived.shareToken;
      }
    }
    obj.sharedTrack = {
      trackId: obj.sharedTrack.trackId,
      title: obj.sharedTrack.title,
      artistName: obj.sharedTrack.artistName,
      coverImageUrl: obj.sharedTrack.coverImageUrl,
      projectTitle: obj.sharedTrack.projectTitle,
      streamToken,
      expiresAt: obj.sharedTrack.expiresAt,
      ttlLabel: obj.sharedTrack.ttlLabel,
      playCount: obj.sharedTrack.playCount || 0,
      isExpired,
      signedAlgorithm: 'HMAC-SHA256',
    };
  }
  return obj;
}

async function areFriends(userIdA, userIdB) {
  const rel = await FriendRequest.findOne({
    status: 'accepted',
    $or: [
      { requester: userIdA, recipient: userIdB },
      { requester: userIdB, recipient: userIdA },
    ],
  });
  return Boolean(rel);
}

// @desc    Sanatçı / kullanıcı ara (arkadaş eklemek için)
// @route   GET /api/social/users/search?q=
// @access  Private
const searchUsers = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const filter = { _id: { $ne: req.user._id } };
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
      ];
    }

    const users = await User.find(filter)
      .select('name email profilePicture location studioTheme')
      .limit(20)
      .lean();

    const userIds = users.map((u) => u._id);
    const relations = await FriendRequest.find({
      $or: [
        { requester: req.user._id, recipient: { $in: userIds } },
        { requester: { $in: userIds }, recipient: req.user._id },
      ],
    }).lean();

    const results = users.map((u) => {
      const rel = relations.find(
        (r) => String(r.requester) === String(u._id) || String(r.recipient) === String(u._id)
      );
      let relation = 'none';
      let requestId = null;
      if (rel) {
        requestId = rel._id;
        if (rel.status === 'accepted') relation = 'accepted';
        else if (rel.status === 'pending') {
          relation =
            String(rel.requester) === String(req.user._id) ? 'pending_sent' : 'pending_received';
        }
      }
      return { ...u, relation, requestId };
    });

    res.json(results);
  } catch (error) {
    next(error);
  }
};

// @desc    Arkadaş listesi, gelen/giden istekler, okunmamış sayıları
// @route   GET /api/social/friends
// @access  Private
const getFriendsOverview = async (req, res, next) => {
  try {
    const myId = req.user._id;
    const allRels = await FriendRequest.find({
      status: { $in: ['pending', 'accepted'] },
      $or: [{ requester: myId }, { recipient: myId }],
    })
      .populate('requester', 'name email profilePicture location studioTheme')
      .populate('recipient', 'name email profilePicture location studioTheme')
      .sort({ updatedAt: -1 });

    const friends = [];
    const incoming = [];
    const outgoing = [];

    for (const rel of allRels) {
      if (!rel.requester || !rel.recipient) continue;
      const isRequester = String(rel.requester._id) === String(myId);
      const other = isRequester ? rel.recipient : rel.requester;

      if (rel.status === 'accepted') {
        const convKey = makeConversationKey(myId, other._id);
        const [unreadCount, lastMsg] = await Promise.all([
          Message.countDocuments({
            conversationKey: convKey,
            recipient: myId,
            readAt: null,
          }),
          Message.findOne({ conversationKey: convKey }).sort({ createdAt: -1 }).lean(),
        ]);

        friends.push({
          _id: other._id,
          name: other.name,
          email: other.email,
          profilePicture: other.profilePicture,
          location: other.location,
          studioTheme: other.studioTheme,
          friendshipId: rel._id,
          unreadCount,
          lastMessage: lastMsg
            ? {
                type: lastMsg.type,
                text: lastMsg.text,
                trackTitle: lastMsg.sharedTrack?.title || '',
                createdAt: lastMsg.createdAt,
                isMine: String(lastMsg.sender) === String(myId),
              }
            : null,
        });
      } else if (rel.status === 'pending') {
        if (isRequester) {
          outgoing.push({ requestId: rel._id, user: other, createdAt: rel.createdAt });
        } else {
          incoming.push({ requestId: rel._id, user: other, createdAt: rel.createdAt });
        }
      }
    }

    // Sort friends by most recent chat activity first
    friends.sort((a, b) => {
      const tA = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0;
      const tB = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0;
      return tB - tA;
    });

    const totalUnread = friends.reduce((sum, f) => sum + (f.unreadCount || 0), 0);

    res.json({
      friends,
      incoming,
      outgoing,
      totalUnread,
      pendingCount: incoming.length,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Belirli bir kullanıcı ile arkadaşlık durumunu getir (ProfilePage için)
// @route   GET /api/social/friends/status/:userId
// @access  Private
const getFriendshipStatus = async (req, res, next) => {
  try {
    const targetId = req.params.userId;
    if (String(targetId) === String(req.user._id)) {
      return res.json({ relation: 'self', requestId: null });
    }
    const rel = await FriendRequest.findOne({
      status: { $in: ['pending', 'accepted'] },
      $or: [
        { requester: req.user._id, recipient: targetId },
        { requester: targetId, recipient: req.user._id },
      ],
    });
    if (!rel) return res.json({ relation: 'none', requestId: null });

    if (rel.status === 'accepted') {
      return res.json({ relation: 'accepted', requestId: rel._id });
    }
    const relation =
      String(rel.requester) === String(req.user._id) ? 'pending_sent' : 'pending_received';
    res.json({ relation, requestId: rel._id });
  } catch (error) {
    next(error);
  }
};

// @desc    Arkadaşlık isteği gönder
// @route   POST /api/social/friends/request
// @access  Private
const sendFriendRequest = async (req, res, next) => {
  try {
    const { recipientId } = req.body;
    if (!recipientId) {
      return res.status(400).json({ message: 'Alıcı kullanıcı belirtilmelidir.' });
    }
    if (String(recipientId) === String(req.user._id)) {
      return res.status(400).json({ message: 'Kendinize arkadaşlık isteği gönderemezsiniz.' });
    }

    const recipient = await User.findById(recipientId);
    if (!recipient) {
      return res.status(404).json({ message: 'Kullanıcı bulunamadı.' });
    }

    const existing = await FriendRequest.findOne({
      $or: [
        { requester: req.user._id, recipient: recipientId },
        { requester: recipientId, recipient: req.user._id },
      ],
    });

    if (existing) {
      if (existing.status === 'accepted') {
        return res.status(400).json({ message: 'Zaten arkadaşsınız.' });
      }
      if (existing.status === 'pending') {
        // Reciprocal request -> auto-accept cleanly!
        if (String(existing.requester) === String(recipientId)) {
          existing.status = 'accepted';
          await existing.save();
          return res.status(200).json({ status: 'accepted', requestId: existing._id, message: 'Arkadaşlık onaylandı.' });
        }
        return res.status(400).json({ message: 'İstek zaten gönderilmiş.' });
      }
      // Re-open previously declined request
      existing.requester = req.user._id;
      existing.recipient = recipientId;
      existing.status = 'pending';
      await existing.save();
      return res.status(201).json({ status: 'pending', requestId: existing._id, message: 'Arkadaşlık isteği gönderildi.' });
    }

    const created = await FriendRequest.create({
      requester: req.user._id,
      recipient: recipientId,
      status: 'pending',
    });

    emitToUser(recipientId, 'social:refresh', { type: 'friend_request' });
    res.status(201).json({ status: 'pending', requestId: created._id, message: 'Arkadaşlık isteği gönderildi.' });
  } catch (error) {
    next(error);
  }
};

// @desc    Gelen arkadaşlık isteğini kabul et
// @route   PUT /api/social/friends/request/:requestId/accept
// @access  Private
const acceptFriendRequest = async (req, res, next) => {
  try {
    const request = await FriendRequest.findById(req.params.requestId);
    if (!request) return res.status(404).json({ message: 'İstek bulunamadı.' });
    if (String(request.recipient) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Bu isteği yalnızca alıcı onaylayabilir.' });
    }
    request.status = 'accepted';
    await request.save();
    emitToUser(request.requester, 'social:refresh', { type: 'friend_accepted' });
    res.json({ status: 'accepted', requestId: request._id });
  } catch (error) {
    next(error);
  }
};

// @desc    İsteği reddet veya gönderilen isteği iptal et
// @route   PUT /api/social/friends/request/:requestId/decline
// @access  Private
const declineOrCancelRequest = async (req, res, next) => {
  try {
    const request = await FriendRequest.findById(req.params.requestId);
    if (!request) return res.status(404).json({ message: 'İstek bulunamadı.' });

    const isParticipant =
      String(request.recipient) === String(req.user._id) ||
      String(request.requester) === String(req.user._id);
    if (!isParticipant) {
      return res.status(403).json({ message: 'Bu işlem için yetkiniz yok.' });
    }

    await request.deleteOne();
    res.json({ message: 'İstek kaldırıldı.' });
  } catch (error) {
    next(error);
  }
};

// @desc    Arkadaşlıktan çıkar
// @route   DELETE /api/social/friends/:friendId
// @access  Private
const removeFriend = async (req, res, next) => {
  try {
    const friendId = req.params.friendId;
    await FriendRequest.findOneAndDelete({
      status: 'accepted',
      $or: [
        { requester: req.user._id, recipient: friendId },
        { requester: friendId, recipient: req.user._id },
      ],
    });
    res.json({ message: 'Arkadaşlıktan çıkarıldı.' });
  } catch (error) {
    next(error);
  }
};

// @desc    Arkadaşla olan sohbet mesajlarını getir & okundu işaretle
// @route   GET /api/social/chat/:friendId
// @access  Private
const getChatMessages = async (req, res, next) => {
  try {
    const friendId = req.params.friendId;
    const isFriend = await areFriends(req.user._id, friendId);
    if (!isFriend) {
      return res.status(403).json({ message: 'Sohbet için önce arkadaş olmalısınız.' });
    }

    const convKey = makeConversationKey(req.user._id, friendId);

    // Mark incoming messages as read
    await Message.updateMany(
      { conversationKey: convKey, recipient: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }
    );

    const messages = await Message.find({ conversationKey: convKey })
      .populate('sender', 'name profilePicture')
      .sort({ createdAt: 1 })
      .limit(200);

    res.json(messages.map(sanitizeMessage));
  } catch (error) {
    next(error);
  }
};

// @desc    Arkadaşa metin mesajı gönder
// @route   POST /api/social/chat/:friendId/message
// @access  Private
const sendTextMessage = async (req, res, next) => {
  try {
    const friendId = req.params.friendId;
    const text = (req.body.text || '').trim();
    if (!text) return res.status(400).json({ message: 'Mesaj boş olamaz.' });

    const isFriend = await areFriends(req.user._id, friendId);
    if (!isFriend) {
      return res.status(403).json({ message: 'Mesaj göndermek için arkadaş olmalısınız.' });
    }

    const convKey = makeConversationKey(req.user._id, friendId);
    const created = await Message.create({
      conversationKey: convKey,
      sender: req.user._id,
      recipient: friendId,
      type: 'text',
      text,
    });
    await created.populate('sender', 'name profilePicture');

    const sanitized = sanitizeMessage(created);
    emitToUser(friendId, 'chat:message', { message: sanitized, fromUserId: String(req.user._id) });
    emitToUser(req.user._id, 'chat:message', { message: sanitized, fromUserId: String(req.user._id) });

    res.status(201).json(sanitized);
  } catch (error) {
    next(error);
  }
};

// @desc    Arkadaşa TTL süreli, indirmeye kapalı müzik paylaş
// @route   POST /api/social/chat/:friendId/share-track
// @access  Private
const shareTrackWithTTL = async (req, res, next) => {
  try {
    const friendId = req.params.friendId;
    const { trackId, ttlMinutes = 60, text = '' } = req.body;

    if (!trackId) {
      return res.status(400).json({ message: 'Paylaşılacak parça seçilmelidir.' });
    }

    const isFriend = await areFriends(req.user._id, friendId);
    if (!isFriend) {
      return res.status(403).json({ message: 'Parça paylaşmak için arkadaş olmalısınız.' });
    }

    const track = await Track.findById(trackId).populate('project', 'title coverImageUrl artist');
    if (!track) {
      return res.status(404).json({ message: 'Parça bulunamadı.' });
    }

    // Verify ownership (track artist OR project artist)
    const ownsTrack =
      (track.artist && String(track.artist) === String(req.user._id)) ||
      (track.project?.artist && String(track.project.artist) === String(req.user._id));
    if (!ownsTrack) {
      return res.status(403).json({ message: 'Sadece kendi arşivindeki parçaları paylaşabilirsin.' });
    }

    const parsedMinutes = Math.max(1, Math.min(10080, Number(ttlMinutes) || 60));
    const expiresAt = new Date(Date.now() + parsedMinutes * 60 * 1000);
    const { tokenHash, nonce } = buildHmacShareToken({
      trackId: track._id,
      senderId: req.user._id,
      recipientId: friendId,
      expiresAt,
    });
    const convKey = makeConversationKey(req.user._id, friendId);

    const created = await Message.create({
      conversationKey: convKey,
      sender: req.user._id,
      recipient: friendId,
      type: 'track_share',
      text: (text || '').trim(),
      sharedTrack: {
        trackId: track._id,
        title: track.title,
        artistName: req.user.name || 'SANATÇI',
        coverImageUrl: track.coverImageUrl || track.project?.coverImageUrl || '',
        projectTitle: track.project?.title || '',
        audioUrl: track.audioUrl,
        tokenHash,
        nonce,
        expiresAt,
        ttlLabel: formatTtlLabel(parsedMinutes),
        playCount: 0,
      },
    });
    await created.populate('sender', 'name profilePicture');

    const sanitized = sanitizeMessage(created);
    emitToUser(friendId, 'chat:message', { message: sanitized, fromUserId: String(req.user._id) });
    emitToUser(req.user._id, 'chat:message', { message: sanitized, fromUserId: String(req.user._id) });

    res.status(201).json(sanitized);
  } catch (error) {
    next(error);
  }
};

/**
 * Shared BLG403 UC-07 & TC-14 Verification Pipeline:
 * 1. Constant-time HMAC-SHA256 signature verification (timingSafeEqual)
 * 2. DB tokenHash + nonce lookup
 * 3. Authorized participant check (recipient or sender only)
 * 4. Live friendship check (FriendRequest.status === 'accepted')
 * 5. Strict TTL check (both signed payload and DB record)
 * On ANY failure -> HTTP 403 Forbidden + structured security log.
 */
async function verifyAuthorizedShareAccess(streamToken, req) {
  const verified = verifyHmacShareToken(streamToken);
  if (!verified.valid) {
    logSecurityEvent(verified.reason, req);
    return {
      ok: false,
      status: 403,
      code: 'INVALID_SIGNATURE',
      message: 'Geçersiz veya değiştirilmiş HMAC-SHA256 paylaşım imzası.',
    };
  }

  const { payload, tokenHash } = verified;
  const message = await Message.findOne({ 'sharedTrack.tokenHash': tokenHash })
    .populate('sender', 'name profilePicture location')
    .populate('recipient', 'name profilePicture');

  if (!message || !message.sharedTrack || message.sharedTrack.nonce !== payload.nonce) {
    logSecurityEvent('TOKEN_NOT_FOUND', req);
    return {
      ok: false,
      status: 403,
      code: 'TOKEN_NOT_FOUND',
      message: 'Paylaşım belirteci bulunamadı veya geçersiz.',
    };
  }

  const senderId = String(message.sender?._id || message.sender);
  const recipientId = String(message.recipient?._id || message.recipient);
  const requesterId = String(req.user._id);

  // Strict participant authorization + payload binding check
  if (
    recipientId !== String(payload.recipientId) ||
    (requesterId !== recipientId && requesterId !== senderId)
  ) {
    logSecurityEvent('FORBIDDEN_USER', req, { messageId: String(message._id) });
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_USER',
      message: 'Bu imzalı demo paylaşımı yalnızca tanımlı alıcı tarafından açılabilir.',
    };
  }

  // Live friendship re-verification (per BLG403 Spec 3.4 SQL JOIN friendships WHERE status = 'ACCEPTED')
  const stillFriends = await areFriends(senderId, recipientId);
  if (!stillFriends) {
    logSecurityEvent('NOT_FRIENDS', req, { messageId: String(message._id) });
    return {
      ok: false,
      status: 403,
      code: 'NOT_FRIENDS',
      message: 'Arkadaşlık ilişkisi aktif olmadığı için erişim kapatıldı.',
    };
  }

  // Strict TTL expiration enforcement (check both DB record and signed payload)
  const dbExpiresAt = message.sharedTrack.expiresAt
    ? new Date(message.sharedTrack.expiresAt).getTime()
    : 0;
  const payloadExpiresAt = Number(payload.expiresAt) || 0;
  const effectiveExpiresAt = Math.min(dbExpiresAt || Infinity, payloadExpiresAt || Infinity);
  if (!dbExpiresAt || Date.now() > effectiveExpiresAt) {
    logSecurityEvent('TOKEN_EXPIRED', req, { messageId: String(message._id) });
    return {
      ok: false,
      status: 403,
      code: 'TOKEN_EXPIRED',
      message: 'Bu süreli paylaşımın erişim süresi doldu.',
    };
  }

  return { ok: true, message };
}

// @desc    İmzalı demo paylaşım linki doğrulama & metadata (SharedDemoPage için)
// @route   GET /api/social/shared-demo/:streamToken
// @access  Private (Onaylı Alıcı / Gönderen)
const getSharedDemoInfo = async (req, res, next) => {
  try {
    const check = await verifyAuthorizedShareAccess(req.params.streamToken, req);
    if (!check.ok) {
      return res.status(check.status).json({ message: check.message, code: check.code });
    }
    const sanitized = sanitizeMessage(check.message);
    res.json({
      messageId: sanitized._id,
      text: sanitized.text,
      sender: sanitized.sender,
      createdAt: sanitized.createdAt,
      sharedTrack: sanitized.sharedTrack,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    HMAC-SHA256 & TTL korumalı, indirmeye kapalı güvenli ses akışı (HTTP 206)
// @route   GET /api/social/stream/:streamToken
// @access  Private (Onaylı Alıcı / Gönderen)
const streamSharedTrack = async (req, res, next) => {
  try {
    const check = await verifyAuthorizedShareAccess(req.params.streamToken, req);
    if (!check.ok) {
      return res.status(check.status).json({ message: check.message, code: check.code });
    }
    const { message } = check;

    const audioUrl = message.sharedTrack.audioUrl || '';
    const marker = '/uploads/';
    const idx = audioUrl.indexOf(marker);
    if (idx === -1) {
      return res.status(404).json({ message: 'Ses dosyası bulunamadı.' });
    }

    const relativeName = decodeURIComponent(audioUrl.slice(idx + marker.length).split('?')[0]);
    const filePath = path.resolve(UPLOADS_DIR, relativeName);
    if (!filePath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'Ses dosyası sunucuda bulunamadı.' });
    }

    const stat = fs.statSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_MAP[ext] || 'audio/mpeg';

    // Increment play count only on initial non-range or byte-0 request
    const range = req.headers.range;
    if (!range || range.startsWith('bytes=0-')) {
      Message.updateOne(
        { _id: message._id },
        { $inc: { 'sharedTrack.playCount': 1 } }
      ).catch(() => {});
    }

    const commonHeaders = {
      'Content-Type': contentType,
      'Content-Disposition': 'inline',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'Pragma': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes',
    };

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? Math.min(parseInt(parts[1], 10), stat.size - 1) : stat.size - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start > end || start >= stat.size) {
        return res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        ...commonHeaders,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Content-Length': chunkSize,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        ...commonHeaders,
        'Content-Length': stat.size,
      });
      fs.createReadStream(filePath).pipe(res);
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Okunmamış mesaj ve bekleyen istek özeti (Top Bar rozeti için)
// @route   GET /api/social/unread-count
// @access  Private
const getUnreadSummary = async (req, res, next) => {
  try {
    const [unreadMessages, incomingRequests] = await Promise.all([
      Message.countDocuments({ recipient: req.user._id, readAt: null }),
      FriendRequest.countDocuments({ recipient: req.user._id, status: 'pending' }),
    ]);
    res.json({
      unreadMessages,
      incomingRequests,
      total: unreadMessages + incomingRequests,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  searchUsers,
  getFriendsOverview,
  getFriendshipStatus,
  sendFriendRequest,
  acceptFriendRequest,
  declineOrCancelRequest,
  removeFriend,
  getChatMessages,
  sendTextMessage,
  shareTrackWithTTL,
  getSharedDemoInfo,
  streamSharedTrack,
  getUnreadSummary,
};
