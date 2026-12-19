import Image from 'next/image';
import { ArrowRight, BatteryCharging, MapPin, QrCode, ShieldCheck, Undo2, Wallet } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { HomeQRCode } from '@/components/home-qr-code';
import { HomeNavActions } from '@/components/home-nav-actions';
import { API_BASE_URL, type PricingResponse } from '@/lib/api-client';
import { formatKoboCompact } from '@/lib/money';
import { formatHours } from '@/lib/utils';

export const revalidate = 300;

async function loadPricing(): Promise<PricingResponse | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/rentals/pricing`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4000),
    });
    return response.ok ? ((await response.json()) as PricingResponse) : null;
  } catch {
    return null;
  }
}

const STEPS = [
  {
    icon: ShieldCheck,
    title: 'Verify once',
    body: 'Create an account and confirm your phone and ID. It takes a few minutes and you only do it once.',
  },
  {
    icon: QrCode,
    title: 'Scan and go',
    body: 'Scan the code on any available powerbank at a partner shop. Your rental starts immediately.',
  },
  {
    icon: Undo2,
    title: 'Return anywhere',
    body: 'Bring it back to any Mezzo Charge shop. Staff check it in and your rental closes.',
  },
];

export default async function HomePage() {
  const pricing = await loadPricing();
  const period = pricing ? formatHours(pricing.rental_duration_ms) : null;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-ink/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Image src="/mezzo-mark.svg" alt="" width={28} height={28} priority />
            <span className="font-display text-xl leading-none">
              Mezzo <span className="italic text-mint">Charge</span>
            </span>
          </div>
          <HomeNavActions />
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid grid-cols-1 max-w-7xl items-center gap-12 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:pt-24">
          <div className="animate-rise-in">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-mint/20 bg-mint/5 px-3 py-1 text-xs font-medium text-mint-deep">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-mint" />
              Powerbanks available now
            </p>
            <h1 className="font-display text-5xl leading-[1.02] sm:text-7xl">
              Never run out of <span className="italic text-mint">battery</span> again.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-fog">
              Rent a fully charged powerbank from a partner shop near you, keep your phone alive while you are out,
              and return it to any Mezzo Charge location.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <ButtonLink href="/register" size="lg">
                Start renting
                <ArrowRight className="h-4 w-4" />
              </ButtonLink>
              <ButtonLink href="/login" size="lg" variant="secondary">
                I already have an account
              </ButtonLink>
            </div>
            {pricing ? (
              <p className="mt-6 text-sm text-mute">
                From <span className="font-medium text-vellum">{formatKoboCompact(pricing.base_rate_amount)}</span>{' '}
                for {period}. No deposit.
              </p>
            ) : null}
          </div>

          <div className="relative animate-rise-in [animation-delay:120ms]">
            <div className="absolute -inset-4 sm:-inset-6 rounded-[2.5rem] bg-gradient-to-br from-mint/15 via-transparent to-buyer/10 blur-2xl" />
            <div className="relative rounded-3xl border border-line bg-surface p-6 shadow-float">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-mute">Active rental</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/20 bg-mint/10 px-2.5 py-0.5 text-xs font-medium text-mint-deep">
                  <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-mint" />
                  Charging
                </span>
              </div>
              <div className="mt-6 flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-mint/10 text-mint">
                  <BatteryCharging className="h-7 w-7" />
                </div>
                <div>
                  <p className="font-display text-3xl">Powerbank #07</p>
                  <p className="flex items-center gap-1 text-sm text-fog">
                    <MapPin className="h-3.5 w-3.5" /> Partner shop
                  </p>
                </div>
              </div>
              <div className="mt-6">
                <div className="mb-1.5 flex justify-between text-xs text-fog">
                  <span>18h 20m left</span>
                  <span>{period ? `${period} rental` : 'Rental period'}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-ink-2">
                  <div className="h-full w-1/4 rounded-full bg-mint" />
                </div>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-surface-2 p-3">
                  <p className="text-xs text-mute">Charged</p>
                  <p className="font-medium tabular">
                    {pricing ? formatKoboCompact(pricing.base_rate_amount) : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-2 p-3">
                  <p className="text-xs text-mute">Return to</p>
                  <p className="font-medium">Any shop</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-line/70 bg-surface/60">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-mute">How it works</p>
            <h2 className="mt-2 font-display text-4xl sm:text-5xl">Three steps to a full battery</h2>
            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {STEPS.map(({ icon: Icon, title, body }, index) => (
                <div key={title} className="reveal rounded-2xl border border-line bg-surface p-7 shadow-card">
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-mint/10 text-mint">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs text-mute">0{index + 1}</span>
                  </div>
                  <h3 className="mt-6 font-display text-2xl">{title}</h3>
                  <p className="mt-2 text-fog">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="grid grid-cols-1 items-center gap-10 rounded-3xl border border-line bg-vellum p-8 text-ink shadow-float sm:p-12 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink/60">Pricing</p>
              <h2 className="mt-2 font-display text-4xl sm:text-5xl">Simple, upfront pricing</h2>
              <p className="mt-4 max-w-lg text-ink/70">
                One flat charge per rental, paid from your Mezzo wallet. If you keep it longer, a small hourly fee
                applies, and it is capped so you always know the most you could pay.
              </p>
              <ButtonLink href="/register" variant="primary" size="lg" className="mt-8">
                Create your account
              </ButtonLink>
            </div>
            <dl className="grid grid-cols-1 gap-3">
              {[
                {
                  icon: BatteryCharging,
                  label: period ? `Base rate · ${period}` : 'Base rate',
                  value: pricing ? formatKoboCompact(pricing.base_rate_amount) : 'See in app',
                },
                {
                  icon: Wallet,
                  label: 'Each extra hour',
                  value: pricing ? formatKoboCompact(pricing.hourly_overage_amount) : 'See in app',
                },
                {
                  icon: ShieldCheck,
                  label: 'Overdue fees capped at',
                  value: pricing ? formatKoboCompact(pricing.max_overage_amount) : 'See in app',
                },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-center gap-4 rounded-2xl bg-ink/[0.06] p-4">
                  <Icon className="h-5 w-5 text-mint" />
                  <dt className="flex-1 text-sm text-ink/70">{label}</dt>
                  <dd className="font-display text-2xl tabular">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-4 pb-24 text-center sm:px-6">
          <h2 className="font-display text-3xl">Open Mezzo Charge on your phone</h2>
          <p className="mt-2 text-fog">Scan to get the app link on the go.</p>
          <div className="mx-auto mt-8 max-w-xs">
            <HomeQRCode />
          </div>
        </section>
      </main>

      <footer className="border-t border-line/70 py-8 text-center text-sm text-mute">
        © {new Date().getFullYear()} Mezzo Charge · Part of the Mezzo ecosystem
      </footer>
    </div>
  );
}
