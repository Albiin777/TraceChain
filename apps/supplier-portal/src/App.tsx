/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import type {
  AppNotification,
  Organization,
  PortalEvent,
  PortalProduct,
  PortalTransaction,
  PortalUser,
  SalesRecord,
  Shipment,
} from './types';
import { useAuth } from './context/AuthContext';
import { USE_MOCK } from './services/apiClient';
import { authService } from './services/authService';
import { batchService } from './services/batchService';
import { portalService } from './services/portalService';
import { Navbar } from './components/Navbar';
import { RoleGuard } from './components/RoleGuard';
import { LoginView } from './pages/LoginView';
import { ApplicationStatusView } from './pages/ApplicationStatusView';
import { AdminPortalView } from './pages/AdminPortalView';
import { ManufacturerDashboard } from './pages/ManufacturerDashboard';
import { SupplierDashboard } from './pages/SupplierDashboard';
import { CarrierDashboard } from './pages/CarrierDashboard';
import { RetailerDashboard } from './pages/RetailerDashboard';
import { LedgerView } from './pages/LedgerView';
import { EventsView } from './pages/EventsView';
import { ShipmentsView } from './pages/ShipmentsView';
import { ProductsView } from './pages/ProductsView';
import { AnalyticsView } from './pages/AnalyticsView';
import { QRCodeModal } from './components/QRCodeModal';
import { QRScannerModal } from './components/QRScannerModal';
import { BlockchainExplorerModal } from './components/BlockchainExplorerModal';
import { ProductDetailsModal } from './components/ProductDetailsModal';

export default function App() {
  const { user, switchUser, logout, refreshUser } = useAuth();
  const [activeView, setActiveView] = useState<string>(() =>
    user?.role === 'ADMIN' ? 'admin_portal' : user?.role === 'CONSUMER' ? 'ledger' : 'dashboard'
  );

  // Core entities synced with portalService
  const [products, setProducts] = useState<PortalProduct[]>(() => portalService.getProducts());
  const [shipments, setShipments] = useState<Shipment[]>(() => portalService.getShipments());
  const [events, setEvents] = useState<PortalEvent[]>(() => portalService.getEvents());
  const [transactions, setTransactions] = useState<PortalTransaction[]>(() => portalService.getTransactions());
  const [notifications, setNotifications] = useState<AppNotification[]>(() => portalService.getNotifications());
  const [salesRecords, setSalesRecords] = useState<SalesRecord[]>(() => portalService.getSalesRecords());
  const [organizations, setOrganizations] = useState<Organization[]>(() => portalService.getOrganizations());

  // Modals
  const [selectedQRProduct, setSelectedQRProduct] = useState<PortalProduct | null>(null);
  const [selectedTx, setSelectedTx] = useState<PortalTransaction | null>(null);
  const [selectedProductDetails, setSelectedProductDetails] = useState<PortalProduct | null>(null);
  const [showQRScanner, setShowQRScanner] = useState<boolean>(false);

  const refreshBackendProducts = useCallback(async () => {
    if (USE_MOCK || !user) return;
    try {
      const list = await batchService.listProducts();
      setProducts(list);
    } catch (err) {
      console.error('Failed to load products from backend:', err);
    }
  }, [user]);

  const handleOpenProductDetails = useCallback(async (prod: PortalProduct) => {
    setSelectedProductDetails(prod);
    if (!USE_MOCK) {
      try {
        const fresh = await batchService.getBatch(prod.productId);
        if (fresh.portalProduct) {
          setSelectedProductDetails(fresh.portalProduct);
          setProducts((prev) =>
            prev.map((p) => (p.productId === fresh.portalProduct!.productId ? fresh.portalProduct! : p))
          );
        }
      } catch (err) {
        console.error('Failed to refresh product details:', err);
      }
    }
  }, []);

  // Subscribe to service state changes & fetch backend products when !USE_MOCK
  useEffect(() => {
    if (!USE_MOCK && user) {
      void refreshBackendProducts();
    }
  }, [user, refreshBackendProducts]);

  useEffect(() => {
    const unsubscribe = portalService.subscribe(() => {
      if (USE_MOCK) {
        setProducts(portalService.getProducts());
      }
      setShipments(portalService.getShipments());
      setEvents(portalService.getEvents());
      setTransactions(portalService.getTransactions());
      setNotifications(portalService.getNotifications());
      setSalesRecords(portalService.getSalesRecords());
      setOrganizations(portalService.getOrganizations());
      refreshUser();
    });
    return unsubscribe;
  }, [refreshUser]);

  const handleLoginSuccess = (loggedInUser: PortalUser) => {
    if (loggedInUser.role === 'ADMIN') {
      setActiveView('admin_portal');
    } else if (loggedInUser.role === 'CONSUMER') {
      setActiveView('ledger');
    } else {
      setActiveView('dashboard');
    }
  };

  const handleLogout = () => {
    logout();
    setActiveView('dashboard');
  };

  const handleSwitchRole = (targetUser: PortalUser) => {
    switchUser(targetUser);
    if (targetUser.role === 'ADMIN') {
      setActiveView('admin_portal');
    } else if (targetUser.role === 'CONSUMER') {
      setActiveView('ledger');
    } else {
      setActiveView('dashboard');
    }
  };

  const handleSeedData = async () => {
    await portalService.seedDemoData();
  };

  const handleClearData = () => {
    portalService.clearAllData();
    logout();
    setActiveView('dashboard');
  };

  if (!user) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  const isAdmin = user.role === 'ADMIN';
  const isConsumer = user.role === 'CONSUMER';
  const isApproved = isAdmin || user.approvalStatus === 'approved';
  const defaultHomeView = isAdmin ? 'admin_portal' : isConsumer ? 'ledger' : 'dashboard';

  const activeProductDetails = selectedProductDetails
    ? products.find((p) => p.productId === selectedProductDetails.productId) || selectedProductDetails
    : null;

  // Render role-specific dashboard or admin portal
  const renderDashboard = () => {
    if (isAdmin) {
      return (
        <AdminPortalView
          currentUser={user}
          onRefreshData={() => {
            setEvents(portalService.getEvents());
            setTransactions(portalService.getTransactions());
          }}
          onNavigateHome={() => setActiveView('admin_portal')}
        />
      );
    }

    if (isConsumer) {
      return (
        <RoleGuard
          allowedRoles={['MANUFACTURER', 'SUPPLIER', 'CARRIER', 'RETAILER']}
          sectionName="Supply-Chain Operational Portal"
          onNavigateHome={() => setActiveView('ledger')}
        >
          <div />
        </RoleGuard>
      );
    }

    // If not approved, render the Application Status Workspace
    if (!isApproved) {
      return (
        <ApplicationStatusView
          currentUser={user}
          onRefreshUser={() => refreshUser()}
          onOpenAdminPortal={() => {
            const adminUser = authService.getRegisteredUsers().find((u) => u.role === 'ADMIN');
            if (adminUser) {
              handleSwitchRole(adminUser);
            }
          }}
        />
      );
    }

    switch (user.role) {
      case 'MANUFACTURER':
        return (
          <ManufacturerDashboard
            currentUser={user}
            products={products}
            shipments={shipments}
            transactions={transactions}
            events={events}
            onOpenQR={(prod) => setSelectedQRProduct(prod)}
            onOpenProductDetails={(prod) => void handleOpenProductDetails(prod)}
            onInspectTx={(tx) => setSelectedTx(tx)}
            onSeedData={handleSeedData}
            onClearData={handleClearData}
            onRefreshProducts={() => void refreshBackendProducts()}
            onNavigateHome={() => setActiveView(defaultHomeView)}
          />
        );
      case 'SUPPLIER':
        return (
          <SupplierDashboard
            currentUser={user}
            products={products}
            shipments={shipments}
            transactions={transactions}
            events={events}
            onOpenQR={(prod) => setSelectedQRProduct(prod)}
            onOpenProductDetails={(prod) => setSelectedProductDetails(prod)}
            onInspectTx={(tx) => setSelectedTx(tx)}
            onNavigateHome={() => setActiveView(defaultHomeView)}
          />
        );
      case 'CARRIER':
        return (
          <CarrierDashboard
            currentUser={user}
            products={products}
            shipments={shipments}
            transactions={transactions}
            events={events}
            onOpenQR={(prod) => setSelectedQRProduct(prod)}
            onOpenProductDetails={(prod) => setSelectedProductDetails(prod)}
            onInspectTx={(tx) => setSelectedTx(tx)}
            onNavigateHome={() => setActiveView(defaultHomeView)}
          />
        );
      case 'RETAILER':
        return (
          <RetailerDashboard
            currentUser={user}
            products={products}
            shipments={shipments}
            transactions={transactions}
            events={events}
            onOpenQR={(prod) => setSelectedQRProduct(prod)}
            onOpenProductDetails={(prod) => setSelectedProductDetails(prod)}
            onInspectTx={(tx) => setSelectedTx(tx)}
            onOpenScanner={() => setShowQRScanner(true)}
            onNavigateHome={() => setActiveView(defaultHomeView)}
          />
        );
      default:
        return (
          <RoleGuard
            allowedRoles={['MANUFACTURER', 'SUPPLIER', 'CARRIER', 'RETAILER']}
            sectionName="Supply-Chain Operational Portal"
            onNavigateHome={() => setActiveView('ledger')}
          >
            <div />
          </RoleGuard>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F2EA] flex flex-col font-sans text-[#1B1713]">
      {/* Top Bar Navigation */}
      <Navbar
        currentUser={user}
        onSwitchRole={handleSwitchRole}
        onLogout={handleLogout}
        activeView={activeView}
        onNavigate={(view) => setActiveView(view)}
        onOpenScanner={() => setShowQRScanner(true)}
        notifications={notifications}
        onMarkNotificationRead={(id) => portalService.markNotificationAsRead(id)}
        onClearNotifications={() => portalService.clearAllNotifications()}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {(activeView === 'dashboard' || activeView === 'admin_portal') && renderDashboard()}

        {isApproved && activeView === 'products' && (
          <ProductsView
            products={products}
            currentUser={user}
            onOpenQR={(prod) => setSelectedQRProduct(prod)}
            onOpenProductDetails={(prod) => setSelectedProductDetails(prod)}
            onNavigateToRegister={
              user.role === 'MANUFACTURER' ? () => setActiveView('dashboard') : undefined
            }
            onNavigateHome={() => setActiveView(defaultHomeView)}
          />
        )}

        {isApproved && activeView === 'shipments' && (
          <ShipmentsView
            shipments={shipments}
            products={products}
            currentUser={user}
            onOpenProductDetails={(prod) => setSelectedProductDetails(prod)}
            onNavigateHome={() => setActiveView(defaultHomeView)}
          />
        )}

        {isApproved && !isAdmin && activeView === 'analytics' && (
          <AnalyticsView
            products={products}
            shipments={shipments}
            events={events}
            transactions={transactions}
            salesRecords={salesRecords}
            organizations={organizations}
            onOpenProductDetails={(prod) => setSelectedProductDetails(prod)}
            onSeedData={handleSeedData}
            onNavigateHome={() => setActiveView(defaultHomeView)}
          />
        )}

        {activeView === 'ledger' && (
          <LedgerView
            transactions={transactions}
            products={products}
            onInspectTx={(tx) => setSelectedTx(tx)}
            onOpenProductDetails={(prod) => setSelectedProductDetails(prod)}
          />
        )}

        {activeView === 'events' && (
          <EventsView
            events={events}
            transactions={transactions}
            products={products}
            onInspectTx={(tx) => setSelectedTx(tx)}
            onOpenProductDetails={(prod) => setSelectedProductDetails(prod)}
          />
        )}
      </main>

      {/* QR Code Inspection Modal */}
      {selectedQRProduct && (
        <QRCodeModal
          product={selectedQRProduct}
          onClose={() => setSelectedQRProduct(null)}
        />
      )}

      {/* Global QR Scanner Modal (FR3) */}
      {showQRScanner && (
        <QRScannerModal
          products={products}
          onClose={() => setShowQRScanner(false)}
          onInspectProduct={(prod) => setSelectedProductDetails(prod)}
          onOpenQR={(prod) => {
            setShowQRScanner(false);
            setSelectedQRProduct(prod);
          }}
        />
      )}

      {/* Blockchain Transaction Detail Modal */}
      {selectedTx && (
        <BlockchainExplorerModal
          transaction={selectedTx}
          onClose={() => setSelectedTx(null)}
        />
      )}

      {/* Product Detail Modal */}
      {activeProductDetails && (
        <ProductDetailsModal
          product={activeProductDetails}
          events={events.filter((e) => e.productId === activeProductDetails.productId)}
          transactions={transactions}
          currentUserRole={user.role}
          currentUser={user}
          onClose={() => setSelectedProductDetails(null)}
          onOpenQR={(p) => {
            setSelectedProductDetails(null);
            setSelectedQRProduct(p);
          }}
          onInspectTx={(tx) => setSelectedTx(tx)}
          onProductUpdated={() => {
            void refreshBackendProducts();
            if (activeProductDetails) {
              void handleOpenProductDetails(activeProductDetails);
            }
          }}
        />
      )}
    </div>
  );
}
