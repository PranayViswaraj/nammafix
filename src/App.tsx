import { useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Layout, RequireRole } from './components/Layout'
import { AuthProvider } from './lib/auth'
import { BackToTop, ErrorBoundary, NotFound, Ripple, ToastHost } from './components/Extras2'
import { track } from './lib/analytics'
import { AdminLayout, AdminBookings, Customers, Dashboard } from './pages/admin/Admin'
import { AdminCatalogue } from './pages/admin/AdminCatalogue'
import { AdminPayments, AdminSettlements } from './pages/admin/AdminMoney'
import { AdminAudit, AdminReviews, AdminSettings, AdminSupport } from './pages/admin/AdminOps'
import { AdminTechnicians } from './pages/admin/AdminTech'
import { ForgotPassword, Login, Register, ResetPassword } from './pages/auth/Auth'
import { AccountLayout, Addresses, Bookings, Notifications, Profile } from './pages/customer/Account'
import BookingDetail from './pages/customer/BookingDetail'
import Book from './pages/customer/Book'
import Support from './pages/customer/Support'
import { CategoryPage, AreaPage, ServiceDetail, Services } from './pages/public/Catalogue'
import Home from './pages/public/Home'
import { About, BecomeTechnician, Contact, Help, HowItWorks, Policy } from './pages/public/Static'
import { Earnings, Jobs, TechProfile, TechnicianLayout } from './pages/technician/Technician'

function PageViews() { const l = useLocation(); useEffect(() => { track('page_view') }, [l.pathname]); return null }

export default function App() {
  return <BrowserRouter basename={import.meta.env.BASE_URL}><AuthProvider><ErrorBoundary><PageViews /><ToastHost /><BackToTop /><Ripple /><Routes><Route element={<Layout />}>
    <Route index element={<Home />} /><Route path="services" element={<Services />} /><Route path="services/:slug" element={<CategoryPage />} />
    <Route path="service/:slug" element={<ServiceDetail />} /><Route path="areas/:id" element={<AreaPage />} />
    <Route path="about" element={<About />} /><Route path="how-it-works" element={<HowItWorks />} /><Route path="contact" element={<Contact />} /><Route path="help" element={<Help />} />
    <Route path="faqs" element={<Help />} /><Route path="become-a-technician" element={<BecomeTechnician />} />
    <Route path="terms" element={<Policy id="terms" />} /><Route path="privacy" element={<Policy id="privacy" />} />
    <Route path="cancellation-policy" element={<Policy id="cancellation-policy" />} /><Route path="refund-policy" element={<Policy id="refund-policy" />} />
    <Route path="login" element={<Login />} /><Route path="register" element={<Register />} /><Route path="forgot-password" element={<ForgotPassword />} /><Route path="reset-password" element={<ResetPassword />} />
    <Route path="book/:slug" element={<RequireRole><Book /></RequireRole>} />
    <Route path="support" element={<RequireRole><Support /></RequireRole>} />
    <Route path="account" element={<RequireRole><AccountLayout /></RequireRole>}><Route index element={<Bookings />} /><Route path="addresses" element={<Addresses />} /><Route path="profile" element={<Profile />} /><Route path="notifications" element={<Notifications />} /><Route path="bookings/:id" element={<BookingDetail />} /></Route>
    <Route path="technician" element={<RequireRole><TechnicianLayout /></RequireRole>}><Route index element={<Jobs />} /><Route path="profile" element={<TechProfile />} /><Route path="earnings" element={<Earnings />} /><Route path="jobs/:id" element={<BookingDetail />} /></Route>
    <Route path="admin" element={<RequireRole role="ADMIN"><AdminLayout /></RequireRole>}><Route index element={<Dashboard />} /><Route path="bookings" element={<AdminBookings />} /><Route path="bookings/:id" element={<BookingDetail />} /><Route path="technicians" element={<AdminTechnicians />} /><Route path="catalogue" element={<AdminCatalogue />} />
      <Route path="payments" element={<AdminPayments />} /><Route path="settlements" element={<AdminSettlements />} /><Route path="support" element={<AdminSupport />} /><Route path="reviews" element={<AdminReviews />} /><Route path="customers" element={<Customers />} /><Route path="settings" element={<AdminSettings />} /><Route path="audit" element={<AdminAudit />} /></Route>
    <Route path="*" element={<NotFound />} />
  </Route></Routes></ErrorBoundary></AuthProvider></BrowserRouter>
}
