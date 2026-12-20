import { sectionErrorLine } from "./section-error-line";

it.each([
  ["즐겨찾기", "즐겨찾기를"],
  ["오늘의 액션", "오늘의 액션을"],
  ["최근에 저장한 링크", "최근에 저장한 링크를"],
])("uses the appropriate object particle for %s", (title, subject) => {
  expect(sectionErrorLine(title)).toBe(`${subject} 불러오지 못했어요. 잠시 후 다시 시도해주세요.`);
});
