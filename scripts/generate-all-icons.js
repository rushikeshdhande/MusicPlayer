const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const INPUT = path.join(ROOT, 'assets/icons/appicon.png');
const IMAGES = path.join(ROOT, 'assets/images');

const CANVAS = 1024;
const LOGO_RATIO = 0.55;

const { expo } = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
const BG_COLOR = expo.android?.adaptiveIcon?.backgroundColor ?? '#101010';

async function generate() {
  try {
    if (!fs.existsSync(INPUT)) {
      throw new Error(`Icon not found: ${INPUT}`);
    }

    const size = Math.round(CANVAS * LOGO_RATIO);

    const trimmed = await sharp(INPUT)
      .ensureAlpha()
      .trim({ threshold: 1 })
      .png()
      .toBuffer();

    const logo = await sharp(trimmed)
      .resize({ width: size, height: size, fit: 'inside' })
      .png()
      .toBuffer();

    // Transparent canvas with the logo in the centre
    const foreground = await sharp({
      create: {
        width: CANVAS,
        height: CANVAS,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 }
      }
    })
      .composite([{ input: logo, gravity: 'centre' }])
      .png()
      .toBuffer();

    fs.mkdirSync(IMAGES, { recursive: true });

    // Main icon: solid background colour
    await sharp(foreground)
      .flatten({ background: BG_COLOR })
      .png()
      .toFile(path.join(IMAGES, 'icon.png'));

    // Adaptive and splash icons: transparent
    await sharp(foreground).toFile(path.join(IMAGES, 'applogo-adaptive.png'));
    await sharp(foreground).toFile(path.join(IMAGES, 'splash-icon.png'));

    console.log(`Icons generated with background ${BG_COLOR}`);
  } catch (error) {
    console.error('ICON ERROR:', error.message);
    process.exitCode = 1;
  }
}

generate();