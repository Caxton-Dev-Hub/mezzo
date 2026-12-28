import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { EscrowDetailResponse, EscrowRole, EscrowState } from '@mezzo/shared-types';
import { ActionBar } from '../components/escrow/action-bar';
import { renderWithProviders } from './render-with-providers';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const { acceptEscrowTermsMock } = vi.hoisted(() => ({ acceptEscrowTermsMock: vi.fn() }));

vi.mock('../lib/escrow-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/escrow-client')>()),
  acceptEscrowTerms: acceptEscrowTermsMock,
}));

const BUYER_ID = 'buyer-id';
const SELLER_ID = 'seller-id';

function makeEscrow(
  state: EscrowState,
  options: {
    twoParties?: boolean;
    buyerAccepted?: boolean;
    sellerAccepted?: boolean;
  } = {},
): EscrowDetailResponse {
  const { twoParties = true, buyerAccepted = false, sellerAccepted = false } = options;

  const parties: EscrowDetailResponse['parties'] = [
    { userId: BUYER_ID, role: 'BUYER', termsAcceptedAt: buyerAccepted ? new Date() : null },
  ];
  if (twoParties) {
    parties.push({
      userId: SELLER_ID,
      role: 'SELLER',
      termsAcceptedAt: sellerAccepted ? new Date() : null,
    });
  }

  return {
    id: 'escrow-1',
    code: 'ESC-000001',
    state,
    version: 1,
    terms: {
      price: { amount: 100_000, currency: 'NGN' },
      inspectionWindowHours: 48,
      deliveryMethod: 'courier',
      itemDescription: 'A vintage camera',
      feeBps: 50,
      feeCapAmount: 750_000,
      requiresVerification: false,
      agreementText: null,
    },
    parties,
    trackingReference: null,
    deliveredAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe('ActionBar', () => {
  it.each<[EscrowState, EscrowRole, string, boolean]>([
    ['FUNDED', 'SELLER', 'Mark as shipped', true],
    ['FUNDED', 'BUYER', 'Mark as shipped', false],
    ['SHIPPED', 'BUYER', 'Confirm delivery', true],
    ['SHIPPED', 'SELLER', 'Confirm delivery', false],
    ['DELIVERED', 'BUYER', 'Release funds', true],
    ['DELIVERED', 'SELLER', 'Release funds', false],
  ])('in %s as %s, shows "%s": %s', (state, role, actionLabel, shouldShow) => {
    const escrow = makeEscrow(state);
    const currentUserId = role === 'BUYER' ? BUYER_ID : SELLER_ID;

    renderWithProviders(<ActionBar escrow={escrow} currentUserId={currentUserId} />);

    if (shouldShow) {
      expect(screen.getByRole('button', { name: actionLabel })).toBeInTheDocument();
    } else {
      expect(screen.queryByRole('button', { name: actionLabel })).not.toBeInTheDocument();
    }
  });

  it.each<[EscrowState, EscrowRole, boolean]>([
    ['AGREED', 'BUYER', true],
    ['AGREED', 'SELLER', false],
    ['PENDING_COUNTERPARTY', 'BUYER', false],
    ['FUNDED', 'BUYER', false],
  ])('in %s as %s, offers the funding entry point: %s', (state, role, shouldShow) => {
    const currentUserId = role === 'BUYER' ? BUYER_ID : SELLER_ID;
    renderWithProviders(<ActionBar escrow={makeEscrow(state)} currentUserId={currentUserId} />);

    const link = screen.queryByRole('link', { name: 'Fund escrow' });
    if (shouldShow) {
      expect(link).toHaveAttribute('href', '/escrow/escrow-1/fund');
    } else {
      expect(link).not.toBeInTheDocument();
    }
  });

  it('tells the seller the buyer still has to fund an AGREED escrow', () => {
    renderWithProviders(<ActionBar escrow={makeEscrow('AGREED')} currentUserId={SELLER_ID} />);
    expect(screen.getByText(/waiting for the buyer to fund/i)).toBeInTheDocument();
  });

  it.each<[EscrowState, EscrowRole, boolean]>([
    ['FUNDED', 'BUYER', true],
    ['FUNDED', 'SELLER', false],
    ['SHIPPED', 'BUYER', true],
    ['SHIPPED', 'SELLER', false],
    ['DELIVERED', 'BUYER', true],
    ['DELIVERED', 'SELLER', false],
  ])(
    'in %s as %s, offers "Raise a dispute" so a buyer can dispute before delivery too: %s',
    (state, role, shouldShow) => {
      const escrow = makeEscrow(state);
      const currentUserId = role === 'BUYER' ? BUYER_ID : SELLER_ID;
      renderWithProviders(<ActionBar escrow={escrow} currentUserId={currentUserId} />);

      if (shouldShow) {
        expect(screen.getByRole('button', { name: 'Raise a dispute' })).toBeInTheDocument();
      } else {
        expect(screen.queryByRole('button', { name: 'Raise a dispute' })).not.toBeInTheDocument();
      }
    },
  );

  it('offers Accept terms to a party who has not yet accepted in PENDING_COUNTERPARTY', () => {
    const escrow = makeEscrow('PENDING_COUNTERPARTY', { buyerAccepted: false });
    renderWithProviders(<ActionBar escrow={escrow} currentUserId={BUYER_ID} />);
    expect(screen.getByRole('button', { name: 'Accept terms' })).toBeInTheDocument();
  });

  it('requires checking the agreement before the accept-terms confirmation can be submitted', async () => {
    const escrow = makeEscrow('PENDING_COUNTERPARTY', { buyerAccepted: false });
    escrow.terms = { ...escrow.terms!, agreementText: 'Buyer pays for return shipping.' };
    renderWithProviders(<ActionBar escrow={escrow} currentUserId={BUYER_ID} />);

    await userEvent.click(screen.getByRole('button', { name: 'Accept terms' }));

    expect(screen.getByText('Buyer pays for return shipping.')).toBeInTheDocument();
    const confirmButtons = screen.getAllByRole('button', { name: 'Accept terms' });
    const confirmButton = confirmButtons[confirmButtons.length - 1];
    expect(confirmButton).toBeDisabled();

    await userEvent.click(screen.getByRole('checkbox'));
    expect(confirmButton).not.toBeDisabled();
  });

  it('accepts the version of the terms the viewer opened', async () => {
    acceptEscrowTermsMock.mockResolvedValue(makeEscrow('AGREED'));
    const escrow = { ...makeEscrow('PENDING_COUNTERPARTY'), version: 4 };
    renderWithProviders(<ActionBar escrow={escrow} currentUserId={BUYER_ID} />);

    await userEvent.click(screen.getByRole('button', { name: 'Accept terms' }));
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getAllByRole('button', { name: 'Accept terms' }).at(-1)!);

    expect(acceptEscrowTermsMock).toHaveBeenCalledWith('escrow-1', { version: 4 });
  });

  it('blocks the confirmation when the terms change while it is open', async () => {
    const escrow = { ...makeEscrow('PENDING_COUNTERPARTY'), version: 4 };
    const { rerender } = renderWithProviders(
      <ActionBar escrow={escrow} currentUserId={BUYER_ID} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Accept terms' }));
    await userEvent.click(screen.getByRole('checkbox'));

    rerender(<ActionBar escrow={{ ...escrow, version: 5 }} currentUserId={BUYER_ID} />);

    expect(screen.getByText(/the terms changed while this was open/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Accept terms' }).at(-1)).toBeDisabled();
  });

  it('shows a waiting message instead of Accept terms once the viewer already accepted', () => {
    const escrow = makeEscrow('PENDING_COUNTERPARTY', { buyerAccepted: true });
    renderWithProviders(<ActionBar escrow={escrow} currentUserId={BUYER_ID} />);
    expect(screen.queryByRole('button', { name: 'Accept terms' })).not.toBeInTheDocument();
    expect(screen.getByText(/waiting for the other party/i)).toBeInTheDocument();
  });

  it.each<[EscrowState, boolean]>([
    ['PENDING_COUNTERPARTY', true],
    ['AGREED', true],
    ['DELIVERED', false],
  ])('cancel is available in %s: %s', (state, shouldShow) => {
    renderWithProviders(<ActionBar escrow={makeEscrow(state)} currentUserId={BUYER_ID} />);
    if (shouldShow) {
      expect(screen.getByRole('button', { name: 'Cancel escrow' })).toBeInTheDocument();
    } else {
      expect(screen.queryByRole('button', { name: 'Cancel escrow' })).not.toBeInTheDocument();
    }
  });

  it('offers the seller a way to withdraw once funds are released', () => {
    const escrow = makeEscrow('RELEASED');
    renderWithProviders(<ActionBar escrow={escrow} currentUserId={SELLER_ID} />);

    expect(screen.getByText(/funds were released to your wallet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Withdraw funds' })).toHaveAttribute('href', '/wallet');
  });

  it.each<[EscrowState, RegExp]>([
    ['RELEASED', /funds were released to the seller/i],
    ['REFUNDED', /funds were refunded to the buyer/i],
    ['CANCELLED', /this escrow was cancelled/i],
    ['DISPUTED', /frozen while an arbiter reviews/i],
  ])('offers no actions in %s, and explains why instead', (state, expectedMessage) => {
    renderWithProviders(<ActionBar escrow={makeEscrow(state)} currentUserId={BUYER_ID} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText(expectedMessage)).toBeInTheDocument();
  });
});
