import React from 'react';
import {createRoot} from 'react-dom/client';
import RecoveryApp from './RecoveryApp';
import './styles.css';
import './compact-layout.css';
import './report-pages.css';
createRoot(document.getElementById('root')).render(<React.StrictMode><RecoveryApp/></React.StrictMode>);
