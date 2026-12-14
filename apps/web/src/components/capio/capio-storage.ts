/** What this browser remembers about Capio: the page was opened, a banner was closed. */

const SEEN_KEY = "capio-page-seen";

/** Whether the Capio page was opened once in this browser; until then the menu shows a dot. */
export function hasSeenCapioPage(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

export function markCapioPageSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Without storage the dot simply shows again next time.
  }
}

const bannerKey = (keyId: string) => `capio-banner-closed:${keyId}`;

/** The "Capio is connected" banner is closed per key and stays closed in this browser. */
export function isBannerClosed(keyId: string): boolean {
  try {
    return localStorage.getItem(bannerKey(keyId)) === "1";
  } catch {
    return false;
  }
}

export function closeBanner(keyId: string) {
  try {
    localStorage.setItem(bannerKey(keyId), "1");
  } catch {
    // Without storage the banner is closed for this visit only.
  }
}
