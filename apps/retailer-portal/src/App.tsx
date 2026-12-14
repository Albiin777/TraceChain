import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, ProtectedRoute } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { QRModal } from './components/QRModal';

import { Dashboard } from './pages/Dashboard';
import { Inventory } from './pages/Inventory';
import { ProductDetail } from './pages/ProductDetail';
import { ReceiveStock } from './pages/ReceiveStock';
import { SalesList } from './pages/SalesList';
import { NewSale } from './pages/NewSale';
import { SaleDetail } from './pages/SaleDetail';
import { BatchList } from './pages/BatchList';
import { BatchDetail } from './pages/BatchDetail';
import { Analytics } from './pages/Analytics';
import { ProductTraceability } from './pages/ProductTraceability';
import { Reports } from './pages/Reports';
import { Notifications } from './pages/Notifications';
import { Settings } from './pages/Settings';
import { Login } from './pages/Login';

const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F6F2EA] text-[#1B1713] font-sans">
      {/* Sidebar */}
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />

      {/* Main Content Area - independently scrollable */}
      <div className="flex flex-1 flex-col min-w-0 h-screen overflow-hidden">
        <Header onMenuClick={() => setMobileOpen(true)} />
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>

      {/* Global QR Scanner & Generator Modal */}
      <QRModal />
    </div>
  );
};

const ProtectedPage: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ProtectedRoute allowedRoles={['RETAILER']}>
    <MainLayout>{children}</MainLayout>
  </ProtectedRoute>
);

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth Route */}
            <Route path="/login" element={<Login />} />

            {/* Core Authenticated App Routes with Main Layout */}
            <Route
              path="/"
              element={
                <ProtectedPage>
                  <Dashboard />
                </ProtectedPage>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedPage>
                  <Dashboard />
                </ProtectedPage>
              }
            />
            <Route
              path="/inventory"
              element={
                <ProtectedPage>
                  <Inventory />
                </ProtectedPage>
              }
            />
            <Route
              path="/inventory/:productId"
              element={
                <ProtectedPage>
                  <ProductDetail />
                </ProtectedPage>
              }
            />
            <Route
              path="/receive-stock"
              element={
                <ProtectedPage>
                  <ReceiveStock />
                </ProtectedPage>
              }
            />
            <Route
              path="/sales"
              element={
                <ProtectedPage>
                  <SalesList />
                </ProtectedPage>
              }
            />
            <Route
              path="/sales/new"
              element={
                <ProtectedPage>
                  <NewSale />
                </ProtectedPage>
              }
            />
            <Route
              path="/sales/:saleId"
              element={
                <ProtectedPage>
                  <SaleDetail />
                </ProtectedPage>
              }
            />
            <Route
              path="/batches"
              element={
                <ProtectedPage>
                  <BatchList />
                </ProtectedPage>
              }
            />
            <Route
              path="/batches/:batchId"
              element={
                <ProtectedPage>
                  <BatchDetail />
                </ProtectedPage>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedPage>
                  <Analytics />
                </ProtectedPage>
              }
            />
            <Route
              path="/product-history"
              element={
                <ProtectedPage>
                  <ProductTraceability />
                </ProtectedPage>
              }
            />
            <Route
              path="/product-history/:productId"
              element={
                <ProtectedPage>
                  <ProductTraceability />
                </ProtectedPage>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedPage>
                  <Reports />
                </ProtectedPage>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedPage>
                  <Notifications />
                </ProtectedPage>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedPage>
                  <Settings />
                </ProtectedPage>
              }
            />

            {/* Catch all */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </AuthProvider>
  );
}
