import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ScrollManager } from './components/ScrollManager';
import { SeoHead } from './components/SeoHead';
import { AppProvider } from './context/AppContext';
import { SEO_BRAND } from './lib/seo';
import { HomePage } from './pages/HomePage';

const AllToolsPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.AllToolsPage })),
);
const CategoriesPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.CategoriesPage })),
);
const CategoryDetailPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.CategoryDetailPage })),
);
const PopularPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.PopularPage })),
);
const FavouritesPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.FavouritesPage })),
);
const ToolPage = lazy(() =>
  import('./pages/ToolPage').then((m) => ({ default: m.ToolPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/InfoAndSettingsPages').then((m) => ({ default: m.SettingsPage })),
);
const AboutPage = lazy(() =>
  import('./pages/InfoAndSettingsPages').then((m) => ({ default: m.AboutPage })),
);
const PrivacyPage = lazy(() =>
  import('./pages/InfoAndSettingsPages').then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import('./pages/InfoAndSettingsPages').then((m) => ({ default: m.TermsPage })),
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const UserDashboardPage = lazy(() =>
  import('./pages/UserDashboardPage').then((m) => ({ default: m.UserDashboardPage })),
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);

const AppShell: React.FC = () => {
  const location = useLocation();
  const isToolWorkspace = location.pathname.startsWith('/tool/');

  return (
    <div className="min-h-screen flex flex-col saas-ambient-bg text-slate-900 dark:text-slate-100">
      <ScrollManager />
      <Navbar />
      <main className="flex-1">
        <ErrorBoundary>
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-24 text-sm text-slate-500 gap-2">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Loading...</span>
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/tools" element={<AllToolsPage />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/category/:slug" element={<CategoryDetailPage />} />
              <Route path="/tool/:slug" element={<ToolPage />} />
              <Route path="/popular" element={<PopularPage />} />
              <Route path="/favourites" element={<FavouritesPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/dashboard" element={<UserDashboardPage />} />
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route
                path="*"
                element={
                  <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
                    <SeoHead
                      title={`Page Not Found — ${SEO_BRAND}`}
                      description={`The requested page could not be found on ${SEO_BRAND}.`}
                      canonicalPath={null}
                      robots="noindex, nofollow"
                      structuredData={null}
                    />
                    <h1 className="text-2xl font-bold">Page Not Found</h1>
                    <Link
                      to="/"
                      className="inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
                    >
                      Back to Home
                    </Link>
                  </div>
                }
              />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      {!isToolWorkspace && <Footer />}
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </BrowserRouter>
  );
}
