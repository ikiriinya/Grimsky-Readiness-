import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AuthSessionProvider } from './context/AuthSessionContext.tsx';
import { GramAssessmentProvider } from './context/GramAssessmentContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <AuthSessionProvider>
    <GramAssessmentProvider>
      <App />
    </GramAssessmentProvider>
  </AuthSessionProvider>
);
