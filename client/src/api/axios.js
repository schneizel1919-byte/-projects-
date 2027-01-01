import axios from 'axios';
import toast from 'react-hot-toast';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5001',
});

// İstek (Request) Interceptor: Token'ı header'a ekle
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      if (typeof config.headers.set === 'function') {
        config.headers.set('Authorization', `Bearer ${token}`);
      } else {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Cevap (Response) Interceptor: Hataları yakala ve toast ile göster
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Backend'den gelen özel hata mesajını al, yoksa genel bir mesaj göster
    const message = error.response?.data?.message || 'Bir hata oluştu.';
    toast.error(message, { id: `api-error:${message}` });

    return Promise.reject(error);
  }
);

export default api;
