const fs = require('fs');
const path = require('path');

const UPLOADS_DIR = path.resolve(__dirname, '../uploads');

/**
 * Safely removes a local uploaded file from /uploads if it exists
 * and resides strictly inside UPLOADS_DIR (prevents path traversal).
 */
const deleteUploadedFile = (fileUrl) => {
  if (!fileUrl || typeof fileUrl !== 'string') return;
  try {
    const marker = '/uploads/';
    const idx = fileUrl.indexOf(marker);
    if (idx === -1) return;

    const relativeName = decodeURIComponent(fileUrl.slice(idx + marker.length).split('?')[0]);
    if (!relativeName) return;

    const resolvedPath = path.resolve(UPLOADS_DIR, relativeName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) return;

    if (fs.existsSync(resolvedPath)) {
      fs.unlinkSync(resolvedPath);
    }
  } catch (err) {
    console.warn('Dosya temizleme uyarısı:', err.message);
  }
};

module.exports = { deleteUploadedFile, UPLOADS_DIR };
