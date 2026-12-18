import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConnectWalletButton } from '../components/stellar/connect-wallet-button';
import { renderWithProviders } from './render-with-providers';
import { useAuthStore } from '../lib/auth-store';
import {
  WalletAccountMismatchError,
  WalletSignatureUnsupportedError,
  WalletUnavailableError,
} from '../lib/stellar-wallet';

const ACCOUNT_ID = 'GABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUV';
const OTHER_ACCOUNT_ID = 'GZYXWVUTSRQPONMLKJIHGFEDCBA765432ZYXWVUTSRQPONMLKJIHGFED';
const SIGNATURE = 'c2lnbmF0dXJlLWJ5dGVz';
const CHALLENGE_MESSAGE = 'localhost wants you to link this Stellar account.';

const getStellarRailConfig = vi.fn<(...args: unknown[]) => unknown>();
const getStellarWallet = vi.fn<(...args: unknown[]) => unknown>();
const requestStellarLinkChallenge = vi.fn<(...args: unknown[]) => unknown>();
const linkStellarWallet = vi.fn<(...args: unknown[]) => unknown>();
const unlinkStellarWallet = vi.fn<(...args: unknown[]) => unknown>();

const connectWallet = vi.fn<(...args: unknown[]) => unknown>();
const signWalletMessage = vi.fn<(...args: unknown[]) => unknown>();
const restoreWalletAddress = vi.fn<(...args: unknown[]) => unknown>();
const disconnectWallet = vi.fn<(...args: unknown[]) => unknown>();

vi.mock('../lib/stellar-client', () => ({
  getStellarRailConfig: () => getStellarRailConfig(),
  getStellarWallet: () => getStellarWallet(),
  requestStellarLinkChallenge: (accountId: string) => requestStellarLinkChallenge(accountId),
  linkStellarWallet: (dto: unknown) => linkStellarWallet(dto),
  unlinkStellarWallet: () => unlinkStellarWallet(),
}));

vi.mock('../lib/stellar-wallet', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/stellar-wallet')>();

  return {
    ...actual,
    connectWallet: (network: string) => connectWallet(network),
    signWalletMessage: (network: string, address: string, message: string) =>
      signWalletMessage(network, address, message),
    restoreWalletAddress: (network: string) => restoreWalletAddress(network),
    disconnectWallet: () => disconnectWallet(),
  };
});

function authenticate() {
  useAuthStore.setState({
    status: 'authenticated',
    user: { 
      id: 'user-1', 
      email: 'buyer@example.com', 
      role: 'USER',
      emailVerified: true,
      createdAt: new Date(),
      avatarUrl: null,
      phone: null,
      phoneVerified: false,
    },
  } as never);
}

const LINKED_ACCOUNT = { accountId: ACCOUNT_ID, network: 'testnet', linkedAt: new Date() };

describe('ConnectWalletButton', () => {
  beforeEach(() => {
    getStellarRailConfig.mockReset().mockResolvedValue({
      enabled: true,
      simulated: false,
      network: 'testnet',
      asset: { code: 'USDC', issuer: OTHER_ACCOUNT_ID },
    });
    getStellarWallet.mockReset().mockResolvedValue(null);
    requestStellarLinkChallenge.mockReset().mockResolvedValue({
      accountId: ACCOUNT_ID,
      message: CHALLENGE_MESSAGE,
      expiresAt: new Date(Date.now() + 300_000),
    });
    linkStellarWallet.mockReset().mockResolvedValue(LINKED_ACCOUNT);
    unlinkStellarWallet.mockReset().mockResolvedValue(undefined);

    connectWallet.mockReset().mockResolvedValue(ACCOUNT_ID);
    signWalletMessage.mockReset().mockResolvedValue(SIGNATURE);
    restoreWalletAddress.mockReset().mockResolvedValue(null);
    disconnectWallet.mockReset().mockResolvedValue(undefined);

    authenticate();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('shows a Stellar coming-soon badge when the API reports the rail is off', async () => {
    getStellarRailConfig.mockResolvedValue({
      enabled: false,
      simulated: false,
      network: 'testnet',
      asset: null,
    });

    renderWithProviders(<ConnectWalletButton />);

    expect(await screen.findByTestId('stellar-coming-soon')).toBeInTheDocument();
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(getStellarWallet).not.toHaveBeenCalled();
  });

  it('labels the badge with the Stellar mark', async () => {
    getStellarRailConfig.mockResolvedValue({
      enabled: false,
      simulated: false,
      network: 'testnet',
      asset: null,
    });

    renderWithProviders(<ConnectWalletButton />);

    expect(await screen.findByRole('img', { name: 'Stellar' })).toBeInTheDocument();
  });

  it('opens the wallet picker on the network the API reports', async () => {
    renderWithProviders(<ConnectWalletButton />);

    await userEvent.click(await screen.findByRole('button', { name: /connect wallet/i }));

    await waitFor(() => expect(connectWallet).toHaveBeenCalledWith('testnet'));
  });

  it('links the account with a signature over the API-issued challenge', async () => {
    renderWithProviders(<ConnectWalletButton />);

    await userEvent.click(await screen.findByRole('button', { name: /connect wallet/i }));

    await waitFor(() => expect(requestStellarLinkChallenge).toHaveBeenCalledWith(ACCOUNT_ID));
    expect(signWalletMessage).toHaveBeenCalledWith('testnet', ACCOUNT_ID, CHALLENGE_MESSAGE);
    await waitFor(() =>
      expect(linkStellarWallet).toHaveBeenCalledWith({
        accountId: ACCOUNT_ID,
        signature: SIGNATURE,
      }),
    );
  });

  it('never links an account when the wallet refuses to sign the challenge', async () => {
    signWalletMessage.mockRejectedValue(new WalletSignatureUnsupportedError());

    renderWithProviders(<ConnectWalletButton />);

    await userEvent.click(await screen.findByRole('button', { name: /connect wallet/i }));

    expect(await screen.findByText(/cannot sign a message/i)).toBeInTheDocument();
    expect(linkStellarWallet).not.toHaveBeenCalled();
  });

  it('never links when the wallet signed with a different account', async () => {
    signWalletMessage.mockRejectedValue(
      new WalletAccountMismatchError(ACCOUNT_ID, OTHER_ACCOUNT_ID),
    );

    renderWithProviders(<ConnectWalletButton />);

    await userEvent.click(await screen.findByRole('button', { name: /connect wallet/i }));

    expect(await screen.findByText(/switch the active account/i)).toBeInTheDocument();
    expect(linkStellarWallet).not.toHaveBeenCalled();
  });

  it('points at the wallet directory when no wallet is available', async () => {
    connectWallet.mockRejectedValue(new WalletUnavailableError());

    renderWithProviders(<ConnectWalletButton />);

    await userEvent.click(await screen.findByRole('button', { name: /connect wallet/i }));

    const link = await screen.findByRole('link', { name: /no stellar wallet detected/i });
    expect(link).toHaveAttribute('href', 'https://stellar.org/ecosystem/wallets');
  });

  it('shows the linked account, shortened, once a wallet is connected', async () => {
    getStellarWallet.mockResolvedValue(LINKED_ACCOUNT);

    renderWithProviders(<ConnectWalletButton />);

    expect(await screen.findByText('GABC…STUV')).toBeInTheDocument();
  });

  it('unlinks on the server and drops the wallet session when disconnected', async () => {
    getStellarWallet.mockResolvedValue(LINKED_ACCOUNT);

    renderWithProviders(<ConnectWalletButton />);

    await userEvent.click(await screen.findByRole('button', { name: /GABC…STUV/ }));

    await waitFor(() => expect(unlinkStellarWallet).toHaveBeenCalled());
    expect(disconnectWallet).toHaveBeenCalled();
  });

  it('offers a re-link when the wallet is on a different account than the linked one', async () => {
    getStellarWallet.mockResolvedValue(LINKED_ACCOUNT);
    restoreWalletAddress.mockResolvedValue(OTHER_ACCOUNT_ID);

    renderWithProviders(<ConnectWalletButton />);

    expect(await screen.findByTestId('stellar-wallet-drift')).toBeInTheDocument();
  });

  it('stays quiet when the wallet is on the account already linked', async () => {
    getStellarWallet.mockResolvedValue(LINKED_ACCOUNT);
    restoreWalletAddress.mockResolvedValue(ACCOUNT_ID);

    renderWithProviders(<ConnectWalletButton />);

    await screen.findByText('GABC…STUV');
    expect(screen.queryByTestId('stellar-wallet-drift')).not.toBeInTheDocument();
  });

  it('asks the API for nothing until the session is authenticated', () => {
    useAuthStore.setState({ status: 'unauthenticated', user: null } as never);

    renderWithProviders(<ConnectWalletButton />);

    expect(getStellarWallet).not.toHaveBeenCalled();
    expect(restoreWalletAddress).not.toHaveBeenCalled();
  });
});
