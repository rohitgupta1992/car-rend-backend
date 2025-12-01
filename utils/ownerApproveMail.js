const nodemailer = require('nodemailer');

const {
  SMTP_HOST,
  SMTP_PORT,
  SMTP_SECURE,
  SMTP_USER,
  SMTP_PASS,
  EMAIL_FROM,
  NODE_ENV
} = process.env;

let transporter;
let usingTestAccount = false;

async function init() {
  // prefer explicit SMTP config
  if (SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS) {
    const secure = String(SMTP_SECURE).toLowerCase() === 'true';
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000
    });
    try {
      await transporter.verify();
      console.log('Email transporter ready (configured SMTP).');
    } catch (err) {
      console.warn('SMTP verify failed:', err && err.message ? err.message : err);
    }
    return;
  }

  // fallback for development: ethereal (preview-only)
  if (NODE_ENV !== 'production') {
    try {
      const testAcct = await nodemailer.createTestAccount();
      usingTestAccount = true;
      transporter = nodemailer.createTransport({
        host: testAcct.smtp.host,
        port: testAcct.smtp.port,
        secure: testAcct.smtp.secure,
        auth: { user: testAcct.user, pass: testAcct.pass }
      });
      console.warn('No SMTP config — using ethereal test account for dev.');
      return;
    } catch (err) {
      console.warn('Failed to create ethereal account:', err);
      transporter = null;
      return;
    }
  }

  transporter = null;
  console.error('SMTP not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS.');
}

init().catch(err => console.error('init transporter error', err));

/**
 * options: { to, subject, text, html, from }
 */
async function sendEmail(options = {}) {
  if (!options || !options.to || !options.subject || (!options.text && !options.html)) {
    throw new Error('sendEmail: missing required fields (to, subject, text/html)');
  }

  const mailOptions = {
    from: options.from || EMAIL_FROM || `no-reply@${SMTP_USER || 'example.com'}`,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html
  };

  if (!transporter) {
    const msg = `No transporter available. Mail options: ${JSON.stringify(mailOptions, null, 2)}`;
    if (NODE_ENV === 'production') {
      console.error(msg);
      throw new Error('Email transporter not configured (production)');
    } else {
      console.warn(msg);
      return { logged: true };
    }
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('sendMail info:', info);

    // if using ethereal, print preview URL
    if (usingTestAccount) {
      console.log('Preview URL:', nodemailer.getTestMessageUrl(info));
    }
    return info;
  } catch (err) {
    console.error('send email error:', err && err.message ? err.message : err);
    throw err; // let caller handle
  }
}

module.exports = sendEmail;
