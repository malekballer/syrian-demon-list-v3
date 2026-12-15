<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.png">
    <img width="460" src="assets/logo-light.svg" alt="Syrian Demon List">
  </picture>
</p>

<p align="center">
  <strong>The hardest Geometry Dash levels completed by Syrian players</strong><br>
  <span dir="rtl" lang="ar">أصعب مراحل جيو متري داش التي أكملها لاعبون سوريون</span>
</p>

<p align="center">
  <a href="https://malekballer.github.io/syrian-demon-list/"><strong>Open the current list</strong></a>
  &nbsp; · &nbsp; <a href="#submit-a-record">Submit a record</a>
  &nbsp; · &nbsp; <a href="#discord">Discord</a>
  &nbsp; · &nbsp; <a href="https://github.com/malekballer/syrian-demon-list-v3/issues">Report a bug</a>
</p>

<br>

![The v3 list with LIMBO selected, its creators, showcase video and qualifying percentage](assets/list.png)

<p align="center"><sub>V3 PREVIEW &nbsp; / &nbsp; LIMBO by Evasium and collaborators &nbsp; / &nbsp; Verified by BGram</sub></p>

## The Syrian leaderboard

Select a governorate on the map to see who leads locally. Switch between points and completions, then open a player’s profile to see their hardest clears and the points each run earned.

![The map of Syria alongside zeinbgr’s profile and completed levels](assets/leaderboard.png)

## Submit a record

1. Sign in with Discord and use `/link` in GD Syria to check your player name.
2. Use `/submit` or open **Submit** on the v3 website. Pick a level and add your video, platform and mod menu.
3. For a progress run, enter the percentage you reached. Check the minimum on the level page first. For a full clear, the bot defaults to **100%**.
4. Add any raw footage or notes for the reviewers. Check `/status` privately for their decision.

<details>
<summary><strong>My level is missing. How do I submit it?</strong></summary>

If the level is on AREDL, paste its Geometry Dash ID into the bot’s level field. For other unlisted levels, use the website’s submission form. Staff can confirm the ID when they review your run.

</details>

<details>
<summary><strong>My record needs a correction. Who do I contact?</strong></summary>

Use `/request` in GD Syria. Choose a correction, appeal or account merge and include the player names, level ID and relevant evidence. Staff replies appear in `/status`.

</details>

## Discord

Share a profile to show your four hardest completions, or share a level to show its qualifying percentage and top records.

<p align="center">
  <a href="assets/player.png"><img src="assets/player.png" width="49%" alt="Player card for zeinbgr showing Trickshot, Judgement Knights, Cognition and RUST"></a>
  <a href="assets/level.png"><img src="assets/level.png" width="49%" alt="Level card for LIMBO showing Slicer's 100% record"></a>
</p>

| Milestone | Discord role |
| :--- | :--- |
| First approved Extreme Demon completion | **Extreme Demon Slayer** |
| 15 different Extreme Demons completed | **Extreme Demon Champion** |

Each level counts once. Use `/sync` to refresh your roles after a record is approved.

<details>
<summary><strong>All nine bot commands</strong></summary>

| Command | What it does |
| --- | --- |
| `/account` | Show your profile or look up a player. |
| `/records` | Find approved records by level name or GD ID. |
| `/submit` | Send a completion or progress run for review. |
| `/status` | Read recent decisions and staff replies privately. |
| `/request` | Request a merge, appeal or correction. |
| `/link` | Check which SDL profile is linked to your Discord account. |
| `/sync` | Refresh your avatar, governorate and milestone roles. |
| `/queue` | Review pending records and requests as an SDL reviewer. |
| `/sdl` | Open the command guide. |

</details>

<details>
<summary><strong>How the website and bot stay in sync</strong></summary>

The Next.js website and Discord bot share a Supabase queue for records. Reviewers can act on a submission from either place. The bot checks the queue every 30 seconds, refreshes AREDL rankings every 15 minutes and syncs Discord profiles every 30 minutes.

Takumi renders the share cards using the same leaderboard and approved records as the website.

</details>

---

<p align="center">
  <a href="https://github.com/malekballer/syrian-demon-list">Original Syrian Demon List</a> &nbsp; · &nbsp;
  <a href="https://github.com/TheShittyList/GDListTemplate">GDListTemplate</a> &nbsp; · &nbsp;
  <a href="https://aredl.net/">AREDL</a> &nbsp; · &nbsp;
  <a href="https://github.com/All-Rated-Extreme-Demon-List/Thumbnails">Level thumbnails</a>
</p>
