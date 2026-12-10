import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

test("full P.S. ily flow: create -> split -> check-in -> rotate -> offline kit -> trigger -> 2-of-3 decrypt", async ({
  page,
  browser,
}, testInfo) => {
  const uniqueEmail = `e2e-${Date.now()}@example.com`;
  const passphrase1 = "cedar-lantern-harbor-94-voyage";
  const passphrase2 = "cedar-lantern-harbor-94-rotated-key";

  const pageErrors: string[] = [];
  const serverErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("response", (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  // 1. Signup
  await page.goto("/");
  await page.getByPlaceholder("Maya Lin").fill("Maya E2E");
  await page.getByPlaceholder("maya@example.com").fill(uniqueEmail);
  await page.getByPlaceholder("••••••••••••").fill("StrongAccountPass!99");
  await page.getByRole("button", { name: "Create Account & Set Up Vault" }).click();

  // 2. 4-step Setup Wizard (2-of-3 split)
  await expect(page.getByText("Create Your Legacy Vault")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByPlaceholder("e.g. cedar-lantern-harbor-94-voyage").fill(passphrase1);
  await page.getByPlaceholder("Re-enter passphrase").fill(passphrase1);
  await expect(page.getByText(/Strength: Strong/)).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByPlaceholder("Trustee 1").fill("Bob");
  await page.getByPlaceholder("trustee1@example.com").fill("bob@example.com");
  await page.getByPlaceholder("Trustee 2").fill("Carol");
  await page.getByPlaceholder("trustee2@example.com").fill("carol@example.com");
  await page.getByPlaceholder("Trustee 3").fill("Dave");
  await page.getByPlaceholder("trustee3@example.com").fill("dave@example.com");
  await page.getByRole("button", { name: "Generate Keys & Seal Vault" }).click();

  // Capture Epoch 1 shares & unlock URL
  await expect(page.getByText("Vault Sealed — Distribute Trustee Share Cards")).toBeVisible();
  const e1ShareLocator = page.locator(".font-mono-code.select-all");
  await expect(e1ShareLocator).toHaveCount(3);
  const e1Share1 = (await e1ShareLocator.nth(0).innerText()).trim();
  expect(e1Share1).toMatch(/^PSILY-v1-e1-idx1-/);

  const e1UnlockHref = await page
    .locator('a[href*="/unlock/"]')
    .first()
    .getAttribute("href");
  expect(e1UnlockHref).toBeTruthy();

  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Open Vault Dashboard" }).click();

  // 3. Add encrypted letter & inspect Audit Log
  await expect(page.getByText("My Digital Legacy Vault")).toBeVisible();
  await page.getByRole("button", { name: "Add Letter" }).click();
  await page.getByPlaceholder("To Maya — Read on a quiet morning").fill("Letter to Maya");
  await page
    .getByPlaceholder("Write freely. The server will only receive ciphertext and a fresh 96-bit IV.")
    .fill("Keep the spare cedar box safe.");
  await page.getByRole("button", { name: "Encrypt & Save" }).click();
  await expect(page.getByText("Letter to Maya")).toBeVisible();
  await expect(page.getByText("Keep the spare cedar box safe.")).toBeVisible();

  await page.getByRole("button", { name: /Audit Log/ }).click();
  await page.getByRole("button", { name: "Verify Hash Chain" }).click();
  await expect(page.getByText(/Hash chain intact across 1 events/)).toBeVisible();

  // 4. Bot-scanner-safe check-in + Head-hash email anchor in Outbox
  await page.getByRole("link", { name: "Open Check-in Page" }).click();
  await expect(page.getByText(/opening this page did not reset your timer/i)).toBeVisible();
  await page.getByRole("button", { name: "I'm Here — Keep Letters Sealed" }).click();
  await expect(page.getByText("Check-in Confirmed")).toBeVisible();
  const headHashAfterCheckin = (
    await page.locator(".font-mono-code.break-all").last().innerText()
  ).trim();
  await page.getByRole("link", { name: "Return to Dashboard" }).click();

  await page.getByRole("button", { name: "Email Outbox" }).click();
  await expect(page.getByText(headHashAfterCheckin).first()).toBeVisible();

  // Exercise Lock Vault -> Passphrase Unlock Gate (Argon2id unwrap in browser RAM)
  await page.getByRole("button", { name: /Letters & Instructions/ }).click();
  await page.getByRole("button", { name: "Lock Vault" }).click();
  await expect(page.getByText("Unlock Vault in Browser Memory")).toBeVisible();
  await page.getByPlaceholder("Enter your vault passphrase").fill(passphrase1);
  await page.getByRole("button", { name: "Unlock Letters" }).click();
  await expect(page.getByText("Letter to Maya")).toBeVisible();

  // 5. Verify pre-trigger server gate returns 403 UI for trustee
  const preTriggerCtx = await browser.newContext();
  const preTriggerPage = await preTriggerCtx.newPage();
  await preTriggerPage.goto(e1UnlockHref!);
  await expect(preTriggerPage.getByText("These Letters Are Still Sealed")).toBeVisible();
  await preTriggerCtx.close();

  // 6. New-DEK Share Rotation (Epoch 1 -> Epoch 2)
  await page.getByRole("button", { name: "Rotate Shares" }).click();
  await expect(page.getByText("Rotate Vault Key & Trustee Shares")).toBeVisible();
  await page.getByPlaceholder("Enter strong passphrase").fill(passphrase2);
  await page.getByPlaceholder("Re-enter passphrase").fill(passphrase2);
  await page.getByRole("button", { name: "Rotate to Epoch 2" }).click();

  await expect(page.getByText(/Rotated to Epoch 2/)).toBeVisible();
  const e2ShareLocator = page.locator(".font-mono-code.select-all");
  await expect(e2ShareLocator).toHaveCount(3);
  const e2Share1 = (await e2ShareLocator.nth(0).innerText()).trim();
  const e2Share3 = (await e2ShareLocator.nth(2).innerText()).trim();
  expect(e2Share1).toMatch(/^PSILY-v1-e2-idx1-/);
  expect(e2Share3).toMatch(/^PSILY-v1-e2-idx3-/);

  const e2UnlockHref = await page
    .locator('.print-only-cards a[href*="/unlock/"]')
    .first()
    .getAttribute("href");
  expect(e2UnlockHref).toBeTruthy();
  expect(e2UnlockHref).not.toBe(e1UnlockHref);

  await page.getByLabel(/I have saved the new Epoch 2 Share Cards/).check();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText(/Epoch 2 ·/)).toBeVisible();

  // 7. Download & decrypt Offline Recovery Kit (`recovery-kit.html`) offline
  await page.getByRole("button", { name: "Offline Recovery Kit" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download recovery-kit.html" }).click(),
  ]);
  const kitPath = testInfo.outputPath("recovery-kit.html");
  await download.saveAs(kitPath);

  const kitHtml = fs.readFileSync(kitPath, "utf8");
  const strippedTemplate = kitHtml.replace(
    /(<script id="psily-vault-snapshot" type="application\/json">)[\s\S]*?(<\/script>)/,
    "$1__PSILY_SNAPSHOT_JSON__$2",
  );
  const computedTemplateSha = crypto
    .createHash("sha256")
    .update(strippedTemplate, "utf8")
    .digest("hex");
  const repoShaFile = fs.readFileSync(
    path.resolve(process.cwd(), "..", "recovery-kit.template.sha256"),
    "utf8",
  );
  const publishedSha = repoShaFile.trim().split(/\s+/)[0];
  expect(computedTemplateSha).toBe(publishedSha);

  // Open recovery-kit.html in a strictly offline file:// browser context
  const offlineCtx = await browser.newContext();
  await offlineCtx.route("**/*", (route) =>
    route.request().url().startsWith("file://") ? route.continue() : route.abort(),
  );
  const offlinePage = await offlineCtx.newPage();
  await offlinePage.goto(`file://${kitPath}`);
  const offlineInputs = offlinePage.locator('#share-inputs input[type="text"]');
  await offlineInputs.nth(0).fill(e2Share1);
  await offlineInputs.nth(1).fill(e2Share3);
  await offlinePage.getByRole("button", { name: "Unlock Offline Snapshot" }).click();
  await expect(offlinePage.getByText("Letter to Maya")).toBeVisible();
  await expect(offlinePage.getByText("Keep the spare cedar box safe.")).toBeVisible();
  await offlineCtx.close();

  // 8. Trigger switch & run 2-of-3 Trustee Unlock Portal
  await page.getByRole("button", { name: "Fast-Forward → Triggered" }).click();
  await expect(page.getByText("TRIGGERED", { exact: true })).toBeVisible();

  // Revoked Epoch 1 link fails
  const trusteeCtx = await browser.newContext();
  const trusteePage = await trusteeCtx.newPage();
  await trusteePage.goto(e1UnlockHref!);
  await expect(trusteePage.getByRole("heading", { name: "Recovery Link Not Found" })).toBeVisible();

  // Epoch 2 link opens portal; mixing Epoch 1 + Epoch 2 share fails; 2-of-3 Epoch 2 succeeds
  await trusteePage.goto(e2UnlockHref!);
  await expect(trusteePage.getByText("Hello Bob")).toBeVisible();
  const shareInputs = trusteePage.locator('input[placeholder*="PSILY-v1-"]');
  await shareInputs.nth(0).fill(e1Share1);
  await shareInputs.nth(1).fill(e2Share3);
  await trusteePage.getByRole("button", { name: "Unlock Vault" }).click();
  await expect(trusteePage.getByText(/different key batches/)).toBeVisible();

  await shareInputs.nth(0).fill(e2Share1);
  await expect(trusteePage.getByText("Key #1 looks valid.")).toBeVisible();
  await trusteePage.getByRole("button", { name: "Unlock Vault" }).click();
  await expect(trusteePage.getByText("Letter to Maya")).toBeVisible();
  await expect(trusteePage.getByText("Keep the spare cedar box safe.")).toBeVisible();
  await trusteeCtx.close();

  // Reload owner dashboard -> status should now reflect UNLOCKED
  await page.reload();
  await expect(page.getByText("UNLOCKED", { exact: true })).toBeVisible();

  expect(pageErrors).toEqual([]);
  expect(serverErrors).toEqual([]);
});
