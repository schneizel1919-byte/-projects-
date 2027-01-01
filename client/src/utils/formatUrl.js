export const formatUrl = (url) => {
  if (!url) return url;
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001';
  if (url.includes('http://localhost:5000')) {
    return url.replace('http://localhost:5000', apiUrl);
  }
  if (url.includes('http://localhost:5001') && apiUrl !== 'http://localhost:5001') {
    return url.replace('http://localhost:5001', apiUrl);
  }
  return url;
};
