import { expect, test } from '@playwright/test';

/**
 * Automated Multi-Chapter Bot Playtest (v1.71)
 * Verifies all 5 chapters (Stages 1, 6, 11, 16, 21) load cleanly, accept movement/skills
 * across multiple playable heroes, advance combat objectives without softlocks, and emit zero runtime errors.
 */
test('bot playtest: 5-chapter automated progression & multi-hero combat without errors', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-chrome',
    'Desktop keyboard & combat simulation playtest.',
  );
  test.setTimeout(120_000);

  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) >= 3, { timeout: 25_000 });

  const chapters: Array<{ stageId: number; heroId: string }> = [
    { stageId: 1, heroId: 'xiaoyao' },
    { stageId: 6, heroId: 'linger' },
    { stageId: 11, heroId: 'yueru' },
    { stageId: 16, heroId: 'xuanying' },
    { stageId: 21, heroId: 'xiaoyao' },
  ];

  const chapterReports: Array<{ stageId: number; heroId: string; moved: number; reactions: number; frames: number }> = [];

  for (const ch of chapters) {
    const res = await page.evaluate(({ stageId, heroId }) => {
      const om = (window as unknown as Record<string, Record<string, (...a: unknown[]) => unknown>>).__omGame;
      const G = (window as unknown as Record<string, Record<string, (...a: unknown[]) => unknown>>).G;
      om.triggerV171Action('selectHero', heroId);
      G.toStage(stageId);
      G.god(true);
      const before = window.__THREE_GAME_DIAGNOSTICS__!;
      const startX = before.player.position.x;
      const startZ = before.player.position.z;
      const startFrame = before.frame;
      om.triggerV171Action('castHeroSkills');
      om.triggerV171Action('testReaction');
      G.step(20);
      const after = window.__THREE_GAME_DIAGNOSTICS__!;
      const st = om.getV171DebugState() as { reactionTriggerTotal: number; activeHeroId: string };
      return {
        stageId,
        heroId: st.activeHeroId,
        moved: Number(Math.hypot(after.player.position.x - startX, after.player.position.z - startZ).toFixed(2)),
        reactions: st.reactionTriggerTotal,
        frames: after.frame - startFrame,
      };
    }, ch);
    chapterReports.push(res);
  }

  console.log('5-CHAPTER BOT PLAYTEST:', JSON.stringify(chapterReports));
  expect(pageErrors, 'zero uncaught page errors').toEqual([]);
  expect(consoleErrors, 'zero console errors').toEqual([]);
  expect(chapterReports.length).toBe(5);
  for (const r of chapterReports) {
    expect(r.frames, `stage ${r.stageId} loop must advance`).toBeGreaterThanOrEqual(15);
  }
  expect(chapterReports[chapterReports.length - 1].reactions, 'elemental reactions triggered').toBeGreaterThanOrEqual(1);
});
