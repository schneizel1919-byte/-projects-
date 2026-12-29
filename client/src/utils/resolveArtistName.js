/**
 * Resolves a clean human-readable artist/username from track, project, or logged in user.
 * Filters out raw 24-character hexadecimal MongoDB ObjectIds (e.g. "6ABC31D4AAA0FA84A3C81C8D").
 */
export const isMongoObjectId = (val) => {
  return typeof val === 'string' && /^[0-9a-fA-F]{24}$/.test(val.trim());
};

export const resolveArtistName = (track, project, user = null, defaultName = 'BERAT') => {
  // 1. Check track artist if populated as object
  if (track?.artist && typeof track.artist === 'object' && track.artist.name) {
    return track.artist.name;
  }

  // 2. Check track artist if direct human name string (not an ObjectId)
  if (track?.artist && typeof track.artist === 'string' && !isMongoObjectId(track.artist)) {
    return track.artist.trim();
  }

  // 3. Check project artist if populated as object
  if (project?.artist && typeof project.artist === 'object' && project.artist.name) {
    return project.artist.name;
  }

  // 4. Check project artist if direct human name string (not an ObjectId)
  if (project?.artist && typeof project.artist === 'string' && !isMongoObjectId(project.artist)) {
    return project.artist.trim();
  }

  // 5. Check logged-in user name
  if (user?.name && typeof user.name === 'string') {
    return user.name;
  }

  return defaultName;
};

export default resolveArtistName;
