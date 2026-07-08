---
title: "Hello, md-editor"
description: "A first post to test the editing experience with code, links, and prose."
pubDate: 2026-07-01
tags: ["meta", "intro"]
author: "Luan"
---

This is a sample post used to develop and test **md-editor**. It covers the
things a real blog post touches: prose, headings, links, images, and code.

## Why a local editor?

Static site generators are great for shipping, but the writing experience is
usually a plain text file and a terminal. The goal of `md-editor` is to give
you a focused, local UI to create and edit posts without leaving your project.

## A code snippet

Here's a small TypeScript example. The editor should highlight this in-source
and the live preview should render it with the project's Shiki theme.

```ts
interface Post {
  slug: string;
  title: string;
  date: Date;
}

function sortByDate(posts: Post[]): Post[] {
  return [...posts].sort((a, b) => b.date.valueOf() - a.date.valueOf());
}
```

And some inline code: run `bun run dev` to start everything.

## A quote

> Simplicity is the ultimate sophistication.

## A list

- One
- Two
- Three

## Links

An [internal link](/blog/hello-md-editor/) and an
[external link](https://docs.astro.build).

---

That's enough to start. Open this file in md-editor and edit away.
