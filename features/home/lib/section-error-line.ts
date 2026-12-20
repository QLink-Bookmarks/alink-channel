function sectionErrorLine(title: string) {
  const lastCharacter = title.trim().charCodeAt(title.trim().length - 1) - 0xac00;
  const hasFinalConsonant = lastCharacter >= 0 && lastCharacter < 11172 && lastCharacter % 28 !== 0;
  return `${title}${hasFinalConsonant ? "을" : "를"} 불러오지 못했어요. 잠시 후 다시 시도해주세요.`;
}

export { sectionErrorLine };
