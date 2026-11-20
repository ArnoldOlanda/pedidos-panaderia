import { createBrowserRouter, Navigate } from 'react-router-dom';
import { Layout } from './components/layout';
import { ProtectedRoute } from './components/protected-route';
import { LoginPage } from './pages/login';
import { RegisterPage } from './pages/register';
import { VerifyEmailPage } from './pages/verify-email';
import { ForgotPasswordPage } from './pages/forgot-password';
import { ResetPasswordPage } from './pages/reset-password';
import { AcceptInvitationPage } from './pages/accept-invitation';
import { SessionsPage } from './pages/sessions';
import { TwoFactorPage } from './pages/two-factor';
import { CatalogPage } from './pages/catalog';
import { ProductDetailPage } from './pages/product-detail';
import { OrdersPage } from './pages/orders';
import { CartPage } from './pages/cart';
import { CheckoutPage } from './pages/checkout';
import { VendorProductsPage } from './pages/vendor/products';
import { VendorOrdersPage } from './pages/vendor/orders';
import { VendorRecipesPage } from './pages/vendor/recipes';
import { VendorIngredientsPage } from './pages/vendor/ingredients';
import { VendorInvitationsPage } from './pages/vendor/invitations';
import { NotFoundPage } from './pages/not-found';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/catalog" replace /> },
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
      {
        path: 'vendor/recipes',
        element: (
          <ProtectedRoute permission="canManageCatalog">
            <VendorRecipesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'vendor/ingredients',
        element: (
          <ProtectedRoute permission="canManageCatalog">
            <VendorIngredientsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'vendor/products',
        element: (
          <ProtectedRoute permission="canPublishProducts">
            <VendorProductsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'vendor/orders',
        element: (
          <ProtectedRoute permission="canManageOrders">
            <VendorOrdersPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'vendor/invitations',
        element: (
          <ProtectedRoute permission="canManageStaff">
            <VendorInvitationsPage />
          </ProtectedRoute>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
