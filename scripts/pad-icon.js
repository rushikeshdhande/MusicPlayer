
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');

const INPUT = path.join(ROOT, 'assets/images/icon.png');
const ANDROID_RES = path.join(ROOT, 'android/app/src/main/res');

const SIZES = {
  'mipmap-mdpi': 108,
  'mipmap-hdpi': 162,
  'mipmap-xhdpi': 216,
  'mipmap-xxhdpi': 324,
  'mipmap-xxxhdpi': 432,
};

async function generateIcons() {
  try {
    if (!fs.existsSync(INPUT)) {
      throw new Error(`Icon not found: ${INPUT}`);
    }

    const original = sharp(INPUT);
    const metadata = await original.metadata();

    console.log(`Original image: ${metadata.width}x${metadata.height}`);

    for (const [folder, size] of Object.entries(SIZES)) {
      const outputDir = path.join(ANDROID_RES, folder);
      const output = path.join(outputDir, 'ic_launcher_foreground.webp');

      if (!fs.existsSync(outputDir)) {
        throw new Error(`Missing Android resource folder: ${outputDir}`);
      }

      await sharp(INPUT)
        .resize(size, size, {
          fit: 'contain',
          background: '#000000',
        })
        .webp({ quality: 100, lossless: true })
        .toFile(output);

      console.log(`Updated: ${output}`);
    }

    console.log('\nAll launcher foreground icons generated!');
  } catch (error) {
    console.error('ICON ERROR:', error.message);
    process.exitCode = 1;
  }
}

generateIcons();
