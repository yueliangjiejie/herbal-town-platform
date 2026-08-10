export function resolvePublicAssetUrl(url: string): string {
  if (url.startsWith('/ai-town/')) {
    return `${import.meta.env.BASE_URL}${url.slice('/ai-town/'.length)}`;
  }
  return url;
}
