import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AdminLayout } from './components/layout/admin-layout';
import { AuthLayout } from './components/layout/auth-layout';
import { PublicLayout } from './components/layout/public-layout';
import { ProtectedRoute } from './components/protected-route';
import { StaffRoute } from './components/staff-route';
import { LoginPage } from './pages/login';
import { RegisterPage } from './pages/register';
import { VerifyEmailPage } from './pages/verify-email';
import { ForgotPasswordPage } from './pages/forgot-password';
import { ResetPasswordPage } from './pages/reset-password';
import { TwoFactorPage } from './pages/two-factor';
import { CatalogPage } from './pages/catalog';
import { HomePage } from './pages/home';
import { ProductDetailPage } from './pages/product-detail';
import { OrdersPage } from './pages/orders';
import { CartPage } from './pages/cart';
import { CheckoutPage } from './pages/checkout';
import { AdminProductsPage } from './pages/admin/products';
import { AdminCategoriesPage } from './pages/admin/categories';
import { AdminOrdersPage } from './pages/admin/orders';
import { AdminRecipesPage } from './pages/admin/recipes';
import { AdminIngredientsPage } from './pages/admin/ingredients';
import { AdminPurchasesPage } from './pages/admin/purchases';
import { AdminSuppliersPage } from './pages/admin/suppliers';
import { AdminInventoryPage } from './pages/admin/inventory';
import { AdminMovementsPage } from './pages/admin/movements';
import { AdminPanelPage } from './pages/admin/panel';
import { AdminUsersPage } from './pages/admin/users';
import { AdminPasswordPage } from './pages/admin/password';
import { AdminProfilePage } from './pages/admin/profile';
import { NotFoundPage } from './pages/not-found';

/**
 * The three views of the app.
 *
 * The entrance is the door: the login of the buyer, the login of the team,
 * the registration and the recovery of the password. It has no header nor
 * footer of the shop. The public one is the shop: the catalog, the cart,
 * the checkout and the account of the buyer. The administrative one is the
 * panel of the business, under `/admin`.
 *
 * The old `/vendor/*` addresses still work: they land on their new place
 * with a redirect, so no link that was saved or shared stays dead.
 */
export const router = createBrowserRouter([
  {
    /*
     * The entrance of the app. It lives outside the shop: before the
     * session is open there is no catalog, no cart and no footer of the
     * shop, so these screens get their own layout.
     *
     * The group has no path of its own: each child carries its absolute
     * address, so `/login` and `/admin/login` live side by side without
     * renaming either of them.
     */
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/verify-email', element: <VerifyEmailPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      /*
       * The door of the team. It lives outside the panel: it is an entrance
       * for the people who work with the business, and it is open to the
       * visitors that are not signed in.
       *
       * The id is how the layout of the entrance knows which door it is
       * showing, without guessing from the address.
       */
      {
        path: '/admin/login',
        id: 'staff-entry',
        element: <LoginPage variant="staff" />,
      },
    ],
  },
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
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
        path: 'categories',
        element: (
          <ProtectedRoute permission="canManageCatalog">
            <AdminCategoriesPage />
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
        path: 'purchases',
        element: (
          <ProtectedRoute permission="canManageCatalog">
            <AdminPurchasesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'suppliers',
        element: (
          <ProtectedRoute permission="canManageCatalog">
            <AdminSuppliersPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'panel',
        element: (
          <ProtectedRoute permission="canManageCatalog">
            <AdminPanelPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'inventory',
        element: (
          <ProtectedRoute permission="canManageCatalog">
            <AdminInventoryPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'movements',
        element: (
          <ProtectedRoute permission="canManageCatalog">
            <AdminMovementsPage />
          </ProtectedRoute>
        ),
      },
      /*
       * "Costo real" is not part of the panel anymore. The address still
       * answers, with a redirect, so a link that was saved does not die.
       */
      { path: 'costs', element: <Navigate to="/admin/panel" replace /> },
      {
        path: 'users',
        element: (
          <ProtectedRoute permission="canManageStaff">
            <AdminUsersPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'password',
        element: (
          <ProtectedRoute permission="canManageStaff">
            <AdminPasswordPage />
          </ProtectedRoute>
        ),
      },
      /*
       * The profile of the person: the settings of her own account, inside
       * the panel. The two-step verification is mounted here too, so the
       * person does not leave the panel to change a setting of her own
       * account.
       */
      {
        path: 'profile',
        element: (
          <ProtectedRoute>
            <AdminProfilePage />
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
]);
