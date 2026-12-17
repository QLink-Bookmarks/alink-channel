import * as React from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";

import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { LinkDeleteConfirm } from "@/features/links/components/link-delete-confirm";
import {
  useDeleteLinkMutation,
  useSetLinkForgottenExclusionMutation,
} from "@/features/links/mutations";
import { getLinksQueryKey } from "@/features/links/queries";
import type { LinkListItem } from "@/features/links/types";
import {
  useForgottenExclusionConfirmSkipped,
  useSaveForgottenExclusionConfirmSkipped,
} from "@/features/settings/hooks/use-settings-autosave";
import { reportError } from "@/lib/error-reporting";
import { cn } from "@/lib/utils";
import { useToastStore } from "@/stores/toast-store";
import { useQueryClient } from "@tanstack/react-query";

import { forgottenLinkReason } from "../lib/forgotten-link-reason";
import { CardPager, PAGE_LIMIT } from "./card-pager";
import { ForgottenExclusionConfirm } from "./forgotten-exclusion-confirm";
import { HomeLinkCard } from "./home-link-card";
import { HomeSection } from "./home-section";

import { useRouter } from "expo-router";

const FORGOTTEN_LINKS_TITLE = "잊고 있던 링크";
const FORGOTTEN_LINKS_INTRODUCTION = "잊고 계셨던 링크들이에요! 오랜만에 열어볼까요?";
const FORGOTTEN_LINKS_PARAMS = { isForgotten: true, orderKey: "last_viewed_at" } as const;
const FORGOTTEN_LINKS_PREVIEW_PARAMS = {
  ...FORGOTTEN_LINKS_PARAMS,
  size: PAGE_LIMIT,
  includeTodos: false,
};
const ACTION_CLASS_NAME = "!h-11 min-w-0 flex-1 rounded-[10px] bg-accent px-1 shadow-none";
const isWeb = process.env.EXPO_OS === "web";

type Action = {
  kind: "exclude" | "direct" | "delete";
  id: number;
  index: number;
  links: LinkListItem[];
  hasMore: boolean;
};

function focusTrigger(node: View | null) {
  if (!node) return;
  if (isWeb) node.focus();
  else AccessibilityInfo.sendAccessibilityEvent(node, "focus");
}

function ForgottenLinksSkeleton({ isWide }: { isWide: boolean }) {
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      className="flex-row gap-3"
      testID="forgotten-links-skeleton"
    >
      {Array.from({ length: isWide ? PAGE_LIMIT : 1 }, (_, index) => (
        <Skeleton
          key={index}
          className="h-56 flex-1 rounded-xl"
        />
      ))}
    </View>
  );
}

function ForgottenLinkActions({
  title,
  isActive,
  isWide,
  isExcluding,
  onAction,
}: {
  title: string;
  isActive: boolean;
  isWide: boolean;
  isExcluding: boolean;
  onAction: (kind: "exclude" | "delete", trigger: View | null) => void;
}) {
  const excludeRef = React.useRef<View>(null);
  const deleteRef = React.useRef<View>(null);
  const isNativeWide = !isWeb && isWide;
  const actionClass = cn(
    buttonVariants({ variant: "ghost", size: isNativeWide ? null : undefined }),
    ACTION_CLASS_NAME,
    isNativeWide && "shrink",
    isExcluding && "opacity-50",
  );

  return (
    <View className="flex-row gap-2 border-t border-border-soft p-3">
      <Pressable
        ref={excludeRef}
        role="button"
        className={actionClass}
        accessibilityLabel={`${title} ${isExcluding ? "제외 중..." : "제외"}`}
        tabIndex={isWeb && !isActive ? -1 : undefined}
        disabled={isExcluding}
        onPress={() => onAction("exclude", excludeRef.current)}
      >
        <Text className="text-sm font-semibold text-foreground">
          {isExcluding ? "제외 중..." : "제외"}
        </Text>
      </Pressable>
      <Pressable
        ref={deleteRef}
        role="button"
        className={actionClass}
        accessibilityLabel={`${title} 삭제`}
        tabIndex={isWeb && !isActive ? -1 : undefined}
        disabled={isExcluding}
        onPress={() => onAction("delete", deleteRef.current)}
      >
        <Text className="text-sm font-semibold text-destructive">삭제</Text>
      </Pressable>
    </View>
  );
}

function ForgottenLinksSection({
  links,
  hasMore,
  isError,
  isLoading,
  isWide,
  isRefreshing,
  onFocusNextSection,
}: {
  links: LinkListItem[];
  hasMore: boolean;
  isError: boolean;
  isLoading: boolean;
  isWide: boolean;
  isRefreshing: boolean;
  onFocusNextSection: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isSkipped = useForgottenExclusionConfirmSkipped();
  const { enableForgottenExclusionConfirmSkipped } = useSaveForgottenExclusionConfirmSkipped();
  const { mutateAsync: exclude } = useSetLinkForgottenExclusionMutation();
  const [action, setAction] = React.useState<Action | null>(null);
  const { mutateAsync: deleteLink } = useDeleteLinkMutation(action?.id ?? 0);
  const [skipNext, setSkipNext] = React.useState(false);
  const [isExcluding, setIsExcluding] = React.useState(false);
  const activeAction = React.useRef<Action>(null);
  const excluding = React.useRef(false);
  const triggerRef = React.useRef<View>(null);
  const restoreExcludeFocus = React.useRef<View>(null);
  const focusTargets = React.useRef(new Map<number, () => void>());
  const removed = React.useRef<Action>(null);

  React.useEffect(() => {
    const previous = removed.current;
    if (action || !previous || (!isError && links.some(({ id }) => id === previous.id))) return;
    const next = !isError && links[Math.min(previous.index, links.length - 1)];
    const frame = requestAnimationFrame(() => {
      removed.current = null;
      if (next) focusTargets.current.get(next.id)?.();
      else onFocusNextSection();
    });
    return () => cancelAnimationFrame(frame);
  }, [action, isError, links, onFocusNextSection]);

  function handleClose() {
    activeAction.current = null;
    setAction(null);
  }

  function handleRestoreExcludeFocus() {
    const trigger = restoreExcludeFocus.current;
    restoreExcludeFocus.current = null;
    focusTrigger(trigger);
  }

  function handleCancelExclude() {
    if (excluding.current) return;
    restoreExcludeFocus.current = triggerRef.current;
    handleClose();
    if (!isWeb) requestAnimationFrame(handleRestoreExcludeFocus);
  }

  async function handleExclude(current: Action, shouldSkip: boolean) {
    if (excluding.current) return;
    excluding.current = true;
    setIsExcluding(true);
    if (shouldSkip) void enableForgottenExclusionConfirmSkipped();

    try {
      await exclude({ linkId: current.id, payload: { isExcluded: true } });
      removed.current = current;
      handleClose();
    } catch (error) {
      reportError(error, { area: "forgotten-link-exclusion" });
      useToastStore.getState().showToast({ title: "제외에 실패했어요.", variant: "error" });
      restoreExcludeFocus.current = triggerRef.current;
      handleClose();
      if (!isWeb || current.kind === "direct") requestAnimationFrame(handleRestoreExcludeFocus);
    } finally {
      excluding.current = false;
      setIsExcluding(false);
    }
  }

  function handleAction(
    kind: "exclude" | "delete",
    id: number,
    index: number,
    trigger: View | null,
  ) {
    if (activeAction.current) return;
    const next = {
      kind: kind === "exclude" && isSkipped ? "direct" : kind,
      id,
      index,
      links,
      hasMore,
    } as const;
    activeAction.current = next;
    triggerRef.current = trigger;
    setAction(next);
    setSkipNext(false);
    if (next.kind === "direct") void handleExclude(next, false);
  }

  async function handleDelete() {
    const response = await deleteLink();
    if (!response.success) throw new Error("Link deletion failed");
    await Promise.all([
      queryClient.refetchQueries(
        { queryKey: getLinksQueryKey(FORGOTTEN_LINKS_PREVIEW_PARAMS), type: "active", stale: true },
        { cancelRefetch: false },
      ),
      queryClient.invalidateQueries({ queryKey: ["folders"] }),
    ]);
  }

  if (!action && (isError || isLoading)) {
    return (
      <HomeSection
        title={FORGOTTEN_LINKS_TITLE}
        isError={isError}
      >
        {isLoading ? <ForgottenLinksSkeleton isWide={isWide} /> : null}
      </HomeSection>
    );
  }

  const shownLinks = action?.links ?? links;
  if (!shownLinks.length) return null;
  const now = Date.now();
  const showMore = action?.hasMore ?? hasMore;
  const cards = shownLinks.map((link, index) => ({
    id: `forgotten-${link.id}`,
    title: link.title,
    render: (isActive: boolean) => (
      <HomeLinkCard
        link={link}
        reason={forgottenLinkReason(link.createdAt, link.lastViewedAt, now)}
        summary={link.status === "G" ? null : link.contentExcerpt}
        isActive={isActive}
        href={isWide ? `/home?linkId=${link.id}` : `/links/${link.id}`}
        onFocusTarget={(focus) => {
          if (focus) focusTargets.current.set(link.id, focus);
          else focusTargets.current.delete(link.id);
        }}
        actions={
          <ForgottenLinkActions
            title={link.title}
            isActive={isActive}
            isWide={isWide}
            isExcluding={isExcluding && action?.id === link.id}
            onAction={(kind, trigger) => handleAction(kind, link.id, index, trigger)}
          />
        }
      />
    ),
  }));

  return (
    <>
      <CardPager
        title={FORGOTTEN_LINKS_TITLE}
        introduction={FORGOTTEN_LINKS_INTRODUCTION}
        onMore={showMore ? () => router.push("/home/forgotten") : undefined}
        cards={cards}
        isWide={isWide}
        isRefreshing={isRefreshing}
      />
      <ForgottenExclusionConfirm
        open={action?.kind === "exclude"}
        isExcluding={isExcluding}
        skipNext={skipNext}
        onSkipNextChange={setSkipNext}
        onCancel={handleCancelExclude}
        onConfirm={() => {
          if (action) void handleExclude(action, skipNext);
        }}
        onCloseAutoFocus={handleRestoreExcludeFocus}
      />
      <LinkDeleteConfirm
        open={action?.kind === "delete"}
        onOpenChange={handleClose}
        onDelete={handleDelete}
        onDeleted={() => {
          removed.current = action;
        }}
        triggerRef={triggerRef}
      />
    </>
  );
}

export {
  FORGOTTEN_LINKS_INTRODUCTION,
  FORGOTTEN_LINKS_PARAMS,
  FORGOTTEN_LINKS_PREVIEW_PARAMS,
  FORGOTTEN_LINKS_TITLE,
  ForgottenLinksSection,
  ForgottenLinksSkeleton,
};
