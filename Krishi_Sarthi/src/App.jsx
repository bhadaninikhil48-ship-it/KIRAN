import { useState, useContext } from "react";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { AuthProvider, AuthContext } from "./context/AuthContext";
import { AddressProvider } from "./context/AddressContext";
import ProtectedRoute from "./components/ProtectedRoute";

// Shell Components
import Sidebar from "./components/Sidebar";
import Navbar from "./components/Navbar";
import FloatingVoiceAssistant from "./components/FloatingVoiceAssistant";
import LanguageSwitcher from "./components/LanguageSwitcher";
import AddressModalsHost from "./components/location/AddressModalsHost";
import { LoadingState } from "./components/ui/LoadingState";

// Auth Pages
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import Unauthorized from "./pages/auth/Unauthorized";

// Farmer Pages
import Dashboard from "./pages/Dashboard";
import SellProduce from "./pages/SellProduce";
import MarketIntelligence from "./pages/MarketIntelligence";
import Opportunities from "./pages/Opportunities";
import Offers from "./pages/Offers";
import Buyers from "./pages/Buyers";
import Transactions from "./pages/Transactions";
import TrustSupport from "./pages/TrustSupport";
import Profile from "./pages/farmer/Profile";

// Buyer Pages
import BuyerDashboard from "./pages/buyer/BuyerDashboard";
import BuyerRequirements from "./pages/buyer/BuyerRequirements";
import BuyerOffers from "./pages/buyer/BuyerOffers";
import BuyerMyOffers from "./pages/buyer/BuyerMyOffers";
import BuyerContracts from "./pages/buyer/BuyerContracts";
import BuyerTransactions from "./pages/buyer/BuyerTransactions";

// FPO Pages
import FPODashboard from "./pages/fpo/FPODashboard";
import FPOMembers from "./pages/fpo/FPOMembers";
import FPOLots from "./pages/fpo/FPOLots";
import FPOMarketplace from "./pages/fpo/FPOMarketplace";
import FPOOffers from "./pages/fpo/FPOOffers";
import FPOContracts from "./pages/fpo/FPOContracts";
import FPOProfile from "./pages/fpo/FPOProfile";
import LandingPage from "./pages/LandingPage";

import PriceTrend from "./components/PriceTrend";
import "./App.css";

// Layout wrapper for authenticated pages
function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { user, token } = useContext(AuthContext);

  // If visitor is unauthenticated, render purely the outlet (for public landing) without platform app chrome
  if (!token || !user) {
    return <Outlet />;
  }

  return (
    <div className="min-h-screen w-full bg-gray-50 text-gray-900 flex flex-col lg:flex-row antialiased">
      {/* Sidebar */}
      <Sidebar
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
      />

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ease-in-out ${
          isCollapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        <Navbar onMenuToggle={() => setMobileMenuOpen((prev) => !prev)} />

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto min-w-0">
          <Outlet />
        </main>

        {/* Global Floating Voice Assistant for all authenticated roles */}
        <FloatingVoiceAssistant />

        {/* Global Address Management & Map Modals */}
        <AddressModalsHost />
      </div>
    </div>
  );
}

// Smart root handler that directs user according to their role or presents public landing
function HomeRoute() {
  const { user, token, loading } = useContext(AuthContext);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <LoadingState message="Verifying session..." />
      </div>
    );
  }

  if (!token || !user) {
    return <LandingPage />;
  }

  if (user.role === "buyer") {
    return <Navigate to="/buyer/dashboard" replace />;
  }

  if (user.role === "fpo") {
    return <Navigate to="/fpo/dashboard" replace />;
  }

  return <Dashboard />;
}

function UnifiedProfile() {
  const { user } = useContext(AuthContext);
  if (user?.role === "fpo") {
    return <FPOProfile />;
  }
  return <Profile />;
}

function FloatingLanguageGate() {
  const location = useLocation();
  const { user, token } = useContext(AuthContext);
  // LandingPage already renders LanguageSwitcher in its glassmorphic header
  if (location.pathname === "/" && (!token || !user)) return null;
  return <LanguageSwitcher variant="floating" />;
}

function App() {
  return (
    <AuthProvider>
      <AddressProvider>
        <BrowserRouter>
          <FloatingLanguageGate />
          <Routes>
          {/* Public Auth Routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/unauthorized" element={<Unauthorized />} />
          <Route path="/home" element={<Navigate to="/" replace />} />

          {/* Authenticated Platform App Layout */}
          <Route element={<AppLayout />}>
            {/* Smart Home Route */}
            <Route path="/" element={<HomeRoute />} />
            <Route path="/farmer/dashboard" element={<Navigate to="/" replace />} />
            <Route path="/best-opportunities" element={<Navigate to="/opportunities" replace />} />

            {/* Farmer Protected Routes */}
            <Route
              path="/sell"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <SellProduce />
                </ProtectedRoute>
              }
            />
            <Route
              path="/opportunities"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <Opportunities />
                </ProtectedRoute>
              }
            />
            <Route
              path="/offers"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <Offers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyers"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <Buyers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/transactions"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <Transactions />
                </ProtectedRoute>
              }
            />
            {/* User Profile Routes (accessible by all platform roles) */}
            <Route
              path="/profile"
              element={
                <ProtectedRoute allowedRoles={["farmer", "buyer", "fpo"]}>
                  <UnifiedProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/farmer/profile"
              element={
                <ProtectedRoute allowedRoles={["farmer", "buyer", "fpo"]}>
                  <Profile />
                </ProtectedRoute>
              }
            />

            {/* Buyer Protected Routes */}
            <Route
              path="/buyer/dashboard"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <BuyerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyer/requirements"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <BuyerRequirements />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyer/offers"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <BuyerOffers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyer/my-offers"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <BuyerMyOffers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyer/contracts"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <BuyerContracts />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyer/transactions"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <BuyerTransactions />
                </ProtectedRoute>
              }
            />

            {/* FPO Protected Routes */}
            <Route
              path="/fpo/dashboard"
              element={
                <ProtectedRoute allowedRoles={["fpo"]}>
                  <FPODashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fpo/members"
              element={
                <ProtectedRoute allowedRoles={["fpo"]}>
                  <FPOMembers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fpo/lots"
              element={
                <ProtectedRoute allowedRoles={["fpo"]}>
                  <FPOLots />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fpo/marketplace"
              element={
                <ProtectedRoute allowedRoles={["fpo"]}>
                  <FPOMarketplace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fpo/offers"
              element={
                <ProtectedRoute allowedRoles={["fpo"]}>
                  <FPOOffers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fpo/contracts"
              element={
                <ProtectedRoute allowedRoles={["fpo"]}>
                  <FPOContracts />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fpo/profile"
              element={
                <ProtectedRoute allowedRoles={["fpo"]}>
                  <FPOProfile />
                </ProtectedRoute>
              }
            />

            {/* Shared Authenticated Routes */}
            <Route
              path="/markets"
              element={
                <ProtectedRoute>
                  <MarketIntelligence />
                </ProtectedRoute>
              }
            />
            <Route
              path="/support"
              element={
                <ProtectedRoute>
                  <TrustSupport />
                </ProtectedRoute>
              }
            />
            <Route path="/price-trend-test" element={<PriceTrend />} />

            {/* Catch-all fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
      </AddressProvider>
    </AuthProvider>
  );
}

export default App;
