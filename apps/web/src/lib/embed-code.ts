/** The HTML to paste into a page for one picture. Any character may be in a file name, quotes too. */
export function imageTag(address: string, fileName: string): string {
  const alt = fileName.replace(/[&"<>]/g, (character) => `&#${character.charCodeAt(0)};`);
  return `<img src="${address}" alt="${alt}" />`;
}
