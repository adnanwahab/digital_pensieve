import { test, expect } from "bun:test";
import { readFile } from "node:fs/promises";

const exhibits = [
  {
    path: "public/visualizations/email-2-0-edit-unsend.html",
    title: "Email 2.0 — Edit, Unsend & Version History",
    markers: ["id=\"editButton\"", "id=\"unsendButton\"", "id=\"timeline\"", "Request withdrawal", "retained copies may remain"],
    literal: "body:\"Let's meet on Friday at 3 PM.\\n\\nI can bring"
  },
  {
    path: "public/visualizations/smtp-revision-architecture.html",
    title: "SMTP Revision Architecture — Digital Pensieve",
    markers: ["id=\"travelPath\"", "id=\"extension\"", "Send revision", "Legacy fallback", "not an SMTP standard", "offset-path:path"]
  },
  {
    path: "public/visualizations/gitmail-version-history.html",
    title: "GitMail — Message Version History",
    markers: ["id=\"graphTitle\"", "id=\"retention\"", "id=\"archiveEdge\"", "id=\"archiveCaption\"", "Recipient archive", "Illustrative event hash", "APPEND-ONLY", "setAttribute(\"display\""]
  }
];

test("Email 2.0 paintings are standalone, discoverable HTML exhibits", async () => {
  for (const exhibit of exhibits) {
    const html = await readFile(exhibit.path, "utf8");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("<title>" + exhibit.title + "</title>");
    expect(html).toContain('<meta name="description"');
    expect(html).toContain('<meta name="category" content="Communication">');
    expect(html).toContain("?painting=" + exhibit.path.split("/").at(-1));
    expect(html).not.toMatch(/__bindings|__effect|claude_artifact|chatgpt_artifact/i);
    for (const marker of exhibit.markers) expect(html).toContain(marker);
    if (exhibit.literal) expect(html).toContain(exhibit.literal);
    const start = html.indexOf("<script>");
    const end = html.indexOf("</script>", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    expect(() => new Function(html.slice(start + 8, end))).not.toThrow();
  }
});

test("the three paintings cross-link using stable standalone paths", async () => {
  const links = [
    ["email-2-0-edit-unsend.html", ["smtp-revision-architecture.html", "gitmail-version-history.html"]],
    ["smtp-revision-architecture.html", ["email-2-0-edit-unsend.html", "gitmail-version-history.html"]],
    ["gitmail-version-history.html", ["email-2-0-edit-unsend.html", "smtp-revision-architecture.html"]]
  ];
  for (const [file, targets] of links) {
    const html = await readFile("public/visualizations/" + file, "utf8");
    for (const target of targets) expect(html).toContain("/visualizations/" + target);
  }
});
