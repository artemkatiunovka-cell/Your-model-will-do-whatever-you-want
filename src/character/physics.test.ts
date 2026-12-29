import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampMorphs,
  createSoftBodyState,
  getSoftBodyEnergy,
  stepSoftBodyPhysics,
  triggerPhysicsImpulse,
} from './physics';
import {
  createStateForRace,
  DEFAULT_GRAPHICS,
  DEFAULT_MORPHS,
  DEFAULT_PHYSICS,
  RACE_LIST,
} from './presets';
import {
  detectIsMobileDevice,
  detectRecommendedQuality,
  getQualityDisplayName,
  resolveQuality,
} from './quality';
import {
  DEFAULT_LANGUAGE,
  getLanguageMeta,
  getTranslation,
  isValidLanguage,
  LANGUAGE_OPTIONS,
  TRANSLATIONS,
} from '../i18n';

test('clampMorphs constrains out-of-range and NaN values safely', () => {
  const result = clampMorphs({
    height: 5,
    shoulders: -1,
    waist: Number.NaN,
    bustSize: 99,
    bustLift: -0.5,
    hips: 0.1,
    gluteSize: 4,
    gluteLift: 2,
    thighs: 0.01,
    muscle: 9,
  });

  assert.equal(result.height, 1.16);
  assert.equal(result.shoulders, 0.82);
  assert.equal(result.waist, 0.72);
  assert.equal(result.bustSize, 2.0);
  assert.equal(result.bustLift, 0);
  assert.equal(result.hips, 0.82);
  assert.equal(result.gluteSize, 2.0);
  assert.equal(result.gluteLift, 1);
  assert.equal(result.thighs, 0.78);
  assert.equal(result.muscle, 1);
});

test('bust and glute impulses create measurable oscillatory displacement and settle', () => {
  const state = createSoftBodyState();
  triggerPhysicsImpulse(state, 'bust', 1.2);
  triggerPhysicsImpulse(state, 'glute', 1.2);

  for (let i = 0; i < 6; i++) {
    stepSoftBodyPhysics(state, DEFAULT_PHYSICS, DEFAULT_MORPHS, 0.016);
  }

  assert.ok(Math.abs(state.bustL.pos.y) > 0.005, 'Bust left should bounce vertically');
  assert.ok(Math.abs(state.gluteL.pos.z) > 0.005, 'Glute left should move along Z');
  assert.ok(getSoftBodyEnergy(state) > 0.05, 'Energy should be active after impulse');

  // Settle with breathing disabled
  const quiet = { ...DEFAULT_PHYSICS, breathing: 0 };
  for (let i = 0; i < 180; i++) {
    stepSoftBodyPhysics(state, quiet, DEFAULT_MORPHS, 0.016);
  }

  assert.ok(
    Math.abs(state.bustL.pos.y) < 0.004,
    `Bust should settle back toward equilibrium, got ${state.bustL.pos.y}`,
  );
  assert.ok(
    Math.abs(state.gluteL.pos.z) < 0.004,
    `Glute should settle back toward equilibrium, got ${state.gluteL.pos.z}`,
  );
});

test('larger bust size yields softer (more inertial) peak response than small size', () => {
  const smallState = createSoftBodyState();
  const largeState = createSoftBodyState();
  const smallMorphs = { ...DEFAULT_MORPHS, bustSize: 0.45, bustLift: 0.7 };
  const largeMorphs = { ...DEFAULT_MORPHS, bustSize: 1.55, bustLift: 0.45 };

  triggerPhysicsImpulse(smallState, 'bust', 1.0);
  triggerPhysicsImpulse(largeState, 'bust', 1.0);

  let smallPeak = 0;
  let largePeak = 0;
  for (let i = 0; i < 50; i++) {
    stepSoftBodyPhysics(smallState, DEFAULT_PHYSICS, smallMorphs, 0.016);
    stepSoftBodyPhysics(largeState, DEFAULT_PHYSICS, largeMorphs, 0.016);
    smallPeak = Math.max(smallPeak, Math.abs(smallState.bustL.pos.y));
    largePeak = Math.max(largePeak, Math.abs(largeState.bustL.pos.y));
  }

  assert.ok(
    largePeak > smallPeak,
    `Larger bust peak (${largePeak}) should exceed smaller bust peak (${smallPeak})`,
  );
});

test('disabled physics holds bust and glutes rigidly near zero', () => {
  const state = createSoftBodyState();
  triggerPhysicsImpulse(state, 'jump', 1.5);
  const offConfig = { ...DEFAULT_PHYSICS, enabled: false };
  for (let i = 0; i < 40; i++) {
    stepSoftBodyPhysics(state, offConfig, DEFAULT_MORPHS, 0.016);
  }
  assert.ok(Math.abs(state.bustL.pos.y) < 0.002);
  assert.ok(Math.abs(state.gluteR.pos.y) < 0.002);
});

test('every race preset builds valid Russian character state within morph bounds', () => {
  assert.ok(RACE_LIST.length >= 6);
  for (const race of RACE_LIST) {
    const state = createStateForRace(race.id);
    assert.equal(state.race, race.id);
    assert.ok(race.greeting.length > 5);
    assert.ok(race.lines.length >= 3);
    assert.ok(race.touchReactions.length >= 2);
    const clamped = clampMorphs(state.morphs);
    assert.deepEqual(state.morphs, clamped);
    assert.equal(state.graphics.quality, 'auto');
  }
});

test('detectRecommendedQuality selects low/lite2d safely for iPhone 5 and missing WebGL', () => {
  assert.equal(
    detectRecommendedQuality({ hasWebGl: false, screenWidth: 1440, screenHeight: 900 }),
    'lite2d',
  );
  assert.equal(
    detectRecommendedQuality({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 10_3_3 like Mac OS X)',
      screenWidth: 320,
      screenHeight: 568,
      hasWebGl: true,
    }),
    'low',
  );
  assert.equal(
    detectRecommendedQuality({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)',
      screenWidth: 1440,
      screenHeight: 900,
      deviceMemory: 8,
      hardwareConcurrency: 10,
      hasWebGl: true,
    }),
    'ultra',
  );
  assert.equal(
    resolveQuality({ ...DEFAULT_GRAPHICS, quality: 'lite2d' }, { hasWebGl: true }),
    'lite2d',
  );
});

test('detectIsMobileDevice distinguishes phones from desktop PCs and cinema label resolves', () => {
  assert.equal(
    detectIsMobileDevice({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Honor X9e)',
      screenWidth: 412,
      screenHeight: 915,
      coarsePointer: true,
    }),
    true,
  );
  assert.equal(
    detectIsMobileDevice({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      screenWidth: 1920,
      screenHeight: 1080,
      coarsePointer: false,
    }),
    false,
  );
  assert.equal(
    resolveQuality({ ...DEFAULT_GRAPHICS, quality: 'cinema', deviceMode: 'pc' }, { hasWebGl: true }),
    'cinema',
  );
  assert.equal(getQualityDisplayName('cinema'), 'Ультра-ПК');
});

test('i18n defaults to English and covers all 10 languages and 7 races completely', () => {
  assert.equal(DEFAULT_LANGUAGE, 'en');
  assert.equal(LANGUAGE_OPTIONS.length, 10);

  const ids = LANGUAGE_OPTIONS.map((l) => l.id);
  for (const required of ['en', 'ru', 'uz', 'zh', 'es', 'fr', 'de', 'tr', 'ja', 'ko'] as const) {
    assert.ok(ids.includes(required), `Missing required language ${required}`);
    assert.equal(isValidLanguage(required), true);
    const meta = getLanguageMeta(required);
    assert.equal(meta.id, required);
    assert.ok(meta.bcp47.length >= 4);
    assert.ok(meta.nativeName.length > 0);
  }

  assert.equal(isValidLanguage('xx'), false);
  assert.equal(getTranslation('xx' as unknown as 'en').brandName, TRANSLATIONS.en.brandName);
  assert.equal(TRANSLATIONS.en.brandName, 'Silhouette');
  assert.equal(TRANSLATIONS.en.hud.mobileBtn, 'Phone');
  assert.equal(TRANSLATIONS.en.hud.pcBtn, 'PC Mode');

  for (const opt of LANGUAGE_OPTIONS) {
    const bundle = TRANSLATIONS[opt.id];
    assert.ok(bundle.appTitle.length > 3, `Empty appTitle for ${opt.id}`);
    assert.ok(bundle.brandName.length > 0, `Empty brandName for ${opt.id}`);
    assert.ok(bundle.dock.tabs.race.length > 0, `Empty race tab for ${opt.id}`);
    assert.ok(bundle.dock.tabs.body.length > 0, `Empty body tab for ${opt.id}`);
    assert.ok(bundle.dock.tabs.physics.length > 0, `Empty physics tab for ${opt.id}`);
    assert.ok(bundle.dock.tabs.style.length > 0, `Empty style tab for ${opt.id}`);
    assert.ok(bundle.dock.tabs.scene.length > 0, `Empty scene tab for ${opt.id}`);
    assert.ok(bundle.dock.tabs.voice.length > 0, `Empty voice tab for ${opt.id}`);

    for (const race of RACE_LIST) {
      const rt = bundle.races[race.id];
      assert.ok(rt, `Missing race ${race.id} in ${opt.id}`);
      assert.ok(rt.name.length > 0, `Empty race name ${race.id} in ${opt.id}`);
      assert.ok(rt.subtitle.length > 0, `Empty race subtitle ${race.id} in ${opt.id}`);
      assert.ok(rt.greeting.length > 4, `Empty race greeting ${race.id} in ${opt.id}`);
      assert.equal(rt.touchReactions.length, 3, `Touch reactions count for ${race.id} in ${opt.id}`);
      assert.ok(rt.lines.length >= 4, `Voice lines count for ${race.id} in ${opt.id}`);
      for (const line of rt.lines) {
        assert.ok(line.label.length > 0 && line.text.length > 4);
      }
    }
  }
});
