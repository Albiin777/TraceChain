import React, {
  createContext,
  useContext,
  useState,
  useMemo,
  useEffect,
  useCallback,
} from 'react';
import {
  Alert,
  BlockchainTransaction,
  DashboardMetrics,
  FabricGatewayInfo,
  InventoryRow,
  PricingSlab,
  Product,
  QrCode,
  Retailer,
  Sale,
  SalesStats,
  SupplyChainEvent,
  User,
  Wastage,
  WastageStats,
} from '../types';
import { useAuth } from './AuthContext';
import * as inventoryService from '../services/inventoryService';
import * as batchService from '../services/batchService';
import * as billingService from '../services/billingService';
import * as pricingService from '../services/pricingService';
import * as alertsService from '../services/alertsService';
import * as wastageService from '../services/wastageService';
import * as analyticsService from '../services/analyticsService';
import * as authService from '../services/authService';
import { DEFAULT_RETAILER_USER } from '../data/users';
import { DEFAULT_RETAILER } from '../data/retailers';
import { getTodayISO, isExpired } from '../utils/dateUtils';
import { round2 } from '../utils/pricing';

interface AppContextType {
  user: User;
  setUser: (u: User) => void;
  users: User[];
  retailer: Retailer;
  updateRetailerProfile: (r: Retailer) => Promise<void>;
  inventoryRows: InventoryRow[];
  products: Product[];
  qrCodes: QrCode[];
  events: SupplyChainEvent[];
  transactions: BlockchainTransaction[];
  pricingSlabs: PricingSlab[];
  alerts: Alert[];
  sales: Sale[];
  wastageRecords: Wastage[];
  metrics: DashboardMetrics;
  wastageStats: WastageStats | null;
  salesStats: SalesStats | null;
  fabricInfo: FabricGatewayInfo | null;
  isLoading: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  isQRScannerOpen: boolean;
  openQRScanner: (onScanned?: (productId: string) => void) => void;
  closeQRScanner: () => void;
  qrScanCallback: ((productId: string) => void) | null;
  refreshAllData: () => Promise<void>;
  receiveBatch: (
    productId: string,
    quantity: number,
    location?: string,
    description?: string
  ) => Promise<inventoryService.ReceiveBatchResult>;
  createProductBatch: (
    input: inventoryService.CreateProductBatchInput
  ) => Promise<inventoryService.ReceiveBatchResult>;
  checkoutBill: (items: billingService.BillLineRequest[]) => Promise<Sale[]>;
  logStorageCondition: (params: {
    productId: string;
    temperature: number;
    humidity?: number;
    location?: string;
    description?: string;
  }) => Promise<{ event: SupplyChainEvent; transaction: BlockchainTransaction }>;
  recordWastage: (
    productId: string,
    quantity: number,
    reason: string
  ) => Promise<wastageService.RecordWastageResult>;
  updatePricingSlabs: (slabs: PricingSlab[]) => Promise<void>;
  markAlertRead: (alertId: string) => Promise<void>;
  markAllAlertsRead: () => Promise<void>;
  getUserName: (userId?: string) => string;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user: authUser, updateUser } = useAuth();
  const user = authUser ?? DEFAULT_RETAILER_USER;

  const setUser = useCallback(
    (u: User) => {
      updateUser(u);
    },
    [updateUser]
  );

  const [users, setUsers] = useState<User[]>([]);
  const [retailer, setRetailer] = useState<Retailer>(DEFAULT_RETAILER);
  const [inventoryRows, setInventoryRows] = useState<InventoryRow[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [qrCodes, setQrCodes] = useState<QrCode[]>([]);
  const [events, setEvents] = useState<SupplyChainEvent[]>([]);
  const [transactions, setTransactions] = useState<BlockchainTransaction[]>([]);
  const [pricingSlabs, setPricingSlabs] = useState<PricingSlab[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [wastageRecords, setWastageRecords] = useState<Wastage[]>([]);
  const [wastageStats, setWastageStats] = useState<WastageStats | null>(null);
  const [salesStats, setSalesStats] = useState<SalesStats | null>(null);
  const [fabricInfo, setFabricInfo] = useState<FabricGatewayInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [isQRScannerOpen, setIsQRScannerOpen] = useState(false);
  const [qrScanCallback, setQrScanCallback] = useState<((productId: string) => void) | null>(null);

  const refreshAllData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [
        invRows,
        allBatches,
        allQrs,
        allEvents,
        allTxs,
        slabs,
        alertList,
        saleList,
        wastageList,
        wStats,
        sStats,
        retProfile,
        userList,
        fabric,
      ] = await Promise.all([
        inventoryService.getInventory(),
        batchService.getAllBatches(),
        batchService.getAllQrCodes(),
        batchService.getAllEvents(),
        batchService.getAllTransactions(),
        pricingService.getSlabs(),
        alertsService.getAlerts(),
        billingService.getSales(),
        wastageService.getWastageRecords(),
        analyticsService.getWastageStats('7d'),
        analyticsService.getSalesStats('7d'),
        authService.getRetailerProfile(),
        authService.getUsers(),
        batchService.getFabricGatewayInfo(),
      ]);

      setInventoryRows(invRows);
      setProducts(allBatches);
      setQrCodes(allQrs);
      setEvents(allEvents);
      setTransactions(allTxs);
      setPricingSlabs(slabs);
      setAlerts(alertList);
      setSales(saleList);
      setWastageRecords(wastageList);
      setWastageStats(wStats);
      setSalesStats(sStats);
      setRetailer(retProfile);
      setUsers(userList);
      setFabricInfo(fabric);
    } catch (err) {
      console.error('Failed to hydrate TraceChain portal state:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAllData();
  }, [refreshAllData, authUser?.userId]);

  const openQRScanner = (onScanned?: (productId: string) => void) => {
    setQrScanCallback(() => onScanned || null);
    setIsQRScannerOpen(true);
  };

  const closeQRScanner = () => {
    setIsQRScannerOpen(false);
    setQrScanCallback(null);
  };

  const metrics: DashboardMetrics = useMemo(() => {
    const todayISO = getTodayISO();
    const activeRows = inventoryRows.filter(
      (r) => r.quantity > 0 && !isExpired(r.product.expiryDate) && r.product.status !== 'EXPIRED'
    );
    const totalInventoryUnits = inventoryRows.reduce((sum, r) => sum + r.quantity, 0);
    const totalStockValue = round2(
      inventoryRows.reduce((sum, r) => sum + r.quantity * r.currentPrice, 0)
    );
    const todaysSales = round2(
      sales
        .filter((s) => (s.soldAt ?? '').slice(0, 10) === todayISO)
        .reduce((sum, s) => sum + s.totalAmount, 0)
    );

    return {
      totalProducts: products.length,
      totalInventoryUnits,
      activeBatches: activeRows.length,
      todaysSales,
      totalStockValue,
      lastUpdated: 'Just now',
    };
  }, [inventoryRows, products.length, sales]);

  const receiveBatch = async (
    productId: string,
    quantity: number,
    location?: string,
    description?: string
  ) => {
    const res = await inventoryService.receiveBatch(productId, quantity, location, description);
    await refreshAllData();
    return res;
  };

  const createProductBatch = async (input: inventoryService.CreateProductBatchInput) => {
    const res = await inventoryService.createProductBatch(input);
    await refreshAllData();
    return res;
  };

  const checkoutBill = async (items: billingService.BillLineRequest[]) => {
    const createdSales = await billingService.createBill(items);
    await refreshAllData();
    return createdSales;
  };

  const logStorageCondition = async (params: {
    productId: string;
    temperature: number;
    humidity?: number;
    location?: string;
    description?: string;
  }) => {
    const res = await inventoryService.logStorageCondition(params);
    await refreshAllData();
    return res;
  };

  const recordWastage = async (productId: string, quantity: number, reason: string) => {
    const res = await wastageService.recordWastage(productId, quantity, reason);
    await refreshAllData();
    return res;
  };

  const updatePricingSlabs = async (slabs: PricingSlab[]) => {
    const updated = await pricingService.updateSlabs(slabs);
    setPricingSlabs(updated);
    const [invRows, wStats] = await Promise.all([
      inventoryService.getInventory(),
      analyticsService.getWastageStats('7d'),
    ]);
    setInventoryRows(invRows);
    setWastageStats(wStats);
  };

  const markAlertRead = async (alertId: string) => {
    const updated = await alertsService.markRead(alertId);
    setAlerts(updated);
  };

  const markAllAlertsRead = async () => {
    const updated = await alertsService.markAllRead();
    setAlerts(updated);
  };

  const updateRetailerProfile = async (r: Retailer) => {
    const updated = await authService.updateRetailerProfile(r);
    setRetailer(updated);
  };

  const getUserName = useCallback(
    (userId?: string) => {
      if (!userId) return user.name;
      const found = users.find((u) => u.userId === userId);
      return found ? found.name : userId.slice(0, 8);
    },
    [users, user.name]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        users,
        retailer,
        updateRetailerProfile,
        inventoryRows,
        products,
        qrCodes,
        events,
        transactions,
        pricingSlabs,
        alerts,
        sales,
        wastageRecords,
        metrics,
        wastageStats,
        salesStats,
        fabricInfo,
        isLoading,
        searchQuery,
        setSearchQuery,
        isQRScannerOpen,
        openQRScanner,
        closeQRScanner,
        qrScanCallback,
        refreshAllData,
        receiveBatch,
        createProductBatch,
        checkoutBill,
        logStorageCondition,
        recordWastage,
        updatePricingSlabs,
        markAlertRead,
        markAllAlertsRead,
        getUserName,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
