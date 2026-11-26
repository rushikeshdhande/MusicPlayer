
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');

const INPUT = path.join(
  ROOT,
  'assets',
  'icons',
  'AppLogo.png'
);

const OUTPUT = path.join(
  ROOT,
  'assets',
  'images',
  'applogo-adaptive.png'
);

// Canvas configuration
const CANVAS_SIZE = 1024;

// Smaller logo size
// Previous: 0.65 (65%)
// New: 0.40 (40%)
const SAFE_ZONE_RATIO = 0.40;

const MAX_LOGO_SIZE = Math.round(
  CANVAS_SIZE * SAFE_ZONE_RATIO
);

async function generateIcon() {
  try {
    if (!fs.existsSync(INPUT)) {
      throw new Error(`Input image not found: ${INPUT}`);
    }

    console.log('\nGenerating adaptive icon...');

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

    // 4. Create transparent adaptive icon canvas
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

    console.log('\n========== ICON GENERATED ==========');
    console.log('Input:', INPUT);
    console.log('Output:', OUTPUT);
    console.log(`Canvas: ${CANVAS_SIZE}x${CANVAS_SIZE}`);
    console.log(`Safe zone: ${MAX_LOGO_SIZE}px`);
    console.log(`Logo: ${logoMeta.width}x${logoMeta.height}`);
    console.log(`Logo scale: ${SAFE_ZONE_RATIO * 100}%`);
    console.log(`Position: left=${left}, top=${top}`);
    console.log('Background: Transparent');
    console.log('====================================\n');

  } catch (error) {
    console.error('ICON ERROR:', error.message);
    process.exitCode = 1;
  }
}

generateIcon();
