# Ephesian Desktop

Ephesian Desktop is a lightweight Electron client for the open source Ephesian document collaboration platform.

This repository intentionally does not package or run Ephesian's Node/SQLite server. The desktop app behaves as a dedicated web client for an Ephesian web instance, with a persistent app profile so cookies, cache, IndexedDB, and other client-side storage stay available between launches.

## Architecture

- Electron opens the Ephesian web client from a configured server URL.
- The default server URL is `https://ephesian.seedy.cc`.
- Choose another Ephesian server from File > Settings, or set `EPHESIAN_SERVER_URL` to override it for a session.
- The app uses Electron's persistent `persist:ephesian` session partition.
- User data is stored in the standard app-data location, explicitly `%APPDATA%\Ephesian` on Windows.
- Server-side code, database files, and setup scripts belong in the main Ephesian repository, not this desktop shell.

## Offline Behavior

The desktop shell preserves client-side storage and cache. If Ephesian cannot be reached, it opens an offline workspace with:

- local offline drafts that can be created and edited without a server;
- a recent-documents list remembered from online sessions;
- clear "online only" messaging for recent server documents that are not available offline.

Opened Ephesian documents are detected as offline-capable when the web client creates its local IndexedDB store. Full offline rendering of the normal Ephesian editor still depends on the upstream web app's assets being available from cache, so service-worker/PWA caching should also live in the main Ephesian repository.

## Development

Install dependencies:

```sh
npm install
```

Run the desktop client:

```sh
npm start
```

Run it against a hosted Ephesian instance:

```sh
EPHESIAN_SERVER_URL=https://your-ephesian.example npm start
```

On Windows PowerShell:

```powershell
$env:EPHESIAN_SERVER_URL = "https://your-ephesian.example"
npm start
```

## Packaging

Create an unpacked desktop build:

```sh
npm run desktop:pack
```

Create distributable installers/packages:

```sh
npm run desktop:dist
```
