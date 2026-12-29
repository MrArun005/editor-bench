# Galla money tracker

A personal expense tracker in one static file, `index.html`. No build step, no server, no API keys, no outside libraries or fonts.

## Deploy

GitHub Pages: push these files, then open Settings > Pages, choose "Deploy from a branch", and pick `main` and `/ (root)`.
Vercel or Netlify: import the repo with no framework and no build command.

## Run locally

    npx serve .

## Add from a message

Home > type or paste, then Read message. It takes:

- short notes, one per line: `lunch 250`, `paid 1.2k for petrol yesterday`, `Ravi paid me 500`
- bank SMS, chats and order receipts
- a WhatsApp chat export (`.txt`) or an Android SMS backup (`.xml`), through the import button

It picks out the amount, date, payee, category, account and, when present, the time, payment method, UPI ID and reference.
You check the list before anything is added. Doubtful entries and amounts in another currency start unticked.
OTPs, failed payments, due reminders and offers are left out, and are listed with the reason.

## Bank SMS on iPhone

iOS does not let apps or pages read SMS. Home > Bank SMS on iPhone shows how to set up Apple's Shortcuts instead:
automations append each bank message to `galla.txt` in iCloud Drive, and a home-screen shortcut opens the app with them
in the link after `#`, which browsers do not send to the server. Links without this browser's key are shown for review, never added directly.

## Import CSV or Excel

Home > Import CSV/Excel, or drop a file on the page. It takes `.xlsx`, `.csv`, `.tsv`, and `.xls` files that are really web pages (many banks send these).
Old binary `.xls` and password-protected files must be saved as a plain `.xlsx` first. PDF is not supported.

It finds the heading row and the columns by itself; you can correct them before reading.
A category in the file is matched to yours, or added if you have nothing like it. Otherwise the payee decides.
Change a category once and it applies to every entry with that name, now and in later imports.
Entries that look like ones already in the book start unticked, so importing overlapping statements is safe.

## Where data is saved

On your own host, entries are saved in the browser's localStorage (key `galla-v1`), on that device only. That holds roughly 10,000 entries.
Clearing site data erases them. Use Settings > Back up and Restore to move them.
Messages and files are read in the page and are never uploaded. Message text is not saved. For file imports, the statement line is kept with the entry.
Do not commit your backup file, statements or SMS export to the repo.

## Change the defaults

Everything is in the `CFG` object at the top of the script: currencies, categories, bank names, SMS skip words,
the merchant-to-category rules (`CFG.sms.rules`, first match wins) and the column headings the importer knows (`CFG.file.heads`).
Colours are the variables at the top of the `<style>` block.
