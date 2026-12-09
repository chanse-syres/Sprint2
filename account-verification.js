const { randomInt, createHmac, timingSafeEqual } = require('node:crypto');

const expiresIn = 10 * 60_000;
const resendAfter = 60_000;
const maxAttempts = 5;
const proofFields = { verificationHash: 1, verificationSentAt: 1, verificationExpiresAt: 1, verificationAttempts: 1 };
const regenerate = session => new Promise((resolve, reject) => session.regenerate(err => err ? reject(err) : resolve()));

function digest(id, code) {
  return createHmac('sha256', process.env.SESSION_SECRET).update(String(id) + ':' + code).digest('hex');
}

async function startVerification(req, res, user, User, mailer) {
  await regenerate(req.session);
  req.session.pendingUserId = String(user._id);
  const now = new Date();
  const code = String(randomInt(100000, 1000000));
  const hash = digest(user._id, code);
  const reserved = await User.updateOne({
    _id: user._id, emailVerifiedAt: null,
    $or: [{ verificationSentAt: null }, { verificationSentAt: { $lte: new Date(now - resendAfter) } }],
  }, { $set: { verificationHash: hash, verificationSentAt: now,
    verificationExpiresAt: new Date(now.getTime() + expiresIn), verificationAttempts: 0 } });
  if (reserved.modifiedCount) {
    try {
      await mailer.sendMail({ from: process.env.MAIL_USER, to: { address: user.email },
        subject: 'Verify your account', text: 'Your verification code is: ' + code });
    } catch {
      await User.updateOne({ _id: user._id, verificationHash: hash }, { $unset: proofFields });
      return res.status(503).send('Email delivery failed. Please sign in again to retry.');
    }
  }
  return res.redirect('/verify.html');
}

async function verify(req, res, User) {
  const id = req.session.pendingUserId;
  const code = req.body.code;
  const fail = () => res.status(400).send('Invalid or expired code. Sign in again to request another code.');
  if (!id || typeof code !== 'string' || !/^\d{6}$/.test(code)) return fail();
  const pending = await User.findOneAndUpdate({
    _id: id, emailVerifiedAt: null, verificationExpiresAt: { $gt: new Date() },
    verificationAttempts: { $lt: maxAttempts },
  }, { $inc: { verificationAttempts: 1 } }, { returnDocument: 'after' }).select('+verificationHash');
  const hash = digest(id, code);
  if (!pending || !pending.verificationHash ||
      !timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(pending.verificationHash, 'hex'))) return fail();
  const result = await User.updateOne({
    _id: id, emailVerifiedAt: null, verificationHash: hash, verificationExpiresAt: { $gt: new Date() },
  }, { $set: { emailVerifiedAt: new Date() }, $unset: proofFields });
  if (!result.modifiedCount) return fail();
  await regenerate(req.session);
  return res.redirect('/success.html');
}

module.exports = { startVerification, verify, regenerate };
