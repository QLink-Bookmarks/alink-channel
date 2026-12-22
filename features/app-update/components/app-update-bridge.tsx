import { Linking, useWindowDimensions } from "react-native";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Text } from "@/components/ui/text";

import type { AppUpdatePlatform } from "../api";
import { useAppUpdateNotice } from "../hooks/use-app-update-notice";

import Constants from "expo-constants";

function AppUpdateBridge({ platform }: { platform: AppUpdatePlatform }) {
  const { notice, dismissNotice } = useAppUpdateNotice(platform, Constants.expoConfig?.version);
  const { width } = useWindowDimensions();
  if (!notice) return null;

  const { required, storeUrl } = notice;

  function handleOpenChange(open: boolean) {
    if (!open) dismissNotice();
  }

  function handleUpdate() {
    void Linking.openURL(storeUrl).catch(() => undefined);
  }

  return (
    <AlertDialog
      className="absolute"
      open
      onOpenChange={handleOpenChange}
    >
      <AlertDialogContent
        accessibilityViewIsModal
        className="shadow-none"
        style={{ maxWidth: Math.min(384, width - 32) }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="text-center">최신 버전의 앱이 있어요!</AlertDialogTitle>
          <AlertDialogDescription className="text-center">
            더 나은 사용을 위해 최신 버전으로 업데이트해주세요
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {!required && (
            <AlertDialogCancel>
              <Text>취소</Text>
            </AlertDialogCancel>
          )}
          <AlertDialogAction onPress={handleUpdate}>
            <Text>업데이트</Text>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export { AppUpdateBridge };
