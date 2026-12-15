import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

test('Student confirms missing teaching mode before real AI Match', async ({ page, context }, testInfo) => {
  const email = process.env.P0_STUDENT_EMAIL;
  const password = process.env.P0_STUDENT_PASSWORD;
  if (!email || !password) throw new Error('Development Student credentials are required');
  const prompt = 'Tìm gia sư Toán lớp 12 để học hình học không gian. Tôi chỉ học được thứ 2 19:00-21:00; ngân sách không quá 260000 đồng mỗi buổi.';
  const evidence = { mockedApis: false, cases: [] };
  const responseFor = (part) => page.waitForResponse((response) =>
    response.url().includes(part) && response.request().method() === 'POST', { timeout: 45000 });
  let tracing = false;
  let failed = true;
  try {
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await page.locator('input[name="password"]').fill(password);
    const loginWait = responseFor('/api/auth/login');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    const login = await loginWait;
    expect(login.status()).toBe(200);
    expect((await login.json()).activeRole).toBe('STUDENT');
    const cookies = await context.cookies();
    expect(cookies.find((cookie) => cookie.name === 'access_token')?.httpOnly).toBe(true);
    evidence.auth = { http: login.status(), role: 'STUDENT', accessCookieHttpOnly: true };
    await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    tracing = true;

    await page.getByRole('link', { name: 'Tìm gia sư', exact: true }).first().click();
    await page.getByRole('button', { name: 'Tìm gia sư phù hợp' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Bạn đang cần một gia sư như thế nào?' });
    await dialog.getByRole('textbox', { name: 'Mô tả nhu cầu học tập của bạn' }).fill(prompt);
    await page.screenshot({ path: testInfo.outputPath('01-query.png'), fullPage: true });

    const analyzeWait = responseFor('/api/ai/matching/analyze');
    const groundWait = responseFor('/api/ai/matching/ground');
    await dialog.getByRole('button', { name: 'Phân tích nhu cầu' }).click();
    const analyze = await analyzeWait, ground = await groundWait;
    const analyzed = await analyze.json(), grounded = await ground.json();
    expect(analyze.status()).toBe(200);
    expect(ground.status()).toBe(200);
    expect(analyzed.requirement?.teachingMode).toBeNull();
    expect(analyzed.requirement?.scheduleConstraintMode).toBe('HARD');
    expect(analyzed.requirement?.budget).toMatchObject({ min: null, max: 260000 });
    expect(grounded.coreMatchingReady).toBe(false);
    expect(grounded.clarifications?.some((item) => item.field === 'TEACHING_MODE')).toBe(true);
    evidence.cases.push({ step: 'analyze-ground', analyzeHttp: analyze.status(), groundHttp: ground.status(),
      analyzed: { subjectHint: analyzed.requirement?.subjectHint, levelHint: analyzed.requirement?.levelHint,
        teachingMode: analyzed.requirement?.teachingMode, scheduleConstraintMode: analyzed.requirement?.scheduleConstraintMode,
        budget: analyzed.requirement?.budget },
      grounded: { subjectId: grounded.requirement?.subject?.id, levelId: grounded.requirement?.level?.id,
        ready: grounded.coreMatchingReady, clarificationFields: grounded.clarifications?.map((item) => item.field) } });
    await page.screenshot({ path: testInfo.outputPath('02-clarification.png'), fullPage: true });

    const regroundWait = responseFor('/api/ai/matching/ground');
    await dialog.getByRole('button', { name: 'Trực tuyến', exact: true }).click();
    const reground = await regroundWait;
    const confirmed = await reground.json();
    expect(reground.status()).toBe(200);
    expect(confirmed.coreMatchingReady).toBe(true);
    expect(confirmed.requirement?.teachingMode).toBe('ONLINE');
    evidence.cases.push({ step: 'mode-confirmed', http: reground.status(), ready: confirmed.coreMatchingReady,
      teachingMode: confirmed.requirement?.teachingMode });
    await page.screenshot({ path: testInfo.outputPath('03-review-confirmed.png'), fullPage: true });

    const matchWait = responseFor('/api/ai/matching/tutors');
    await dialog.getByRole('button', { name: 'Tìm gia sư phù hợp' }).click();
    const match = await matchWait;
    const body = await match.json(), request = match.request().postDataJSON();
    expect(match.status()).toBe(200);
    expect(request.teachingMode).toBe('ONLINE');
    expect(request.scheduleConstraintMode).toBe('HARD');
    expect(request.budgetMin).toBeNull();
    expect(request.budgetMax).toBe(260000);
    expect(body.results?.length).toBeGreaterThan(0);
    const tutor = body.results.find((item) => item.tutorId === 920033);
    if (tutor) expect(tutor.matchingReasons).not.toContain('Hồ sơ giảng dạy nhấn mạnh “hình học không gian”.');
    evidence.cases.push({ step: 'match', http: match.status(), request: { teachingMode: request.teachingMode,
      scheduleConstraintMode: request.scheduleConstraintMode, budgetMin: request.budgetMin, budgetMax: request.budgetMax },
      resultCount: body.results.length, tutor920033: tutor ? { matchPercentage: tutor.matchPercentage,
        reasons: tutor.matchingReasons, mismatches: tutor.mismatchReasons } : null });
    await page.screenshot({ path: testInfo.outputPath('04-results.png'), fullPage: true });
    failed = false;
  } finally {
    await writeFile(testInfo.outputPath('evidence.json'), JSON.stringify(evidence, null, 2));
    if (tracing) await context.tracing.stop(failed ? { path: testInfo.outputPath('failure-trace.zip') } : undefined);
  }
});
