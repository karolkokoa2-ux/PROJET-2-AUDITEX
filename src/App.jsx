import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { Layout } from './components/Layout.jsx';
import { Spinner, Toast } from './components/UI.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { ProduitsPage } from './pages/ProduitsPage.jsx';
import { CategoriesPage } from './pages/CategoriesPage.jsx';
import { UnitesPage } from './pages/UnitesPage.jsx';
import { VentesPage } from './pages/VentesPage.jsx';
import { CaissesPage } from './pages/CaissesPage.jsx';
import { ClientsPage } from './pages/ClientsPage.jsx';
import { UtilisateursPage } from './pages/UtilisateursPage.jsx';
import { BoutiquesPage } from './pages/BoutiquesPage.jsx';
import { RapportsPage } from './pages/RapportsPage.jsx';
import { DepensesPage } from './pages/DepensesPage.jsx';
import { ImporterCsvPage } from './pages/ImporterCsvPage.jsx';
import { PublicCatalogPage } from './pages/PublicCatalogPage.jsx';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9]">
        <Spinner />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  const { toast, dismissToast, user } = useAuth();

  return (
    <>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
        <Route path="/catalogue/:slug" element={<PublicCatalogPage />} />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="produits" element={<ProduitsPage />} />
          <Route
            path="categories"
            element={
              <ProtectedRoute roles={['admin', 'gerant']}>
                <CategoriesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="unites"
            element={
              <ProtectedRoute roles={['admin', 'gerant']}>
                <UnitesPage />
              </ProtectedRoute>
            }
          />
          <Route path="ventes" element={<VentesPage />} />
          <Route path="caisses" element={<CaissesPage />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route
            path="utilisateurs"
            element={
              <ProtectedRoute roles={['admin', 'gerant']}>
                <UtilisateursPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="boutiques"
            element={
              <ProtectedRoute roles={['admin']}>
                <BoutiquesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="rapports"
            element={
              <ProtectedRoute roles={['admin']}>
                <RapportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="depenses"
            element={
              <ProtectedRoute roles={['admin']}>
                <DepensesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="importer-csv"
            element={
              <ProtectedRoute roles={['admin']}>
                <ImporterCsvPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}
