import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Amplify } from 'aws-amplify';
import { Authenticator, ThemeProvider, type Theme } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import outputs from '../amplify_outputs.json';
import './index.css';
import App from './App.tsx';

// R15.2: single-page app, no SSR entrypoint. Amplify configured from generated outputs.
Amplify.configure(outputs);

// Blue brand ramp for the Authenticator so the login matches the app palette.
const theme: Theme = {
  name: 'skill-studio-blue',
  tokens: {
    colors: {
      brand: {
        primary: {
          10: '#eff6ff',
          20: '#dbeafe',
          40: '#93c5fd',
          60: '#3b82f6',
          80: '#2563eb',
          90: '#1d4ed8',
          100: '#1e40af',
        },
      },
    },
    components: {
      button: {
        primary: {
          backgroundColor: '{colors.brand.primary.80}',
          _hover: { backgroundColor: '{colors.brand.primary.90}' },
          _focus: { backgroundColor: '{colors.brand.primary.90}' },
          _active: { backgroundColor: '{colors.brand.primary.100}' },
        },
      },
    },
  },
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <Authenticator>{() => <App />}</Authenticator>
    </ThemeProvider>
  </StrictMode>,
);
