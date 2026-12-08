import nodemailer from "nodemailer";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** URL tautan verifikasi: utamakan alamat API publik, bukan alamat frontend. */
function verificationBaseUrl(): string | undefined {
  return (
    process.env.API_PUBLIC_URL ??
    process.env.APP_BASE_URL
  );
}

/** Base URL email: prioritaskan API_PUBLIC_URL untuk tautan verifikasi. */
export function mailerTransport() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM;

  if (!host || !port || !user || !pass || !from) {
    throw new Error("Konfigurasi SMTP belum lengkap");
  }

  return {
    from,
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    })
  };
}

/** Email transaksional ringkas untuk notifikasi billing. */
export async function sendBillingEmail(
  email: string,
  subject: string,
  body: string
): Promise<void> {
  const { from, transporter } = mailerTransport();

  await transporter.sendMail({
    from,
    to: email,
    subject,
    text: [body, "", "ChatCuy - Selalu Siap, Lebih Banyak Peluang."].join("\n"),
    html: `
<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#252832;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;">
        <tr><td style="height:5px;background:#ff4b18;font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td style="padding:28px 30px 8px;">
          <h1 style="margin:0;font-size:20px;line-height:1.4;color:#252832;">${subject}</h1>
        </td></tr>
        <tr><td style="padding:0 30px 28px;font-size:15px;line-height:1.7;color:#555b66;">
          ${body}
        </td></tr>
        <tr><td align="center" style="background:#252832;padding:22px 20px;color:#aeb2bb;font-size:12px;">
          ChatCuy - Selalu Siap, Lebih Banyak Peluang
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
`
  });
}
export async function sendVerificationEmail(
  email: string,
  token: string
): Promise<void> {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM;
  const baseUrl = verificationBaseUrl();

  if (!host || !port || !user || !pass || !from || !baseUrl) {
    throw new Error("Konfigurasi SMTP belum lengkap");
  }

  const appUrl = new URL(baseUrl);

  const isLocalhost =
    appUrl.hostname === "localhost" ||
    appUrl.hostname === "127.0.0.1";

  if (
    process.env.NODE_ENV === "production" &&
    !isLocalhost &&
    appUrl.protocol !== "https:"
  ) {
    throw new Error("APP_BASE_URL wajib menggunakan HTTPS");
  }

  if (
    appUrl.protocol !== "https:" &&
    !isLocalhost
  ) {
    throw new Error("APP_BASE_URL tidak valid");
  }

  const verificationUrl = new URL(
    "/auth/verify-email",
    appUrl
  );

  verificationUrl.searchParams.set("token", token);

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass
    }
  });

  const logoPath = path.join(
    __dirname,
    "assets",
    "chatcuy-logo.png"
  );

  await transporter.sendMail({
    from,
    to: email,
    subject: "Verifikasi Email - ChatCuy",

    text: [
      "Selamat datang di ChatCuy!",
      "",
      "Terima kasih telah bergabung bersama kami.",
      "Silakan verifikasi alamat email kamu melalui tautan berikut:",
      "",
      verificationUrl.toString(),
      "",
      "Tautan ini berlaku selama 30 menit.",
      "",
      "Jika kamu tidak membuat akun ChatCuy, abaikan email ini.",
      "",
      "ChatCuy - Selalu Siap, Lebih Banyak Peluang."
    ].join("\n"),

    attachments: [
      {
        filename: "chatcuy-logo.png",
        path: logoPath,
        cid: "chatcuy-logo"
      }
    ],

    html: `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verifikasi Email ChatCuy</title>
</head>

<body style="
  margin: 0;
  padding: 0;
  background-color: #f4f5f7;
  font-family: Arial, Helvetica, sans-serif;
  color: #252832;
">

  <table width="100%" cellpadding="0" cellspacing="0"
    style="background-color:#f4f5f7;padding:35px 15px;">

    <tr>
      <td align="center">

        <table width="100%" cellpadding="0" cellspacing="0"
          style="
            max-width:560px;
            background:#ffffff;
            border-radius:16px;
            overflow:hidden;
          ">

          <!-- HEADER -->
          <tr>
            <td align="center"
              bgcolor="#ffffff"
              style="
                padding:35px 25px 30px;
                background-color:#ffffff !important;
                color-scheme:light;
              ">

              <table
                cellpadding="0"
                cellspacing="0"
                border="0"
                bgcolor="#ffffff"
                style="
                  background-color:#ffffff !important;
                  border-radius:14px;
                "
              >
                <tr>
                  <td
                    align="center"
                    bgcolor="#ffffff"
                    style="
                      background-color:#ffffff !important;
                      padding:12px 18px;
                      border-radius:14px;
                    "
                  >
                    <img
                      src="cid:chatcuy-logo"
                      alt="ChatCuy - Selalu Siap, Lebih Banyak Peluang"
                      width="260"
                      style="
                        display:block;
                        width:100%;
                        max-width:260px;
                        height:auto;
                        border:0;
                        outline:none;
                        text-decoration:none;
                        background-color:#ffffff;
                      "
                    >
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- ORANGE ACCENT -->
          <tr>
            <td style="
              height:5px;
              background:#ff4b18;
              font-size:0;
              line-height:0;
            ">&nbsp;</td>
          </tr>

          <!-- CONTENT -->
          <tr>
            <td align="center"
              style="padding:40px 30px 20px;">

              <h1 style="
                margin:0 0 16px;
                font-size:25px;
                line-height:1.3;
                color:#252832;
              ">
                Selamat Datang!
              </h1>

              <p style="
                margin:0 0 12px;
                font-size:15px;
                line-height:1.7;
                color:#555b66;
              ">
                Terima kasih telah bergabung bersama
                <strong style="color:#ff4b18;">ChatCuy</strong>.
              </p>

              <p style="
                margin:0;
                font-size:15px;
                line-height:1.7;
                color:#555b66;
              ">
                Satu langkah lagi! Verifikasi alamat email
                kamu untuk mulai menggunakan ChatCuy.
              </p>

            </td>
          </tr>

          <!-- BUTTON -->
          <tr>
            <td align="center"
              style="padding:25px 30px 30px;">

              <a
                href="${verificationUrl.toString()}"
                target="_blank"
                style="
                  display:inline-block;
                  padding:16px 35px;
                  background-color:#ff4b18;
                  color:#ffffff;
                  text-decoration:none;
                  font-size:15px;
                  font-weight:bold;
                  border-radius:9px;
                "
              >
                VERIFIKASI EMAIL
              </a>

            </td>
          </tr>

          <!-- EXPIRY NOTICE -->
          <tr>
            <td style="padding:0 35px 30px;">

              <table width="100%" cellpadding="0" cellspacing="0"
                style="
                  background:#fff4ef;
                  border-radius:10px;
                ">

                <tr>
                  <td align="center"
                    style="
                      padding:16px;
                      font-size:13px;
                      line-height:1.6;
                      color:#a64a2b;
                    ">
                    Tautan verifikasi berlaku selama
                    <strong>30 menit</strong>.
                  </td>
                </tr>

              </table>

            </td>
          </tr>

          <!-- FALLBACK LINK -->
          <tr>
            <td style="
              padding:0 35px 35px;
              font-size:12px;
              line-height:1.7;
              color:#777d87;
            ">

              Jika tombol tidak berfungsi, salin tautan
              berikut ke browser kamu:

              <br><br>

              <a
                href="${verificationUrl.toString()}"
                style="
                  color:#ff4b18;
                  word-break:break-all;
                "
              >
                ${verificationUrl.toString()}
              </a>

            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td align="center"
              style="
                background:#252832;
                padding:25px 20px;
              ">

              <p style="
                margin:0 0 8px;
                color:#ffffff;
                font-size:14px;
                font-weight:bold;
              ">
                ChatCuy
              </p>

              <p style="
                margin:0 0 15px;
                color:#ff7045;
                font-size:12px;
              ">
                Selalu Siap, Lebih Banyak Peluang
              </p>

              <p style="
                margin:0;
                color:#aeb2bb;
                font-size:11px;
                line-height:1.6;
              ">
                Jika kamu tidak membuat akun ChatCuy,
                abaikan email ini.
                <br>
                Email ini dikirim secara otomatis.
              </p>

            </td>
          </tr>

        </table>

      </td>
    </tr>

  </table>

</body>
</html>
`
  });
}