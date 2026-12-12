import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Catch noisy Vite HMR WebSocket close rejections when running behind a proxy that blocks WS upgrades.
window.addEventListener('unhandledrejection', (event) => {
  const msg = String(
    event.reason instanceof Error ? event.reason.message : event.reason ?? ''
  );
  if (
    /WebSocket closed without opened/i.test(msg) ||
    (/vite/i.test(msg) && /websocket/i.test(msg))
  ) {
    event.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(<App />);
