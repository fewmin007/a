I added one or more HTML cheat-sheet pages to the project. Please integrate them into the existing course page.

Use `_idrsCodes/` as the source folder (the deployed copies are under `public/idrsCodes/`). Preserve the existing page order and append new files in natural filename order. If the intended order is unclear, ask me before changing it.

Requirements:
- Keep every original HTML file unchanged. Copy new files byte-for-byte into `public/idrsCodes/` so they are included in the static build.
- Update `public/course-cheat-sheet.html` to include every source HTML file as a clearly labeled Page 1, Page 2, Page 3, etc. Preserve each page’s original appearance and layout by embedding it separately, such as in an auto-height iframe.
- Keep the page navigation links working, and keep the “Go to Course” link in the main app’s top navigation.
- Keep the “Remove Duplicate Codes” checkbox. When enabled, scan code entries in page order, keeping the earliest-page occurrence and hiding duplicates only from later pages. Preserve leading zeros; don’t match numbers that appear only in descriptions or dates. If a row contains both duplicate and unique codes, hide only the duplicate code(s). Do not remove duplicates that occur only within the same page.
- When unchecked, restore all content exactly; do not permanently edit or delete source content.
- Keep the “Future Modification Prompt” note at the bottom, updating it if needed to describe this behavior for future pages.

After implementing, verify that source files remain unchanged, test the checkbox on and off across multiple pages, and run the relevant tests, lint, and production build. Report what changed and any limitations.