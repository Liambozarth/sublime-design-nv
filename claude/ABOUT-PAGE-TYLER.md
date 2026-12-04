# About Page Questions — For Tyler

Last updated: Sprint 21.37.

Goal: give Tyler a short list of questions to answer so Claude can
generate the About page from his real words — without him having to
sit down and write the whole thing himself.

## How this works

1. Tyler reads the 8 questions below.
2. He answers each one in plain English — texting/voice-noting is
   fine, we'll clean it up. One or two sentences per question is enough.
3. Claude takes those answers and drafts the About page in Tyler's
   voice: his story, his approach, why homeowners should pick him.
4. Tyler reviews the draft, redlines anything that doesn't sound
   like him, we ship.

Save his answers back to `claude/ABOUT-PAGE-TYLER-ANSWERS.md` and
I'll generate from there.

---

## The 8 questions

**1. The short story.**
How did Sublime Design NV start? One or two sentences on how you and
Brandon got from cabinet shop to finish carpentry. The quick version
customers would hear if you met at a job site.

**2. Why finish carpentry specifically.**
Of everything you could have done with your skills (framing, GC work,
cabinetry, metal), why'd you land on finish carpentry as the focus?
What about the work pulls you in?

**3. Your approach.**
When a homeowner calls, what's the first thing you want them to know
about how you work? One line on your approach — "tight schedules,
no surprises on scope" / "custom means custom, nothing from a catalog"
/ whatever your actual thing is.

**4. What you refuse to do.**
Every real craftsman has a line. What won't you cut corners on, even
if it costs you the job? One or two examples — "I won't skip the shop
dry-fit" / "I won't use particleboard where the customer can't see it."

**5. The projects you love most.**
Describe the 1-2 kinds of jobs you most want to be doing a year from
now. What's your dream project type? This shapes which services we
promote and which jobs we chase.

**6. What makes a Sublime Design NV project different.**
If a homeowner compares you to three other carpenters on Yelp, what's
the one thing they'll notice about your work that the others don't do?

**7. How you got your skills.**
Where did you learn the trade? Apprenticeship, family, military,
self-taught, cabinet shop years — just the shape of your background.
Customers trust the story.

**8. One thing most carpenters won't tell you.**
Share one honest insider tip — something a homeowner should know
before hiring ANY finish carpenter. This builds instant trust and makes
your About page feel like it was written by a real person, not a
marketing agency.

---

## Format we'll generate

Once Tyler answers:

- **Hero line** — the one-sentence promise ("Finish carpentry that fits
  your house like it was always meant to be there.")
- **Who we are** — 2 paragraphs from questions 1, 2, 7
- **How we work** — short section from questions 3, 4
- **What we love building** — from question 5, paired with real
  project photos
- **The honest truth** — from question 8, written as a single
  stand-out callout quote
- **Photo of Brandon + Tyler at a jobsite** — placeholder for now,
  we'll shoot one

The whole page should read in under 60 seconds. Short, clean, honest.

## When Tyler is ready

Text the answers to Brandon or paste them into
`claude/ABOUT-PAGE-TYLER-ANSWERS.md`, then say "generate the About
page" and I'll ship a draft.
