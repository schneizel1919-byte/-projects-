// Format Badge Helper: >6 -> [ALBUM], 2-6 -> [EP], <=1 -> [SINGLE]
export const getReleaseFormat = (project) => {
  const count = project?.tracks?.length || 0;
  const isExplicitSingle = project?.description?.toLowerCase()?.includes('single');
  if (count > 6) return '[ALBUM]';
  if (count >= 2 && !isExplicitSingle) return '[EP]';
  return '[SINGLE]';
};
