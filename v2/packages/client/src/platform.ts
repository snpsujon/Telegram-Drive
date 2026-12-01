export type ClientPlatform = "web" | "desktop" | "android";

let platform: ClientPlatform = "web";

const DESKTOP_VERSION = "2.0.0-1";
const ANDROID_VERSION = "2.0.0-beta.1";
const WEB_VERSION = "0.1.0";

export function setClientPlatform(next: ClientPlatform): void {
  platform = next;
}

export function getClientPlatform(): ClientPlatform {
  return platform;
}

/** Tauri desktop or Android — Bearer tokens only, no browser cookies. */
export function isNativeAppClient(): boolean {
  return platform === "desktop" || platform === "android";
}

/** Value for the X-Client request header. */
export function getClientHeader(): string {
  switch (platform) {
    case "desktop":
      return `desktop/${DESKTOP_VERSION}`;
    case "android":
      return `android/${ANDROID_VERSION}`;
    default:
      return `web/${WEB_VERSION}`;
  }
}
