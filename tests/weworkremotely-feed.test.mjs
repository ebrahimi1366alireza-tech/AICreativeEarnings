import test from "node:test";
import assert from "node:assert/strict";
import { normalizeWeWorkRemotelyFeed } from "../lib/weworkremotely-feed.mjs";

test("normalizes public We Work Remotely RSS listings and preserves attribution", () => {
  const xml = [
    "<rss><channel><item>",
    "<title>Studio: Graphic Designer</title>",
    "<link>https://weworkremotely.com/remote-jobs/studio-graphic-designer</link>",
    "<guid>https://weworkremotely.com/remote-jobs/studio-graphic-designer</guid>",
    "<pubDate>Sun, 29 Nov 2026 21:08:27 +0000</pubDate>",
    "<company>Studio</company><region>Worldwide</region><category>Design</category>",
    "<jobType>Contract</jobType><salary>$500 monthly</salary>",
    "<description><![CDATA[<p>Create graphic design and product image assets for a remote team.</p>]]></description>",
    "</item></channel></rss>"
  ].join("");
  const [job] = normalizeWeWorkRemotelyFeed(xml);
  assert.ok(job);
  assert.equal(job.title, "Graphic Designer");
  assert.equal(job.company, "Studio");
  assert.equal(job.stream, "عکس و طراحی");
  assert.equal(job.sourceType, "freelance");
  assert.equal(job.location, "Worldwide");
  assert.match(job.actionNote, /پذیرش پاسپورت ایرانی/);
});

test("rejects unsafe links, explicit country-only roles and prohibited game-install tasks", () => {
  const xml = [
    "<rss><channel>",
    "<item><title>Studio: Graphic Designer</title><link>https://evil.example/remote-jobs/design</link><company>Studio</company><region>Worldwide</region><category>Design</category><description>Graphic design work</description></item>",
    "<item><title>SGS: Remote Client Manager</title><link>https://weworkremotely.com/remote-jobs/sgs-client-manager</link><company>SGS</company><region>USA Only</region><category>Management and Finance</category><description>Manage remote clients</description></item>",
    "<item><title>GamesCo: Mobile Game Tester</title><link>https://weworkremotely.com/remote-jobs/mobile-game-tester</link><company>GamesCo</company><region>Worldwide</region><category>All Other</category><description>Install mobile games and test them for rewards</description></item>",
    "</channel></rss>"
  ].join("");
  assert.deepEqual(normalizeWeWorkRemotelyFeed(xml), []);
});

test("keeps general remote support roles with region and salary metadata", () => {
  const xml = [
    "<rss><channel><item>",
    "<title>HelpCo: Customer Support Representative</title>",
    "<link>https://weworkremotely.com/remote-jobs/helpco-customer-support</link>",
    "<company>HelpCo</company><region>Europe Only</region><category>Customer Support</category>",
    "<jobType>Full-Time</jobType><salary>$2,000 monthly</salary>",
    "<description><![CDATA[Provide email support and customer service to users.]]></description>",
    "</item></channel></rss>"
  ].join("");
  const [job] = normalizeWeWorkRemotelyFeed(xml);
  assert.ok(job);
  assert.equal(job.stream, "دورکاری عمومی");
  assert.equal(job.salary, "$2,000 monthly");
  assert.equal(job.sourceType, "employment");
});

test("extracts company from the RSS title when the optional company tag is absent", () => {
  const xml = [
    "<rss><channel><item>",
    "<title>Acme Studio: Customer Support Representative</title>",
    "<link>https://weworkremotely.com/remote-jobs/acme-support-representative</link>",
    "<region>Worldwide</region><category>Customer Support</category>",
    "<description><![CDATA[Provide customer support and email assistance.]]></description>",
    "</item></channel></rss>"
  ].join("");
  const [job] = normalizeWeWorkRemotelyFeed(xml);
  assert.equal(job?.company, "Acme Studio");
  assert.equal(job?.title, "Customer Support Representative");
});
