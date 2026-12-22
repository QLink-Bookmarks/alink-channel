function isDottedVersion(version: string): boolean {
  return /^[0-9]+(?:\.[0-9]+)*$/.test(version);
}

function compareDottedVersions(left: string, right: string): number {
  const leftParts = left.split(".");
  const rightParts = right.split(".");

  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index++) {
    const leftPart = leftParts[index]?.replace(/^0+/, "") ?? "";
    const rightPart = rightParts[index]?.replace(/^0+/, "") ?? "";
    if (leftPart.length !== rightPart.length) {
      return leftPart.length - rightPart.length;
    }
    if (leftPart !== rightPart) {
      return leftPart < rightPart ? -1 : 1;
    }
  }

  return 0;
}

export { compareDottedVersions, isDottedVersion };
