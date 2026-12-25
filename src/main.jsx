import { createRoot } from 'react-dom/client';
import '@fontsource/marcellus/latin.css';
import '@fontsource/marcellus/latin-ext.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-ext-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-ext-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya-sans/latin-ext-700.css';
import './ui/style.css';
import App from './ui/App.jsx';
import { app, net, view } from './game/state.js';
import { begin, choose, title, undo } from './game/play.js';
import { fromAddress } from './game/online.js';

globalThis.sundial = { app, net, view, begin, choose, title, undo };          // for poking at from the console, and for the tests
// A page that was open while a new version was published can't find its later parts any more. It loads the new version, but not over and over.
addEventListener('vite:preloadError', () => { const last = +sessionStorage.getItem('sundial.fresh') || 0; if (Date.now() - last > 60000) { sessionStorage.setItem('sundial.fresh', Date.now()); location.reload(); } });
createRoot(document.getElementById('root')).render(<App />);
fromAddress();
