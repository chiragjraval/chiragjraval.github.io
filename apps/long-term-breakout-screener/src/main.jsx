import 'bootstrap/dist/css/bootstrap.min.css';
import '../../../shared/theme/tokens.css';
import '@common-screener/styles/common-screener.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import '../../../shared/ui/site-shell.js';
import App from './App.jsx';
import './App.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <fdl-site-shell
      active-path="/financial-data-lab/long-term-breakout-screener/"
      page-title="Long-Term Breakout Screener"
    >
      <div id="ltb-topbar-meta" slot="topbar-right" className="ltb-topbar-meta-host"></div>
      <App />
    </fdl-site-shell>
  </React.StrictMode>,
);
