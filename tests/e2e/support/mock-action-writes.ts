import type { Page } from "@playwright/test";

import { countActions, envelope, type mockApi } from "./mock-api";

type MockState = Awaited<ReturnType<typeof mockApi>>;
type DetailAction = MockState["details"][number]["todos"][number];
type ActionContent = Omit<DetailAction, "id" | "completedAt">;

type ActionWriteControl = {
  shouldFail: (method: string, path: string) => boolean;
  delayMs: number;
  errorCodeStyle: "legacy" | "action";
};

const BATCH_PATH = /^\/api\/links\/(\d+)\/actions$/;
const COMPLETE_PATH = /^\/api\/actions\/\d+\/completed$/;

async function mockActionWrites(
  page: Page,
  state: MockState,
  control: Partial<ActionWriteControl> = {},
) {
  let nextId = 900;
  const settings: ActionWriteControl = {
    shouldFail: control.shouldFail ?? (() => false),
    delayMs: control.delayMs ?? 0,
    errorCodeStyle: control.errorCodeStyle ?? "legacy",
  };

  await page.route(
    (url) => BATCH_PATH.test(url.pathname) || COMPLETE_PATH.test(url.pathname),
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const method = request.method();
      const linkId = Number(BATCH_PATH.exec(url.pathname)?.[1]);
      const fail = settings.shouldFail(method, url.pathname);
      if ((!linkId || method !== "PATCH") && !fail) return route.fallback();
      const body = request.postDataJSON();
      state.requests.push({ method, path: url.pathname, search: url.search, body });
      if (settings.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, settings.delayMs));
      }
      const reject = (status: number, legacyCode: string, target: string | null = null) => {
        const code =
          settings.errorCodeStyle === "action"
            ? legacyCode.replace(/^[A-Z]+_/, "ACTION_")
            : legacyCode;
        return route.fulfill({
          status,
          json: { success: false, data: null, error: { code, target } },
        });
      };

      if (fail) return reject(500, "SERVER_ERROR");
      const detail = state.details[linkId];
      if (!detail) return reject(404, "TODO_404_0002");
      const {
        todosToCreate: actionsToCreate,
        todosToUpdate: actionsToUpdate,
        todoIdsToDelete: actionIdsToDelete,
      } = body as {
        todosToCreate: ActionContent[];
        todosToUpdate: (ActionContent & { id: number })[];
        todoIdsToDelete: number[];
      };
      const existing = new Map(detail.todos.map((action) => [action.id, action]));
      const missingDelete = actionIdsToDelete.findIndex((id) => !existing.has(id));
      if (missingDelete >= 0) {
        return reject(404, "TODO_404_0003", `todoIdsToDelete[${missingDelete}]`);
      }
      const missingUpdate = actionsToUpdate.findIndex(({ id }) => !existing.has(id));
      if (missingUpdate >= 0) {
        return reject(404, "TODO_404_0003", `todosToUpdate[${missingUpdate}]`);
      }
      const isPast = (value: string | null) => value != null && Date.parse(value) <= Date.now();
      const pastUpdate = actionsToUpdate.findIndex(
        ({ id, reminderAt }) => reminderAt !== existing.get(id)?.reminderAt && isPast(reminderAt),
      );
      if (pastUpdate >= 0) {
        return reject(400, "TODO_400_0009", `todosToUpdate[${pastUpdate}]`);
      }
      const pastCreate = actionsToCreate.findIndex(({ reminderAt }) => isPast(reminderAt));
      if (pastCreate >= 0) {
        return reject(400, "TODO_400_0009", `todosToCreate[${pastCreate}]`);
      }

      const updates = new Map(actionsToUpdate.map((action) => [action.id, action]));
      const created = actionsToCreate.map((action) => ({
        ...action,
        id: nextId++,
        completedAt: null,
      }));
      detail.todos = [
        ...detail.todos
          .filter((action) => !actionIdsToDelete.includes(action.id))
          .map((action) => ({ ...action, ...updates.get(action.id) })),
        ...created,
      ].sort((a, b) => a.id - b.id);
      state.actions = [
        ...state.actions
          .filter((action) => !actionIdsToDelete.includes(action.id))
          .map((action) => ({ ...action, ...updates.get(action.id) })),
        ...created.map((action) => ({
          ...action,
          linkId,
          linkUrl: detail.url,
          linkTitle: detail.title,
          linkThumbnailUrl: detail.thumbnailUrl,
          linkFaviconUrl: detail.faviconUrl,
        })),
      ];
      state.links = state.links.map((link) =>
        link.id === linkId ? { ...link, todoCounts: countActions(detail.todos) } : link,
      );
      return route.fulfill({ json: envelope({ todos: detail.todos }) });
    },
  );

  return settings;
}

export { mockActionWrites };
export type { ActionWriteControl };
