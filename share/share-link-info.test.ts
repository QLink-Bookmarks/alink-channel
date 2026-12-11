import { getSharedPagePreview } from "./share-link-info";

const CAREERS_HOME = "https://careers.kakaopay.com/";
const JOB_URL = `${CAREERS_HOME}ko/o/235177`;
const JOB_TITLE = "서버 개발자 - 데이터 플랫폼";
const SITE_TITLE = "카카오페이 영입";
const JOB_IMAGE = "https://profiles.greetinghr.com/group/ad64d067-b859-4d02-82a2-accae508fd9a";

function preprocessing(values: Record<string, string[]>, title = "Document title") {
  return {
    title,
    meta: Object.fromEntries(
      Object.entries(values).map(([key, contents]) => [key, contents.filter(Boolean).at(-1)]),
    ),
    metaValues: values,
  };
}

describe("getSharedPagePreview", () => {
  it.each([
    [
      [JOB_URL, CAREERS_HOME],
      [JOB_TITLE, SITE_TITLE],
    ],
    [
      [CAREERS_HOME, JOB_URL],
      [SITE_TITLE, JOB_TITLE],
    ],
  ])("selects the job metadata in either Kakao Pay careers page order (%j)", (urls, titles) => {
    const pre = preprocessing({
      "og:url": urls,
      "og:title": titles,
      "og:image": [JOB_IMAGE],
      "twitter:title": [JOB_TITLE],
      "twitter:image": [JOB_IMAGE],
    });

    expect(getSharedPagePreview(pre, `${JOB_URL}?utm_source=test`)).toEqual({
      title: JOB_TITLE,
      thumbnailCandidates: [JOB_IMAGE],
      shouldRefetchTitle: false,
      needsThumbnail: false,
    });
  });

  it("keeps identical Kakao Pay careers home titles even though both URLs match", () => {
    const pre = preprocessing({
      "og:url": [CAREERS_HOME, CAREERS_HOME],
      "og:title": [SITE_TITLE, SITE_TITLE],
    });

    expect(getSharedPagePreview(pre, CAREERS_HOME)).toEqual({
      title: SITE_TITLE,
      thumbnailCandidates: [],
      shouldRefetchTitle: false,
      needsThumbnail: false,
    });
  });

  it("uses current YouTube mobile OG metadata when the document title is stale", () => {
    const url = "https://m.youtube.com/watch?v=second";
    const image = "https://i.ytimg.com/vi/second/hqdefault.jpg";
    const pre = preprocessing(
      {
        "og:url": [url],
        "og:title": ["Current video"],
        "og:image": [image],
      },
      "YouTube",
    );

    expect(getSharedPagePreview(pre, url)).toEqual({
      title: "Current video",
      thumbnailCandidates: [image],
      shouldRefetchTitle: false,
      needsThumbnail: false,
    });
  });

  it("ignores host case, www, tracking, fragments, trailing slashes and parameter order", () => {
    const pre = preprocessing({
      "og:url": [
        "https://example.com/watch?v=2&label=a%20b&value=x%3Dy&tag=a&tag=b",
        "https://example.com/watch?v=1&label=a%20b&value=x%3Dy&tag=a&tag=b",
      ],
      "og:title": ["Second video", "First video"],
      "og:image": ["/second.png", "/first.png"],
    });

    expect(
      getSharedPagePreview(
        pre,
        "https://WWW.EXAMPLE.COM/watch/?v=2&tag=b&label=a+b&value=x=y&tag=a&utm_source=share&fbclid=1&gclid=1&gbraid=1&wbraid=1&msclkid=1&igshid=1&mc_cid=1&mc_eid=1&ref=1#player",
      ),
    ).toMatchObject({
      title: "Second video",
      thumbnailCandidates: ["https://WWW.EXAMPLE.COM/second.png"],
      shouldRefetchTitle: false,
    });
  });

  it("falls back to the unique path when a parameter is present on only one side", () => {
    const pre = preprocessing({
      "og:url": [`${JOB_URL}?tab=details`, CAREERS_HOME],
      "og:title": [JOB_TITLE, SITE_TITLE],
    });

    expect(getSharedPagePreview(pre, `${JOB_URL}?from=home`)).toMatchObject({
      title: JOB_TITLE,
      shouldRefetchTitle: false,
    });
  });

  it("rereads stale YouTube OG metadata when the shared video id differs", () => {
    const oldUrl = "https://www.youtube.com/watch?v=jNQXAC9IVRw";
    const oldImage = "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg";
    const pre = preprocessing(
      {
        "og:url": [oldUrl, oldUrl],
        "og:title": ["Me at the zoo"],
        "og:image": [oldImage],
      },
      "Current video - YouTube",
    );

    expect(getSharedPagePreview(pre, "https://m.youtube.com/watch?v=second&ra=m")).toEqual({
      title: "Current video - YouTube",
      thumbnailCandidates: [],
      shouldRefetchTitle: true,
      needsThumbnail: true,
    });
  });

  it("preserves the existing title as a fallback when stale metadata lacks a document title", () => {
    const legacyPre = {
      meta: {
        "og:url": "https://www.example.com/view?id=old",
        "og:title": "Old title",
        "og:image": "/old.png",
      },
    };

    expect(getSharedPagePreview(legacyPre, "https://m.example.com/view?id=new")).toMatchObject({
      title: "Old title",
      thumbnailCandidates: ["https://m.example.com/old.png"],
      shouldRefetchTitle: true,
      needsThumbnail: true,
    });
  });

  it.each([
    "https://m.example.com/other?id=2",
    "https://m.othersite.com/view?id=2",
    "https://m.example.com/view?locale=ko",
    "https://m.example.com/view?id=1&utm_source=new",
  ])("keeps the only OG values without a conflicting content parameter (%s)", (url) => {
    const pre = preprocessing({
      "og:url": ["https://www.example.com/view?id=1&utm_source=old"],
      "og:title": ["OG title"],
      "og:image": ["/preview.png"],
    });

    expect(getSharedPagePreview(pre, url)).toMatchObject({
      title: "OG title",
      shouldRefetchTitle: false,
      needsThumbnail: false,
    });
  });

  it.each([
    [`${JOB_URL}?tab=details`, `${JOB_URL}?tab=apply`],
    [JOB_URL, JOB_URL],
    [`${CAREERS_HOME}other`, CAREERS_HOME],
  ])(
    "rereads different titles when the OG addresses are not unique matches (%s, %s)",
    (...urls) => {
      const pre = preprocessing({
        "og:url": urls,
        "og:title": [JOB_TITLE, SITE_TITLE],
        "og:image": [JOB_IMAGE, JOB_IMAGE],
      });

      expect(getSharedPagePreview(pre, JOB_URL)).toEqual({
        title: SITE_TITLE,
        thumbnailCandidates: [JOB_IMAGE],
        shouldRefetchTitle: true,
        needsThumbnail: false,
      });
    },
  );

  it("rereads only the image when differing image tags cannot be paired with the URLs", () => {
    const pre = preprocessing({
      "og:url": [JOB_URL, CAREERS_HOME],
      "og:title": [JOB_TITLE, SITE_TITLE],
      "og:image": [JOB_IMAGE, "/default.png", "/last.png"],
    });

    expect(getSharedPagePreview(pre, JOB_URL)).toEqual({
      title: JOB_TITLE,
      thumbnailCandidates: ["https://careers.kakaopay.com/last.png"],
      shouldRefetchTitle: false,
      needsThumbnail: true,
    });
  });

  it("keeps empty tags in place when pairing URLs and resolves relative image tags against the base", () => {
    const pre = {
      ...preprocessing({
        "og:url": [CAREERS_HOME, JOB_URL, `${CAREERS_HOME}other`],
        "og:title": [SITE_TITLE, JOB_TITLE, "Other"],
        "og:image": ["", "job.png", "/other.png"],
      }),
      baseUrl: "https://cdn.example.com/assets/",
    };

    expect(getSharedPagePreview(pre, JOB_URL)).toMatchObject({
      thumbnailCandidates: ["https://cdn.example.com/assets/job.png"],
      needsThumbnail: false,
    });
  });

  it("supports the legacy meta record and a document title with no OG tags", () => {
    expect(getSharedPagePreview({ title: "Document", meta: {} }, JOB_URL)).toMatchObject({
      title: "Document",
      needsThumbnail: false,
    });
    expect(
      getSharedPagePreview({ title: "Document", meta: { "twitter:title": "Social" } }, JOB_URL),
    ).toMatchObject({
      title: "Social",
      shouldRefetchTitle: false,
    });
  });
});
