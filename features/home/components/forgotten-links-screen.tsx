import {
  FORGOTTEN_LINKS_INTRODUCTION,
  FORGOTTEN_LINKS_PARAMS,
  FORGOTTEN_LINKS_TITLE,
} from "./forgotten-links-section";
import { HomeLinkListScreen } from "./recent-links-screen";

function ForgottenLinksScreen() {
  return (
    <HomeLinkListScreen
      title={FORGOTTEN_LINKS_TITLE}
      introduction={FORGOTTEN_LINKS_INTRODUCTION}
      basePath="/home/forgotten"
      params={FORGOTTEN_LINKS_PARAMS}
    />
  );
}

export { ForgottenLinksScreen };
