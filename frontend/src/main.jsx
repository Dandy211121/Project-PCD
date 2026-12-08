/**
 * Titik masuk (entry point) aplikasi React StrukturScan.
 * Memuat stylesheet global (token warna, animasi, gaya dasar) lalu me-render komponen utama <App />.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/motion.css';
import './styles/global.css';
import App from './App.jsx';

// Pasang pohon komponen React ke elemen #root pada index.html dalam StrictMode
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
