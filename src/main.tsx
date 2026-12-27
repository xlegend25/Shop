import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ErrorBoundary } from './ErrorBoundary';
import { readEnv } from './lib/env';
import { makeClient } from './lib/supabase';
import { AuthProvider } from './auth/AuthProvider';
import './index.css';
import { startPreferences } from './i18n/apply';

startPreferences();

const root = createRoot(document.getElementById('root')!);
try {
  const db = makeClient(readEnv(import.meta.env));
  root.render(<ErrorBoundary><AuthProvider db={db}><BrowserRouter><App /></BrowserRouter></AuthProvider></ErrorBoundary>);
} catch (e) {
  root.render(<p role="alert" className="p-6 text-red-700">{(e as Error).message}</p>);
}
