
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const ROOT = __dirname;

const INPUT = path.join(
  ROOT,
  'assets',
  'images',
  'icon.png'
);

const OUTPUT = path.join(
  ROOT,
  'assets',
  'images',
  'applogo-adaptive.png'
);

// Canvas configuration
const CANVAS_SIZE = 1024;

// Logo safe zone (40%)
const SAFE_ZONE_RATIO = 0.40;

const MAX_LOGO_SIZE = Math.round(
  CANVAS_SIZE * SAFE_ZONE_RATIO
);

async function generateIcon() {
  try {
    if (!fs.existsSync(INPUT)) {
      throw new Error(`Input image not found: ${INPUT}`);
    }

    console.error('\nGenerating adaptive icon...');

    // 1. Read original image and trim transparent padding
    const trimmedBuffer = await sharp(INPUT)
      .ensureAlpha()
      .trim({
        background: {
          r: 0,
          g: 0,
          b: 0,
          alpha: 0,
        },
        threshold: 1,
      })
      .png()
      .toBuffer();

    const trimmedMeta = await sharp(trimmedBuffer).metadata();

    if (!trimmedMeta.width || !trimmedMeta.height) {
      throw new Error('Unable to read image dimensions');
    }

    // 2. Resize logo to 40% of canvas
    const logoBuffer = await sharp(trimmedBuffer)
      .resize({
        width: MAX_LOGO_SIZE,
        height: MAX_LOGO_SIZE,
        fit: 'inside',
        withoutEnlargement: false,
      })
      .png()
      .toBuffer();

    const logoMeta = await sharp(logoBuffer).metadata();

    // 3. Calculate exact center position
    const left = Math.round(
      (CANVAS_SIZE - logoMeta.width) / 2
    );

    const top = Math.round(
      (CANVAS_SIZE - logoMeta.height) / 2
    );

    // 4. Create transparent canvas and center logo
    await sharp({
      create: {
        width: CANVAS_SIZE,
        height: CANVAS_SIZE,
        channels: 4,
        background: {
          r: 0,
          g: 0,
          b: 0,
          alpha: 0,
        },
      },
    })
      .composite([
        {
          input: logoBuffer,
          left,
          top,
        },
      ])
      .png()
      .toFile(OUTPUT);

    console.error('\n========== ICON GENERATED ==========');
    console.error('Input:', INPUT);
    console.error('Output:', OUTPUT);
    console.error(`Canvas: ${CANVAS_SIZE}x${CANVAS_SIZE}`);
    console.error(`Safe zone: ${MAX_LOGO_SIZE}px`);
    console.error(`Logo: ${logoMeta.width}x${logoMeta.height}`);
    console.error(`Logo scale: ${SAFE_ZONE_RATIO * 100}%`);
    console.error(`Position: left=${left}, top=${top}`);
    console.error('Background: Transparent');
    console.error('====================================\n');

  } catch (error) {
    console.error('ICON ERROR:', error.message);
    process.exitCode = 1;
  }
}

generateIcon();

module.exports = {
  expo: {
    version: '1.1.4',
    runtimeVersion: '1.1.4',

    extra: {
      eas: {
        projectId: '2fcfa3d1-564b-4fc2-9712-8ed2f44869b3',
      },
    },
  },
};
