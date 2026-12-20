import {
  FREQUENT_LINKS_INTRODUCTION,
  FREQUENT_LINKS_PARAMS,
  FREQUENT_LINKS_TITLE,
} from "./frequent-links-section";
import { HomeLinkListScreen } from "./recent-links-screen";

function FrequentLinksScreen() {
  return (
    <HomeLinkListScreen
      title={FREQUENT_LINKS_TITLE}
      introduction={FREQUENT_LINKS_INTRODUCTION}
      basePath="/home/frequent"
      params={FREQUENT_LINKS_PARAMS}
    />
  );
}

export { FrequentLinksScreen };
