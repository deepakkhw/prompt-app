// The five books of the Playbook: what you know and how you work. Kept apart from recipes, cases and notes.
// Lines in (brackets) in an outline are hints. The app removes the ones left unchanged when you save.
(function (root) {
  'use strict';

  root.PLAYBOOK = [
    {
      id: 'about', title: 'About me', one: 'profile',
      about: 'My work, and how I like answers. Copy with About me puts this above a prompt.',
      outline:
`## My work
(My role, field and years of experience. No employer or customer names.)

## What I know well
(So the AI can skip the basics.)

## What I am still learning
(So the AI explains these more.)

## Tools and platforms I use
(Products and versions that matter for most answers.)

## How I like answers
(For example: recommendation first, short, tables for comparisons.)

## What to avoid
(For example: filler, long introductions, guesses stated as facts.)`,
      example:
`## My work
Senior network engineer, 12 years, mostly enterprise campus and WAN.

## What I know well
Routing, switching, VPNs. Skip the basics on these.

## What I am still learning
Python and cloud networking. Explain these step by step.

## How I like answers
Recommendation first, then why. Commands in code blocks, with how to verify and how to undo.

## What to avoid
Long introductions. If you aren't sure, say so.`,
    },
    {
      id: 'command', title: 'Commands', one: 'command page',
      about: 'The ones I keep looking up.',
      outline:
`## What it does
(One line: when I use this.)

## Platform
(Product and version I have used it on.)

## Commands
\`\`\`
(Paste the commands here. Write <placeholders> for addresses and names.)
\`\`\`

## How to check it worked
(The command to run, and what good output looks like.)

## Watch out for
(Anything that can cause an outage or surprise me.)`,
      example:
`## What it does
Shows why an OSPF neighbor won't come up.

## Platform
Cisco IOS XE

## Commands
\`\`\`
show ip ospf neighbor
show ip ospf interface <interface>
show interfaces <interface> | include MTU
\`\`\`

## How to check it worked
The neighbor state reads FULL.

## Watch out for
Stuck in EXSTART usually means the MTU differs between the two sides.`,
    },
    {
      id: 'runbook', title: 'Runbooks', one: 'runbook',
      about: 'Steps I can follow under pressure: changes, upgrades, recovery.',
      outline:
`## When to use this
(The situation, and when not to use it.)

## Before you start
(Access, backups, approvals and who to tell.)

## Steps
(1. One action per line, with what I should see after it.)

## How to check it worked
(Tests that prove it, including from a user's side.)

## How to undo it
(Exact steps back, and the point where I stop and undo.)

## Last used
(Date, and anything that differed from these steps.)`,
      example:
`## When to use this
Replacing a failed access switch during business hours.

## Before you start
- [ ] Latest config backup is at hand
- [ ] Replacement runs the same software version
- [ ] Site contact knows about the outage

## Steps
1. Label every cable and take a photo.
2. Load the saved config and check the management address.
3. Move the uplink first and confirm it is up, then the rest.

## How to check it worked
Phones register, and a user can sign in.

## How to undo it
No way back after the old unit is dead. Keep the second spare nearby.`,
    },
    {
      id: 'decision', title: 'Decisions', one: 'decision', dated: 'Date decided', recall: 'Decision',
      about: 'What I chose, and why.',
      outline:
`## Decision
(One sentence.)

## Why now
(The problem or deadline that forced a choice.)

## Options I rejected
(Each one, with the reason it lost.)

## What I assumed
(Facts that would change the decision if they turned out wrong.)

## Look at it again when
(A date or an event.)

## How it turned out
(Fill this in later.)`,
      example:
`## Decision
Use two internet links from different providers, not one larger link.

## Why now
The current contract ends in March.

## Options I rejected
- One larger link: cheaper, but still a single point of failure
- Mobile backup only: too slow for the whole office

## What I assumed
The two providers use different paths into the building. To be confirmed.

## Look at it again when
Either contract comes up for renewal.`,
    },
    {
      id: 'lesson', title: 'Lessons', one: 'lesson', dated: 'Date it happened', recall: 'Next time',
      about: 'What each problem taught me.',
      outline:
`## What happened
(Symptoms and exact error messages, so a search finds this page.)

## Real cause
(What it was, and how I proved it.)

## What fixed it
(The change that worked.)

## What misled me
(Wrong turns worth skipping next time.)

## Next time
(What I would check first, in one or two lines.)`,
      example:
`## What happened
VPN users dropped every 8 hours. The log showed a rekey failure.

## Real cause
The two sides had different lifetimes. Proved by comparing both configs.

## What fixed it
Set the same lifetime on both sides.

## What misled me
Spent two hours on the internet link because the drops looked random.

## Next time
Write down the time of each drop first. A regular interval points to a timer.`,
    },
  ];

  const outline = root.PLAYBOOK[0].outline.replace(/^\(.*\)\n?/gm, '');
  root.INTERVIEW = `Interview me so you can write a short profile of me. I will paste it into other AIs so they know who I am and how I like to work.

- Ask one question at a time, 8 at most, and wait for each answer.
- Cover my work, what I know well, what I am learning, tools I use, how I like answers, and what annoys me in AI answers.
- Ask a follow-up when my answer is vague.
- Don't ask for my name, employer, customers, contact details or anything secret, and leave them out if I mention them.

Then write the profile in my voice, under 250 words, using only what I told you. Reply with only the finished page in Markdown, with these headings:

${outline}`;
})(window);
