'use client';

import { useState } from 'react';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';
import { CustomerIdentityCard } from './customer-identity-card';
import { CustomerRecordForm } from './customer-record-form';
import { useCustomer } from '@/hooks/queries';
import { errorMessage } from '@/lib/utils';

export function CustomerRecordPanel({ userId }: { userId: string }) {
  const customer = useCustomer(userId);
  const [editing, setEditing] = useState(false);

  if (customer.isLoading) {
    return <Skeleton className="h-44 w-full rounded-2xl" />;
  }

  if (!customer.data) {
    return (
      <Alert
        tone="danger"
        title="Could not load the customer details"
        action={
          <Button type="button" size="sm" variant="secondary" onClick={() => void customer.refetch()}>
            Retry
          </Button>
        }
      >
        {errorMessage(customer.error, 'Try again in a moment.')}
      </Alert>
    );
  }

  if (editing) {
    return (
      <CustomerRecordForm
        identity={customer.data}
        onSaved={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
    );
  }

  if (!customer.data.record) {
    return (
      <Alert
        tone="warning"
        title="No photo or address yet"
        action={
          <Button type="button" size="sm" onClick={() => setEditing(true)}>
            Add customer details
          </Button>
        }
      >
        Staff must take both before this customer&apos;s first rental.
      </Alert>
    );
  }

  return <CustomerIdentityCard identity={customer.data} onEdit={() => setEditing(true)} />;
}
