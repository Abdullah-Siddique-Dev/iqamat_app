# Design

No approved mockups or design files. Android first (Google Play). Requirement IDs: `prd.md`.

## 1. Color tokens (approved by owner)

Dark navy and cyan, from `docs/reference/plan.md`.

| Token | Hex | Use |
|---|---|---|
| `bg` | `#152036` | Screen |
| `surface` | `#1b2a47` | Cards |
| `border` | `#253a5c` | Lines |
| `inputBorder` `[PROPOSED]` | `#8a9bb5` | Inputs, card choices |
| `primary` | `#03a9f4` | Actions, links |
| `primaryPressed` | `#0290d1` | Pressed |
| `text` | `#ffffff` | Body |
| `textMuted` | `#8a9bb5` | Secondary |
| `success` | `#00e396` | Approved |
| `danger` | `#f44336` | Errors: icons, large text |
| `dangerText` `[PROPOSED]` | `#ff8a80` | Error text |

## 2. Contrast (computed; WCAG AA needs 4.5:1 for small text)

| Pair | Ratio | Rule `[PROPOSED]` |
|---|---|---|
| `#ffffff` on `bg` / `surface` | 16.26 / 14.30 | OK |
| `#8a9bb5` on `bg` / `surface` | 5.76 / 5.06 | OK |
| `#ffffff` on `primary` | 2.63 | **Fails.** Use `#152036` text on primary (6.18) |
| `#f44336` on `bg` / `surface` | 4.41 / 3.88 | Icon or large text only |
| `#ff8a80` on `bg` / `surface` | 7.12 / 6.26 | OK |
| `#253a5c` line on `bg` / `surface` | 1.42 / 1.25 | Too weak for inputs (need 3:1). Use `inputBorder` (5.76 / 5.06) |

Never signal status by color alone.

## 3. Type and layout `[PROPOSED]`

- Font: Roboto; Urdu font chosen in Phase 12.
- Sizes 12, 14, 16, 20, 24, 28. Spacing 4, 8, 12, 16, 24, 32. Radius 8 controls, 12 cards.
- Touch targets ≥ 48 dp. Support system font scaling.
- Dark theme only in v1.

## 4. Navigation `[PROPOSED]` (Expo Router)

```
app/
  (auth)/      sign-in, sign-up, verify-email, reset-password
  (pending)/   waiting
  (app)/
    (tabs)/    home, events, areas, progress, more
    meetings/  tasks/  card-tasks/  research/  opportunities/
    team/      stats/  media/
    my-card, account
    admin/     sign-ups, members, people/[id], card-requests, role-requests,
               deletion-requests, cards, history; later departments, areas
```

Home: General Member → member dashboard (G1). Committee and above with a technical dashboard → it comes first (K1).

## 5. Screens by role

The API enforces access; this only controls what is shown.

| Area | Visible to | IDs |
|---|---|---|
| Home, events, areas, progress, opportunities, extras, profile | All approved | G1–G19 |
| Technical dashboard, head meetings, tasks, job page, One Hour Plan | Committee, Trainee, HR | K1–K10 |
| Propose task | Trainee | TR2 |
| Team, delegation, tenure, head space | Heads | H1–H6 |
| Post Dars, workshops, media | Representative, Research Head, IT Head (and MD, DG) | H7, H8, H10 |
| Card task creation | MD, HR Head, HR Member | CD6 |
| Statistics | MD, DG, heads | D5, H3 |
| Admin | MD; HR sections for HR Head | D6 |

Cards never change visibility.

## 6. Components `[PROPOSED]`

Button, TextField, Select, DateTimePicker, Card, ListItem, StatusChip, RoleBadge, CardBadge, ConfirmDialog, Calendar (day/week/month), Chart (pie, line, histogram), Timer, DayToggle, FilePicker, ChatThread.

## 7. Required states

- Loading, empty, error with retry, permission denied, offline.
- Destructive action: confirm dialog naming the target.
- Forms: field errors from the shared Zod schema; disabled while submitting.
- Waiting screen: status and sign-out only.

## 8. Content

- Plain English. Strings in one resource file from day one.
- Layout with start/end, not left/right, for Urdu RTL.
- Show times in the device zone; Dars dates follow `Asia/Karachi`.

## 9. Open

Trainee and HR Head layouts (Q15); technical dashboard content; logo files (Q23).
