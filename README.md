# MentorshipMatch

**Student-to-Professional Mentorship Platform** — Business Professionals of America,
(V04) Virtual Web Application Team entry.

**Live site: https://mentorshipmatch-1ak6.onrender.com**

MentorshipMatch is a database-driven web app for a nonprofit. It connects high school and college students with professionals in the fields they're interested in. Students build a profile, get matched with mentors, request mentorship, book video or chat sessions, and leave reviews afterward. Admins manage users and moderate flagged activity.

## Quick start

Requires **Node.js 22.5 or newer**, which includes the built-in `node:sqlite` database module.

```bash
npm install
npm start
```

Then open http://localhost:3000. The first time it runs, the app creates the SQLite database at `data/mentorshipmatch.db` and fills it with fictional demo data.

| Command | What it does |
|---|---|
| `npm start` | Run the server |
| `npm run dev` | Run with auto-restart on file changes |
| `npm run reset` | Delete the database and re-seed the demo data |
| `npm test` | Run the end-to-end test suite (15 tests covering every feature) |
| `npm run build:3d` | Rebuild the 3D intro bundle (`public/js/home3d.js`) after editing `src/` |
| `npm run build:icon` | Rebuild the site icon (`public/img/favicon.svg`) from the 2D Em on the rocket |
| `npm run build:dark` | Regenerate `public/css/dark.css` from the light stylesheet |
| `npm run build:screen` | Retake the laptop-screen screenshots used in the intro (needs Playwright; see below) |

### Demo accounts (password for all: `Demo1234`)

| Email | Role | Good for showing |
|---|---|---|
| aiden@demo.mentorshipmatch.org | Student | Recommendations, booking, chat, resume feedback |
| maya@demo.mentorshipmatch.org | Student | The "Marcus said yes!" celebration on first sign-in, then the dashboard |
| priya@demo.mentorshipmatch.org | Mentor | Mentees, sessions, reviews, availability |
| james@demo.mentorshipmatch.org | Mentor | Accepting a pending mentorship request |
| marcus@demo.mentorshipmatch.org | Mentor | Answering an open resume review |
| admin@demo.mentorshipmatch.org | Admin | Admin panel, moderation queue, audit log |

On the login page you can click any demo email to fill in the form.

## Features

### Required
| Requirement | Where it lives |
|---|---|
| **User registration and login** | `routes/auth.js`. Passwords are hashed with scrypt and a per-user salt; resumes are encrypted at rest with AES-256-GCM. Includes password rules, login throttling (5 failed tries means a 10-minute lockout), a new session ID on login, and accounts that persist across server restarts |
| **Mentor/mentee profile management** | `/profile/edit`, `/users/:id`. Each role gets its own fields: interests, career goals, school, industry, job title, experience, mentee capacity, and an "accepting mentees" toggle |
| **Browse and request mentors** | `/mentors`: keyword search plus filters for field, rating, and "accepting mentees", with sorting. Requests require an introduction. Mentors accept or decline, and the app enforces their capacity |
| **Session booking (video or chat)** | `/sessions/book/:id`. Mentors set weekly availability. The server checks that each booking is inside that availability, in the future, within 90 days, and doesn't overlap the mentor's or the student's other sessions. Video sessions get a private Jitsi Meet room. Chat sessions use a built-in live chat room |
| **Reviews after meetings** | 1–5 stars plus a comment. Allowed only after a session is completed, one review per person per session, and both sides can review. Ratings appear on profiles |
| **Reports** | `/admin/analytics`: membership, sessions, hours mentored, answer rate, ratings and moderation over a chosen window (7/30/90 days or all time), with weekly charts, a mentor leaderboard, the questions nobody has answered, the requests mentors have left waiting, and CSV export of any of it. Every figure is computed at request time, and the window is printed as real dates so a reader can check one by hand |
| **Admin panel** | `/admin`: platform stats and charts, user search, suspend/reactivate (suspending logs the user out and cancels their upcoming sessions), role changes, deletion that requires typing the user's email, session and review oversight, and an audit log of every admin action |
| **Flag inappropriate activity** | Every profile, review, forum post, reply, and chat message has a Report link. **Auto-moderation** also flags phone numbers, requests to move to private apps, mentions of money, secrecy language, and offensive words. Reviews of 2 stars or lower go to moderators. Admins can hide content, dismiss or resolve reports, or suspend the author |

### Optional enhancements (all four built)
- **Recommendation algorithm** (`lib/services.js → recommendMentors`). Scores each mentor from 0 to 100 using: shared interest tags (45), same industry (25), rating smoothed so a mentor with one review doesn't count as a perfect 5 (15), open capacity (10), posted availability (5), plus a bonus when words from the student's career goals appear in the mentor's profile. Each match shows the reasons it was suggested.
- **Industry-based group forums**: 10 forums, one per industry, with posts and replies. Mentor replies are highlighted, and all forum content goes through auto-moderation.
- **Resume review requests**: students send a pasted resume to one of their mentors. The mentor returns written feedback and a 1–5 readiness score.
- **Email notifications**: every in-app notification is also written to an email outbox for users who opted in (users can turn this off in settings). Admins can read the outbox at `/admin/emails`. A production deployment would connect an SMTP provider to deliver these.

### Career questions and search
- **Career questions (Q&A)**: students ask, members answer, and the asker marks the one answer that helped. Mentor answers are labeled. Everything goes through the same auto-moderation as the forums.
- **Public or private questions**: each question is public to members, or private to the asker and the mentors they are connected to. The rule lives in one place (`lib/services.js`) and is applied by the list, the page and search alike, so a private question cannot leak. Someone who may not read one gets a 404 rather than a page confirming it exists.
- **Site-wide search** (`/search`): mentors, questions and forum posts together, filterable by type. LIKE wildcards in the query are escaped, and question results are filtered in SQL by the same visibility rule.

### Profile depth
- **Profile completeness**: each role is scored against the fields that actually affect matching, and the dashboard names the single most useful next step rather than a bare percentage.
- **Skill endorsements**: someone you have completed a session with can vouch for a skill you list. Endorsements are a toggle, can only be given after a real session, can never be given to yourself, and can only name a skill the person actually lists. A composite primary key makes a duplicate impossible.

### Engagement features
- **Onboarding cutscene** (`/onboarding`, `views/onboarding/cutscene.ejs`): after signing up (where students pick their year in school, so onboarding doesn't ask again), a student answers five short steps while a 2D Em rides a rocket on the left and reacts to each answer with a loop-the-loop or a cheer: at least three fields (plus skill tags), what they want to study or research, what they want help with (careers, college applications, research, internships and more), video or chat and the times that suit them, then school, profile visibility and email settings. A last screen sums up the plan before Em launches. The answers are checked on the server (`lib/onboarding.js`), shown on the student's profile, editable at `/profile/edit`, and used by the recommendation algorithm. Without JavaScript the steps show as one form.
- **Intro after sign-in** (`/intro`): when a student or mentor signs in, they ride the same scroll story as the home page, welcomed by name, with a "Skip intro" button since most have seen it before.
- **Celebrations** (`views/partials/moment.ejs`, `lib/moments.js`), drawn in 2D with a short jingle: Em jumps into the middle of the screen in front of a spinning burst, a big chunky word ("Sent!", "Booked!") pops above, lightning and confetti fly, and a green sheet slides up saying what happened. They go away on their own after about four seconds (a bar on the sheet counts down), so there is nothing to close; a click or Escape skips one.
  - *Big moments* (a mentor accepting your request, your first completed session) last a little longer, play a bigger jingle, and the other person's avatar flies in for a high five.
  - *Everyday moments*: They follow everything you do with a mentor: sending a request, accepting a mentee, booking, finishing a session, reviews, resume reviews, endorsements, and finishing onboarding. The other person gets one too when it involves them (a new request, a booking, a 4 or 5 star review, an endorsement, resume feedback).
  - Each one shows once. Your own actions travel in the login session to the next page; ones about you are stored in the `celebrations` table and marked seen as they show. They stay still for users who prefer reduced motion, and work without JavaScript (CSS runs the timer).
  - The jingles are original, played from a few notes with the Web Audio API (`public/js/party.js`), with no audio files. A speaker button turns sound off, and the choice is remembered.
- **Saved mentors**: students can bookmark mentor cards to come back to later (`/saved`).
- **Badges**: six milestone badges per role. They are calculated live from what each user has actually done, and a progress banner on the dashboard shows the next steps (`/badges`).
- **Tabbed views**: the dashboard has a chip-tab row of fields, and the session page is a "player" layout with About, Chat, and Reviews tabs. Booking uses a checkout-style summary panel.

## Brand & design
- **Logo**: two rounded figures forming an "M", joined by a handshake (`views/partials/logo.ejs`). The browser-tab icon is Em on the rocket (`public/img/favicon.svg`), the same picture the laptop screen shows in the intro.. The wordmark is set in Nunito 900, whose rounded letter ends match the icon.
- **Palette**: cobalt `#1E4FD8` for links and primary buttons, lime `#C6F432` for calls to action, charcoal `#1E2026` text, and ice-blue tints (`#EEF4FF`, `#DCE8FF`). Around that, each part of the app has its own accent (violet for mentors, teal for sessions, coral for requests, orange for the community, and so on), each field has its own colour on its cards and tiles, sidebar icons are colour-coded, and avatars use a ten-colour palette. Text colors were checked for WCAG AA contrast with axe-core in both themes.
- **Doodle wallpaper**: the page background is a light pattern of small line doodles (books, rockets, chat bubbles, stars), a little like a chat app's wallpaper. It is original and drawn from code by `tools/build-doodles.js`, with a matching dark version.
- **Layout references**: UI patterns were studied from public Mobbin captures of Skillshare and SchoolAI. All markup, copy, artwork, and branding in this project are original.

- **Em, the mascot**: a small white robot-alien with a navy visor, glowing teal eyes, one blue and one teal sprout, and a teal scarf with an "M" badge. Em's colors are navy `#0C1838`, blue `#2C6CB0` and teal `#34C3A8`. The 3D Em appears only in the home intro. Em's rocket is white with a blue nose, teal band and fins in both 2D and 3D. Everywhere else Em is flat 2D cartoon art (`lib/em-svg.js`, `views/partials/em.ejs`) with poses for waving, pointing, thinking and cheering; it follows the pointer and blinks. Em sits in the bottom-right corner of every page and opens a chat with the AI guide. On the scroll story, if you have just arrived or stay on one part for a while, Em points down and says "SCROLL!" in a speech bubble.
- **Light and dark themes**: the sun/moon button in the header switches themes (saved in the browser, and it follows the system setting until you pick). `public/css/dark.css` is generated from the light stylesheet by `npm run build:dark` (`tools/build-dark-css.js`); hand-tuned fixes live at the bottom of that script.

### 3D intro: Em's rocket trip
The home page opens in space. Em rides a rocket past the Earth, and scrolling moves the story through five parts: Welcome, Interests, Matching, Sessions and Meet Em.
1. Em and the rocket dive through the clouds, and the camera lands in a student's room as the rocket flies past the window. Only the first part's text shows in space; nothing shows over the cloud flash, and the next part appears once you're in the room.
2. The rocket swoops down to the desk. Em never gets off: the rocket flies straight at the middle of the screen, stretching and shrinking as it speeds up, and rider and rocket spin around Em (not around the screen, so nothing passes through the desk or the laptop) as they're pulled in.
3. On the screen, Em pops out of the middle and parks in the corner while a cursor uses the real site: it opens a match from the dashboard, reads the mentor's profile, sends a mentorship request, and chats with the mentor before their session.
4. The last part introduces Em as the AI guide.

There are no buttons inside the story (a visitor still has to sign up). Right under it, a "That's the tour" band has the sign-up and log-in buttons; members get the dashboard instead. In dark mode the room is lit for night (dim daylight, night sky, the desk lamp doing the work), the cloud flash is night blue, and the story text turns light over a dark wash.

The story text sits straight on the scene in an editorial style: a chapter index on the left, one large serif headline per part, and a progress line along the bottom. It changes as you scroll, and there is no Next button. Click Em, the Earth, the lamp or the laptop to interact. "Skip intro" jumps to the rest of the page.

- **The room**: the walls, curtains and rug use CC0 Poly Haven materials (stucco, linen and jute) for real surface texture. In the live scene, the interest notes are paper sheets that drift up to the corkboard; a push pin stabs each one in place, and the sheet swings on its pin and settles.
- **Models**: every model is original and built from code in Blender (`tools/blender/build_scene.py`, with Em and the rocket in `tools/blender/em_rig.py`). No downloaded models are used. The Earth textures come from `tools/earth_textures.py` (procedural noise, no satellite images).
- **Laptop screen**: `tools/capture-screen.js` (`npm run build:screen`) starts a temporary copy of the site with a copy of the demo database, signs in as the demo student Maya, and screenshots each page the cursor visits into `public/img/screen/`, along with the positions of the buttons and fields it clicks (`src/home3d/screen-pages.json`). It needs Playwright, which is not a project dependency: install it on its own (`npm i -D playwright`) if you want to retake them. `src/home3d/screen.js` then plays these real pages back on the laptop with a moving cursor, typing and Em's tips. The Blender stills use two frames of that playback (`tools/blender/screen-still*.png`).
- **Rebuild**: run `blender -b --factory-startup -P tools/blender/build_scene.py -- . --fonts=<folder with Figtree.ttf>` (Blender 4.2+). This writes `public/models/desk.glb` and `em.glb`, plus the Cycles renders in `public/img/3d/`: the space poster and three story stills. Add `--fast` for quick previews, and `--only=glb,hero,steps` to build only some outputs.
- **Live scene**: `src/home3d/` uses three.js. `main.js` runs the camera path and Em's flight, `space.js` builds the stars, Earth, clouds and warp streaks, and `screen.js` draws the laptop's screen. GSAP ScrollTrigger and Lenis drive the scroll. Run `npm run build:3d` after editing. The bundle in `public/js/` is committed, so the Render deploy needs no extra build step.
- **Fallbacks**: if WebGL is not available, the visitor prefers reduced motion, or JavaScript is off, the story becomes a plain page with the Blender renders as still images (and the 2D Em for the last part), and every link still works.
- **Rest of the site**: field cards, banners and the dashboard use stock photos with rounded corners and a soft edge shade.

### Motion
Four interaction patterns follow recipes from transitions.dev, rewritten to fit this site, in `public/js/motion.js` and `public/css/motion.css`:
- **3D tilt**: mentor cards, field tiles, stat cards and other cards lean toward the mouse with a soft glare (mouse only, so touch scrolling is unaffected).
- **Card resize**: cards that change content (the intro card, the field explorer, Em's answers, booking a slot, quotes) animate to their new size.
- **Error state shake**: wrong login details, empty required fields, and server-side form errors outline and shake the field and show the message under it.
- **Dropdown menu morph**: the Browse menu, the account menu and Em's chat window grow out of the button that opens them.

## Security
- All SQL uses parameterized queries.
- All output is HTML-escaped by EJS.
- Every form is protected by a CSRF token.
- Session cookies are HttpOnly and SameSite=Lax.
- Security headers are set, including a strict Content-Security-Policy with no inline scripts.
- Access is checked server-side by role on every route. Users can only see sessions, chats, and resume reviews they are part of.

## Architecture
```
server.js            Express setup, security headers, sessions, view helpers
db.js                SQLite schema (21 tables) + query helpers
seed.js              Fictional demo data
lib/security.js      Password hashing, auth/role middleware, CSRF, login throttling
lib/session-store.js Stores login sessions in SQLite
lib/services.js      Notifications/email, auto-moderation, recommendations, booking rules, celebrations
lib/onboarding.js    Onboarding choices (grades, goals, meeting styles) and server-side checks
lib/em-svg.js        The flat 2D Em, drawn as SVG in any pose
src/                 the 3D intro (home3d), bundled with esbuild into public/js/
tools/               Blender scripts, screen capture, dark theme and doodle generators
routes/              auth, main (dashboard/profiles), mentorship, sessions, community (forums), admin
views/               EJS templates
public/              CSS + small JavaScript (works without JS; JS adds live chat, slot picking, confirmations)
test/app.test.js     End-to-end tests
```

**Database tables (21):** users, profiles, availability, mentorship_requests, sessions, session_messages, reviews, forum_groups, forum_posts, forum_replies, resume_reviews, reports, notifications, email_outbox, audit_log, saved_mentors, questions, answers, endorsements, celebrations, web_sessions.

### Design documents
| Document | What it covers |
|---|---|
| [docs/architecture.md](docs/architecture.md) | System diagram, how a request travels through the layers, design patterns used, the security model |
| [docs/database.md](docs/database.md) | Conceptual model (entity-relationship diagram), why the schema is shaped this way, normalization, keys, indexes |
| [docs/deployment.md](docs/deployment.md) | Hosting on Render's free plan, the two limits that come with it, and what to switch to if a persistent database is needed |

## Accessibility
The app uses semantic HTML landmarks and has a skip link. Every form field has a label, and keyboard focus is clearly visible. Star ratings can be set from the keyboard. The layout works on phones, and animations turn off for users who prefer reduced motion.

## Sources & credits
- Node.js, Express, express-session, EJS: MIT license. SQLite: public domain.
- Jitsi Meet for video rooms: Apache 2.0.
- Figtree and Nunito typefaces (Google Fonts): SIL Open Font License.
- Icons are Unicode emoji. All people, companies, and schools in the demo data are fictional.
- 3D models and renders: original, made with Blender (GPL; artwork made with Blender belongs to its creator).
- Room textures: White Stucco (Amal Kumar), Rough Linen and Hessian 230 (colormass, Rico Cilliers) from Poly Haven, CC0. Details in `tools/blender/textures/CREDITS.md`.
- Laptop screen: screenshots of this site's own pages with fictional demo data. Doodle wallpaper, the 2D Em and the celebration jingles: original, made from code.
- Field photos: openly licensed photos found through Openverse, resized and given rounded corners and a soft edge shade. Each photo's title, creator, license and source link is listed on the site's Guidelines page (Sources & credits) and in `lib/photo-credits.json`.
- Motion patterns: transitions.dev recipes "3D tilt", "Card resize", "Error state shake" and "Dropdown menu morph" (licensed for use in projects), rewritten to fit this site.
- three.js (MIT), GSAP + ScrollTrigger (GreenSock standard no-charge license), Lenis (MIT), compression (MIT); bundled with esbuild (MIT).
- AI use: the Blender build scripts, the home page's 3D and scroll code, the onboarding cutscene, the celebration screens and jingles, the screen capture tool, the doodle wallpaper, the motion layer and the dark theme generator were drafted with help from Claude (Anthropic), then reviewed, tested and edited by the team.
