import React from 'react';
import ReactDOM from 'react-dom/client';
import { ensureMathLiveConfigured } from './lib/mathliveSetup';
import { initPwaUpdates } from './lib/pwaUpdateStore';
import App from './App';
import './styles/index.css';

ensureMathLiveConfigured();
initPwaUpdates();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
