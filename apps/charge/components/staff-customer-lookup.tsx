'use client';

import { useState } from 'react';
import { CustomerRecordPanel } from './customer-record-panel';
import { Alert } from './ui/alert';
import { Card, CardBody, CardHeader } from './ui/card';
import { UserSearchInput } from './user-search-input';
import { useCustomerByEmail } from '@/hooks/queries';

export function StaffCustomerLookup() {
  const [email, setEmail] = useState('');
  const { customerId, notFound } = useCustomerByEmail(email);

  return (
    <Card>
      <CardHeader
        title="Customer details"
        description="Take a customer's photo, address and other details, or check the ones already saved."
      />
      <CardBody className="space-y-5">
        <UserSearchInput id="lookupEmail" value={email} onChange={setEmail} />
        {customerId ? <CustomerRecordPanel key={customerId} userId={customerId} /> : null}
        {notFound ? (
          <Alert tone="warning" title="No customer with that email">
            They need a Mezzo account with a verified email first.
          </Alert>
        ) : null}
      </CardBody>
    </Card>
  );
}
