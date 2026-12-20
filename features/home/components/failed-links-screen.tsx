import { FAILED_LINKS_PARAMS, FAILED_LINKS_TITLE } from "./failed-links-section";
import { HomeLinkListScreen } from "./recent-links-screen";

function FailedLinksScreen() {
  return (
    <HomeLinkListScreen
      title={FAILED_LINKS_TITLE}
      introduction="AI 정리에 실패한 링크를 확인하고 다시 정리할 수 있어요."
      basePath="/home/failed"
      params={FAILED_LINKS_PARAMS}
    />
  );
}

export { FailedLinksScreen };
