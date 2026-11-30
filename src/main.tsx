import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { COURSES } from './data/coursesData';
import { scheduleProactiveAudioPrecache } from './utils/swAudioPrecache';
import './index.css';

if ('serviceWorker' in navigator) {
  const hadControllerOnBoot = Boolean(navigator.serviceWorker.controller);
  let reloadingForSwUpdate = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerOnBoot || reloadingForSwUpdate) return;
    reloadingForSwUpdate = true;
    window.location.reload();
  });

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        void registration.update().catch(() => {});
      }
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

