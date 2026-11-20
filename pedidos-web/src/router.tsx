import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AdminLayout } from './components/layout/admin-layout';
import { PublicLayout } from './components/layout/public-layout';
import { ProtectedRoute } from './components/protected-route';
import { StaffRoute } from './components/staff-route';
import { LoginPage } from './pages/login';
import { RegisterPage } from './pages/register';
import { VerifyEmailPage } from './pages/verify-email';
import { ForgotPasswordPage } from './pages/forgot-password';
import { ResetPasswordPage } from './pages/reset-password';
import { AcceptInvitationPage } from './pages/accept-invitation';
import { SessionsPage } from './pages/sessions';
import { TwoFactorPage } from './pages/two-factor';
import { CatalogPage } from './pages/catalog';
import { HomePage } from './pages/home';
import { ProductDetailPage } from './pages/product-detail';
import { OrdersPage } from './pages/orders';
import { CartPage } from './pages/cart';
import { CheckoutPage } from './pages/checkout';
import { AdminProductsPage } from './pages/admin/products';
import { AdminOrdersPage } from './pages/admin/orders';
import { AdminRecipesPage } from './pages/admin/recipes';
import { AdminIngredientsPage } from './pages/admin/ingredients';
import { AdminInvitationsPage } from './pages/admin/invitations';
import { NotFoundPage } from './pages/not-found';

/**
 * The two views of the app.
 *
 * The public one is the shop: the catalog, the cart, the checkout and the
 * account of the buyer. The administrative one is the panel of the business,
 * under `/admin`.
 *
 * The old `/vendor/*` addresses still work: they land on their new place
 * with a redirect, so no link that was saved or shared stays dead.
 */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'accept-invitation', element: <AcceptInvitationPage /> },
      { path: 'catalog', element: <CatalogPage /> },
      { path: 'catalog/:id', element: <ProductDetailPage /> },
      { path: 'cart', element: <CartPage /> },
      { path: 'checkout', element: <CheckoutPage /> },
      {
        path: 'orders',
        element: (
          <ProtectedRoute>
            <OrdersPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'sessions',
        element: (
          <ProtectedRoute>
            <SessionsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'two-factor',
        element: (
          <ProtectedRoute>
            <TwoFactorPage />
          </ProtectedRoute>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: '/admin',
    element: (
      <StaffRoute>
        <AdminLayout />
      </StaffRoute>
    ),
    children: [
      { index: true, element: <Navigate to="/admin/orders" replace /> },
      {
        path: 'orders',
        element: (
          <ProtectedRoute permission="canManageOrders">
            <AdminOrdersPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'products',
        element: (
          <ProtectedRoute permission="canPublishProducts">
            <AdminProductsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'recipes',
        element: (
          <ProtectedRoute permission="canManageCatalog">
            <AdminRecipesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'ingredients',
        element: (
          <ProtectedRoute permission="canManageCatalog">
            <AdminIngredientsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'invitations',
        element: (
          <ProtectedRoute permission="canManageStaff">
            <AdminInvitationsPage />
          </ProtectedRoute>
        ),
      },
    ],
  },
  /*
   * The old addresses of the panel. They answer with a redirect, not with a
   * page: the person lands on the new place of the same screen.
   */
  { path: '/vendor', element: <Navigate to="/admin/orders" replace /> },
  { path: '/vendor/orders', element: <Navigate to="/admin/orders" replace /> },
  { path: '/vendor/products', element: <Navigate to="/admin/products" replace /> },
  { path: '/vendor/recipes', element: <Navigate to="/admin/recipes" replace /> },
  {
    path: '/vendor/ingredients',
    element: <Navigate to="/admin/ingredients" replace />,
  },
  {
    path: '/vendor/invitations',
    element: <Navigate to="/admin/invitations" replace />,
  },
]);
