import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { MainApp } from './App';
import { PopupApp } from './PopupApp';
import { windowRole } from './platform';

const role = await windowRole();
document.body.dataset.window = role;
createRoot(document.getElementById('root')!).render(
  <StrictMode>{role === 'popup' ? <PopupApp /> : <MainApp />}</StrictMode>,
);
