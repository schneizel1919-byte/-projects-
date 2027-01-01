const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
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
} = require('../controllers/socialController');

router.use(protect);

// Discovery & Unread Badge
router.get('/users/search', searchUsers);
router.get('/unread-count', getUnreadSummary);

// Friends & Requests
router.get('/friends', getFriendsOverview);
router.get('/friends/status/:userId', getFriendshipStatus);
router.post('/friends/request', sendFriendRequest);
router.put('/friends/request/:requestId/accept', acceptFriendRequest);
router.put('/friends/request/:requestId/decline', declineOrCancelRequest);
router.delete('/friends/:friendId', removeFriend);

// Direct Chat & TTL Track Sharing
router.get('/chat/:friendId', getChatMessages);
router.post('/chat/:friendId/message', sendTextMessage);
router.post('/chat/:friendId/share-track', shareTrackWithTTL);

// Protected HMAC-SHA256 Signed Demo Metadata & No-Download TTL Audio Stream
router.get('/shared-demo/:streamToken', getSharedDemoInfo);
router.get('/stream/:streamToken', streamSharedTrack);

module.exports = router;
