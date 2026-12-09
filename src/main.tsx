import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AuthRouterProvider } from './context/AuthRouterContext.tsx';
import { AuthSessionProvider } from './context/AuthSessionContext.tsx';
import { GramAssessmentProvider } from './context/GramAssessmentContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <AuthRouterProvider>
    <AuthSessionProvider>
      <GramAssessmentProvider>
        <App />
      </GramAssessmentProvider>
    </AuthSessionProvider>
  </AuthRouterProvider>
);
