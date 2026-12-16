import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { AppProvider, useApp } from './context/AppContext';
import Splash from './pages/Splash';
import Login from './pages/Login';
import Signup from './pages/Signup';
import SetupPet from './pages/SetupPet';
import SetupParent from './pages/SetupParent';
import SetupPrefs from './pages/SetupPrefs';
import Discover from './pages/Discover';
import Matches from './pages/Matches';
import Chat from './pages/Chat';
import Profile from './pages/Profile';
import Notifications from './pages/Notifications';
import { AdminGate } from './pages/admin/AdminLayout';
import AddToHomeScreenPrompt from './components/AddToHomeScreenPrompt';
import AdminOverview from './pages/admin/AdminOverview';
import AdminUsers from './pages/admin/AdminUsers';
import AdminStaff from './pages/admin/AdminStaff';
import AdminDeletedUsers from './pages/admin/AdminDeletedUsers';
import AdminReports from './pages/admin/AdminReports';

function ProtectedRoute({ children, requireSetup = true }: { children: React.ReactNode; requireSetup?: boolean }) {
  const { isLoggedIn, user, ready } = useApp();
  if (!ready) {
    return (
      <div className="app-shell" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <p>Loading…</p>
      </div>
    );
  }
  if (!isLoggedIn) return <Navigate to="/login" replace />;
  if (requireSetup && !user.setupComplete) {
    const step = user.onboardingStep ?? 'pet';
    if (step === 'pet') return <Navigate to="/setup/pet" replace />;
    if (step === 'parent') return <Navigate to="/setup/parent" replace />;
    if (step === 'prefs') return <Navigate to="/setup/prefs" replace />;
  }
  return <>{children}</>;
}

function AuthRedirect({ children }: { children: React.ReactNode }) {
  const { isLoggedIn, user, ready } = useApp();
  if (!ready) return null;
  if (isLoggedIn) {
    if (!user.setupComplete) {
      const step = user.onboardingStep ?? 'pet';
      return <Navigate to={`/setup/${step === 'done' ? 'pet' : step}`} replace />;
    }
    return <Navigate to="/discover" replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <AnimatePresence mode="wait">
      <Routes>
        <Route path="/" element={<Splash />} />
        <Route
          path="/login"
          element={
            <AuthRedirect>
              <Login />
            </AuthRedirect>
          }
        />
        <Route
          path="/signup"
          element={
            <AuthRedirect>
              <Signup />
            </AuthRedirect>
          }
        />
        <Route
          path="/setup/pet"
          element={
            <ProtectedRoute requireSetup={false}>
              <SetupPet />
            </ProtectedRoute>
          }
        />
        <Route
          path="/setup/parent"
          element={
            <ProtectedRoute requireSetup={false}>
              <SetupParent />
            </ProtectedRoute>
          }
        />
        <Route
          path="/setup/prefs"
          element={
            <ProtectedRoute requireSetup={false}>
              <SetupPrefs />
            </ProtectedRoute>
          }
        />
        <Route
          path="/discover"
          element={
            <ProtectedRoute>
              <Discover />
            </ProtectedRoute>
          }
        />
        <Route
          path="/matches"
          element={
            <ProtectedRoute>
              <Matches />
            </ProtectedRoute>
          }
        />
        <Route
          path="/chat/:matchId"
          element={
            <ProtectedRoute>
              <Chat />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <Notifications />
            </ProtectedRoute>
          }
        />
        <Route path="/admin" element={<AdminGate />}>
          <Route index element={<AdminOverview />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="admins" element={<AdminStaff />} />
          <Route path="deleted" element={<AdminDeletedUsers />} />
          <Route path="reports" element={<AdminReports />} />
        </Route>
        <Route path="/setup" element={<Navigate to="/setup/pet" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
        <AddToHomeScreenPrompt />
      </BrowserRouter>
    </AppProvider>
  );
}
