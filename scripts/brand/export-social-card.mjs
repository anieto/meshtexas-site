// Compose the approved logo unchanged on an opaque social-preview canvas.
// Run from the repository root: node scripts/brand/export-social-card.mjs
import sharp from 'sharp';
const logo = await sharp('public/brand/meshtexas/meshtexas-primary-star-light.png')
  .resize({width: 1040, height: 390, fit: 'inside'})
  .png().toBuffer();
const {width, height} = await sharp(logo).metadata();
const card = await sharp({create: {width: 1200, height: 630, channels: 3, background: '#fbfcfd'}})
  .composite([{input: logo, left: Math.round((1200 - width) / 2), top: Math.round((630 - height) / 2)}])
  .flatten({background: '#fbfcfd'})
  .png().toBuffer();
await sharp(card).flatten({background: '#fbfcfd'}).removeAlpha().png()
  .toFile('public/images/social/meshtexas-preview-v1.png');

// Secondary square option for services that choose a compact preview.
const squareLogo = await sharp('public/brand/meshtexas/meshtexas-square-light.png')
  .resize({width: 1000, height: 1000, fit: 'inside'})
  .png().toBuffer();
const squareMeta = await sharp(squareLogo).metadata();
const squareCard = await sharp({create: {width: 1200, height: 1200, channels: 3, background: '#fbfcfd'}})
  .composite([{input: squareLogo, left: Math.round((1200 - squareMeta.width) / 2), top: Math.round((1200 - squareMeta.height) / 2)}])
  .png().toBuffer();
await sharp(squareCard).flatten({background: '#fbfcfd'}).removeAlpha().png()
  .toFile('public/images/social/meshtexas-preview-square-v1.png');
