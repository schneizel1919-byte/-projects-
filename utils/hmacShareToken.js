const crypto = require('crypto');

function getHmacSecret() {
  return process.env.HMAC_SECRET || process.env.JWT_SECRET || 'projects_hmac_fallback_secret';
}

function toBase64Url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

function signPayload(encodedPayload) {
  const hmac = crypto.createHmac('sha256', getHmacSecret()).update(encodedPayload).digest();
  return toBase64Url(hmac);
}

/**
 * Generates an HMAC-SHA256 signed share token per BLG403 Spec Section 3.6:
 *   Payload    = Base64URL({ trackId, senderId, recipientId, expiresAt, nonce })
 *   Signature  = HMAC-SHA256(Payload, HMAC_SECRET)
 *   ShareToken = Payload + "." + Signature
 *   TokenHash  = SHA-256(ShareToken) (stored in DB; raw token is never persisted)
 */
function buildHmacShareToken({ trackId, senderId, recipientId, expiresAt, nonce }) {
  const expiresAtMs = expiresAt instanceof Date ? expiresAt.getTime() : Number(expiresAt);
  const actualNonce = nonce || crypto.randomBytes(16).toString('hex');
  const payloadObj = {
    trackId: String(trackId),
    senderId: String(senderId),
    recipientId: String(recipientId),
    expiresAt: expiresAtMs,
    nonce: actualNonce,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payloadObj));
  const signature = signPayload(encodedPayload);
  const shareToken = `${encodedPayload}.${signature}`;
  const tokenHash = hashShareToken(shareToken);
  return { shareToken, tokenHash, nonce: actualNonce };
}

function hashShareToken(shareToken) {
  return crypto.createHash('sha256').update(String(shareToken)).digest('hex');
}

/**
 * Constant-time HMAC-SHA256 verification (crypto.timingSafeEqual)
 * Prevents timing side-channel attacks per Section 3.3.2 & 3.6
 */
function verifyHmacShareToken(shareToken) {
  if (!shareToken || typeof shareToken !== 'string') {
    return { valid: false, reason: 'MALFORMED_TOKEN' };
  }
  const parts = shareToken.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: 'MALFORMED_TOKEN' };
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSigBuf = crypto.createHmac('sha256', getHmacSecret()).update(encodedPayload).digest();

  let providedSigBuf;
  try {
    providedSigBuf = fromBase64Url(providedSig);
  } catch {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }

  if (
    providedSigBuf.length !== expectedSigBuf.length ||
    !crypto.timingSafeEqual(providedSigBuf, expectedSigBuf)
  ) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }

  let payload;
  try {
    payload = JSON.parse(fromBase64Url(encodedPayload).toString('utf8'));
  } catch {
    return { valid: false, reason: 'MALFORMED_PAYLOAD' };
  }

  if (!payload.trackId || !payload.recipientId || !payload.expiresAt || !payload.nonce) {
    return { valid: false, reason: 'MALFORMED_PAYLOAD' };
  }

  return {
    valid: true,
    payload,
    tokenHash: hashShareToken(shareToken),
  };
}

module.exports = {
  buildHmacShareToken,
  hashShareToken,
  verifyHmacShareToken,
};
