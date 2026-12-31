# Public publishing

The SDL website exposes a versioned snapshot at `/api/public/snapshot`. The feed contains ranked levels, public approved records and public list changes. It omits private records, Discord identifiers, proof links, and review notes.

## X daily digest

1. Create the dedicated account and an X developer app with OAuth 2.0 user authorization. Register the exact callback in `SDL_X_REDIRECT_URI`, such as `http://127.0.0.1:8765/callback`.
2. Set `SDL_PUBLIC_URL` to the live v3 origin and `SDL_X_CLIENT_ID` to the developer app's client ID. Set `SDL_X_CLIENT_SECRET` for a confidential app. Store secrets in the runtime environment.
3. Set `SDL_X_STATE_DIR` to a private persistent volume outside the checkout and run `node apps/bot/scripts/authorize-x.mjs` with these variables. Sign in to X as SDL, approve the app, and paste the redirected URL into the terminal. The callback can be copied from the address bar even if the local address does not load. Keep the refresh token in this private volume.
4. Run one publisher instance with `SDL_X_ENABLED=true`.

The bot checks every 30 minutes and publishes the previous Damascus calendar day's totals after 10 AM local time. It skips days without public approvals or list changes. After an ambiguous posting error, the daily marker remains so a retry cannot post the same digest twice. Check X before clearing a stuck marker.

## GitHub screenshots and data

The workflow in the public SDL v3 repository uses its own GitHub token and reads the public feed over HTTPS. Set the repository Actions variable `SDL_PUBLIC_URL` to the live v3 origin and run **Refresh SDL data and previews** once. The scheduled job refreshes the snapshot and desktop and mobile list and leaderboard screenshots when the snapshot changes. A manual run captures them even if the data is unchanged.

### SDL reviews and player merges

Apply `apps/sdl/sql/sdl-merge-records.sql` before deploying the site and bot. Both processes require `GD_SYRIA_GUILD_ID` and `DISCORD_BOT_TOKEN`. Register the updated Discord commands once after upgrading. The bot checks up to 12 missing public YouTube upload dates every two minutes. Unavailable dates fall back to submission time. Staff can override the ordering date in UTC under **Operations → Edit approved record**.

The first records-channel poll starts a new baseline. The bot posts subsequent public approvals and denials with their public review note and a separate video link. It never sends the raw footage field or submitter notes. Feedback saved before this update stays out of the channel.

The **Player merges** tab shows pending requests from Account and Discord. Preview a transfer and verify the receiving account before confirming. The transaction moves SDL records only. Login identities and staff privileges remain with their existing accounts. Where two records share a level and percentage, approved takes priority over pending, then rejected. The receiving account wins ties. The duplicate retains its ID, history and evidence with status `merged`, its former status in `merged_status` and former level in `merged_demon_id`. The merge log identifies the moved and archived records.

Run `node apps/sdl/sql/merge-regression.cjs` with `@electric-sql/pglite` available on the Node module path for a disposable database test. It uses synthetic data only.

### Discord announcements

The bot can publish public approved records and list changes, maintain a statistics message and a list-link message, and announce new GitHub commits. An SDL owner or someone granted `manage_bot_settings` can configure the Discord server, channels, public X profile link, completion roles, and staff role counterparts at `/admin/bot`. After the first save, these settings take precedence over environment variables. Before that, the optional `SDL_RECORDS_CHANNEL_ID`, `SDL_CHANGELOG_CHANNEL_ID`, `SDL_STATS_CHANNEL_ID`, `SDL_LINKS_CHANNEL_ID`, and `SDL_WEBSITE_UPDATES_CHANNEL_ID` environment variables can be used. Blank channels are disabled. The bot needs permission to view and send messages, embed links, and read history there. Existing records, changes and commits are seeded silently on first activation; later ones are announced. Website updates use commit subjects, excluding automated snapshot commits and commits marked `[skip ci]`. The persistent `SDL_DATA_DIR` volume stores announcement state; removing it resets the baseline. Statistics count public approved records, not private submissions or pending queue items.

Role sync only manages editable Discord roles with no guild permissions. Changing or removing a mapping does not clean up its former Discord role. The X profile link is public information; X posting still requires the separate authorization and secrets described above.
