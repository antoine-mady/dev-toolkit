---
name: design
description: Start here for any visual work on a web interface - a new page or landing page, a redesign, a screen that looks generic or "too AI", an application screen or dashboard, an animation, a visual polish. Chooses the right design skill of this plugin (taste, interface-design, frontend-design, animate, review-animations, break-ui, web-design-guidelines), fits it to the project's design system, and says how to check the result in a browser.
---

# Design

The other design skills of this plugin come from several authors and know nothing of the project. This one says which to load, and what they must respect here.

## Which skill

| The work | Load | Then |
| --- | --- | --- |
| A public page: landing page, portfolio, showcase site | `taste` | `animate`, `review-animations` |
| An application screen: dashboard, settings, table, form | `interface-design` | `break-ui` |
| Something small and expressive: an error page, an empty state, one component | `frontend-design` | |
| Movement: a transition, a gesture, a menu that feels wrong | `animate`, or `emil-design-eng` for the feel of a control | `review-animations` |
| "Make it feel more alive", with no precise target | `find-animation-opportunities` | `animate` |
| A review of what exists | `web-design-guidelines` | `break-ui` |

Load **one** for the direction. Two of them on the same page pull it in two directions. `review-animations` is only started by the user: read its `SKILL.md` and `STANDARDS.md` instead.

## What the project decides

This wins over every other design skill.

- **An existing identity stays.** Read the tokens, the shared components and two neighbouring screens first. A new screen belongs to the same product; inventing happens in its composition, not in a new palette or a new font. A new identity is for a new product, or when the owner asks.
- **The project's styling system.** These skills write Tailwind, shadcn/ui, Motion or GSAP. Translate: a PandaCSS project gets recipes and semantic tokens (skill `pandacss`). Do not install one of them for an effect that CSS or the Web Animations API can do. A new dependency is the owner's choice.
- **Every text goes through i18n**, in every language of the project. French runs longer than English: check the headings and the buttons in the longest one.
- **Nothing from another host**: fonts, images and scripts are served by the application, with a licence that allows it, and credited where the project keeps its credits.
- **Nothing invented**: no made-up figure, testimonial, customer or logo.
- Decisions are recorded where the project keeps them (its design notes, an ADR), not in a new `.interface-design/` folder.

## Aim higher than the default

For a new page or a redesign, before any code:

1. Name what the subject has of its own: its objects, its materials, its gestures, its words.
2. Name the three things any assistant would do here, and set them aside.
3. Give the owner **three directions that differ in structure**, not in colour. For each: a name, one sentence, the one thing people will remember, and its risk. Recommend one. When they asked you to go ahead alone, choose and say why.
4. Put the audacity in **one** place, and keep the rest quiet and exact.

The platform allows today what used to need a library: view transitions, scroll-driven animations, container queries, anchor positioning, `@property`, spring curves with `linear()`, `oklch` and `color-mix`. Check the browsers the project supports, put them under `@supports`, and make the page complete without them.

## Look at it

Code that reads well proves nothing here. Render the page in a real browser and look at the pictures:

- phone (360 px), tablet, desktop; each theme; the longest language;
- empty, full, loading and error states, with the longest realistic content (`break-ui`);
- with `prefers-reduced-motion`, with the keyboard only, and halfway through an animation.

Then name the weakest part of the picture, fix it, and look again. Do this at least twice. Show the owner the pictures, and say what was not checked.
