# Veyra Architecture

## Frontend

- `apps/desktop/src/components`
  - shared cinematic UI building blocks
- `apps/desktop/src/features`
  - page-level feature modules
- `apps/desktop/src/routes`
  - route definitions
- `apps/desktop/src/styles`
  - global theme and layout styling

## Shared packages

- `@veyra/types`
  - media DTOs and playback contracts
- `@veyra/emby-client`
  - Emby request layer
- `@veyra/player-bridge`
  - player API independent of `mpv` implementation
- `@veyra/state`
  - global client state
- `@veyra/core`
  - formatting and domain helpers

## Planned runtime flow

```text
React UI
  -> Zustand / Query state
  -> Emby client or player bridge
  -> Tauri command/event layer
  -> mpv IPC + local filesystem/config services
```

## Storage conventions

All local data should remain inside the project workspace:

- `data/` for config, database, session state
- `cache/` for posters, backdrops, derived assets

Do not use temporary system directories.
