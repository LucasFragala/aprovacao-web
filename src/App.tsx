import React from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ClientApprovalPage } from './pages/ClientApprovalPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { DemoFloatingBar } from './components/DemoFloatingBar';
import { IS_DEMO_MODE } from './lib/api';

const AppRoutes: React.FC = () => (
  <>
    <DemoFloatingBar />
    <Routes>
      <Route path="/c/:slug" element={<ClientApprovalPage />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/admin" element={<AdminDashboardPage />} />
      <Route
        path="*"
        element={
          <Navigate
            to={IS_DEMO_MODE ? '/c/alexsandra-psicologa?t=demo2026token' : '/admin'}
            replace
          />
        }
      />
    </Routes>
  </>
);

export const App: React.FC = () => {
  return IS_DEMO_MODE ? (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  ) : (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
};

export default App;
