import { expect, test } from "@playwright/test";

test("homepage renders the main income workflow", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "استودیوی درآمد خلاق" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "مراحل اجرای سفارش" })).toBeVisible();
  await expect(page.getByText("شروع بدون سرمایه")).toBeVisible();
});

test("main navigation opens the opportunities workspace", async ({ page }) => {
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "فرصت‌ها" }).click();
  const workspace = page.locator("#opportunities");
  await expect(workspace).toBeVisible();
  await expect(workspace.getByRole("heading", { name: "فرصت‌های درآمدی" })).toBeVisible();
  await expect(page.getByText("گردش‌کار فرصت‌های درآمدی موقتاً متوقف است.")).toBeVisible();
  await expect(workspace.locator("form")).toBeHidden();
});


test("saved opportunities remain visible but cannot be created, edited, or deleted while paused", async ({ page }) => {
  const title = "Saved opportunity read-only fixture";
  await page.addInitScript(({ title }) => {
    localStorage.setItem("creativeops-opportunities-v1", JSON.stringify([{
      id: "saved-opportunity-fixture", title, platform: "Fixture", pay: "10 USDC",
      status: "نیازمند بررسی", stream: "نوشتن و مقاله", country: "نامشخص",
      payout: "نامشخص", payoutProvider: "نامشخص", withdrawalRoute: "نامشخص",
      network: "نامشخص", minimum: "نامشخص", fee: "نامشخص", kyc: "نامشخص"
    }]));
  }, { title });
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "فرصت‌ها" }).click();
  const workspace = page.locator("#opportunities");
  await expect(workspace.locator("form")).toBeHidden();
  const card = workspace.locator(".saved-opportunity").filter({ hasText: title });
  await expect(card).toBeVisible();
  await expect(card.getByLabel("وضعیت بررسی فرصت")).toBeDisabled();
  await expect(card.getByRole("button", { name: "حذف فرصت" })).toBeDisabled();
});

test("opportunity discovery, triage, and platform review stay paused", async ({ page }) => {
  let discoveryRequests = 0;
  let opportunityQueueWrites = 0;
  await page.route("**/api/opportunities/discover", async route => {
    discoveryRequests += 1;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ jobs: [] }) });
  });
  await page.route("**/api/assistants/run", async route => {
    if (route.request().method() === "POST") opportunityQueueWrites += 1;
    await route.continue();
  });

  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "فرصت‌ها" }).click();

  await expect(page.getByText("گردش‌کار فرصت‌های درآمدی موقتاً متوقف است.")).toBeVisible();
  await expect(page.locator("#platform-review-catalog")).toHaveCount(0);
  await expect(page.locator("#verified-opportunities")).toHaveCount(0);
  await expect(page.locator("#opportunities form")).toBeHidden();
  await page.waitForTimeout(500);
  expect(discoveryRequests).toBe(0);
  expect(opportunityQueueWrites).toBe(0);
});

test("assistant pipeline batch consent only authorizes the explicitly selected visible jobs", async ({ page }) => {
  let authorizedIds: string[] = [];
  await page.route("**/api/job-intelligence/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ authenticated: true, enabled: true }) });
  });
  await page.route("**/api/assistants/consents", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      consents: ["opportunity_triage","creative_production","quality_review","delivery_preparation","earnings_audit"].map(assistant_id => ({ assistant_id, granted: true }))
    }) });
  });
  await page.route("**/api/assistants/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ enabled: true }) });
  });
  await page.route("**/api/assistants/run", async route => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      authorizedIds = Array.isArray(body.runIds) ? body.runIds : [];
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, authorized: authorizedIds.length, skipped: 0 }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ runs: [{
      id: "c9a03d8e-3e2b-4c3f-8f30-22f5ab0e7c01",
      title: "Batch consent fixture",
      status: "review_required",
      canEnableModelConsent: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      payload: { taskType: "task_execution" },
      result: { ok: true, taskType: "task_execution", stages: [], modelExecution: { status: "consent_required" } }
    }] }) });
  });

  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "دستیارهای هوشمند" }).click();
  const assistantSection = page.locator("#assistants");
  await expect(assistantSection).toBeVisible();
  await expect(assistantSection).toBeVisible();
  const panel = page.locator("#assistant-pipeline");
  await expect(panel).toBeVisible();
  await expect(page.getByRole("heading", { name: "حسابرسی درآمد و تطبیق پرداخت" })).toBeVisible();
  await panel.getByLabel("نوع گردش‌کار").selectOption("task_execution");
  await expect(panel.getByText(/حجم فایل حداکثر ۱ مگابایت و متن استخراج‌شده حداکثر ۷۰۰۰ نویسه/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "مدیر هماهنگی دستیارها" })).toBeHidden();
  const approve = panel.getByRole("button", { name: /اجازه پردازش خارجی برای 1 کار/ });
  await expect(approve).toBeVisible();
  await approve.click();
  await expect.poll(() => authorizedIds.length).toBe(1);
  expect(authorizedIds).toEqual(["c9a03d8e-3e2b-4c3f-8f30-22f5ab0e7c01"]);
});

test("owner can see saved assistant history and download its stored Markdown artifact", async ({ page }) => {
  const jobId = "d307138e-3e2b-48b7-9a2b-6f9e8f6f5c10";
  let downloadRequested = false;
  await page.route("**/api/job-intelligence/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ authenticated: true, enabled: true }) });
  });
  await page.route("**/api/assistants/consents", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ consents: [] }) });
  });
  await page.route("**/api/assistants/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ enabled: true }) });
  });
  await page.route("**/api/assistants/run", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ runs: [{
      id: jobId,
      title: "Owner history artifact fixture",
      status: "review_required",
      createdAt: "2026-12-20T03:14:08.000Z",
      updatedAt: "2026-12-20T03:14:26.000Z",
      payload: { taskType: "task_execution" },
      result: { ok: true, taskType: "task_execution", stages: [
        { id: "opportunity_triage", assistant: "Task Intake Assistant", status: "intake_validated", output: {}, handoff: "Validated" },
        { id: "creative_production", assistant: "Creative Producer", status: "draft_generated", output: { kind: "text_draft", content: "Synthetic Markdown output", artifact: { sha256: "a".repeat(64), storageBucket: "assistant-task-artifacts", storagePath: "fixture/path.md" } }, handoff: "Draft ready" },
        { id: "quality_review", assistant: "Quality Reviewer", status: "draft_needs_human_review", output: {}, handoff: "Human review required" },
        { id: "delivery_preparation", assistant: "Delivery Assistant", status: "private_text_artifact_saved_not_delivered", output: {}, handoff: "Not delivered" },
        { id: "earnings_audit", assistant: "Earnings Auditor", status: "not_started_no_payment", output: {}, handoff: "No payment" }
      ] }
    }] }) });
  });
  await page.route(`**/api/assistants/jobs/${jobId}/delivery`, async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, reviewApproved: false, delivery: null, earnings: null }) });
  });
  await page.route(`**/api/assistants/jobs/${jobId}/deliverable`, async route => {
    downloadRequested = true;
    await route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": 'attachment; filename="owner-history-artifact-fixture.md"' },
      body: "# Synthetic Markdown output"
    });
  });

  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "دستیارهای هوشمند" }).click();
  const panel = page.locator("#assistant-pipeline");
  await expect(panel).toBeVisible();
  const history = panel.getByRole("region", { name: "تاریخچه اجرای دستیارها" });
  await expect(history.getByText("Owner history artifact fixture")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await history.getByRole("link", { name: "دانلود خروجی ذخیره‌شده (Markdown)" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("owner-history-artifact-fixture.md");
  expect(downloadRequested).toBe(true);
});

test("assistant execution pipeline remains hidden from non-owner accounts", async ({ page }) => {
  await page.route("**/api/job-intelligence/status", async route => {
    await route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ authenticated: true, enabled: false }) });
  });
  await page.goto("/");
  await expect(page.locator("button.nav-item").filter({ hasText: "دستیارهای هوشمند" })).toHaveCount(0);
  await expect(page.locator("button.mobile-bottom-nav-item").filter({ hasText: "دستیارها" })).toHaveCount(0);
  await expect(page.locator("#assistant-pipeline")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "مدیر هماهنگی دستیارها" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "حسابرسی درآمد و تطبیق پرداخت" })).toHaveCount(0);
});

test("production order creation, status changes, and local persistence work", async ({ page }) => {
  const title = "Playwright production order check";
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "کارها و سفارش‌ها" }).click();
  const form = page.locator("#production form");
  await form.getByRole("textbox", { name: "عنوان سفارش" }).fill(title);
  await form.getByRole("textbox", { name: "مشتری" }).fill("Test client");
  await form.getByRole("button", { name: "ثبت سفارش تولید" }).click();

  const card = page.locator("#production .saved-opportunity").filter({ hasText: title });
  await expect(card).toBeVisible();
  await card.getByLabel("وضعیت تحویل").selectOption({ label: "آماده تحویل" });
  await page.reload();
  await page.locator("button.nav-item").filter({ hasText: "کارها و سفارش‌ها" }).click();
  const restored = page.locator("#production .saved-opportunity").filter({ hasText: title });
  await expect(restored).toBeVisible();
  await expect(restored.getByLabel("وضعیت تحویل")).toHaveValue("آماده تحویل");
});

test("creative asset picker exposes validated text attachment formats", async ({ page }) => {
  await page.route("**/api/production-orders", async route => {
    if (route.request().method() === "POST") {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, order: {
          id: "11111111-1111-4111-8111-111111111111",
          title: "Text attachment fixture",
          status: "draft",
          created_at: new Date().toISOString()
        } })
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, orders: [] }) });
  });

  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "کارها و سفارش‌ها" }).click();
  const producer = page.locator(".creative-producer");
  const form = producer.locator("form.opportunity-form");
  await form.getByLabel("پلتفرم مقصد").fill("Test platform");
  await form.getByLabel("محصول یا خدمت").fill("Text attachment fixture");
  await form.getByLabel("مخاطب هدف").fill("Test audience");
  await form.getByLabel("پیام اصلی").fill("Prepare a text attachment test.");
  await form.getByLabel("وضعیت حقوق دارایی‌ها").selectOption("owned");
  await form.getByRole("button", { name: "ساخت برنامه تولید" }).click();
  await producer.getByRole("button", { name: "ساخت سفارش برای فایل‌های خروجی" }).click();

  const picker = page.locator("#creative-assets-upload");
  await expect(picker).toBeVisible();
  const accept = await picker.getAttribute("accept");
  expect(accept).toContain("text/plain");
  expect(accept).toContain("text/markdown");
  expect(accept).toContain("text/csv");
  expect(accept).toContain("application/json");
});

test("culinary profile defaults are prefilled only for the configured owner account", async ({ page }) => {
  await page.route("**/api/auth/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ connected: true, profile: { email: "owner@example.test" } }) });
  });
  await page.route("**/api/profile", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ profile: {}, ownerProfileEnabled: true, ownerProfileDefaults: { fullName: "Owner Example", phone: "", location: "ارمنستان", profession: "سرآشپز اجرایی", experienceYears: "22", languages: "فارسی", bio: "۲۲ سال سابقه" }, ownerEnglishHeadline: "Executive Chef | Persian & Afghan Cuisine Specialist", ownerEnglishSummary: "Executive Chef with 22+ years of professional kitchen experience." }) });
  });
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "حساب‌ها و اتصال‌ها" }).click();
  const profile = page.locator("#profile");
  await expect(profile).toBeVisible();
  await expect(profile.getByLabel("نام و نام خانوادگی")).toHaveValue("Owner Example");
  await expect(profile.getByLabel("سابقه کار به سال")).toHaveValue("22");
  await expect(profile.getByText("Executive Chef | Persian & Afghan Cuisine Specialist")).toBeVisible();
  await expect(profile.getByRole("button", { name: "کپی معرفی انگلیسی" })).toBeVisible();
});

test("personal owner profile data is not exposed to other app accounts", async ({ page }) => {
  await page.route("**/api/auth/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ connected: true, profile: { email: "recipient@example.test" } }) });
  });
  await page.route("**/api/profile", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ profile: {}, ownerProfileEnabled: false }) });
  });
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "حساب‌ها و اتصال‌ها" }).click();
  const profile = page.locator("#profile");
  await expect(profile.getByLabel("نام و نام خانوادگی")).toHaveValue("");
  await expect(profile.getByText("Executive Chef | Persian & Afghan Cuisine Specialist")).toHaveCount(0);
});

test("income entries remain pending until explicitly marked received", async ({ page }) => {
  const source = "Playwright income ledger check";
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "درآمد و کیف پول" }).click();
  const form = page.locator("form.income-form");
  await form.getByRole("textbox", { name: "منبع درآمد" }).fill(source);
  await form.getByRole("spinbutton", { name: "مبلغ" }).fill("12.50");
  await form.getByRole("textbox", { name: "نماد ارز یا توکن" }).fill("USDC");
  await form.getByRole("button", { name: "ثبت درآمد" }).click();

  const card = page.locator(".income-log .saved-opportunity").filter({ hasText: source });
  await expect(card).toBeVisible();
  await expect(card.getByText("در انتظار دریافت")).toBeVisible();
  await expect(card.getByRole("checkbox")).not.toBeChecked();
  await card.getByRole("checkbox").check();
  await page.reload();
  await page.locator("button.nav-item").filter({ hasText: "درآمد و کیف پول" }).click();
  const restored = page.locator(".income-log .saved-opportunity").filter({ hasText: source });
  await expect(restored.getByText("دریافت شده")).toBeVisible();
  await expect(restored.getByRole("checkbox")).toBeChecked();
});

test("encrypted backup export downloads a JSON file", async ({ page }) => {
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "درآمد و کیف پول" }).click();
  await page.locator("#wallet summary").click();
  await page.locator('input[aria-label="رمزگذاری فایل پشتیبان"]').fill("playwright-test-password-2026");
  await page.locator('input[aria-label="تکرار رمز پشتیبان"]').fill("playwright-test-password-2026");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "ساخت و دانلود پشتیبان رمزگذاری‌شده" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.json$/);
});

test("human verification remains gated behind an authenticated app session", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("برای دیدن کارهای منتظر، وارد حساب شو.")).toBeVisible();
});

test("social account connection status requires an authenticated app session", async ({ page }) => {
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "درآمد و کیف پول" }).click();
  await page.locator("#accounts summary").click();
  await expect(page.getByText("برای مشاهده وضعیت اتصال ابتدا وارد حساب شو.")).toBeVisible();
});


test("mobile drawer navigation unlocks page scrolling before opening the human verification center", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "بازکردن منوی اصلی" }).click();
  const drawer = page.getByRole("complementary", { name: "منوی اصلی برنامه" });
  await expect(drawer).toBeVisible();
  const notifications = drawer.locator("button.nav-item").filter({ hasText: "اعلان‌ها و تأییدها" });
  await expect(notifications).toBeEnabled();
  await notifications.click();
  await expect(drawer).toBeHidden();
  const center = page.locator("#human-verification-center");
  await expect(center).toBeInViewport({ ratio: 0.1 });
  await expect(center.getByRole("button", { name: "فعال‌سازی و آزمایش اعلان" })).toBeVisible();
  await expect(center.getByText("برای دیدن کارهای منتظر، وارد حساب شو.")).toBeVisible();
});


test("human verification handoffs trigger one browser notification and acknowledge delivery", async ({ page }) => {
  const handoffId = "123e4567-e89b-42d3-a456-426614174000";
  const notifications: string[] = [];
  const patches: Array<{ status: string }> = [];
  await page.addInitScript(() => {
    const records: string[] = [];
    class MockNotification {
      static permission = "granted";
      static async requestPermission() { return "granted"; }
      constructor(title: string, options?: NotificationOptions) {
        records.push(title + "|" + (options?.body || ""));
      }
    }
    Object.defineProperty(window, "Notification", { configurable: true, value: MockNotification });
    Object.defineProperty(window, "__testNotifications", { configurable: true, value: records });
  });
  await page.route("**/api/verification-handoffs**", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ handoffs: [{
        id: handoffId, action_type: "phone_verification", title: "تأیید شماره تلفن آزمایشی",
        description: "برای ادامه کار شماره تلفن را تأیید کن.", provider_url: "https://example.com/verify",
        status: "pending_user", platform: "Test Platform", created_at: new Date().toISOString()
      }] }) });
      return;
    }
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as { status: string };
      patches.push(body);
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ handoff: { id: handoffId, status: body.status }, verified: false }) });
      return;
    }
    await route.continue();
  });

  await page.goto("/");
  const center = page.locator("#human-verification-center");
  await expect(center.getByText("تأیید شماره تلفن آزمایشی")).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as Window & { __testNotifications?: string[] }).__testNotifications?.length || 0)).toBe(1);
  await expect.poll(() => patches.some(item => item.status === "notified")).toBe(true);
  expect(await page.evaluate(() => (window as Window & { __testNotifications?: string[] }).__testNotifications)).toHaveLength(1);
  expect(patches.filter(item => item.status === "notified")).toHaveLength(1);
});

test("user can enable and test browser notifications from the human verification center", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await page.addInitScript(() => {
    const records: string[] = [];
    class MockNotification {
      static permission = "granted";
      static async requestPermission() { return "granted"; }
      constructor(title: string, options?: NotificationOptions) {
        records.push(title + "|" + (options?.body || ""));
      }
    }
    Object.defineProperty(window, "Notification", { configurable: true, value: MockNotification });
    Object.defineProperty(window, "__testNotifications", { configurable: true, value: records });
  });
  await page.goto("/");
  const center = page.locator("#human-verification-center");
  await center.getByRole("button", { name: "فعال‌سازی و آزمایش اعلان" }).click();
  await expect(center.getByText("مجوز اعلان مرورگر فعال شد و اعلان آزمایشی ارسال شد.")).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as Window & { __testNotifications?: string[] }).__testNotifications?.length || 0)).toBe(1);
});

test("all primary workspaces open from navigation", async ({ page }) => {
  await page.route("**/api/job-intelligence/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ authenticated: true, enabled: true }) });
  });
  await page.goto("/");
  const cases = [
    { label: "خانه", heading: "نمای کلی عملکرد" },
    { label: "فرصت‌ها", heading: "فرصت‌های درآمدی" },
    { label: "کارها و سفارش‌ها", heading: "میز تولید و پیگیری تحویل" },
    { label: "دستیارها", heading: "حسابرسی درآمد و تطبیق پرداخت" },
    { label: "درآمد و کیف پول", heading: "ثبت درآمد و پرداخت‌ها" }
  ];
  for (const item of cases) {
    await page.locator("button.nav-item").filter({ hasText: item.label }).click();
    await expect(page.getByRole("heading", { name: item.heading }).first()).toBeVisible();
  }
});

test("API authentication boundaries protect assistant, cloud sync, social and human verification integrations", async ({ request }) => {
  const checks = [
    { path: "/api/assistants/status", expected: 401 },
    { path: "/api/social/connections", expected: 401 },
    { path: "/api/verification-handoffs", expected: 401 },
    { path: "/api/workspace", expected: 401 }
  ];
  for (const item of checks) {
    const response = await request.get(item.path);
    expect(response.status(), item.path).toBe(item.expected);
    expect(response.headers()["cache-control"] || "").not.toContain("public");
  }
  const createHandoff = await request.post("/api/verification-handoffs", { data: {} });
  expect(createHandoff.status()).toBe(401);
  const registerPushToken = await request.post("/api/push-tokens", { data: { token: "x".repeat(64), platform: "android" } });
  expect(registerPushToken.status()).toBe(401);
});

test("auth status endpoint reports a safe unauthenticated state", async ({ request }) => {
  const response = await request.get("/api/auth/status");
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.connected).toBe(false);
  expect(body.profile).toBeNull();
});

test("secondary drawer actions open the correct destinations", async ({ page }) => {
  await page.goto("/");

  await page.locator("button.nav-item").filter({ hasText: "پیام‌ها" }).click();
  const inbox = page.getByRole("dialog", { name: "پیام‌های سیستمی" });
  await expect(inbox).toBeVisible();
  await expect(inbox.getByText("بررسی فرصت‌های درآمدی")).toBeVisible();
  await expect(inbox.getByRole("region", { name: "تنظیم اعلان‌های راه‌دور" })).toHaveCount(0);
  await inbox.getByRole("button", { name: "متوجه شدم" }).click();
  await expect(inbox).toBeHidden();
  const handoffCenter = page.locator("#human-verification-center");
  await expect(handoffCenter.getByRole("button", { name: "فعال‌سازی و آزمایش اعلان" })).toBeVisible();

  await page.locator("button.nav-item").filter({ hasText: "پروفایل و حساب" }).click();
  const accountDisclosure = page.locator("details.compact-section#accounts");
  await expect(accountDisclosure).toBeVisible();
  await expect(accountDisclosure.locator("summary")).toContainText("حساب کاربری و همگام‌سازی ابری");

  await page.locator("button.nav-item").filter({ hasText: "تنظیمات و امنیت" }).click();
  await expect(accountDisclosure).toBeVisible();

  const support = page.locator("a.nav-item").filter({ hasText: "راهنما و پشتیبانی" });
  await expect(support).toHaveAttribute("href", /github.com\/ebrahimi1366alireza-tech\/AICreativeEarnings\/issues/);
  await expect(support).toHaveAttribute("target", "_blank");
});

test("account workspace disclosures expose their intended sections", async ({ page }) => {
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "درآمد و کیف پول" }).click();

  const accounts = page.locator("details.compact-section#accounts");
  await accounts.locator("summary").click();
  await expect(accounts).toHaveAttribute("open", "");

  const tools = page.locator("#tools");
  await tools.locator("summary").click();
  await expect(tools).toHaveAttribute("open", "");

  const incomeHub = page.locator("#income-hub");
  await expect(incomeHub).toHaveAttribute("open", "");
  await expect(incomeHub.getByRole("heading", { name: "مرکز درآمد چندگانه · AI Income Hub" })).toBeVisible();
});

test("mobile drawer and bottom navigation switch the selected workspace and close the drawer", async ({ page }) => {
  await page.route("**/api/job-intelligence/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ authenticated: true, enabled: true }) });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const drawer = page.getByRole("complementary", { name: "منوی اصلی برنامه" });
  const menuButton = page.getByRole("button", { name: "بازکردن منوی اصلی" });
  const bottomNav = page.getByRole("navigation", { name: "ناوبری اصلی موبایل" });

  await expect(menuButton).toBeVisible();
  await expect(bottomNav).toBeVisible();

  await menuButton.click();
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("button", { name: "فرصت‌ها" })).toBeVisible();
  await drawer.getByRole("button", { name: "فرصت‌ها" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.locator("#opportunities")).toBeVisible();

  // The drawer is hidden after navigation, so reopen it before checking its selected item.
  await menuButton.click();
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("button", { name: "فرصت‌ها" })).toHaveAttribute("aria-current", "page");
  // The open drawer covers the header trigger; close it through the backdrop.
  await page.locator(".drawer-backdrop").click();
  await expect(drawer).toBeHidden();

  const bottomCases = [
    { label: "کارها", heading: "میز تولید و پیگیری تحویل", visible: "#production" },
    { label: "دستیارها", heading: "حسابرسی درآمد و تطبیق پرداخت", visible: null },
    { label: "درآمد", heading: "ثبت درآمد و پرداخت‌ها", visible: ".income-log" },
    { label: "خانه", heading: "نمای کلی عملکرد", visible: null }
  ];

  for (const item of bottomCases) {
    await bottomNav.getByRole("button", { name: item.label }).click();
    await expect(bottomNav.getByRole("button", { name: item.label })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: item.heading }).first()).toBeVisible();
    if (item.visible) await expect(page.locator(item.visible)).toBeVisible();
  }

  await expect(page.locator("#opportunities")).toBeHidden();
  await expect(page.locator("#production")).toBeHidden();
});


test("mobile 3D navigation icons report WebGL rendering versus text fallback", async ({ page }, testInfo) => {
  await page.route("**/api/job-intelligence/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ authenticated: true, enabled: true }) });
  });
  const browserDiagnostics: string[] = [];
  page.on("pageerror", error => browserDiagnostics.push(`pageerror: ${error.message}`));
  page.on("console", message => {
    if (message.type() === "error" && /webgl|three|shader|context|gpu/i.test(message.text())) {
      browserDiagnostics.push(`console: ${message.text()}`);
    }
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const bottomNav = page.locator(".mobile-bottom-nav");
  await expect(bottomNav).toBeVisible();
  const icons = bottomNav.locator(".mobile-bottom-nav-item .menu-3d-icon");
  await expect(icons).toHaveCount(5);

  await expect.poll(async () => icons.evaluateAll(nodes =>
    nodes.filter(node => node.querySelector("canvas") || node.querySelector(".menu-3d-fallback")).length
  ), { message: "Each mobile navigation icon should finish rendering or expose its fallback", timeout: 12000 }).toBe(5);

  const diagnostics = await icons.evaluateAll(nodes => nodes.map((node, index) => {
    const canvas = node.querySelector("canvas") as HTMLCanvasElement | null;
    const fallback = node.querySelector(".menu-3d-fallback");
    let webgl: "available" | "unavailable" | "not-created" = "not-created";
    let renderer: string | null = null;
    if (canvas) {
      try {
        const gl = canvas.getContext("webgl2");
        webgl = gl ? "available" : "unavailable";
        renderer = gl?.getParameter(gl.RENDERER) ?? null;
      } catch {
        webgl = "unavailable";
      }
    }
    return {
      index,
      iconName: node.className,
      canvasCreated: Boolean(canvas),
      fallbackShown: Boolean(fallback && (() => {
        const style = getComputedStyle(fallback);
        const rect = fallback.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0 && rect.width > 0 && rect.height > 0;
      })()),
      fallbackGlyph: fallback?.textContent ?? null,
      webgl,
      renderer
    };
  }));

  console.log("MOBILE_3D_ICON_DIAGNOSTICS=" + JSON.stringify({ icons: diagnostics, browserDiagnostics }));
  await testInfo.attach("mobile-3d-icon-diagnostics.json", {
    body: Buffer.from(JSON.stringify({ viewport: { width: 390, height: 844 }, icons: diagnostics, browserDiagnostics }, null, 2)),
    contentType: "application/json"
  });
  await testInfo.attach("mobile-3d-icon-navigation.png", {
    body: await page.screenshot({ fullPage: false }),
    contentType: "image/png"
  });

  expect(diagnostics).toHaveLength(5);
  expect(diagnostics.every(icon => icon.canvasCreated || icon.fallbackShown)).toBe(true);
  expect(diagnostics.every(icon => !icon.canvasCreated || !icon.fallbackShown)).toBe(true);
});

test("registration mode and profile editor are visible and protected until sign-in", async ({ page }) => {
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "پروفایل و حساب" }).click();

  const accounts = page.locator("details.compact-section#accounts");
  await expect(accounts).toHaveAttribute("open", "");

  const access = accounts.locator("#accounts");
  await expect(access.getByText("ورود با ایمیل و رمز عبور")).toBeVisible();
  await expect(access.getByRole("button", { name: "ساخت حساب جدید" })).toBeVisible();
  await access.getByRole("button", { name: "ساخت حساب جدید" }).click();
  await expect(access.getByRole("button", { name: "ساخت حساب" })).toBeVisible();
  await expect(access.getByPlaceholder("رمز عبور (حداقل ۱۲ نویسه)")).toBeVisible();

  const profile = accounts.locator("#profile");
  await expect(profile.getByRole("heading", { name: "تکمیل پروفایل" })).toBeVisible();
  await expect(profile.getByLabel("نام و نام خانوادگی")).toBeVisible();
  await expect(profile.getByLabel("شماره تماس (اختیاری)")).toBeVisible();
  await expect(profile.getByLabel("عنوان شغلی و تخصص")).toBeVisible();
  await expect(profile.getByRole("button", { name: "ذخیره پروفایل" })).toBeDisabled();
  await expect(profile.getByText(/ابتدا وارد حساب شو/)).toBeVisible();
});


test("owner-only manual opportunity triage appears and submits without model consent", async ({ page }) => {
  const runId = "c7a03d8e-3e2b-4c3f-8f30-22f5ab0e7c02";
  const submissions: Array<Record<string, unknown>> = [];

  await page.route("**/api/job-intelligence/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ authenticated: true, enabled: true }) });
  });
  await page.route("**/api/assistants/consents", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      consents: ["opportunity_triage","creative_production","quality_review","delivery_preparation","earnings_audit"].map(assistant_id => ({ assistant_id, granted: true }))
    }) });
  });
  await page.route("**/api/assistants/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ enabled: false, opportunityTriageTestMode: true }) });
  });
  await page.route("**/api/assistants/run", async route => {
    if (route.request().method() === "POST") {
      submissions.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, runId }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ runs: [{
      id: runId, title: "[INTERNAL TEST] Manual opportunity triage UI", status: "queued",
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), payload: { taskType: "opportunity" }
    }] }) });
  });

  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "دستیارهای هوشمند" }).click();
  const panel = page.locator("#assistant-pipeline");
  await expect(panel).toBeVisible();
  await expect(panel.getByText("حالت آزمایشی غربالگری دستی فعال است")).toBeVisible();
  const taskConsent = panel.locator("label").filter({ hasText: "رضایت می‌دهم نوع تسک" });
  await taskConsent.locator('input[type="checkbox"]').check();
  await panel.getByLabel("نوع گردش‌کار").selectOption("opportunity");
  await expect(panel.getByText("پردازش مدل خارجی خاموش است و رضایت مدل قابل فعال‌سازی نیست")).toBeVisible();
  await expect(panel.getByText("مشاوره اختیاری مدل هوش مصنوعی")).toHaveCount(0);
  await expect(panel.getByText(/رضایت می‌دهم اطلاعات عمومی فرصت/)).toHaveCount(0);
  await panel.getByLabel("عنوان پروژه").fill("[INTERNAL TEST] Manual opportunity triage UI");
  await panel.getByLabel("پلتفرم مقصد").fill("Internal QA only");
  await panel.getByLabel("محصول").fill("Synthetic test record");
  await panel.getByLabel("مخاطب").fill("Internal QA");
  await panel.getByLabel("شرح سفارش یا هدف اجرایی").fill("Synthetic test only. No external model, registration, delivery, or payment.");
  await panel.getByRole("button", { name: "ثبت در صف و اجرای خودکار پنج دستیار" }).click();

  await expect.poll(() => submissions[0]?.opportunityTriageTestMode).toBe(true);
  expect(submissions[0]?.taskType).toBe("opportunity");
  expect(submissions[0]?.allowExternalProcessing).toBe(false);
  await expect(panel.getByText("درخواست در صف پایدار ثبت شد. پردازشگر ابری آن را اجرا می‌کند؛ حتی با بستن این صفحه، کار در صف باقی می‌ماند.")).toBeVisible();
});
