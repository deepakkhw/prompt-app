# Prompts and cases

A private library of reusable prompts (**recipes**), work in progress (**cases**) and everything else worth remembering (**notes**) that you can carry between AIs, accounts and computers. Everything is saved as Markdown files in your own private GitHub repo. There is no server.

## Try it

Double-click `index.html`. It starts in demo mode, which saves notes only in that browser.

## Connect GitHub

You need two separate things: a **private** repo for notes, and somewhere to open the app from.

1. On GitHub, create a **private** repo such as `my-prompts`. It can be empty.
2. Create a token at <https://github.com/settings/personal-access-tokens/new>:
   - Repository access: **Only select repositories**, then choose that repo
   - Permissions: **Contents: Read and write** (nothing else)
   - Set an expiry date
3. In the app, choose **Connect GitHub**, then enter the repo and paste the token.

Repeat step 3 in each browser. A separate token per device lets you revoke just one if that device is lost.

For the Official space, use a separate repo that your employer approves for work data. The app won't connect both spaces to the same repo.

## Use it on other computers

- **Simplest:** copy this folder to the other computer and open `index.html`.
- **By web address:** create a second, **public** repo such as `prompt-app`. Upload `index.html`, `style.css`, `core.js`, `starters.js`, `templates.js`, `app.js`, `icon.png`, `art-recipe.webp`, `art-case.webp` and `art-note.webp`, then turn on **Settings > Pages > Deploy from a branch**. The app will be at `https://YOUR-NAME.github.io/prompt-app/`.

The app repo is public, so never put notes or tokens in it. Other Pages sites under the same `YOUR-NAME.github.io` address share browser storage with the app, so host only pages you trust there.

## Passphrase lock

Without the lock, the token and downloaded notes are stored unencrypted in the browser, where other local HTML files may be able to read them. Turn the lock on in **Settings > Passphrase lock**.

- It encrypts both spaces in that browser (AES-256-GCM, with a key made from your passphrase by PBKDF2-SHA256, 600,000 rounds). Set it up separately in each browser.
- The app locks when you close or reload it, press **Lock**, or leave it unused for 30 minutes. Unsaved typing is kept as an encrypted draft and comes back when you unlock.
- If the token was stored before you turned the lock on, regenerate it on GitHub and paste the new one in Settings. Traces of the old one can stay on disk for a while.
- A forgotten passphrase can't be recovered. Choose **Forgot it?** to erase that browser's copy, then connect again. Notes that were never uploaded to GitHub are lost.
- It can't protect you from malware or a harmful browser extension while the app is unlocked.

## Notes

The title is optional: without one, the first line is used. **Copy note** copies the plain text. **Copy for AI** adds a line telling the AI to treat it as background, with space for your request. Notes are synced, searched and locked like everything else. They hold text only, and aren't a place for passwords or bank details.

## Expert templates

**New > Expert template** lists prompts where the AI acts as a specialist, such as a network troubleshooter, consultant, CxO advisor or presentation designer. **Add** copies one into your recipes.

To make a specific version, open it, fill in the blanks that stay the same, and press **Save as new**. The blanks you left empty stay as blanks, and the original isn't changed.

Giving the AI a role improves its focus and questions. It doesn't make its facts correct, so check anything important.

## You've seen this before

While you write a case or note, or fill in a recipe, the app looks for earlier cases and notes that share telling words, and shows up to three. Rare words count most, especially numbers such as error codes. Tap one to read it in place. It only searches the space you are in, and nothing leaves your browser.

## Keyboard shortcuts

Single letters work when you aren't typing in a box. Press `?` in the app to see this list.

| Key | Action |
|---|---|
| `/` or `Ctrl+K` | Search |
| `1` `2` `3` `4` | Show all, recipes, cases, notes |
| `J` / `K` | Next / previous in the list |
| `N` / `R` / `C` | New note / recipe / case |
| `Ctrl+Enter` | Copy the open note, or save while editing |
| `E` / `F` | Edit / favorite |
| `Ctrl+S` | Save while editing |
| `Esc` | Cancel or go back |
| `S` | Refresh from GitHub |
| `O` | Switch Personal and Official |
| `L` | Lock now |
| `T` | Light or dark theme |

## Good to know

- Search covers titles, tags, "Also find it by" words and full text, and allows small typos. Notes you copy often move up. That ranking stays on each device.
- If the notes repo becomes public, the app warns you at the next refresh and stops saving until it is private again.
- Saving needs a connection. Notes already downloaded stay readable offline if the app itself can open, such as from the local file.
- If a note changed on another device, the app asks before replacing anything.
- On a shared computer, turn off **Stay connected on this device**.
- The secret warning catches common patterns only. Check notes yourself before saving or pasting them.
- GitHub keeps old versions, so a deleted secret is still in the history. If one gets saved, change it.

## Note format

Files live in `recipes/`, `cases/` and `notes/`, and you can edit them on GitHub too.

```markdown
---
title: "Client follow-up email"
tags: ["email", "client"]
aliases: ["chase payment"]
---

Write a follow-up email to {{person}} about {{topic}}.
```

## Tests

`node --test`
