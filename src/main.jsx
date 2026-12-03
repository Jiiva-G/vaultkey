import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { applyInitialTheme } from './contexts/SettingsContext';
import { isDesktop } from './lib/platform';

applyInitialTheme();
if (isDesktop) document.documentElement.classList.add('is-desktop');

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <App />
    </StrictMode>
);
