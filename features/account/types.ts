import type { ApiEnvelope } from "@/features/links/types";

type AiProviderType = "GEMINI" | "CLAUDE" | "OPENAI";

type UserRole = "SUPER_ADMIN" | "ADMIN" | "NORMAL" | "GUEST" | string;

type UserDefaultProvider = {
  id: number | null;
  type: AiProviderType | null;
};

type UserDefaultModel = {
  id: number | null;
  model: string | null;
};

type UserDisplaySettings = {
  theme: string;
  accent: string;
};

type UserEntryScreen = "HOME" | "LINKS";

type UserBehaviorSettings = {
  allowsReminderNotification: boolean;
  entryScreen: UserEntryScreen;
  isForgottenExclusionConfirmSkipped?: boolean;
};

type UserAiSettings = {
  defaultProvider: UserDefaultProvider;
  defaultModel: UserDefaultModel;
};

type ConnectedAuthProvider = {
  id: number;
  type: string;
};

type GetMySettingsResponseData = {
  display: UserDisplaySettings;
  behavior: UserBehaviorSettings;
  ai: UserAiSettings;
  providers: ConnectedAuthProvider[];
};

type GetMySettingsResponse = ApiEnvelope<GetMySettingsResponseData>;

type UpdateMySettingsRequest = {
  theme?: string | null;
  accent?: string | null;
  allowsReminder?: boolean | null;
  entryScreen?: UserEntryScreen | null;
  isForgottenExclusionConfirmSkipped?: boolean | null;
  defaultProviderId?: number | null;
  defaultModelId?: number | null;
};

type UpdateMySettingsResponse = ApiEnvelope<GetMySettingsResponseData | null>;

type GetMyProfileResponseData = {
  id: number;
  username: string;
  nickname: string;
  role: UserRole;
  avatarUrl?: string | null;
  avatarEmoji?: string | null;
  // Required-consent flags. Server includes them on /api/users/me so the gate can
  // run on relaunch; treated as agreed when absent (older payloads).
  allowsPrivacy?: boolean;
  allowsAiUsage?: boolean;
};

type GetMyProfileResponse = ApiEnvelope<GetMyProfileResponseData>;

type UpdateMyProfileRequest = {
  username: string;
  nickname: string;
  avatarEmoji?: string | null;
  avatarUrl?: string | null;
};

type UpdateMyProfileResponse = ApiEnvelope<GetMyProfileResponseData | null>;

type DeleteMyAccountResponse = ApiEnvelope<null>;

export type {
  AiProviderType,
  ConnectedAuthProvider,
  DeleteMyAccountResponse,
  GetMyProfileResponse,
  GetMyProfileResponseData,
  GetMySettingsResponse,
  GetMySettingsResponseData,
  UpdateMySettingsRequest,
  UpdateMySettingsResponse,
  UpdateMyProfileRequest,
  UpdateMyProfileResponse,
  UserAiSettings,
  UserBehaviorSettings,
  UserDefaultModel,
  UserDefaultProvider,
  UserDisplaySettings,
  UserEntryScreen,
  UserRole,
};
