import type { ReactNode } from 'react';
import { BottomNav } from '@/components/customer/BottomNav';
import { CartProvider } from '@/components/customer/CartProvider';
import { CustomerFooter } from '@/components/customer/CustomerFooter';
import { CustomerHeader } from '@/components/customer/CustomerHeader';

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <CartProvider>
      <div className="flex min-h-screen flex-col">
        <CustomerHeader />
        <main className="flex-1">{children}</main>
        <CustomerFooter />
        <BottomNav />
      </div>
    </CartProvider>
  );
}
