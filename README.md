# Giveaways

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Latest Stable Version](https://img.shields.io/packagist/v/ernestdefoe/giveaways.svg)](https://packagist.org/packages/ernestdefoe/giveaways)

Run **provably-fair giveaways** on your [Flarum](https://flarum.org) community. Members enter with one click, earn bonus entries for being active, and winners are drawn automatically — with a published seed and entrant fingerprint anyone can verify.

![status](https://img.shields.io/badge/status-MVP-69c6b9)

![Giveaways page](docs/img/index.png)

## Features

- 🎁 **Beautiful giveaways page** — a dedicated `/giveaways` page with cards, live countdowns, status badges and entrant counts.
- 🎟️ **One-click entry** — registered members enter instantly. The button shows their current entry count.
- ⭐ **Earn-entries engine** — grant a one-time bonus when entrants post in the community, rewarding real activity.
- 🗂️ **Categories** — organise giveaways into colour-coded categories with filter pills, badges and an inline manager.
- 🎯 **Eligibility rules** — optionally require a minimum post count or account age to enter.
- 📜 **Official rules** — publish the full terms (eligibility, how winners are selected, deadlines, odds, sponsor) in their own section on the giveaway page, separate from the short description, for communities whose local law requires them.
- ➗ **Skill-testing question** — optionally require the **drawn winner** to answer a question correctly before the prize is awarded, for jurisdictions (Canada among them) where a pure game of chance would be an illegal lottery. Entering stays one click; the question is put to the winner at claim time. Optionally set how many wrong answers are allowed before the winner forfeits and the prize is redrawn — the replacement is the next entrant the *same published seed* picks, so the result stays verifiable. Answer checking ignores case, spaces and thousands separators, and compares numeric answers as numbers.
- ⏱️ **Scheduled auto-draw** — set an end time and the winners are drawn automatically by the scheduler. Hosts can also **draw now** at any time.
- 🔔 **Winner notifications** — every winner gets an in-app alert linking straight to the giveaway.
- 📦 **Prize claiming** — winners get a "You won!" banner with a one-click **Claim** button; the host is notified and can see per-winner claim status, plus optional claim instructions (e.g. "DM me your address").
- 🛡️ **Provably fair** — every draw publishes a random **seed** and a **SHA-256 hash** of the full entrant list, so the result is independently reproducible and tamper-evident.
- 🏆 **Multiple winners** — draw any number of weighted winners in a single fair pass.
- 🧩 **Giveaway cards in posts** — paste a giveaway's link on a line of its own and the post shows the giveaway's card. Every link on a page is looked up in one request, and a link to a giveaway that no longer exists stays a plain link. Works with flarum/markdown and with Scribe.
- 🖼️ **Cover from your media library** — with [fof/upload](https://github.com/FriendsOfFlarum/upload) enabled, the cover image field gets a **Media library** button: pick an image you uploaded before, or upload a new one, in fof/upload's own media manager.
- ✍️ **Add a giveaway from the composer** — an **Add giveaway** button in the discussion and reply composers. The giveaway is saved as a draft only you can see, its link goes into your post, and it goes public when the post is posted (or approved, with flarum/approval). Saving the post as a [fof/drafts](https://github.com/FriendsOfFlarum/drafts) draft — or scheduling it — keeps the giveaway a draft until the post goes up.
- 📝 **Drafts** — save any giveaway as a draft and publish it when ready. The list page has **All / Open / Ended / Drafts** tabs; Drafts only shows for members who have some.
- 🗓️ **Start and draw times** — the giveaway page shows when it starts (if set) and when it is drawn; before the start it reads "Starts in…" and entry opens on time.
- 🎫 **One prize per winner** — list one prize per line (gift codes, keys…): winner #1 gets line 1, winner #2 line 2, and so on. Each winner sees only their own line, and only after claiming. The winner count shows next to the prize (`× 10`).
- 👥 **Participants list** — the host, managers and anyone with *View giveaway participants* can see who entered and when, a page at a time.
- 🖋️ **Formatted descriptions and rules** — written in the forum's own editor and rendered by Flarum's formatter, exactly like a post: links, lists, bold and italic, safely.
- 🔐 **Granular permissions** — separate *enter*, *create own*, *view participants* and *manage all* permissions.

## Screenshots

### Giveaway page — enter, requirements & live countdown

![Giveaway detail](docs/img/detail.png)

### Provably-fair results — published winners, seed & entrant hash

![Drawn giveaway with winners and fairness data](docs/img/winners.png)

## Installation

```sh
composer require ernestdefoe/giveaways
php flarum extension:enable ernestdefoe-giveaways
php flarum cache:clear
```

Enabling runs the extension's migrations. You can also enable **Giveaways** in the admin panel instead of the second command. Then review the permissions grid.

> **Scheduled draws require Flarum's scheduler to be running.** Add this to your server's crontab:
> ```
> * * * * * cd /path/to/flarum && php flarum schedule:run >> /dev/null 2>&1
> ```
> Without it, giveaways won't auto-draw at their end time — but you can still draw manually from each giveaway page.

## Updating

```sh
composer update ernestdefoe/giveaways
php flarum migrate
php flarum cache:clear
```

## How the fair draw works

When a giveaway is drawn:

1. The full entrant list is serialized in a fixed order (`userId:entries`, sorted by user id) and hashed with **SHA-256** — this is the **entrant hash**.
2. A random **seed** is generated.
3. For each winner slot *i*, the winner is chosen by `SHA-256(seed:i)` reduced over the weighted entry pool, removing each winner before the next pick.

Because the seed and entrant hash are published on the giveaway page, anyone can re-run the algorithm and confirm the winners were not manipulated.

## Advent calendars

Members with *Manage all giveaways* get a **New advent calendar** button on the giveaways page. A calendar has 1 to 31 doors, a first-door date and a timezone (the forum's by default, or [Festoon](https://github.com/ernestdefoe/festoon)'s while it is enabled). Doors open at midnight in that timezone, on the calendar's page at `/advent/{slug}`.

- **Behind each door:** *A surprise* (something only the members who open it see, like a code, a link or a message), *A prize draw* (opening the door on its day enters that day's draw, drawn at midnight) or *A Secret Santa exchange* (with ernestdefoe/secret-santa enabled). A door left empty still counts.
- **Grand prize:** every door a member opens is one ticket. The grand prize is drawn, with the same provably-fair draw, when the last door's day ends.
- **Jokers:** each member can open a missed door late with a joker. Set how many per calendar (0 to 3, default 1) with **Jokers per advent calendar** in the admin page. A door opened with a joker counts as a grand-prize ticket, but its own draw has already run.
- **Reminders:** members can press **Remind me** to be notified when each door opens.
- **Today's door** widget for FoF's widget layout editor.
- Calendars can be saved as drafts, can require a minimum post count or account age, and can have a sponsor. Once the first door has opened, the dates and timezone are fixed and a door that has opened can't change its kind, prize or number of winners.

Running Giveaways' advent calendar and Wintertide together shows two calendars. Switch one off: in Wintertide's settings turn off **Advent calendar**, or don't publish a December calendar with **New advent calendar** here.

## Sponsors

Members with *Manage all giveaways* manage sponsors from the **Sponsors** button on the giveaways page: a name, logo, website, a required privacy policy address and a short description. A giveaway or advent calendar with a sponsor shows "Presented by" with the sponsor's name, and each sponsor has a page listing the giveaways and calendars they present.

- **Opt-in sharing:** members can tick an optional box to share their email address and username with the sponsor. It doesn't affect their entry, and they can stop sharing at any time in their settings (**Sponsors you share your email address with**).
- **Exports:** **Download as CSV** lists only members who ticked the box and have a confirmed email address. It needs the *Export sponsor opt-ins* permission, which only admins have unless an admin grants it. Every download is logged, and exports are rate-limited.
- **Retention:** agreements are erased automatically after **Keep sponsor agreements for (days)** (0 to 365, default 90; 0 erases them when the giveaway or calendar ends), by a daily scheduled command. With flarum/gdpr, a member's sponsor agreements are part of their data export and are erased with them.
- **Report link:** a secret link to the sponsor's totals (views, clicks, entrants, new members, opt-ins), with no names or email addresses and counts from 1 to 4 shown as "fewer than 5". Links to the sponsor's website go through the forum, so clicks are counted.

## Rosette contest prizes

With [Rosette](https://github.com/ernestdefoe/rosette) enabled, a giveaway can be a **Contest prize** of a Rosette contest. Linking one needs permission to edit the contest and Rosette's **Attach prizes to contests** permission. Choose:

- **Pay the winners of these places:** places like `1` or `1-3` (up to 50). Members tied for a place all win.
- **A raffle among everyone who entered:** drawn among everyone on a live entry in the contest (team mates too).

Either way the prize is paid when the contest's results are final, and members don't enter on the giveaway itself. An advent calendar's draws can't be contest prizes, and a giveaway that has been drawn can't change its contest.

## Permissions

| Permission | Default | Description |
|---|---|---|
| `giveaways.enter` | Members | Enter giveaways |
| `giveaways.create` | Admins | Create and manage **own** giveaways |
| `giveaways.viewParticipants` | Moderators | See who entered a giveaway, and when (a host always sees their own) |
| `giveaways.manage` | Admins | Manage **all** giveaways, advent calendars and sponsors |
| `giveaways.exportSponsorOptIns` | Admins | Export sponsor opt-ins (members' email addresses) |

## Settings

- **Show a "Giveaways" link in the main navigation** — toggle the nav item.
- **Navigation label** — customise the link text.

## Support

- **Support forum:** [Giveaways on ernestdefoe.online](https://ernestdefoe.online/d/49)
- **Flarum community:** [Giveaways on discuss.flarum.org](https://discuss.flarum.org/d/39385-giveaways)
- **Bug reports:** [GitHub issues](https://github.com/ernestdefoe/giveaways/issues)

## License

[MIT](./LICENSE) © ernestdefoe
