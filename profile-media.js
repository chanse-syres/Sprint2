const path = require('node:path');
const fs = require('node:fs/promises');
const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const { rateLimit } = require('express-rate-limit');

const maxFileSize = 4 * 1024 * 1024;
const multipart = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileSize, files: 1, fields: 0, parts: 2 },
});

async function imageBytes(input) {
  const jpeg = input.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  const png = input.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp = input.toString('ascii', 0, 4) === 'RIFF' && input.toString('ascii', 8, 12) === 'WEBP';
  if (!jpeg && !png && !webp) throw new Error('Unsupported image');
  const image = sharp(input, { failOn: 'warning', limitInputPixels: 16_000_000 });
  const { format, pages } = await image.metadata();
  if (!['jpeg', 'png', 'webp'].includes(format) || pages > 1) throw new Error('Unsupported image');
  return image.rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 }).toBuffer();
}

function sendImage(res, data) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Security-Policy', "default-src 'none'; sandbox");
  res.type('image/webp').send(data);
}

function installMedia(app, User, publicDir, mediaTypes) {
  const uploadLimit = rateLimit({
    windowMs: 60_000, limit: 8, keyGenerator: req => String(req.session.userId),
    standardHeaders: 'draft-7', legacyHeaders: false,
  });
  async function authenticate(req, res, next) {
    if (!req.session.userId) return res.status(401).send('You must be logged in.');
    try {
      if (!await User.exists({ _id: req.session.userId, emailVerifiedAt: { $ne: null } })) {
        return res.sendStatus(401);
      }
      next();
    } catch (err) { next(err); }
  }
  let inFlight = 0;
  function capacity(req, res, next) {
    if (inFlight >= 4) return res.sendStatus(503);
    inFlight++;
    let released = false;
    function release() {
      if (!released) { released = true; inFlight--; }
    }
    res.once('close', release);
    res.once('finish', release);
    next();
  }
  for (const { route, field, property, legacyDir } of mediaTypes) {
    const dataField = property + 'Data';
    app.post(route, authenticate, uploadLimit, capacity, (req, res, next) => {
      multipart.single(field)(req, res, err => {
        if (err) return res.sendStatus(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400);
        next();
      });
    }, async (req, res, next) => {
      if (!req.file) return res.sendStatus(400);
      let bytes;
      try { bytes = await imageBytes(req.file.buffer); }
      catch { return res.status(415).send('Choose a JPEG, PNG or WebP image of at most 16 megapixels.'); }
      try {
        const url = '/media/' + field + '/' + req.session.userId;
        const result = await User.updateOne({ _id: req.session.userId, emailVerifiedAt: { $ne: null } }, {
          $set: { [property]: url, [dataField]: bytes },
        });
        if (!result.matchedCount) return res.sendStatus(401);
        res.redirect('/users/' + encodeURIComponent(req.session.username));
      } catch (err) { next(err); }
    });
    app.get('/media/' + field + '/:id', async (req, res, next) => {
      if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.sendStatus(404);
      try {
        const user = await User.findById(req.params.id).select(dataField);
        if (!user || !user[dataField]) return res.sendStatus(404);
        sendImage(res, user[dataField]);
      } catch (err) { next(err); }
    });
    // Existing profile URLs keep working, but only decoded raster pixels are served.
    app.get('/' + legacyDir + '/:name', capacity, async (req, res) => {
      const name = req.params.name;
      if (!/^[\w-]+\.(?:jpe?g|png|webp)$/i.test(name)) return res.sendStatus(404);
      try {
        const file = path.join(publicDir, legacyDir, name);
        const stat = await fs.lstat(file);
        if (!stat.isFile() || stat.size > maxFileSize) return res.sendStatus(404);
        sendImage(res, await imageBytes(await fs.readFile(file)));
      } catch { res.sendStatus(404); }
    });
  }
  // Give static middleware its own roots. A request can never fall through to raw uploads.
  for (const dir of ['css', 'images']) app.use('/' + dir, express.static(path.join(publicDir, dir)));
  app.get('/', (req, res) => res.sendFile(path.join(publicDir, 'index.html')));
  app.get(/^\/[a-zA-Z0-9_-]+\.html$/, express.static(publicDir));
}

module.exports = { installMedia };
