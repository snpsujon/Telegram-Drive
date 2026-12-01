# @tgdrive/ui

Shared React UI for **v2/web** and **v2/desktop** (step 5.2).

## Exports

| Path | Contents |
|------|----------|
| `@tgdrive/ui` | `format`, `file-types`, drive + dashboard barrels |
| `@tgdrive/ui/drive` | `FileCard`, `FileExplorer`, `DriveBrowserLayout` (alias `DriveBrowser`), header/folder nav |
| `@tgdrive/ui/dashboard` | `AccountSidebarView` (alias `AccountSidebar`) |
| `@tgdrive/ui/format` | `formatBytes`, `formatRelativeTime` |
| `@tgdrive/ui/file-types` | `isImageFile`, `isMediaFile`, `getDocumentViewKind`, … |

## Peer dependencies

`react`, `react-dom`, `lucide-react`, `@tanstack/react-virtual`, `@tgdrive/client`

Apps keep platform-specific logic (hooks, routing, modals) and compose shared layout/components.

## Usage

```tsx
import { FileCard, DriveBrowserLayout } from "@tgdrive/ui/drive";
import { AccountSidebarView } from "@tgdrive/ui/dashboard";
```

`DriveBrowserLayout` provides the shared header, folder sidebar, and main content slot. Each app passes `searchMove`, transfer queues, and preview modals as children/slots.
