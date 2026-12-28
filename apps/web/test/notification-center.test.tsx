import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificationCenter } from "../components/notifications/notification-center";
import { renderWithProviders } from "./render-with-providers";
import { getNotifications } from "../lib/notifications-client";
import { useAuthStore } from "../lib/auth-store";

vi.mock("socket.io-client", () => ({
  io: () => ({ on: vi.fn(), emit: vi.fn(), io: { on: vi.fn() }, close: vi.fn() }),
}));

const markAllRead = vi.fn(async () => undefined);
const markOneRead = vi.fn(async () => ({}));

vi.mock("../lib/notifications-client", () => ({
  getNotifications: vi.fn(async () => [
    {
      id: "notif-1",
      escrowId: "escrow-1",
      eventType: "SHIPPED",
      channel: "EMAIL",
      status: "SENT",
      isRead: false,
      readAt: null,
      createdAt: new Date().toISOString(),
      sentAt: new Date().toISOString(),
    },
  ]),
  markAllNotificationsRead: () => markAllRead(),
  markNotificationRead: (_id: string) => markOneRead(),
}));

describe("NotificationCenter", () => {
  beforeEach(() => {
    markAllRead.mockClear();
    markOneRead.mockClear();
    useAuthStore.setState({
      status: "authenticated",
      accessToken: "token",
      user: {
        id: "user-1",
        email: "buyer@example.com",
        role: "USER",
        emailVerified: true,
        createdAt: new Date(),
      avatarUrl: null,
      phone: null,
      phoneVerified: false,
      },
    });
  });

  it("shows an unread badge that stays until the user marks it read", async () => {
    renderWithProviders(<NotificationCenter />);

    await waitFor(() => expect(screen.getByText("1")).toBeInTheDocument());

    await userEvent.click(
      screen.getByRole("button", { name: "Notifications" }),
    );

    expect(await screen.findByText("The item was shipped")).toBeInTheDocument();
    expect(markAllRead).not.toHaveBeenCalled();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("links a wallet credit to the wallet instead of an escrow", async () => {
    vi.mocked(getNotifications).mockResolvedValueOnce([
      {
        id: "notif-2",
        escrowId: null,
        eventType: "WALLET_CREDITED",
        channel: "EMAIL",
        status: "SENT",
        isRead: false,
        readAt: null,
        createdAt: new Date(),
        sentAt: new Date(),
      },
    ]);
    renderWithProviders(<NotificationCenter />);

    await userEvent.click(screen.getByRole("button", { name: "Notifications" }));

    expect(await screen.findByRole("link", { name: "Your wallet was credited" })).toHaveAttribute(
      "href",
      "/wallet",
    );
  });

  it("marks every notification read via the Mark all read button", async () => {
    renderWithProviders(<NotificationCenter />);

    await userEvent.click(
      screen.getByRole("button", { name: "Notifications" }),
    );
    await screen.findByText("The item was shipped");

    await userEvent.click(screen.getByRole("button", { name: "Mark all read" }));

    await waitFor(() => expect(markAllRead).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText("1")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Mark all read" })).not.toBeInTheDocument();
  });

  it("marks a single notification read without navigating away", async () => {
    renderWithProviders(<NotificationCenter />);

    await userEvent.click(
      screen.getByRole("button", { name: "Notifications" }),
    );
    await screen.findByText("The item was shipped");

    await userEvent.click(screen.getByRole("button", { name: "Mark as read" }));

    await waitFor(() => expect(markOneRead).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Mark as read" })).not.toBeInTheDocument(),
    );
  });

  it("closes the dropdown when clicking outside it", async () => {
    renderWithProviders(
      <div>
        <NotificationCenter />
        <button type="button">Outside</button>
      </div>,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Notifications" }),
    );
    expect(await screen.findByText("The item was shipped")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Outside" }));

    await waitFor(() =>
      expect(screen.queryByText("The item was shipped")).not.toBeInTheDocument(),
    );
  });
});
