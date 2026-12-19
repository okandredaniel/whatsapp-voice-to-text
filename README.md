# Transcribe every voice message in an exported WhatsApp chat, all at once

Give it the `.zip` WhatsApp makes when you export a chat. It writes out every voice message on your own computer and puts each one in its place in the conversation.

```sh
npx github:okandredaniel/whatsapp-voice-to-text "WhatsApp Chat with Ana.zip"
```

- **All of them in one go,** in the order they were sent.
- **On your computer.** The chat and the recordings are not sent anywhere. Once the speech model is downloaded, it runs with the network off.
- **Free.** No account, no API key, no minute limit.
- **Nothing else to install.** Only [Node.js](https://nodejs.org) 20 or newer. No Python and no FFmpeg.
- **Any phone language.** It never reads the dates or the word "attached", which WhatsApp writes differently on each phone.
- **A stopped run goes on where it was.** It keeps a `.transcripts.json` beside your export for that. Delete it when you are done.

## What you get

A text file beside your export, with the chat as WhatsApp wrote it and the words under each voice message:

```
16/02/2026 09:04 - Ana: O depósito caiu?
16/02/2026 09:05 - Daniel: PTT-20260216-WA0001.opus (arquivo anexado)
    [voice message, 0:11] Oi, o depósito caiu hoje de manhã. Eu começo o projeto hoje e mando o primeiro rascunho na sexta-feira, com as duas opções que a gente conversou.
16/02/2026 09:07 - Ana: PTT-20260216-WA0002.opus (arquivo anexado)
    [voice message, 0:02] Perfeito, sexta está ótimo.
```

## Export the chat first

1. On the phone, open the chat and tap the name at the top.
2. Choose **Export chat**. On Android it is in the menu, under **More**.
3. Choose **Attach media**. Without it, the voice messages stay on the phone.
4. Send the `.zip` to your computer.

## Options

| Option | What it does |
|---|---|
| `--model turbo` | The default. Fewest mistakes. Downloads about 1 GB, once |
| `--model small` | Downloads about 260 MB, once |
| `--model base` | The fastest, with more mistakes. Downloads about 80 MB, once |
| `--language pt` | The language spoken, as two letters. Left out, it is heard from the recordings, and a chat can mix languages |
| `--out chat.txt` | Where to write the text |

On an Apple M5, 4 minutes of voice messages took 95 seconds with `turbo` and 18 seconds with `base`, and an hour in 400 messages took 6 minutes with `base`. An older computer takes longer.

The first run also downloads the program's own parts, about 700 MB.

## What it does not do

- It makes mistakes, mostly with noise, names and two people talking at once. Listen to anything that matters.
- It writes plain text only. No PDF, no Word, no photos.
- It reads WhatsApp's own recordings (`.opus`) by itself. Other audio sent in the chat, such as `.m4a` and `.mp3`, needs [FFmpeg](https://ffmpeg.org).
- It runs on a computer, not on a phone.

## When something else fits better

I make three paid tools for the same exported chat. Each one is for a different job.

| You want | Use | Where it runs |
|---|---|---|
| The words of every voice message, free, and you are fine with a terminal | This repository | Your computer |
| The whole chat as a **Word and PDF** document, with the voice messages written out and the photos in place. Nothing to install, works on a phone | [TranscribeChat](https://transcribechat.com/en) | The web. The files are deleted after 7 days |
| The chat in writing **and answers about it**: a summary, what was agreed, a chat you can search and ask | [ThreadRecap](https://www.threadrecap.com/en) | The web |
| To see **how a relationship feels** in a chat: who carries it and how it changed | [VibeRecap](https://www.viberecap.com) | The web |

## Questions

**Can WhatsApp do this itself?**
WhatsApp can transcribe voice messages inside the app, one at a time, in some languages. The transcripts do not come along when you export the chat.

**Which speech model is it?**
[Whisper](https://github.com/openai/whisper), the open model from OpenAI, run on your computer by [Transformers.js](https://github.com/huggingface/transformers.js). Nothing goes to OpenAI.

**Why a date layout never breaks it.**
WhatsApp writes dates in [dozens of layouts](https://www.threadrecap.com/en/blog/whatsapp-export-timestamp-formats), by phone and language. This tool finds a voice message by its file name, which is the same everywhere.

## Run it from the code

```sh
git clone https://github.com/okandredaniel/whatsapp-voice-to-text
cd whatsapp-voice-to-text
npm install
node bin/cli.js "WhatsApp Chat with Ana.zip"
npm test
```

MIT license. Not affiliated with WhatsApp or Meta.
