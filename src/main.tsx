import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {enforceAntiIframeProtection} from './utils/antiIframe';

if (!enforceAntiIframeProtection()) {
  createRoot(document.getElementById('root')!).render(<App />);
}
