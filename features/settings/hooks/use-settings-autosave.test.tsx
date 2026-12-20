import { type PropsWithChildren } from "react";

import { updateMySettings } from "@/features/account/api";
import { useAuthStore } from "@/stores/auth";
import { useForgottenExclusionConfirmStore } from "@/stores/forgotten-exclusion-confirm";
import { useToastStore } from "@/stores/toast-store";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";

import { useSaveForgottenExclusionConfirmSkipped } from "./use-settings-autosave";

jest.mock("@/features/account/api", () => ({ updateMySettings: jest.fn() }));
jest.mock("@/stores/auth", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { useAuthStore: create(() => ({ accessToken: "first-account", refreshToken: null })) };
});

const mockUpdate = jest.mocked(updateMySettings);

beforeEach(() => {
  useAuthStore.setState({ accessToken: "first-account", refreshToken: null });
  useForgottenExclusionConfirmStore.setState({ saved: false, pending: null });
  useToastStore.getState().dismissAllToasts();
  mockUpdate.mockReset();
});

function renderSaveHook() {
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
  return renderHook(useSaveForgottenExclusionConfirmSkipped, {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

it("lets the exclusion confirmation enable the shared preference with a one-field write", async () => {
  mockUpdate.mockResolvedValue({ success: true, data: null, error: null });
  const { result } = renderSaveHook();

  await act(async () => {
    await result.current.enableForgottenExclusionConfirmSkipped();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

  expect(mockUpdate).toHaveBeenCalledWith({ isForgottenExclusionConfirmSkipped: true });
  expect(useForgottenExclusionConfirmStore.getState()).toMatchObject({
    saved: true,
    pending: null,
  });
});

it("silently retains the previous value when saving from the exclusion confirmation fails", async () => {
  mockUpdate.mockResolvedValue({ success: false, data: null, error: null });
  const { result } = renderSaveHook();

  await act(async () => {
    await result.current.enableForgottenExclusionConfirmSkipped();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

  expect(useForgottenExclusionConfirmStore.getState()).toMatchObject({
    saved: false,
    pending: null,
  });
  expect(useToastStore.getState().items).toEqual([]);
});
