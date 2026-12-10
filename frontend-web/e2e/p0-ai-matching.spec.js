import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

const EMAIL = process.env.P0_STUDENT_EMAIL;
const PASSWORD = process.env.P0_STUDENT_PASSWORD;
const prompt = 'Tìm gia sư Toán lớp 12 học online, cần cải thiện hình học không gian, chỉ học được thứ 2 từ 19:00 đến 21:00, ngân sách tối đa 260000 đồng mỗi buổi.';
const emptyPrompt = 'Chỉ có thể học Toán lớp 12 online Chủ nhật từ 00:01 đến 00:02, ngân sách tối đa 1 đồng mỗi buổi, cần hỗ trợ hình học không gian.';

test('Student AI tutor matching uses real Analyze, Ground and Match APIs', async ({ page, context }, testInfo) => {
  if (!EMAIL || !PASSWORD) throw new Error('P0_STUDENT_EMAIL and P0_STUDENT_PASSWORD are required');
  const evidence = { baseURL: 'http://localhost:5173', mockedApis: false, cases: [] };
  let tracing = false;
  let failed = true;
  const screenshot = (name) => page.screenshot({ path: testInfo.outputPath(name), fullPage: true });
  const responseFor = (path) => page.waitForResponse(response =>
    response.url().includes(path) && response.request().method() === 'POST', { timeout: 45_000 });

  try {
    await page.goto('/login');
    await page.getByLabel('Email').fill(EMAIL);
    await page.locator('input[name="password"]').fill(PASSWORD);
    const loginWait = responseFor('/api/auth/login');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    const login = await loginWait;
    expect(login.status()).toBe(200);
    const loginBody = await login.json();
    expect(loginBody.activeRole).toBe('STUDENT');
    expect(Boolean(login.request().headers()['x-xsrf-token'])).toBe(true);
    await expect.poll(async () => (await context.cookies()).map(cookie => cookie.name)).toContain('access_token');
    const cookies = await context.cookies();
    expect(cookies.find(cookie => cookie.name === 'access_token')?.httpOnly).toBe(true);
    evidence.login = { status: login.status(), activeRole: loginBody.activeRole, accessCookieHttpOnly: true, csrfHeaderPresent: true };
    await expect(page.getByRole('button', { name: /Học viên/ }).first()).toBeVisible();

    // Start the failure trace after login so its request body never contains the fixture password.
    await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    tracing = true;
    await page.getByRole('link', { name: 'Tìm gia sư', exact: true }).first().click();
    await expect(page).toHaveURL(/\/tutors(?:\?|$)/);
    await expect(page.getByRole('heading', { name: 'Chưa biết nên chọn ai?' })).toBeVisible();
    await page.getByRole('button', { name: 'Tìm gia sư phù hợp' }).first().click();
    await expect(page).toHaveURL(/\/tutors(?:\?|$)/);
    let dialog = page.getByRole('dialog', { name: 'Bạn đang cần một gia sư như thế nào?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Mô tả nhu cầu học tập của bạn' }).fill(prompt);
    await screenshot('01-input.png');

    const analyzeWait = responseFor('/api/ai/matching/analyze');
    const groundWait = responseFor('/api/ai/matching/ground');
    await dialog.getByRole('button', { name: 'Phân tích nhu cầu' }).click();
    const analyze = await analyzeWait;
    expect(Boolean(analyze.request().headers()['x-xsrf-token'])).toBe(true);
    const analysis = await analyze.json();
    evidence.cases.push({ step: 'analyze', status: analyze.status(), request: { message: prompt }, response: {
      status: analysis.status, subjectHint: analysis.requirement?.subjectHint, levelHint: analysis.requirement?.levelHint,
      teachingMode: analysis.requirement?.teachingMode, budget: analysis.requirement?.budget,
      preferredSchedules: analysis.requirement?.preferredSchedules, weakTopics: analysis.requirement?.weakTopics,
      scheduleConstraintMode: analysis.requirement?.scheduleConstraintMode, budgetConstraintMode: analysis.requirement?.budgetConstraintMode
    } });
    expect(analyze.status()).toBe(200);
    expect(analysis.requirement?.teachingMode).toBe('ONLINE');
    expect(analysis.requirement?.subjectHint).toMatch(/toán/i);
    const ground = await groundWait;
    const grounded = await ground.json();
    evidence.cases.push({ step: 'ground', status: ground.status(), response: {
      status: grounded.status, coreMatchingReady: grounded.coreMatchingReady,
      subjectId: grounded.requirement?.subject?.id, levelId: grounded.requirement?.level?.id,
      teachingMode: grounded.requirement?.teachingMode, budget: grounded.requirement?.budget,
      preferredSchedules: grounded.requirement?.preferredSchedules,
      clarifications: grounded.clarifications?.map(item => ({ field: item.field, reason: item.reason, blocking: item.blocking }))
    } });
    expect(ground.status()).toBe(200);
    expect(grounded.coreMatchingReady).toBe(true);
    expect(grounded.requirement?.subject?.id).toBe(5);
    expect(grounded.requirement?.level?.id).toBe(9);
    expect(analysis.requirement?.budget).toMatchObject({ min: null, max: 260000, target: 260000 });
    expect(grounded.requirement?.budget).toMatchObject({ min: null, max: 260000, target: 260000 });
    await expect(dialog.getByText('AI đã hiểu nhu cầu của bạn')).toBeVisible();
    await expect(dialog.getByText(/Tối đa 260\.000/)).toBeVisible();
    await screenshot('02-review.png');

    const schedule = dialog.locator('fieldset').filter({ hasText: 'Ràng buộc lịch học' });
    const budget = dialog.locator('fieldset').filter({ hasText: 'Ràng buộc ngân sách' });
    await expect(schedule).toBeEnabled();
    await expect(budget).toBeEnabled();
    await schedule.getByRole('button', { name: 'Bắt buộc' }).click();
    await budget.getByRole('button', { name: 'Bắt buộc' }).click();
    await expect(schedule).toContainText('bị loại trước khi xếp hạng');
    await expect(budget).toContainText('bị loại trước khi xếp hạng');
    await screenshot('03-hard-selected.png');
    await schedule.getByRole('button', { name: 'Ưu tiên' }).click();
    await budget.getByRole('button', { name: 'Ưu tiên' }).click();
    await expect(schedule).toContainText('không loại gia sư');
    await expect(budget).toContainText('không loại gia sư');

    const matchWait = responseFor('/api/ai/matching/tutors');
    await dialog.getByRole('button', { name: 'Tìm gia sư phù hợp' }).click();
    const match = await matchWait;
    const matched = await match.json();
    const matchRequest = match.request().postDataJSON();
    evidence.cases.push({ step: 'soft-semantic-match', status: match.status(), request: {
      subjectId: matchRequest.subjectId, levelId: matchRequest.levelId, teachingMode: matchRequest.teachingMode,
      scheduleConstraintMode: matchRequest.scheduleConstraintMode, budgetConstraintMode: matchRequest.budgetConstraintMode,
      budgetMin: matchRequest.budgetMin, budgetMax: matchRequest.budgetMax,
      preferredSchedules: matchRequest.preferredSchedules, weakTopics: matchRequest.weakTopics
    }, response: { totalCandidates: matched.totalCandidates, eligibleCandidates: matched.eligibleCandidates,
      ranked: matched.results?.map(item => ({ tutorId: item.tutorId, matchPercentage: item.matchPercentage,
        rawScore: item.scoreBreakdown?.rawScore, boost: item.scoreBreakdown?.semantic?.rankBoost,
        semanticUsed: item.scoreBreakdown?.semantic?.used, matchingReasons: item.matchingReasons })) } });
    expect(match.status()).toBe(200);
    expect(matchRequest.scheduleConstraintMode).toBe('SOFT');
    expect(matchRequest.budgetConstraintMode).toBe('SOFT');
    expect(matchRequest.budgetMin).toBeNull();
    expect(matchRequest.budgetMax).toBe(260000);
    expect(matched.results.length).toBeGreaterThan(0);
    expect(matched.results.some(item => item.scoreBreakdown?.semantic?.used)).toBe(true);
    await expect(page.getByText(`${matched.results.length} gia sư phù hợp với nhu cầu của bạn`)).toBeVisible();
    const cards = page.locator('main article').filter({ has: page.getByText('Vì sao phù hợp') });
    await expect(cards).toHaveCount(matched.results.length);
    await expect(cards.first()).toContainText(`${Math.round(matched.results[0].matchPercentage)}%`);
    await expect(cards.first()).toContainText(matched.results[0].matchingReasons[0]);
    await screenshot('04-ranked-results.png');

    await page.getByRole('button', { name: 'Tìm gia sư phù hợp' }).first().click();
    dialog = page.getByRole('dialog', { name: 'Bạn đang cần một gia sư như thế nào?' });
    await dialog.getByRole('textbox', { name: 'Mô tả nhu cầu học tập của bạn' }).fill(emptyPrompt);
    const emptyAnalyzeWait = responseFor('/api/ai/matching/analyze');
    const emptyGroundWait = responseFor('/api/ai/matching/ground');
    await dialog.getByRole('button', { name: 'Phân tích nhu cầu' }).click();
    const emptyAnalyze = await emptyAnalyzeWait;
    const emptyAnalysis = await emptyAnalyze.json();
    evidence.cases.push({ step: 'empty-analyze', status: emptyAnalyze.status(), request: { message: emptyPrompt }, response: {
      status: emptyAnalysis.status, budget: emptyAnalysis.requirement?.budget,
      preferredSchedules: emptyAnalysis.requirement?.preferredSchedules
    } });
    expect(emptyAnalyze.status()).toBe(200);
    const emptyGround = await emptyGroundWait;
    const emptyGrounded = await emptyGround.json();
    evidence.cases.push({ step: 'empty-ground', status: emptyGround.status(), response: {
      coreMatchingReady: emptyGrounded.coreMatchingReady, subjectId: emptyGrounded.requirement?.subject?.id,
      levelId: emptyGrounded.requirement?.level?.id, budget: emptyGrounded.requirement?.budget,
      preferredSchedules: emptyGrounded.requirement?.preferredSchedules
    } });
    expect(emptyGround.status()).toBe(200);
    expect(emptyGrounded.coreMatchingReady).toBe(true);
    expect(emptyAnalysis.requirement?.budget).toMatchObject({ min: null, max: 1, target: 1 });
    expect(emptyGrounded.requirement?.budget).toMatchObject({ min: null, max: 1, target: 1 });
    const emptySchedule = dialog.locator('fieldset').filter({ hasText: 'Ràng buộc lịch học' });
    const emptyBudget = dialog.locator('fieldset').filter({ hasText: 'Ràng buộc ngân sách' });
    await expect(emptySchedule).toBeEnabled();
    await expect(emptyBudget).toBeEnabled();
    await emptySchedule.getByRole('button', { name: 'Bắt buộc' }).click();
    await emptyBudget.getByRole('button', { name: 'Bắt buộc' }).click();
    await screenshot('05-empty-hard-review.png');
    const emptyMatchWait = responseFor('/api/ai/matching/tutors');
    await dialog.getByRole('button', { name: 'Tìm gia sư phù hợp' }).click();
    const emptyMatch = await emptyMatchWait;
    const emptyMatched = await emptyMatch.json();
    const emptyRequest = emptyMatch.request().postDataJSON();
    evidence.cases.push({ step: 'empty-hard-match', status: emptyMatch.status(), request: {
      subjectId: emptyRequest.subjectId, levelId: emptyRequest.levelId,
      budgetMin: emptyRequest.budgetMin, budgetMax: emptyRequest.budgetMax,
      preferredSchedules: emptyRequest.preferredSchedules,
      scheduleConstraintMode: emptyRequest.scheduleConstraintMode, budgetConstraintMode: emptyRequest.budgetConstraintMode
    }, response: { totalCandidates: emptyMatched.totalCandidates, eligibleCandidates: emptyMatched.eligibleCandidates,
      resultCount: emptyMatched.results?.length, constraintFiltering: emptyMatched.constraintFiltering } });
    expect(emptyMatch.status()).toBe(200);
    expect(emptyRequest.scheduleConstraintMode).toBe('HARD');
    expect(emptyRequest.budgetConstraintMode).toBe('HARD');
    expect(emptyRequest.budgetMin).toBeNull();
    expect(emptyRequest.budgetMax).toBe(1);
    expect(emptyMatched.results).toHaveLength(0);
    await expect(page.getByRole('heading', { name: 'Chưa tìm thấy gia sư đáp ứng các tiêu chí cốt lõi của bạn.' })).toBeVisible();
    await expect(page.getByText('Bạn có thể:', { exact: false })).toBeVisible();
    await screenshot('06-empty-results.png');
    failed = testInfo.errors.length > 0;
  } finally {
    await writeFile(testInfo.outputPath('network-summary.json'), JSON.stringify(evidence, null, 2), 'utf8');
    if (tracing) {
      try {
        if (failed) await context.tracing.stop({ path: testInfo.outputPath('failure-trace.zip') });
        else await context.tracing.stop();
      } catch (traceError) {
        if (!testInfo.errors.length) throw traceError;
      }
    }
  }
});
