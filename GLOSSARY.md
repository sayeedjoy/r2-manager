# R2 Manager

A self-hosted file manager for Cloudflare R2 buckets: browsing, uploading, previewing, editing and sharing files.

## Storage

**Folder**:
A key prefix ending in `/`. A Folder exists while any object sits under that prefix; deleting a Folder means deleting every object under it, its **Folder marker** included.
_Avoid_: directory, path

**Folder marker**:
The optional empty object whose key is the **Folder**'s own prefix, which keeps an empty **Folder** visible.
_Avoid_: placeholder, folder object

## Viewing

**Preview**:
A view of a single file inside the app, opened from the file browser, that shows its contents.
_Avoid_: viewer, quick look

**Thumbnail**:
The small image of an image file shown in the file browser's grid view.
_Avoid_: preview image, icon

## Sharing

**Share link**:
A public link to one file that works without signing in, and can carry a password, an expiry and a download limit.
_Avoid_: public link, share URL

**Transfer**:
One download of a **Share link**, which uses up one of its allowed downloads. Range requests that resume or seek within the same download belong to that Transfer.
_Avoid_: download slot, reservation

**Delivery mode**:
How a **Share link** hands over the file: streamed through the app, or redirected to a short-lived direct link to the storage.
_Avoid_: share mode, download mode
