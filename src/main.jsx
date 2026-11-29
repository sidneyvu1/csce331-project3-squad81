import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { translate } from './components/kiosk/kioskText';

document.title = translate('en', 'portalTitle');

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
