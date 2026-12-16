'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ProfileResponse } from '@mezzo/shared-types';
import { CalendarDays, IdCard, Mail, MapPin, Phone, ShieldCheck, Store } from 'lucide-react';
import { LazyPhoneVerificationModal } from '@/components/lazy';
import { ProfilePhotoUpload } from '@/components/profile-photo-upload';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { queryKeys } from '@/hooks/queries';
import { getMe, getProfile } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/utils';

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const profile = useQuery({ queryKey: queryKeys.profile, queryFn: getProfile });
  const me = useQuery({ queryKey: queryKeys.me, queryFn: getMe });
  const [phoneOpen, setPhoneOpen] = useState(false);

  const handleUploaded = (avatarUrl: string) => {
    queryClient.setQueryData<ProfileResponse>(queryKeys.profile, (current) =>
      current ? { ...current, avatarUrl } : current,
    );
  };

  const details = profile.data
    ? [
        { icon: Mail, label: 'Email', value: profile.data.email },
        { icon: ShieldCheck, label: 'Account type', value: profile.data.role.toLowerCase() },
        { icon: CalendarDays, label: 'Member since', value: formatDate(profile.data.memberSince) },
        ...(profile.data.businessName ? [{ icon: Store, label: 'Business', value: profile.data.businessName }] : []),
        ...(profile.data.location ? [{ icon: MapPin, label: 'Location', value: profile.data.location }] : []),
      ]
    : [];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Account" title="Profile" description="Your account details and photo." />

      {profile.isError ? (
        <Alert
          tone="danger"
          title="We couldn't load your profile"
          action={
            <Button size="sm" variant="secondary" onClick={() => void profile.refetch()}>
              Retry
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader title="Photo" description="Shown to shop staff when you rent." />
            <CardBody>
              {profile.isLoading || !profile.data ? (
                <div className="flex items-center gap-5">
                  <Skeleton className="h-24 w-24 rounded-full" />
                  <Skeleton className="h-8 w-32" />
                </div>
              ) : (
                <ProfilePhotoUpload currentPhotoUrl={profile.data.avatarUrl} onUploaded={handleUploaded} />
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Details"
              action={
                user?.isVerified ? (
                  <Badge tone="mint" dot>
                    Email verified
                  </Badge>
                ) : null
              }
            />
            <CardBody>
              {profile.isLoading ? (
                <div className="space-y-5">
                  {Array.from({ length: 3 }, (_, index) => (
                    <div key={index} className="flex gap-3">
                      <Skeleton className="h-9 w-9 rounded-lg" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-3 w-24" />
                        <Skeleton className="h-4 w-48" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <dl className="grid gap-5 sm:grid-cols-2">
                  {details.map(({ icon: Icon, label, value }) => (
                    <div key={label} className="flex gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink-2 text-fog">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs uppercase tracking-wider text-mute">{label}</dt>
                        <dd className="mt-0.5 truncate font-medium first-letter:uppercase">{value}</dd>
                      </div>
                    </div>
                  ))}
                </dl>
              )}
            </CardBody>
          </Card>

          <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mint/10 text-mint">
              <Phone className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="flex items-center gap-2 font-medium">
                Phone number
                {me.data ? (
                  <Badge tone={me.data.phoneVerified ? 'mint' : 'amber'} dot>
                    {me.data.phoneVerified ? 'Verified' : 'Not verified'}
                  </Badge>
                ) : null}
              </p>
              {me.isLoading ? (
                <Skeleton className="mt-1.5 h-4 w-40" />
              ) : (
                <p className="text-sm text-fog">
                  {me.data?.phoneVerified && me.data.phone
                    ? me.data.phone
                    : 'We text you a one-time code. Required before your first rental.'}
                </p>
              )}
            </div>
            {me.data && !me.data.phoneVerified ? (
              <Button variant="secondary" onClick={() => setPhoneOpen(true)}>
                Verify phone
              </Button>
            ) : null}
          </Card>

          <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mint/10 text-mint">
              <IdCard className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="font-medium">Identity verification</p>
              <p className="text-sm text-fog">Required once before your first rental.</p>
            </div>
            <ButtonLink href="/verify" variant="secondary">
              Verify identity
            </ButtonLink>
          </Card>
        </div>
      )}
      {phoneOpen ? (
        <LazyPhoneVerificationModal
          open
          onClose={() => setPhoneOpen(false)}
          onVerified={() => {
            setPhoneOpen(false);
            void queryClient.invalidateQueries({ queryKey: queryKeys.me });
          }}
        />
      ) : null}
    </div>
  );
}
