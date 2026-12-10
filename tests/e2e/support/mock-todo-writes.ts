import type { Page } from "@playwright/test";

import { countTodos, envelope, type mockApi } from "./mock-api";

type MockState = Awaited<ReturnType<typeof mockApi>>;
type DetailTodo = MockState["details"][number]["todos"][number];
type TodoContent = Omit<DetailTodo, "id" | "completedAt">;

type TodoWriteControl = {
  shouldFail: (method: string, path: string) => boolean;
  delayMs: number;
};

const BATCH_PATH = /^\/api\/links\/(\d+)\/todos$/;
const COMPLETE_PATH = /^\/api\/todos\/\d+\/completed$/;

async function mockTodoWrites(
  page: Page,
  state: MockState,
  control: Partial<TodoWriteControl> = {},
) {
  let nextId = 900;
  const settings: TodoWriteControl = {
    shouldFail: control.shouldFail ?? (() => false),
    delayMs: control.delayMs ?? 0,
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
      const reject = (status: number, code: string, target: string | null = null) =>
        route.fulfill({ status, json: { success: false, data: null, error: { code, target } } });

      if (fail) return reject(500, "SERVER_ERROR");
      const detail = state.details[linkId];
      if (!detail) return reject(404, "TODO_404_0002");
      const { todosToCreate, todosToUpdate, todoIdsToDelete } = body as {
        todosToCreate: TodoContent[];
        todosToUpdate: (TodoContent & { id: number })[];
        todoIdsToDelete: number[];
      };
      const existing = new Map(detail.todos.map((todo) => [todo.id, todo]));
      const missingDelete = todoIdsToDelete.findIndex((id) => !existing.has(id));
      if (missingDelete >= 0) {
        return reject(404, "TODO_404_0003", `todoIdsToDelete[${missingDelete}]`);
      }
      const missingUpdate = todosToUpdate.findIndex(({ id }) => !existing.has(id));
      if (missingUpdate >= 0) {
        return reject(404, "TODO_404_0003", `todosToUpdate[${missingUpdate}]`);
      }
      const isPast = (value: string | null) => value != null && Date.parse(value) <= Date.now();
      const pastUpdate = todosToUpdate.findIndex(
        ({ id, reminderAt }) => reminderAt !== existing.get(id)?.reminderAt && isPast(reminderAt),
      );
      if (pastUpdate >= 0) {
        return reject(400, "TODO_400_0009", `todosToUpdate[${pastUpdate}]`);
      }
      const pastCreate = todosToCreate.findIndex(({ reminderAt }) => isPast(reminderAt));
      if (pastCreate >= 0) {
        return reject(400, "TODO_400_0009", `todosToCreate[${pastCreate}]`);
      }

      const updates = new Map(todosToUpdate.map((todo) => [todo.id, todo]));
      const created = todosToCreate.map((todo) => ({ ...todo, id: nextId++, completedAt: null }));
      detail.todos = [
        ...detail.todos
          .filter((todo) => !todoIdsToDelete.includes(todo.id))
          .map((todo) => ({ ...todo, ...updates.get(todo.id) })),
        ...created,
      ].sort((a, b) => a.id - b.id);
      state.todos = [
        ...state.todos
          .filter((todo) => !todoIdsToDelete.includes(todo.id))
          .map((todo) => ({ ...todo, ...updates.get(todo.id) })),
        ...created.map((todo) => ({
          ...todo,
          linkId,
          linkUrl: detail.url,
          linkTitle: detail.title,
          linkThumbnailUrl: detail.thumbnailUrl,
          linkFaviconUrl: detail.faviconUrl,
        })),
      ];
      state.links = state.links.map((link) =>
        link.id === linkId ? { ...link, todoCounts: countTodos(detail.todos) } : link,
      );
      return route.fulfill({ json: envelope({ todos: detail.todos }) });
    },
  );

  return settings;
}

export { mockTodoWrites };
export type { TodoWriteControl };
