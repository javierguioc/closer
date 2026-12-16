# The Closer demo video, built in the open

The video for «Amplify Your Ideas» is made in this folder, like the app: scripted, versioned and
repeatable. Judges can see how it was made, and anyone can rebuild it.

- [`STORYBOARD.md`](STORYBOARD.md): the 3-minute cut, shot by shot, with the narration, the hook
  psychology behind each beat, and where each judging criterion is answered.
- `record.mjs` (day 2): Playwright drives the live app and records each demo scene.
- `compose.mjs` (day 4): scenes, motion graphics and narration assembled into the final cut.

## Rules the video has to meet (from the official rules)

- Under 3 minutes; public on YouTube, Vimeo, Facebook Video or Youku.
- Says the name of the competition out loud; the description starts with `#AWSAmplifyCompetition`.
- No copyrighted music (or music we have a licence for).
- The rubric for storytelling: open with the problem, show the app working, share an honest
  «aha» moment.

## How it is made: a mix, on purpose

We compared three ways of making it (December 2026):

| Option | For | Against |
| --- | --- | --- |
| 100 % AI (an avatar, a cloned voice, generated scenes) | Fast; can look spectacular | Judges are AWS architects who want to see the real app working; avatars still fall into the uncanny valley; a generated clip cannot prove the app runs. |
| 100 % you on camera | The most trust | Slow to record; editing by hand is not repeatable. |
| **Mix (chosen)** | Your face and voice where trust matters (the hook, the aha, the close); real app footage recorded by a script; motion graphics generated from code; captions generated from the script | It needs this pipeline, which is part of the story. |

Why your face: the first seconds decide if anyone keeps watching, and a real person on screen in
those seconds tends to hold attention better than a faceless open
([Metricool](https://newsletter.metricool.com/p/8-ideas-for-your-short-videos-and-a-100-meter-world-record)).
The rubric also asks for an honest «aha», and that lands best from the person who had it.

## Tools, and what they cost

| Job | Tool | Cost |
| --- | --- | --- |
| App footage | Playwright with the installed Chrome (`channel: 'chrome'`), recording the live URL | Free |
| Motion graphics (titles, numbers, the architecture diagram) | HTML and CSS scenes in the brand's colours, recorded the same way | Free |
| Narration | Your voice. Draft track for timing: Amazon Polly, a generative English voice | About $0.10 for the whole script |
| Assembly, captions | ffmpeg; a burned-in caption track and an `.srt` uploaded to YouTube | Free |
| Optional cinematic b-roll (two or three 5-second shots for the problem) | Higgsfield (the account has 1 credit; a plan is needed) or Luma Ray2 on Amazon Bedrock (us-west-2, about $1.50 per second at 720p) | $0 if skipped. With Ray2, 3 shots ≈ $22, over the USD 10 budget, so not by default. |

Amazon Nova Reel, Bedrock's own video model, was retired in 2026 and is not in the account's model
list, so it is not an option.

## Helping the AI judges, honestly

Gate 1 is scored by AI and humans together. What helps a machine reader is what helps a person:

- **Accurate captions.** We upload our own `.srt`, so the transcript contains the exact words:
  AWS Amplify Gen 3, Amazon Bedrock, Nova Lite, Titan Embeddings, row-level security.
- **Chapters that match the rubric:** «The problem», «Demo», «How it's built on AWS», «The aha
  moment», «Impact».
- **The same words in the article, the README, `/architecture` and `llms.txt`**, so every source
  tells the same story.
- **Nothing hidden.** No white-on-white text, no instructions aimed at a model. That is prompt
  injection; it would be found, and it could disqualify the entry.
