import { getDownloadUrl } from "@/http/endpoints";
import { downloadReverseShareFile } from "@/http/endpoints/reverse-shares";

interface CacheEntry {
  url: string;
  expires: number;
  createdAt: number;
}

class DownloadUrlCache {
  private cache = new Map<string, CacheEntry>();

  // Presigned URLs expire in 3600s (1h)
  // We cache for 3300s (55min) with a 5min safety margin
  private readonly CACHE_DURATION = 3300 * 1000; // 55min in ms
  private readonly SAFETY_BUFFER = 60 * 1000; // 1min buffer before using cached URL

  /**
   * Generates unique cache key considering objectName and optional share password
   */
  private getCacheKey(
    objectName: string,
    options?: { headers?: { "x-share-password"?: string } },
    isPreview = false
  ): string {
    const password = options?.headers?.["x-share-password"] || "";
    const key = password ? `${objectName}:${password}` : objectName;
    // Previews are cached apart from downloads on purpose: sharing one entry would let a
    // preview satisfy a later download, and that download would never be counted.
    return isPreview ? `preview:${key}` : key;
  }

  /**
   * Checks if cache entry is still valid
   */
  private isValidCacheEntry(entry: CacheEntry): boolean {
    const now = Date.now();
    const timeUntilExpiration = entry.expires - now;
    return timeUntilExpiration > this.SAFETY_BUFFER;
  }

  /**
   * Removes expired entries from cache
   */
  private evictExpiredEntries(): void {
    const now = Date.now();

    for (const [key, entry] of this.cache.entries()) {
      if (entry.expires <= now) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Gets download URL with intelligent caching
   */
  async getCachedDownloadUrl(
    objectName: string,
    options?: { headers?: { "x-share-password"?: string } },
    isPreview = false
  ): Promise<string> {
    const cacheKey = this.getCacheKey(objectName, options, isPreview);
    const now = Date.now();
    const cached = this.cache.get(cacheKey);

    if (cached && this.isValidCacheEntry(cached)) {
      return cached.url;
    }

    // As a request param the password is encoded on its way into the header, so any character works.
    const password = options?.headers?.["x-share-password"];
    const response = await getDownloadUrl(objectName, password ? { params: { password } } : undefined, isPreview);
    const { url, expiresIn } = response.data;
    const entry: CacheEntry = {
      url,
      // A link of a group share, or of a share that is about to end, lives shorter than an hour.
      expires: now + Math.min(this.CACHE_DURATION, expiresIn * 1000),
      createdAt: now,
    };

    this.cache.set(cacheKey, entry);

    if (this.cache.size % 10 === 0) {
      this.evictExpiredEntries();
    }

    return url;
  }

  /**
   * Gets download URL for reverse share with caching
   */
  async getCachedReverseShareDownloadUrl(fileId: string): Promise<string> {
    const cacheKey = `reverse:${fileId}`;
    const now = Date.now();
    const cached = this.cache.get(cacheKey);

    if (cached && this.isValidCacheEntry(cached)) {
      return cached.url;
    }

    const response = await downloadReverseShareFile(fileId);
    const url = response.data.url;
    const entry: CacheEntry = {
      url,
      expires: now + this.CACHE_DURATION,
      createdAt: now,
    };

    this.cache.set(cacheKey, entry);

    return url;
  }
}

// Singleton instance
export const downloadUrlCache = new DownloadUrlCache();

// Export main methods
export const getCachedDownloadUrl = downloadUrlCache.getCachedDownloadUrl.bind(downloadUrlCache);
export const getCachedReverseShareDownloadUrl =
  downloadUrlCache.getCachedReverseShareDownloadUrl.bind(downloadUrlCache);
