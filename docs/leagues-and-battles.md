# Weekly leagues and quiz battles (F15, F16)

Both are built on the XP learners already earn; neither has its own scoring.

## Weekly leagues (`modules/leagues`)

- Tiers: Bronze, Silver, Gold, Platinum, Diamond. A learner starts in Bronze and moves one tier a week at most.
- A week runs Monday 00:00 to Sunday 24:00 IST (`weekStartOf` in `leagues.ts`).
- The first XP of a week puts the learner in a group of up to 30 at their current tier (`league_entries`). Joining takes an advisory lock per week and tier so groups fill in order. XP added after that is this week's league XP.
- XP is counted from `recordLeagueXp` (`league-xp.ts`), called after a quiz, a mock test or a paid battle. It is fire-and-forget: a failure never fails a quiz. Battle quizzes do not call it directly; the battle pays XP once (below) and then adds it.
- Hourly job (`LeaguesService.settleDue`, `LEAGUE_CRON_ENABLED=false` turns it off) settles every finished week's groups. Top 5 move up (only with at least 30 XP), bottom 5 move down. Bronze cannot be demoted and Diamond cannot be promoted. Groups under 15 never demote anyone; groups under 10 promote 1 (none under 3). Ties break by user id, so a rerun gives the same result. Settling is idempotent (`settled_at`).
- Staff-hidden (`leaderboardHidden`), inactive and banned learners are not listed and cannot be promoted.
- Names come from `publicName` (children show their nickname, never a real name); avatars are presets.
- `GET /leagues/me`: tier, this week's group standings (zones marked), time left, last week's outcome.

## Quiz battles (`modules/battles`)

- A learner picks an exam and `POST /battles` makes a hidden `BATTLE` quiz of 10 free published questions (15 minutes, one attempt, closes in 48 hours) and a 6-character code. The friend sends `POST /battles/join {code}`. Only one opponent can join; your own code and a full battle are refused.
- Both play the normal quiz player (`/quiz/:quizId`). Scores come from their ordinary attempts, so scoring stays server-side.
- Battle quizzes are never listed, searched, planned or suggested, and only the two players can read or start one (404 for anyone else). They cannot be downloaded for offline play.
- The other player's score stays hidden until both have finished. XP is paid once when both are done (`settleBattleForQuiz`, claimed through `xp_awarded_at`): win 20, draw 15, loss 10. A battle quiz does not give normal attempt XP, so it cannot be farmed by replaying. The faster player wins a score tie.
- Limit of 5 open battles per learner. Endpoints need parental consent for children (`@RequiresConsent`), and children appear by nickname only.
- Deleting an account removes its battles; an opponent's account deletion just clears their seat.

Mobile: `/league` (Me, Weekly league) and `/battles` (button on the league screen). Strings are in English and Malayalam inline via `s.t`.

## Certificates (F13, `modules/certificates`)

- Issued when a league week settles: **League Champion** (first in a group of at least 10 with at least 50 XP, one per week) and **Diamond League** (once, on first reaching Diamond). Hidden and banned learners get none. `issueCertificate` is idempotent per user, kind and `refKey` (`ON CONFLICT DO NOTHING`, so it is safe inside the settle transaction).
- Each has a 10-character code. Public: `GET /public/certificates/:code` (JSON), `/view` (small HTML page a QR opens) and `/qr.png`. They show the holder's `publicName` (a child's nickname), the title and the date, nothing else. Throttled. Set `PUBLIC_API_URL` in production so QR links use the public host.
- Learner: `GET /me/certificates`; mobile Me, Certificates (`/certificates`) with the QR and a share button.
- Not wired yet: study-plan-completed and course-completed certificates (nothing marks a plan DONE, and learner courses do not exist). Add a kind in `certificates.ts` and call `issueCertificate`.

## Referrals (F11, `modules/referrals`)

- Adults only (a known age of 18+): a child or a learner with no birth year gets no code and cannot enter one. Everyone gets a 7-character code from `GET /referrals/me`.
- A new user (account under 14 days old) enters a friend's code once with `POST /referrals/redeem`; not their own, not twice.
- When the friend finishes a first quiz both get 7 days of premium (`settleReferralFor`, claimed once through `rewarded_at`; also checked when the referrer opens the screen). The days are a zero-price `ONE_TIME` subscription on the internal inactive plan `REFERRAL_REWARD`, added after any premium they already have. A referrer is paid for at most 10 friends (70 days); the friend is always paid.
- Mobile: Me, Invite friends (`/invite`): code, copy, share, and a field for a friend's code.
- Limit: nothing stops one person making several accounts to refer themselves except the adult-only rule and the finish-a-quiz condition. Add device or phone checks if abuse shows up.

## Parent weekly email (F18)

The Sunday Care Report also goes by email to a parent with a verified address, right after the in-app card (so once per week). `weeklyEmailOptOut` on the parent's preferences stops it (Me, Notifications, Sunday report by email). It needs SMTP like every other email and is skipped when SMTP is not configured; a send failure is logged and never raised.

## GK fact of the day (F17, `modules/gk`)

- `gk_facts`: short fact with `{en, ml?}` text and an optional category. `GET /gk/today` (public) returns the one published fact for the IST day: facts sorted by id, picked by day number, so everyone sees the same one and it changes at IST midnight (adding or removing a published fact reshuffles the rotation). No published facts: `data: null`.
- Staff: `/admin/gk-facts` (`content.read` list, `content.create` `POST import` of up to 200 facts as drafts or published, `content.update` edit or publish/unpublish, `content.delete` soft delete). There is no admin-panel page yet, and no facts are seeded: import real, checked facts.
- Mobile: a "Fact of the day" card on the home screen, hidden when there is no fact or the call fails.
- Not built: a separate GK question bank. Quiz questions already carry topics, so GK quizzes can reuse the question bank.
