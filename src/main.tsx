import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { COURSES } from './data/coursesData';
import { scheduleProactiveAudioPrecache } from './utils/swAudioPrecache';
import './index.css';

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW() {
      scheduleProactiveAudioPrecache(COURSES);
    }
  });
  scheduleProactiveAudioPrecache(COURSES);
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

