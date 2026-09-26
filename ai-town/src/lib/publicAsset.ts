export function resolvePublicAssetUrl(url: string): string {
  for (const prefix of ['/ai-town/', '/town/']) {
    if (url.startsWith(prefix)) {
      return `${import.meta.env.BASE_URL}${url.slice(prefix.length)}`;
    }
  }
  return url;
}
