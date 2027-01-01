// Notes shown before GitHub is connected. Edit them in the app, not here.
(function (root) {
  'use strict';
  const recipe = (slug, title, tags, aliases, body) => ({
    path: `recipes/${slug}.md`,
    note: { title, tags, aliases, body },
  });

  root.STARTERS = [
    recipe('troubleshoot-an-issue', 'Troubleshoot an issue', ['troubleshooting'], ['not working', 'broken', 'fix error'],
`Help me troubleshoot this.

PROBLEM: {{what is going wrong}}
EXPECTED: {{what should happen}}
ENVIRONMENT: {{system, app and versions}}
EXACT ERROR: {{error text or log lines}}
RECENT CHANGES: {{what changed before it started}}
ALREADY TRIED: {{steps and results}}

RULES:
- If something important is missing, ask me first.
- List the likely causes, most likely first, with the evidence for each.
- Give one check at a time, starting with the quickest and safest, and say what each result would mean.
- Warn me before any step that deletes data, restarts something or can't be undone.
- Say clearly what is confirmed and what is a guess.`),

    recipe('research-a-question', 'Research a question', ['research'], ['find out', 'investigate', 'learn about'],
`Research this question: {{question}}

WHY I NEED IT: {{decision or goal}}
WHAT I ALREADY KNOW: {{known facts}}
LIMITS: {{region, dates, budget or sources}}

RULES:
- Start with a direct answer in 2 or 3 sentences.
- Link a source for each important claim. Prefer official and recent ones.
- Separate confirmed facts, disagreements between sources, and your own opinion.
- If you can't verify something, say so. Never invent a source.
- End with what would change your answer.`),

    recipe('compare-options', 'Compare options', ['research', 'decision'], ['which is better', 'versus', 'choose'],
`Compare these options: {{options}}

MY SITUATION: {{needs and limits}}
WHAT MATTERS MOST: {{top 3 criteria}}

RULES:
- Use one table, with my criteria as the rows.
- Recommend one option and give the main reason.
- Say when a different option would be better.
- Mark prices and features you couldn't verify as of today.`),

    recipe('explain-an-error-or-log', 'Explain an error or log', ['troubleshooting'], ['error message', 'stack trace', 'logs'],
`Explain this output from {{system or app}}:

{{error or log, with secrets removed}}

Tell me:
1. What it means in plain language.
2. Which line matters most, and which lines are only side effects.
3. The most likely cause, and how sure you are.
4. The first thing to check.`),

    recipe('get-a-second-opinion', 'Get a second opinion', ['review'], ['check answer', 'verify', 'another AI'],
`Another AI gave me the answer below. Check it critically. Don't assume it is right.

MY QUESTION WAS: {{original question}}

ANSWER TO CHECK:
{{the other AI's answer}}

Tell me:
- What is correct.
- What is wrong, outdated or unsupported, and why.
- What important point is missing.
- What you would do instead, if anything.`),

    recipe('write-up-the-solution', 'Write up the solution', ['documentation', 'troubleshooting'], ['summary', 'knowledge base', 'closing note'],
`Write up how this was solved, so I can fix it quickly next time.

NOTES:
{{case notes or handoff}}

Use these headings: Symptoms, Root cause, Fix (numbered steps), How to confirm it worked, How to prevent it.
Keep it under one page. Keep exact commands and error text.
If the root cause was never proven, say so.`),

    {
      path: 'cases/example-wi-fi-drops-after-sleep.md',
      note: {
        title: 'Example: Wi-Fi drops after sleep',
        tags: ['example', 'network'], aliases: [], status: 'open', extra: ['sample: true'],
        body: `## Goal
Keep the laptop connected to Wi-Fi after it wakes from sleep.

## Environment and key facts
Windows 11 laptop. The phone stays connected to the same Wi-Fi.

## What was tried, and the result of each
- Restarted the router: no change.
- Turned Wi-Fi off and on: works until the next sleep.

## Confirmed findings
The problem happens only after sleep, not after a restart.

## Unproven guesses
Windows may be switching off the Wi-Fi adapter to save power.

## Open questions
Did it begin after a driver update?

## Best next step
Check the adapter's power-saving setting in Device Manager.`,
      },
    },
  ];
})(typeof self !== 'undefined' ? self : this);
