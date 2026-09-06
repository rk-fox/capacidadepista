import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { polyfill } from 'mobile-drag-drop';
import { scrollBehaviourDragImageTranslateOverride } from 'mobile-drag-drop/scroll-behaviour';
import 'mobile-drag-drop/default.css';

const isTouchDevice = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

if (isTouchDevice) {
  polyfill({
    forceApply: true,
    holdToDrag: 300,
    dragImageTranslateOverride: scrollBehaviourDragImageTranslateOverride,
  });

  window.addEventListener('touchmove', () => {}, { passive: false });
}

window.addEventListener('dragenter', (e) => {
  e.preventDefault();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

