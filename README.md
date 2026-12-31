<p align="center"><img src="icon.jpg" width="220" alt="jellyfin-helpdesk"></p>

# jellyfin-helpdesk

A Jellyfin plugin that lets users contact the administrators, and administrators contact users, from inside Jellyfin.

## Installation

Requires **Jellyfin 12.x** (tested on 12.4).

1. In Jellyfin, open **Dashboard → Plugins → Manage Repositories** and add a repository with this URL:

   ```
   https://raw.githubusercontent.com/exp018/jellyfin-helpdesk/main/manifest.json
   ```

2. Back in **Plugins**, find **jellyfin-helpdesk** and click **Install**.
3. Restart Jellyfin, then reload the page in your browser (Ctrl+F5).

A chat button appears in the bottom right corner.

<details>
<summary>Manual installation</summary>

Download the zip from [Releases](https://github.com/exp018/jellyfin-helpdesk/releases), extract it into a folder named
`jellyfin-helpdesk` inside Jellyfin's `plugins` folder, and restart the server.

</details>

<details>
<summary>Upgrading from "User Chat"</summary>

jellyfin-helpdesk replaces the older User Chat plugin. Uninstall User Chat from the Dashboard and restart Jellyfin.
Messages are kept; the plugin settings go back to their defaults.

</details>

![Message received](screenshot/1-messaggio-ricevuto.jpg)

## Features

- Users see **only the administrators** and can write to each of them privately.
- Administrators see every active user and can write to anyone, including each other.
- Regular users cannot message each other: the server enforces this.
- Button in the bottom right corner with the unread count, on desktop and mobile.
- Online status, avatars, history, clickable links, deleting your own messages.
- **Read receipts** next to your own messages: one tick when sent, a small TV when a notice was sent to the other person's TV
  app, two blue ticks when read in the chat. They cover older messages too.
- Administrators can **block a user**, and unblock them from "Blocked users" at the end of the list.
- The chat is hidden while video or music is playing, and comes back with any new messages when playback stops.
- **TV notices**: apps without the chat briefly show the sender and text of a message. Never during playback: messages
  wait until the video ends or the app is next opened. Unread messages are repeated up to two more times.
- With [Bacheca](https://github.com/exp018/Bacheca) 1.3 or later installed, unread messages also appear in its bell,
  including in TV layout, where they can be read with the remote.
- Interface in English or Italian, following the Jellyfin language. The settings page is in Italian only.

## Settings

Dashboard → Plugins → jellyfin-helpdesk: maximum message length, days to keep messages (0 = forever) and TV notices.

## Limitations

- The chat works in the web client and in apps that display it. Native apps have their own interface, which a plugin
  cannot change. The chat is hidden in TV layout.
- TVs only receive notices: replying requires a browser or phone. Text over 100 characters is shortened, and more than
  3 waiting messages become a summary. Reminders are at least 30 minutes apart, and
  appear when the app is opened or a video ends.
- Notices reach apps that declare support for them, such as Android TV / Fire TV, LG webOS and Samsung Tizen.
  Roku and Swiftfin (Apple TV) do not support them.
- A TV notice does not count as read: from a native TV app there is no way to confirm it. Read receipts cannot be turned off.
- Each conversation is with a single administrator: other administrators cannot see it.
- Messages are not encrypted: anyone with access to the server's files can read them.
- No push notifications while Jellyfin is closed.

## Data

Messages are stored in `data/userchat/userchat.db` inside Jellyfin's data folder (`/config` with Docker).
To uninstall, remove the plugin from the Dashboard and, if you like, delete `data/userchat`.

## Development

Requires the .NET 10 SDK. `build.ps1` builds the plugin into `dist`:

```powershell
powershell -ExecutionPolicy Bypass -File build.ps1
```

Each test needs its own **new** server, never a real one:

```powershell
node tests/api-test.mjs http://127.0.0.1:8097
```

```powershell
node tests/tv-test.mjs http://127.0.0.1:8098
```

To publish a version, update `<Version>` in the `.csproj` and the changelog in `build.ps1`, then push a matching tag
(for example `v1.4.0.0`). GitHub Actions builds it, creates the release and updates `manifest.json`.

## License

[GPL-3.0](LICENSE)
