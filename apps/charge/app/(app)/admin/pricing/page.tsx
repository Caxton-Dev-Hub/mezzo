import { redirect } from 'next/navigation';

export default function PricingRedirect() {
  redirect('/admin/dashboard?tab=pricing');
}
