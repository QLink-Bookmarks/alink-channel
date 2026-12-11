/* eslint-disable no-var, no-unused-vars */
var ExtensionPreprocessingJS = {
  run({ completionFunction }) {
    const meta = Object.create(null);
    const metaValues = Object.create(null);
    document.querySelectorAll("meta").forEach((el) => {
      const name = el.getAttribute("name") || el.getAttribute("property");
      const content = el.getAttribute("content");
      if (!name || content === null) return;
      (metaValues[name] ??= []).push(content);
      if (content) meta[name] = content;
    });
    completionFunction({
      title: document.title,
      url: document.URL,
      baseUrl: document.baseURI,
      meta,
      metaValues,
    });
  },
  finalize() {},
};
