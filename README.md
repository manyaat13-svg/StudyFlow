# StudyFlow

StudyFlow is a browser-based study planner for organizing schoolwork, planning study days, and tracking focused time. It runs as a static site, so there is no build step or account setup.

## Features

- **Dashboard:** task completion, today's plan, weekly study time, and recent progress at a glance.
- **Tasks:** add, edit, complete, delete, and filter tasks by date. Tasks can include a subject, due date, and priority.
- **Subjects:** group tasks by subject and see completion progress for each one.
- **Study calendar:** browse months, select a date, and view or add tasks for that day.
- **Focus room:** set a focus timer in hours, minutes, and seconds, pause or reset it, and switch to a 10-minute break. A break is suggested after each hour of focused time.
- **Progress:** review study time, completed tasks, and daily averages by week or month, with recent focus sessions.
- **Study sounds:** optionally play browser-generated rain, piano, forest, beach, or meadow ambience during a focus session.
- **Spotify playlist:** save a playlist link to the current profile and play it through Spotify's embedded player.
- **Local profile:** choose a name and avatar for a personalized dashboard and session-completion message.
- **Responsive layout:** use the planner on desktop or mobile; the mobile navigation can be dismissed by tapping outside it or pressing Escape.

## Open StudyFlow

Visit the [StudyFlow live demo](https://manyaat13-svg.github.io/StudyFlow/).

To run it locally, open `index.html` in a modern browser, or serve the project directory with Python:

```sh
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

## Data and privacy

StudyFlow saves your profile, tasks, subjects, focus sessions, and Spotify playlist preference in the browser's local storage. The data stays in that browser and is not synced between devices. A profile is a local personalization setting, not a sign-in account. Clearing the browser's site data removes the saved information.

The app uses the device's local date, time, and timezone. Ambient sounds are generated with the Web Audio API and are not recordings. Spotify playback uses Spotify's embedded player; you need to press play there, and availability follows Spotify's rules. StudyFlow does not use Spotify's Web API or control Spotify playback from the timer.

## Project files

- `index.html` — app structure, views, and dialogs
- `style.css` — visual design, responsive layout, and animations
- `script.js` — navigation, tasks, calendar, timers, charts, and browser storage
- `README.md` — project overview and usage notes
