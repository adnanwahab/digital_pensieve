import { test, expect } from "bun:test";
import { readFile } from "node:fs/promises";
import { collection, artworkUrl, museumUrl } from "../public/gallery/model.js";

const exhibits = [
  {
    path: "five-accounts-one-inbox.html",
    title: "Five Accounts, One Inbox — Digital Pensieve",
    controls: ["data-mode=\"forward\"", "data-mode=\"unified\"", "data-mode=\"alias\"", "send-test", "active-count"],
  },
  {
    path: "unified-inbox-mailroom.html",
    title: "The Common Inbox — Digital Pensieve",
    controls: ["data-folder=\"inbox\"", "data-source=\"Mailbox 1\"", "data-filter=\"reply\"", "id=\"checks\"", "id=\"generate\""],
  },
];

test("email inbox paintings are portable standalone HTML", async () => {
  for (const exhibit of exhibits) {
    const html = await readFile("public/visualizations/" + exhibit.path, "utf8");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("<title>" + exhibit.title + "</title>");
    expect(html).toContain('<meta name="description"');
    expect(html).not.toMatch(/__bindings|__effect|claude_artifact|chatgpt_artifact/i);
    expect(html).not.toMatch(/shel\\.bernstein|eggnogwaberstein|adnan\\.f\\.wahab/i);
    expect(html).not.toMatch(/<script[^>]+src=/i);
    for (const marker of exhibit.controls) expect(html).toContain(marker);
    const start = html.indexOf("<script>");
    const end = html.indexOf("</script>", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    expect(() => new Function(html.slice(start + 8, end))).not.toThrow();
  }
});

test("the museum catalog discovers both pages and their permanent URLs", () => {
  const names = exhibits.map(item => item.path);
  const found = collection(names).map(item => item.path);
  expect(found.sort()).toEqual(names.slice().sort());
  for (const name of names) {
    expect(artworkUrl(name)).toBe("/visualizations/" + name);
    expect(new URL(museumUrl(name), "https://museum.example").searchParams.get("painting")).toBe(name);
  }
});

test("the two paintings cross-link to one another and to the museum hall", async () => {
  const [architecture, mailroom] = await Promise.all(exhibits.map(item => readFile("public/visualizations/" + item.path, "utf8")));
  expect(architecture).toContain("/visualizations/unified-inbox-mailroom.html");
  expect(mailroom).toContain("/visualizations/five-accounts-one-inbox.html");
  expect(architecture).toContain("/?painting=five-accounts-one-inbox.html");
  expect(mailroom).toContain("/?painting=unified-inbox-mailroom.html");
});