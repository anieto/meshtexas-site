// Compose the approved logo unchanged on an opaque social-preview canvas.
// Run from the repository root: node scripts/brand/export-social-card.mjs
import sharp from 'sharp';
const logo = await sharp('public/brand/meshtexas/meshtexas-primary-star-dark.png')
  .resize({width: 1040, height: 390, fit: 'inside'})
  .png().toBuffer();
const {width, height} = await sharp(logo).metadata();
const card = await sharp({create: {width: 1200, height: 630, channels: 3, background: '#182736'}})
  .composite([{input: logo, left: Math.round((1200 - width) / 2), top: Math.round((630 - height) / 2)}])
  .flatten({background: '#182736'})
  .png().toBuffer();
await sharp(card).flatten({background: '#182736'}).removeAlpha().png()
  .toFile('public/images/social/meshtexas-preview-v2.png');

// Secondary square option for services that choose a compact preview.
const squareLogo = await sharp('public/brand/meshtexas/meshtexas-square-dark.png')
  .resize({width: 1000, height: 1000, fit: 'inside'})
  .png().toBuffer();
const squareMeta = await sharp(squareLogo).metadata();
const squareCard = await sharp({create: {width: 1200, height: 1200, channels: 3, background: '#182736'}})
  .composite([{input: squareLogo, left: Math.round((1200 - squareMeta.width) / 2), top: Math.round((1200 - squareMeta.height) / 2)}])
  .png().toBuffer();
await sharp(squareCard).flatten({background: '#182736'}).removeAlpha().png()
  .toFile('public/images/social/meshtexas-preview-square-v2.png');
